/* =====================================================================
 * 剧本状态机 —— 节点推进 / 选项过滤 / 条件跳转 / 变量标记 / 成就判定
 * ---------------------------------------------------------------------
 * 规则（docs/UI规格.md §十一）：
 *   1. 节点类型 normal / fail / ending
 *   2. 选项过滤：require 的 flags 全为真、notFlags 全为假、items 全拥有，组间 AND
 *   3. 选项跳转：应用 set → 应用 give → 进入 to 节点
 *   4. 无可用选项时按 next 数组顺序取第一个满足 require 的跳转（next 可带 set）
 *   5. 进入 fail 节点时记录来源节点；retry() 回到来源节点（来源节点的 set 不重放）
 *   6. 进入 ending 节点 → 写入图鉴 → 成就检查
 *   7. 每次失败 / 结局 / 标记变更就扫一遍 achievements，新解锁的记入 localStorage 并弹提示
 *   8. 每次进入新节点立刻自动存档（Save.write）
 *   9. 变体：同名结局有多条到达路径时（scenes[id].variants），
 *      按「进入该节点时的来源节点 id」匹配 variants[].from → 整组替换
 *      变体里出现的字段（bg / cast / lines ...），渲染层统一走 resolvedScene()
 * ===================================================================== */
(function () {
  'use strict';

  var S = null;           // { nodeId, prevNode, vars, flags, items, failCount }
  var failSource = null;  // 触发当前失败节点的来源节点

  function story() { return window.STORY; }

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  /* 把 map 的值浅拷贝到目标对象 */
  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (src && typeof src === 'object') {
        Object.keys(src).forEach(function (k) { target[k] = src[k]; });
      }
    }
    return target;
  }

  /* ---------------- 初始化 / 读档 ---------------- */

  /* 开始新游戏：清空进度，从 meta.start 开始（不清图鉴） */
  function newGame() {
    var st = story();
    S = {
      nodeId: null,
      prevNode: null,
      vars: assign({}, st.vars || {}),
      flags: {},
      items: [],
      failCount: 0
    };
    failSource = null;
    return enterNode(st.meta.start);
  }

  /* 从存档恢复（存档已由 Save.load 校验过） */
  function loadFromSave(save) {
    var st = story();
    // 进入当前节点前的来源节点（变体解析用；旧存档没有该字段时用 failSource 兜底）
    var prevNode = null;
    if (typeof save.prevNode === 'string' && st.scenes[save.prevNode]) {
      prevNode = save.prevNode;
    } else if (typeof save.failSource === 'string' && st.scenes[save.failSource]) {
      prevNode = save.failSource;
    }
    S = {
      nodeId: save.nodeId,
      prevNode: prevNode,
      vars: assign({}, st.vars || {}, save.vars || {}),
      flags: assign({}, save.flags || {}),
      items: (save.items || []).slice(),
      failCount: save.failCount || 0
    };
    // 来源节点必须是合法且非 fail 的节点，否则丢弃
    var fs = save.failSource;
    if (fs && st.scenes[fs] && st.scenes[fs].type !== 'fail') {
      failSource = fs;
    } else {
      failSource = null;
    }
    return S.nodeId;
  }

  /* 生成存档快照（Save.write 会补 version / updatedAt） */
  function snapshot() {
    return {
      nodeId: S.nodeId,
      prevNode: S.prevNode,
      vars: assign({}, S.vars),
      flags: assign({}, S.flags),
      items: S.items.slice(),
      failCount: S.failCount,
      unlockedFails: window.Gallery.failIds().filter(function (id) {
        return window.Gallery.isUnlocked(id);
      }),
      failSource: failSource
    };
  }

  /* ---------------- 条件与状态修改 ---------------- */

  /* require 判断：flags 全真、notFlags 全假、items 全拥有 */
  function checkRequire(req) {
    if (!req) return true;
    if (!S) return false;
    var i;
    if (Array.isArray(req.flags)) {
      for (i = 0; i < req.flags.length; i++) {
        if (!S.flags[req.flags[i]]) return false;
      }
    }
    if (Array.isArray(req.notFlags)) {
      for (i = 0; i < req.notFlags.length; i++) {
        if (S.flags[req.notFlags[i]]) return false;
      }
    }
    if (Array.isArray(req.items)) {
      for (i = 0; i < req.items.length; i++) {
        if (S.items.indexOf(req.items[i]) < 0) return false;
      }
    }
    return true;
  }

  /* 应用 set：boolean 值进 flags，其余（数字等）进 vars；
     若键名已在 STORY.vars 里登记，则按变量处理 */
  function applySet(set) {
    if (!set || typeof set !== 'object') return;
    var baseVars = story().vars || {};
    Object.keys(set).forEach(function (k) {
      var v = set[k];
      if (has(baseVars, k) && typeof v !== 'boolean') {
        S.vars[k] = v;
      } else if (has(S.flags, k)) {
        S.flags[k] = v;
      } else if (typeof v === 'boolean') {
        S.flags[k] = v;
      } else {
        S.vars[k] = v;
      }
    });
  }

  /* 应用 give：获得道具（去重） */
  function applyGive(give) {
    if (!Array.isArray(give)) return;
    give.forEach(function (item) {
      if (S.items.indexOf(item) < 0) S.items.push(item);
    });
  }

  /* ---------------- 成就 ---------------- */

  function achMet(t) {
    if (!t || typeof t !== 'object') return false;
    switch (t.type) {
      case 'fail':
        return S.failCount >= (t.count || 0);
      case 'failId':
        return window.Gallery.isUnlocked(t.failId);
      case 'ending':
        return window.Gallery.isUnlocked(t.endingId);
      case 'flag':
        return !!S.flags[t.flag];
      case 'allFailures':
        return window.Gallery.failIds().every(function (id) {
          return window.Gallery.isUnlocked(id);
        });
      case 'allEndings':
        return window.Gallery.allIds().every(function (id) {
          return window.Gallery.isUnlocked(id);
        });
      default:
        return false;
    }
  }

  /* 扫一遍成就表；新解锁的写入 localStorage 并逐个回调 onAchievement */
  function checkAchievements() {
    var list = story().achievements || [];
    var newly = [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a || !a.id) continue;
      if (window.Gallery.isAchievementUnlocked(a.id)) continue;
      if (achMet(a.trigger)) {
        if (window.Gallery.unlockAchievement(a.id)) {
          newly.push(a);
          if (typeof api.onAchievement === 'function') {
            try { api.onAchievement(a); } catch (e) { /* ignore */ }
          }
        }
      }
    }
    return newly;
  }

  /* ---------------- 节点推进 ---------------- */

  function current() {
    if (!S || !S.nodeId) return null;
    return story().scenes[S.nodeId] || null;
  }

  /*
   * 进入节点：处理失败/结局的图鉴与成就 → 自动存档 → 返回场景对象
   * （调用后从 State.nodeId 取当前节点 id）
   */
  function enterNode(id) {
    var st = story();
    if (!st.scenes[id]) id = st.meta.start;   // 兜底：不认识的节点回起点
    var prevId = S.nodeId;
    var scene = st.scenes[id];
    var type = scene.type || 'normal';

    S.prevNode = prevId || null;   // 进入该节点时的来源节点（变体解析用）
    S.nodeId = id;

    if (type === 'fail') {
      // 记录来源节点（来自正常节点的才记）
      if (prevId && prevId !== id && st.scenes[prevId] && st.scenes[prevId].type !== 'fail') {
        failSource = prevId;
      }
      S.failCount += 1;
      S.vars.fails = (S.vars.fails || 0) + 1;
      window.Gallery.unlock(id);
      checkAchievements();
    } else if (type === 'ending') {
      window.Gallery.unlock(id);
      checkAchievements();
    }

    // 进入节点立刻自动存档
    if (window.Save && typeof window.Save.write === 'function') {
      window.Save.write(snapshot());
    }
    return scene;
  }

  /* 过滤当前节点的可选选项 */
  function availableChoices() {
    var scene = current();
    if (!scene || !Array.isArray(scene.choices)) return [];
    return scene.choices.filter(function (c) {
      return checkRequire(c.require);
    });
  }

  /* 选择某个选项：应用 set / give，成就检查，进入 to 节点 */
  function choose(choice) {
    if (!choice || !choice.to) return null;
    applySet(choice.set);
    applyGive(choice.give);
    checkAchievements();        // 标记变更 → 扫成就
    return enterNode(choice.to);
  }

  /* 没有可用选项时：按 next 顺序取第一个满足 require 的跳转；返回场景或 null */
  function advanceNext() {
    var scene = current();
    if (!scene || !Array.isArray(scene.next)) return null;
    for (var i = 0; i < scene.next.length; i++) {
      var step = scene.next[i];
      if (!step || !step.to) continue;
      if (checkRequire(step.require)) {
        applySet(step.set);
        checkAchievements();   // 标记变更 → 扫成就
        return enterNode(step.to);
      }
    }
    return null;
  }

  /* 失败后「再来一次」：回到来源节点（来源节点自身的 set 不重放） */
  function retry() {
    var st = story();
    var target = failSource;
    if (!target || !st.scenes[target] || st.scenes[target].type === 'fail') {
      target = st.meta.start;
    }
    return enterNode(target);
  }

  function getFailSource() {
    return failSource;
  }

  /*
   * 解析「生效场景」——同名结局的多条到达路径（variants）。
   * 数据格式（见 src/data/story.js 顶部说明）：
   *   "F02": {
   *     type: "fail", title: "面子比天大",
   *     lines: [ ...默认台词... ],
   *     variants: [
   *       { from: "T01B", bg: "bg_toilet", cast: [...], lines: [ ... ] }
   *     ]
   *   }
   * 进入节点时记录的来源节点（prevNode；失败节点同时记入 failSource）与
   * variants[].from 匹配时，整组替换台词 / 背景 / 立绘；没匹配上就用节点自身的默认内容。
   */
  function resolvedScene(scene) {
    if (!scene) return scene;
    var list = Array.isArray(scene.variants) ? scene.variants : null;
    if (!list || !list.length) return scene;
    // 进入该节点时的来源节点：优先 prevNode（通用），没有时用 failSource 兜底
    var from = (S && S.prevNode) || failSource;
    if (!from) return scene;
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (v && v.from === from) {
        var merged = {};
        Object.keys(scene).forEach(function (k) { merged[k] = scene[k]; });
        Object.keys(v).forEach(function (k) {
          if (k !== 'from') merged[k] = v[k];
        });
        return merged;
      }
    }
    return scene;
  }

  /* 对外暴露的 API（nodeId 用 getter 读取） */
  var api = {
    onAchievement: null,
    newGame: newGame,
    loadFromSave: loadFromSave,
    snapshot: snapshot,
    current: current,
    enterNode: enterNode,
    availableChoices: availableChoices,
    checkRequire: checkRequire,
    choose: choose,
    advanceNext: advanceNext,
    retry: retry,
    checkAchievements: checkAchievements,
    getFailSource: getFailSource,
    resolvedScene: resolvedScene
  };

  Object.defineProperty(api, 'nodeId', {
    get: function () { return S ? S.nodeId : null; }
  });

  window.State = api;
})();
