/* =====================================================================
 * 入口 —— 启动、屏幕路由（标题/游戏/图鉴/设置/退出）、键盘与触摸事件绑定
 * ===================================================================== */
(function () {
  'use strict';

  /* ---------------- 流程路由 ---------------- */

  function beginNewGame() {
    if (window.Render) window.Render.stop();
    var scene = window.State.newGame();          // 清空进度，从 STORY.meta.start 开始（图鉴保留）
    window.Screens.show('game');
    window.Render.playNode(scene, window.State.nodeId);
  }

  function continueGame(save) {
    if (window.Render) window.Render.stop();
    window.State.loadFromSave(save);
    window.Screens.show('game');
    window.Render.playNode(window.State.current(), window.State.nodeId);
  }

  function goTitle() {
    if (window.Render) window.Render.stop();
    window.Screens.show('title');               // show('title') 内部会刷新「回到存档」状态
  }

  /* ---------------- 退出游戏：真正结束进程 ---------------- */

  /* 在 Tauri / Electron 里调用宿主的关闭接口，真正结束进程；成功返回 true */
  function closeHostWindow() {
    var t = window.__TAURI__;
    try {
      if (t && t.window && typeof t.window.getCurrent === 'function') {
        var w = t.window.getCurrent();
        if (w && typeof w.close === 'function') { w.close(); return true; }
      }
    } catch (e) { /* 换下一种方式再试 */ }
    try {
      if (t && t.app && typeof t.app.getCurrent === 'function') {
        var a = t.app.getCurrent();
        if (a && typeof a.exit === 'function') { a.exit(0); return true; }
      }
    } catch (e) { /* ignore */ }
    try {
      var e = window.__electronAPI;
      if (e && typeof e.closeWindow === 'function') { e.closeWindow(); return true; }
      if (e && typeof e.close === 'function') { e.close(); return true; }
    } catch (e) { /* ignore */ }
    return false;
  }

  /* 退出流程：
     1) 停掉所有音频与计时器（BGM / 音效 / 打字机）
     2) Tauri / Electron → 调宿主接口真正结束进程
     3) 普通浏览器 → 尝试 window.close()
     4) 关不掉 → 降级：清空 DOM + 跳 about:blank（视觉上就是「游戏已退出了」）
     5) 连降级都不行 → 退回到「游戏已退出」页作为最后的表现 */
  function exitGame() {
    // 1) 停音频与计时器
    try { if (window.Render && window.Render.stop) window.Render.stop(); } catch (e) { /* ignore */ }
    try { if (window.Bgm && window.Bgm.stop) window.Bgm.stop(); } catch (e) { /* ignore */ }
    try { if (window.Audio && window.Audio.stopAll) window.Audio.stopAll(); } catch (e) { /* ignore */ }

    // 2) 打包环境：真正结束进程
    if (closeHostWindow()) return;

    // 3) 普通浏览器：尝试直接关窗口（Chrome 对非脚本打开的窗口会忽略，必须降级）
    try { window.close(); } catch (e) { /* ignore */ }

    // 4) 降级
    setTimeout(function () {
      if (window.closed) return;                 // 已经关掉了，什么都不用做
      var replaced = false;
      try {
        window.location.replace('about:blank');
        replaced = true;
      } catch (e) { /* ignore */ }
      if (replaced) {
        try { document.body.innerHTML = ''; } catch (e) { /* ignore */ }  // 释放资源
      } else {
        // 5) 极端情况（内嵌 webview 禁止跳转）：退回「游戏已退出」页
        try { if (window.Screens) window.Screens.show('exit'); } catch (e) { /* ignore */ }
      }
    }, 300);
  }

  window.App = {
    beginNewGame: beginNewGame,
    continueGame: continueGame,
    goTitle: goTitle,
    exitGame: exitGame
  };

  /* ---------------- 事件绑定 ---------------- */

  function bindEvents() {
    // 浏览器要求用户手势后才能出声：标题页第一次点击/按键时 resume 音频上下文（音效 + BGM 同步解锁）
    var audioUnlocked = false;
    function unlockAudio() {
      if (audioUnlocked) return;
      audioUnlocked = true;
      if (window.Audio && window.Audio.unlock) window.Audio.unlock();
      if (window.Bgm && window.Bgm.unlock) window.Bgm.unlock();
    }
    document.addEventListener('pointerdown', unlockAudio, true);
    document.addEventListener('keydown', unlockAudio, true);

    // 游戏画面：点击任意处（按钮除外）→ 推进对话 / 立即显示全文
    document.getElementById('screen-game').addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      window.Render.advance();
    });

    // 已退出页：点击任意处返回标题
    document.getElementById('screen-exit').addEventListener('click', function () {
      goTitle();
    });

    // 键盘
    document.addEventListener('keydown', function (e) {
      if (e.repeat) return;

      // 弹窗打开时：Enter/空格 = 确定，Esc = 取消
      if (window.Screens.isModalOpen()) {
        if (e.key === 'Escape') {
          e.preventDefault();
          window.Screens.cancelModal();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          window.Screens.okModal();
        }
        return;
      }

      var active = document.querySelector('.screen.active');
      var name = active ? active.id : '';

      if (name === 'screen-game') {
        // 焦点在游戏画面内的按钮上（如失败演出的「回到标题」）时，Enter/空格交给按钮默认点击
        var focusEl = document.activeElement;
        var onGameBtn = !!(focusEl && focusEl.tagName === 'BUTTON' && active.contains(focusEl));
        if (!onGameBtn && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          window.Render.advance();
        } else if (/^[1-9]$/.test(e.key)) {
          // 数字键 1~9 选择对应选项
          window.Render.selectChoiceByIndex(parseInt(e.key, 10) - 1);
        }
      } else if (name === 'screen-exit') {
        goTitle();
      } else if (name === 'screen-title') {
        if (e.key === 'Enter') {
          var newBtn = document.getElementById('btn-new');
          if (newBtn && !newBtn.disabled) {
            e.preventDefault();
            newBtn.click();
          }
        }
      }
    });
  }

  /* ---------------- 启动 ---------------- */

  function init() {
    window.Render.init();
    window.Screens.init();

    // 成就解锁不再弹 toast（结局图鉴 = 成就，统一在图鉴页查看）；
    // State 仍照常把解锁记录写入 localStorage，只是不挂 onAchievement 回调
    window.State.onAchievement = null;

    window.Screens.show('title');
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
