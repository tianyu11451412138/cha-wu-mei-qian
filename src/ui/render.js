/* =====================================================================
 * 游戏画面渲染 —— 背景 / 立绘 / 对话框 / 打字机 / 选项 / 失败演出 / 结局画面
 * ---------------------------------------------------------------------
 * 图片全部来自 window.ASSET_MAP（资产 id → 文件名）：
 *   - 背景加载失败 → 保留占位色，移除 img（不出现破图图标）
 *   - 立绘加载失败 → 隐藏该立绘
 * 流程：台词打字机 → 最后一句播完后：
 *   normal  → 显示筛选后的选项；若一个不剩 → State.advanceNext() 条件跳转
 *   fail    → 显示「回到标题 / 再试一次」两个按钮（大字 + 震屏已在进入节点时播放）
 *             回到标题：回开始菜单；再试一次：回到触发失败的来源节点
 *   ending  → 显示结算文案 + 「返回标题 / 再玩一次」（图鉴已在进入节点时写入）
 * ===================================================================== */
window.Render = (function () {
  'use strict';

  /* 背景图缺失时的占位色（按资产 id 给不同暖色，避免单调） */
  var BG_FALLBACK = {
    bg_classroom: 'linear-gradient(180deg, #efe2c4 0%, #d3bd92 58%, #b89d70 100%)',
    bg_toilet: 'linear-gradient(180deg, #e3ece8 0%, #bccbc4 58%, #98aaa3 100%)',
    bg_title: 'linear-gradient(180deg, #f4e9cf 0%, #e3cfa6 55%, #c9b181 100%)',
    default: 'linear-gradient(180deg, #e6d7b8 0%, #c2ab82 55%, #a48c62 100%)'
  };

  var loadedUrls = {};   // 已成功加载过的图片 url（避免同一张图反复淡入）
  var failedUrls = {}; // 已失败过的图片 url（后续同一节点直接跳过，不再挂 img）
  var titleBgState = 0; // 标题背景加载状态：0 未尝试 | 1 成功 | -1 失败（失败后保留渐变底）

  var el = {};          // DOM 引用
  var state = {
    scene: null,
    lineIndex: -1,
    isLast: false,
    fullText: '',
    typing: false,
    lineDone: false,
    timer: null,
    rapidNext: false,  // 连点保护：本次推进到的下一句直接完整显示、不重新打字
    phase: 'idle'       // idle | lines | waiting-choice | waiting-retry | ending
  };
  var shakeTimer = null;

  /* ---------------- 点击节奏（连点保护） ----------------
     记录「上一次点击的时间」和「上一次动作」，据此区分三种点击：
       1) 打字中点击 → 只补全当前句，不推进
       2) 当前句已完整 → 再点才进入下一句
       3) 连点（短间隔内的连续点击）→ 推进到的下一句直接完整显示，
          这样连点 N 次 = 连续读完 N 句完整文本，而不是每句只闪过开头
     CLICK_MIN_GAP   最小点击间隔（兜底防抖：事件抖动 / 双击）
     CLICK_RAPID_GAP 连点判定窗口（窗口内的连续点击视为「玩家在连点」）
     click.action    上一次动作：complete 补全 / advance 推进 / ignored 被去抖忽略 */
  var CLICK_MIN_GAP = 120;
  var CLICK_RAPID_GAP = 300;
  var click = { time: 0, action: '' };

  function resetClickState() {
    click.time = 0;
    click.action = '';
  }

  function $(id) { return document.getElementById(id); }
  function show(node) { if (node) node.classList.remove('hidden'); }
  function hide(node) { if (node) node.classList.add('hidden'); }

  /* ---------------- 初始化 ---------------- */

  function init() {
    el.game = $('game');
    el.screen = $('screen-game');
    el.bg = $('scene-bg');
    el.cast = $('cast-layer');
    el.banner = $('fail-banner');
    el.endingHead = $('ending-head');
    el.endingName = $('ending-name');
    el.endingTier = $('ending-tier');
    el.choices = $('choices');
    el.dialogueBox = $('dialogue-box');
    el.speaker = $('speaker');
    el.text = $('dialogue-text');
    el.nextHint = $('next-hint');
    el.endingActions = $('ending-actions');
    el.endingSummary = $('ending-summary');
    el.failActions = $('fail-actions');
    el.retryBtn = $('btn-retry');
    el.failTitleBtn = $('btn-fail-title');
    el.toastLayer = $('toast-layer');

    // 失败后「再试一次」→ 回到触发这次失败的来源节点（State.retry 行为不变）
    el.retryBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (state.phase !== 'waiting-retry') return;
      window.Audio.click();
      state.phase = 'idle';
      var scene = window.State.retry();
      playNode(scene, window.State.nodeId);
    });

    // 失败后「回到标题」（主按钮）→ 回到开始菜单
    el.failTitleBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (state.phase !== 'waiting-retry') return;
      window.Audio.click();
      state.phase = 'idle';
      stop();
      if (window.App) window.App.goTitle();
    });

    // 结局：返回标题
    $('btn-ending-title').addEventListener('click', function (e) {
      e.stopPropagation();
      state.phase = 'idle';
      stop();
      if (window.App) window.App.goTitle();
    });

    // 结局：再玩一次（= 开始新游戏，保留图鉴）
    $('btn-ending-again').addEventListener('click', function (e) {
      e.stopPropagation();
      state.phase = 'idle';
      if (window.App) window.App.beginNewGame();
    });
    // 标题背景改由 Screens.renderTitle() 调用 setTitleBackground()（每次回到标题都会确认一次）
  }

  /* ---------------- 图片加载（带缺失兜底） ---------------- */

  function assetUrl(assetId) {
    var map = window.ASSET_MAP;
    if (!map || !assetId || !map[assetId]) return null;
    return 'assets/' + map[assetId];
  }

  /* 背景：img 淡入 300ms；onerror 时移除 img、保留占位色 */
  function setBackground(bgId) {
    el.bg.style.background = BG_FALLBACK[bgId] || BG_FALLBACK.default;
    while (el.bg.firstChild) el.bg.removeChild(el.bg.firstChild);
    var url = assetUrl(bgId);
    if (!url || failedUrls[url]) return;

    var img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    if (loadedUrls[url]) {
      img.className = 'ready';
      img.src = url;
    } else {
      img.onload = function () {
        loadedUrls[url] = true;
        img.classList.add('ready');
      };
      img.onerror = function () {
        failedUrls[url] = true;
        img.onload = null;
        img.onerror = null;
        if (img.parentNode) img.parentNode.removeChild(img);
      };
      img.src = url;
    }
    el.bg.appendChild(img);
  }

  /* 立绘槽位分配：
     剧本里的 at 只是「作者的粗略意图」（例如「同桌在右、我在中间」），
     直接照搬会让两个人都挤在同一侧。这里按同框人数重新分槽：
       1 人 → 中间      2 人 → 一左一右      3 人 → 左 / 中 / 右
     先尊重剧本里明确的 left / right，剩下的（center 或空缺）再按人数档位填空槽，
     保证任何一档里两个立绘都不会落在同一个槽位上（不重叠）。
     返回与 list 等长的槽位数组，元素为 'left' | 'center' | 'right'。 */
  function assignSlots(list) {
    var n = list.length;
    var out = new Array(n);
    var used = { left: false, center: false, right: false };
    var i, at;

    // 第 1 轮：剧本里明确写了左 / 右的，直接占坑
    for (i = 0; i < n; i++) {
      at = list[i].at;
      if ((at === 'left' || at === 'right') && !used[at]) {
        used[at] = true;
        out[i] = at;
      } else {
        out[i] = null;          // 待分配
      }
    }

    // 第 2 轮：剩余的人按人数档位填空槽
    var order = (n >= 3) ? ['left', 'center', 'right']
                         : (n === 2) ? ['left', 'right']
                                     : ['center'];
    for (i = 0; i < n; i++) {
      if (out[i]) continue;
      var slot = null;
      for (var j = 0; j < order.length; j++) {
        if (!used[order[j]]) { slot = order[j]; break; }
      }
      if (!slot) {
        // 超过 3 人（剧本里不会出现）：按档位循环取位，宁可挤也不至于全叠在一起
        slot = order[i % order.length];
      }
      used[slot] = true;
      out[i] = slot;
    }
    return out;
  }

  /* 立绘：按同框人数重新分槽（left / center / right），
     并给立绘层加人数 class（.cast-count-1 / 2 / 3），CSS 据此决定位置与高度；
     onerror 时隐藏该立绘。 */
  function setCast(cast) {
    while (el.cast.firstChild) el.cast.removeChild(el.cast.firstChild);
    el.cast.className = 'cast-layer';          // 先清掉上一个人数的 class
    if (!Array.isArray(cast) || !cast.length) return;

    // 过滤掉缺资产 / 已知加载失败的立绘，人数 class 要按实际渲染的人数算
    var items = cast.filter(function (item) {
      if (!item || !item.id) return false;
      var url = assetUrl(item.id);
      return !!url && !failedUrls[url];
    });
    if (!items.length) return;

    var slots = assignSlots(items);
    var n = items.length;
    el.cast.classList.add('cast-count-' + (n >= 3 ? 3 : n));

    items.forEach(function (item, i) {
      var url = assetUrl(item.id);
      var wrapEl = document.createElement('div');
      wrapEl.className = 'cast-item at-' + slots[i];

      var img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      if (loadedUrls[url]) {
        img.src = url;
      } else {
        img.onload = function () {
          loadedUrls[url] = true;
        };
        img.onerror = function () {
          failedUrls[url] = true;
          img.onload = null;
          img.onerror = null;
          if (wrapEl.parentNode) wrapEl.parentNode.removeChild(wrapEl); // 隐藏该立绘
        };
        img.src = url;
      }
      wrapEl.appendChild(img);
      el.cast.appendChild(wrapEl);
    });
  }

  /* 标题画面背景（bg_title_first，规格 §二）：
     - 文件名通过 ASSET_MAP['bg_title_first'] 取，不写死
     - 用 Image 预加载：onload 后才把插画挂到 #title-bg 的 background-image 上，
       并加 .has-image（切换暗化渐变遮罩 + saturate/contrast 色调统一）
     - onerror / 资产缺失：什么都不挂，露出 .title-bg 自带的米黄渐变底
       （不是 <img> 元素，不会出现破图图标，也不会白屏） */
  function setTitleBackground() {
    var holder = $('title-bg');
    if (!holder) return;
    if (titleBgState === 1) {
      holder.classList.add('has-image');
      return;
    }
    if (titleBgState === -1) return;          // 之前已失败：保持米黄渐变底
    var url = assetUrl('bg_title_first');
    if (!url) { titleBgState = -1; return; }
    titleBgState = 1;                          // 先占位，避免重复发请求

    var probe = new Image();
    probe.onload = function () {
      probe.onload = probe.onerror = null;
      holder.style.backgroundImage = 'url("' + url + '")';
      holder.classList.add('has-image');
    };
    probe.onerror = function () {
      probe.onload = probe.onerror = null;
      titleBgState = -1;
      holder.style.backgroundImage = '';       // 回退 CSS 米黄渐变底
      holder.classList.remove('has-image');
    };
    probe.src = url;
  }

  /* ---------------- 屏幕震动 ---------------- */

  function shake() {
    if (!window.Settings.get().shake) return;   // 设置里可关闭震屏
    el.game.classList.remove('shake');
    void el.game.offsetWidth;                  // 重新触发动画
    el.game.classList.add('shake');
    if (shakeTimer) clearTimeout(shakeTimer);
    shakeTimer = setTimeout(function () {
      el.game.classList.remove('shake');
      shakeTimer = null;
    }, 420);
  }

  /* ---------------- 进入节点 ---------------- */

  function playNode(scene, nodeId) {
    if (!scene) return;
    // 解析变体：同名结局有多条到达路径时，按来源节点切换台词/背景/立绘
    var eff = (window.State && window.State.resolvedScene)
      ? window.State.resolvedScene(scene)
      : scene;
    clearTyping();
    state.scene = eff;
    state.phase = 'lines';
    state.lineIndex = -1;
    state.typing = false;
    state.lineDone = false;
    state.fullText = '';
    state.isLast = false;
    state.rapidNext = false;

    clearChoices();
    // 进入新节点时清空点击节奏：新场景的第一句不受上一次点击的连点影响
    resetClickState();
    hide(el.endingActions);
    hide(el.failActions);
    hide(el.nextHint);
    // 失败按钮被隐藏后若还留着焦点，会挡住键盘推进 → 主动释放
    if (document.activeElement && (document.activeElement === el.failTitleBtn || document.activeElement === el.retryBtn)) {
      document.activeElement.blur();
    }

    setBackground(eff.bg);
    setCast(eff.cast);

    if (eff.type === 'fail') {
      // 失败演出：全屏大字 + 屏幕震动 400ms + 失败音效
      el.banner.textContent = eff.big || '失败！';
      el.banner.classList.add('hidden');
      void el.banner.offsetWidth;              // 重新触发弹入动画
      el.banner.classList.remove('hidden');
      shake();
      window.Audio.fail();
      // BGM 配合震屏短暂停 0.4 秒再回来（docs/UI规格.md §九）
      if (window.Bgm && typeof window.Bgm.duckFail === 'function') window.Bgm.duckFail();
    } else {
      hide(el.banner);
    }

    if (eff.type === 'ending') {
      // 结局画面：结局名 + tier 小标签（图鉴已在 State.enterNode 里写入）
      el.endingName.textContent = eff.name || '结局';
      el.endingTier.textContent = eff.tier || '';
      el.endingHead.classList.remove('hidden');
      el.endingSummary.textContent = eff.summary || '';
      window.Audio.ending();
    } else {
      hide(el.endingHead);
    }

    nextLine();
  }

  /* ---------------- 打字机 ---------------- */

  function clearTyping() {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }
  // 兼容 stop() 内部调用名
  function stopTyping() { clearTyping(); }

  function nextLine() {
    var lines = (state.scene && state.scene.lines) || [];
    state.lineIndex += 1;
    if (state.lineIndex >= lines.length) {
      afterLines();
      return;
    }
    showLine(lines[state.lineIndex], state.lineIndex >= lines.length - 1);
  }

  function showLine(line, isLast) {
    state.isLast = !!isLast;
    var who = line.who || '';

    // 说话人标签：旁白不显示
    if (!who || who === '旁白') {
      el.speaker.textContent = '';
      hide(el.speaker);
    } else {
      el.speaker.textContent = who;
      show(el.speaker);
    }

    // 文本样式：旁白（斜体/不同色）、内心（斜体 + 括号）、大喊（加粗放大 + 抖动）
    el.text.className = 'dialogue-text';
    if (!who || who === '旁白') el.text.classList.add('narration');
    if (line.mood === 'inner') el.text.classList.add('inner');
    if (line.mood === 'shout') el.text.classList.add('shout');

    var text = line.text || '';
    if (line.mood === 'inner' && text.charAt(0) !== '（') text = '（' + text + '）';

    state.fullText = text;
    state.typing = true;
    state.lineDone = false;
    el.text.textContent = '';
    hide(el.nextHint);

    var delay = window.Settings.textDelay();
    // instant：连点保护命中，本句直接完整显示（不重新打字）；「瞬间」档同理
    if (state.rapidNext || !delay || delay <= 0 || text.length <= 1) {
      state.rapidNext = false;
      finishTyping();
      return;
    }
    state.rapidNext = false;

    var pos = 0;
    state.timer = setInterval(function () {
      pos += 1;
      el.text.textContent = text.slice(0, pos);
      if (pos % 3 === 0) window.Audio.tick();   // 每 3 个字符一个 tick
      if (pos >= text.length) finishTyping();
    }, delay);
  }

  /* 立即显示当前行全文；若这是最后一行则直接进入下一阶段 */
  function finishTyping() {
    clearTyping();
    state.typing = false;
    state.lineDone = true;
    el.text.textContent = state.fullText;
    if (state.isLast) {
      afterLines();
    } else {
      show(el.nextHint);
    }
  }

  /* 台词全部播完后的分流 */
  function afterLines() {
    var scene = state.scene;
    if (!scene) return;
    hide(el.nextHint);

    if (scene.type === 'fail') {
      state.phase = 'waiting-retry';
      show(el.failActions);
      // 主按钮「回到标题」默认焦点（键盘 Enter 可直接回标题；不抢鼠标点击）
      if (el.failTitleBtn && typeof el.failTitleBtn.focus === 'function') {
        try { el.failTitleBtn.focus({ preventScroll: true }); } catch (e) { el.failTitleBtn.focus(); }
      }
      return;
    }
    if (scene.type === 'ending') {
      state.phase = 'ending';
      show(el.endingActions);
      return;
    }

    var choices = window.State.availableChoices();
    if (choices.length > 0) {
      state.phase = 'waiting-choice';
      showChoices(choices);
      return;
    }

    // 过滤后一个选项都不剩 → 走该节点的 next 条件跳转（如枢纽节点触发上课铃 F04）
    state.phase = 'idle';
    var next = window.State.advanceNext();
    if (next) {
      playNode(next, window.State.nodeId);
    }
  }

  /* ---------------- 选项 ---------------- */

  function clearChoices() {
    while (el.choices.firstChild) el.choices.removeChild(el.choices.firstChild);
  }

  function showChoices(choices) {
    clearChoices();
    // 对话框常驻：不再压缩为一行高度，选项显示在对话框上方（DOM 顺序已在前面）
    hide(el.nextHint);

    choices.forEach(function (choice, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn slide-in';
      btn.textContent = choice.text;
      btn.style.animationDelay = (i * 60) + 'ms';   // 逐条滑入，每条延迟 60ms
      btn.setAttribute('data-index', String(i));
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        selectChoice(choice);
      });
      el.choices.appendChild(btn);
    });
  }

  function selectChoice(choice) {
    if (state.phase !== 'waiting-choice') return;   // 防止连点
    window.Audio.click();
    state.phase = 'idle';
    var scene = window.State.choose(choice);
    playNode(scene, window.State.nodeId);
  }

  /* 键盘数字键选择第 i 个可见选项 */
  function selectChoiceByIndex(i) {
    if (state.phase !== 'waiting-choice') return;
    var btns = el.choices.querySelectorAll('.choice-btn');
    if (btns[i]) btns[i].click();
  }

  /* ---------------- 点击推进 ---------------- */

  /* 点击对话区/画面：
     - 打字中 → 立即显示全文（不跳过下一句）
     - 已显示完且不是最后一句 → 进入下一句
     - 出现选项 / 等待重试 / 结局结算 / 自动跳转中 → 不响应
     连点保护（作者反馈「自动点击太快，长句显示不完」）：
       - 距上次点击 < 120ms 且上次动作是「补全」→ 判定为双击 / 事件抖动，本次忽略
         （上次动作是「推进」时不丢弃点击，否则玩家连点读不到后面的句子）
       - 推进时距上次点击 < 300ms → 判定为连点，下一句直接完整显示、不重新打字 */
  function advance() {
    if (state.phase !== 'lines') return;

    var now = Date.now();
    var gap = click.time ? (now - click.time) : Infinity;

    // 最小点击间隔兜底：上次是「补全」且这次点得太快 → 双击抖动，忽略
    if (gap < CLICK_MIN_GAP && click.action === 'complete') {
      click.time = now;      // 刷新时间窗，玩家仍在连点
      click.action = 'ignored';
      return;
    }

    // 连点判定：距上次点击很近 → 玩家在连点
    var rapid = gap < CLICK_RAPID_GAP;

    if (state.typing) {
      // 打字中点击 → 只补全当前句，不推进
      click.time = now;
      click.action = 'complete';
      finishTyping();
      return;
    }

    if (!state.lineDone || state.isLast) return;

    // 当前句已完整 → 进入下一句；连点时下一句直接完整显示
    click.time = now;
    click.action = 'advance';
    state.rapidNext = rapid;
    nextLine();
  }

  /* 离开游戏画面（返回标题等）时调用：停止打字、清空选项 */
  function stop() {
    clearTyping();
    state.typing = false;
    state.phase = 'idle';
    state.rapidNext = false;
    resetClickState();
    clearChoices();
    if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = null; }
    if (el.game) el.game.classList.remove('shake');
  }

  /* ---------------- 成就提示 ---------------- */

  function toast(text) {
    if (!el.toastLayer || !text) return;
    var t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    el.toastLayer.appendChild(t);
    setTimeout(function () {
      t.classList.add('out');
      setTimeout(function () {
        if (t.parentNode) t.parentNode.removeChild(t);
      }, 300);
    }, 2400);
  }

  return {
    init: init,
    playNode: playNode,
    advance: advance,
    selectChoiceByIndex: selectChoiceByIndex,
    stop: stop,
    toast: toast,
    setTitleBackground: setTitleBackground
  };
})();
