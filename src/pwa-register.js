/* =====================================================================
 * PWA 注册 —— 离线可玩 + 可添加到主屏幕
 * ---------------------------------------------------------------------
 * 注意：file:// 双击打开时 Service Worker 不可用（浏览器安全限制），
 * 这里用 try/catch 静默失败，不影响本地调试与 APK 里的 WebView。
 * ===================================================================== */
(function () {
  'use strict';

  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') return;

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function (e) {
      // 注册失败不影响游戏本身（只是没有离线缓存）
      if (window.console && console.warn) console.warn('[pwa] SW 注册失败:', e);
    });
  });
})();
