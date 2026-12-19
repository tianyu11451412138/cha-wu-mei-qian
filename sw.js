/* 自动生成的 Service Worker —— 离线可玩
   预缓存核心壳子（HTML/CSS/JS/图标），图片等大资源按需缓存。 */
const CACHE = 'v20261219-143343';
const CORE = [
  "./assets/README.md",
  "./index.html",
  "./manifest.webmanifest",
  "./src/README.md",
  "./src/core/audio.js",
  "./src/core/bgm.js",
  "./src/core/gallery.js",
  "./src/core/save.js",
  "./src/core/settings.js",
  "./src/core/state.js",
  "./src/data/assets.js",
  "./src/data/story.js",
  "./src/main.js",
  "./src/pwa-register.js",
  "./src/style.css",
  "./src/ui/render.js",
  "./src/ui/screens.js"
];
const RUNTIME = ['png', 'jpg', 'jpeg', 'webp', 'svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  // 命中预缓存 → 直接返回
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) {
        // 顺便后台更新，保证发版后能拿到新资源
        fetch(e.request).then((res) => {
          if (res && res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone())).catch(() => {});
        }).catch(() => {});
        return hit;
      }
      // 没命中：走网络，成功后按需缓存（大资源就在这一步被缓存下来）
      return fetch(e.request).then((res) => {
        if (res && res.ok && RUNTIME.indexOf(url.pathname.split('.').pop().toLowerCase()) >= 0) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
