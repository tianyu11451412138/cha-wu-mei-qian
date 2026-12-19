/* =====================================================================
 * 各个屏幕 —— 标题菜单 / 结局图鉴 / 设置 / 已退出 / 二次确认弹窗
 * ---------------------------------------------------------------------
 * 屏幕切换：Screens.show(name)，用 .screen.active 控制显示
 *   name: 'title' | 'game' | 'gallery' | 'settings' | 'exit'
 * ===================================================================== */
window.Screens = (function () {
  'use strict';

  var SCREEN_NAMES = ['title', 'game', 'gallery', 'settings', 'exit'];
  var modal = { open: false, ok: null, cancel: null };

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ---------------- 屏幕切换 ---------------- */

  function show(name) {
    SCREEN_NAMES.forEach(function (n) {
      var node = $('screen-' + n);
      if (node) node.classList.toggle('active', n === name);
    });
    if (name === 'title') renderTitle();
    else if (name === 'gallery') renderGallery();
    else if (name === 'settings') renderSettings();
    // BGM 场景联动：标题/游戏播放、图鉴 30%、设置/已退出 暂停（0.5 秒淡入淡出）
    if (window.Bgm && typeof window.Bgm.setScene === 'function') window.Bgm.setScene(name);
  }

  /* ---------------- 二次确认弹窗 ---------------- */

  function confirmDialog(message, onOk, onCancel) {
    modal.open = true;
    modal.ok = onOk || null;
    modal.cancel = onCancel || null;
    $('modal-text').textContent = message;
    $('modal').classList.remove('hidden');
  }

  function closeModal() {
    modal.open = false;
    $('modal').classList.add('hidden');
  }

  function okModal() {
    if (!modal.open) return;
    var fn = modal.ok;
    modal.ok = modal.cancel = null;
    closeModal();
    if (fn) fn();
  }

  function cancelModal() {
    if (!modal.open) return;
    var fn = modal.cancel;
    modal.ok = modal.cancel = null;
    closeModal();
    if (fn) fn();
  }

  function isModalOpen() { return modal.open; }

  /* ---------------- 开始菜单（标题画面） ---------------- */

  function renderTitle() {
    // 标题插画背景（bg_title_first，失败时保留 CSS 米黄渐变底）
    if (window.Render && typeof window.Render.setTitleBackground === 'function') {
      window.Render.setTitleBackground();
    }
    var save = window.Save.load();
    var btn = $('btn-continue');
    var sub = $('continue-sub');
    if (save) {
      btn.disabled = false;
      sub.textContent = '存档于 ' + window.Save.formatTime(save.updatedAt);
    } else {
      // 无存档（或存档损坏）→ 按钮置灰不可点，下方显示「暂无存档」
      btn.disabled = true;
      sub.textContent = '暂无存档';
    }
  }

  function onNewGameClick() {
    if (window.Save.has()) {
      // 已有存档 → 先二次确认
      confirmDialog('已有存档，开始新游戏会覆盖，确定吗？', function () {
        if (window.App) window.App.beginNewGame();
      });
    } else {
      if (window.App) window.App.beginNewGame();
    }
  }

  function onContinueClick() {
    var save = window.Save.load();
    if (!save) {           // 存档损坏/已被清除：刷新按钮状态当作无存档
      renderTitle();
      return;
    }
    if (window.App) window.App.continueGame(save);
  }

  /* ---------------- 结局图鉴 ---------------- */

  function renderGallery() {
    var entries = window.Gallery.entries();
    var unlocked = 0;
    entries.forEach(function (e) { if (e.unlocked) unlocked++; });

    // 成就与结局同页：顶部一行两段进度
    var achs = (window.Gallery && typeof window.Gallery.achievements === 'function')
      ? window.Gallery.achievements() : [];
    var achUnlocked = 0;
    achs.forEach(function (a) { if (a.unlocked) achUnlocked++; });

    var html = '<div class="gallery-count">' +
      '<span class="count-part">结局 ' + unlocked + ' / ' + entries.length + '</span>' +
      '<span class="count-part">成就 ' + achUnlocked + ' / ' + achs.length + '</span>' +
      '</div>';
    html += '<div class="gallery-grid">';
    entries.forEach(function (e) {
      if (e.unlocked) {
        // 已解锁：彩色卡片，显示结局名 + tier + 结算文案
        html += '<div class="card unlocked ' + (e.type === 'fail' ? 'card-fail' : 'card-ending') + '">';
        html += '<div class="card-name">' + esc(e.name) + '</div>';
        html += '<div class="card-tier">' + esc(e.tier) + '</div>';
        if (e.summary) html += '<div class="card-summary">' + esc(e.summary) + '</div>';
        html += '</div>';
      } else {
        // 未解锁：灰色卡片，只显示 ？？？ + 未解锁，不剧透
        html += '<div class="card locked">';
        html += '<div class="card-name">？？？</div>';
        html += '<div class="card-tier">未解锁</div>';
        html += '</div>';
      }
    });
    html += '</div>';

    // 下半部分：成就列表（已解锁：成就名 + 说明；未解锁：？？？ + 未解锁，不剧透）
    if (achs.length) {
      html += '<section class="ach-section" aria-label="成就">';
      html += '<h3 class="ach-title">成就</h3>';
      html += '<ul class="ach-list">';
      achs.forEach(function (a) {
        if (a.unlocked) {
          html += '<li class="ach-item unlocked">' +
            '<span class="ach-name">' + esc(a.name) + '</span>' +
            '<span class="ach-desc">' + esc(a.desc) + '</span>' +
            '</li>';
        } else {
          html += '<li class="ach-item locked">' +
            '<span class="ach-name">？？？</span>' +
            '<span class="ach-desc">未解锁</span>' +
            '</li>';
        }
      });
      html += '</ul></section>';
    }

    $('gallery-body').innerHTML = html;
  }

  /* ---------------- 设置 ---------------- */

  function setSwitch(btn, on) {
    if (!btn) return;
    btn.classList.toggle('on', !!on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    var knob = btn.querySelector('.knob');
    if (knob) knob.textContent = on ? '开' : '关';
  }

  function renderSettings() {
    var s = window.Settings.get();
    var segs = document.querySelectorAll('#speed-group .seg-btn');
    for (var i = 0; i < segs.length; i++) {
      var on = segs[i].getAttribute('data-speed') === s.textSpeed;
      segs[i].classList.toggle('active', on);
      segs[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
    setSwitch($('toggle-sound'), s.sound);
    setSwitch($('toggle-bgm'), s.bgm);
    setSwitch($('toggle-shake'), s.shake);
  }

  /* ---------------- 事件绑定 ---------------- */

  function init() {
    // 标题菜单五个按钮
    $('btn-new').addEventListener('click', onNewGameClick);
    $('btn-continue').addEventListener('click', onContinueClick);
    $('btn-gallery').addEventListener('click', function () { show('gallery'); });
    $('btn-settings').addEventListener('click', function () { show('settings'); });
    $('btn-exit').addEventListener('click', function () {
      // 二次确认 → 真正退出（App.exitGame 会停音频、关窗口或降级到空白页）
      confirmDialog('确定要退出游戏吗？', function () {
        if (window.App && window.App.exitGame) window.App.exitGame();
      });
    });

    // 图鉴 / 设置 的返回
    $('btn-gallery-back').addEventListener('click', function () {
      if (window.App) window.App.goTitle();
    });
    $('btn-settings-back').addEventListener('click', function () {
      if (window.App) window.App.goTitle();
    });

    // 设置：文字速度（单选，即时生效并写入 localStorage）
    var segs = document.querySelectorAll('#speed-group .seg-btn');
    for (var i = 0; i < segs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          window.Settings.set('textSpeed', btn.getAttribute('data-speed'));
          renderSettings();
        });
      })(segs[i]);
    }

    // 设置：音效开关
    $('toggle-sound').addEventListener('click', function () {
      window.Settings.set('sound', !window.Settings.get().sound);
      renderSettings();
    });

    // 设置：背景音乐开关（与音效独立；切换后让 BGM 立即淡入/淡出）
    $('toggle-bgm').addEventListener('click', function () {
      window.Settings.set('bgm', !window.Settings.get().bgm);
      renderSettings();
      if (window.Bgm && typeof window.Bgm.refresh === 'function') window.Bgm.refresh();
    });

    // 设置：震动开关
    $('toggle-shake').addEventListener('click', function () {
      window.Settings.set('shake', !window.Settings.get().shake);
      renderSettings();
    });

    // 设置：清除存档（二次确认 → 清除后回到开始菜单并提示）
    $('btn-clear-save').addEventListener('click', function () {
      confirmDialog('确定清除存档吗？此操作不可恢复。', function () {
        window.Settings.clearSave();
        if (window.App) window.App.goTitle();
        if (window.Render) window.Render.toast('存档已清除');
      });
    });

    // 弹窗按钮
    $('modal-ok').addEventListener('click', function (e) {
      e.stopPropagation();
      okModal();
    });
    $('modal-cancel').addEventListener('click', function (e) {
      e.stopPropagation();
      cancelModal();
    });
  }

  return {
    init: init,
    show: show,
    renderTitle: renderTitle,
    renderGallery: renderGallery,
    renderSettings: renderSettings,
    confirm: confirmDialog,
    isModalOpen: isModalOpen,
    okModal: okModal,
    cancelModal: cancelModal
  };
})();
