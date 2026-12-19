/* 自动生成的 Service Worker —— 离线可玩 */
const CACHE = 'v20261219-140505';
const ASSETS = [
  "./assets/README.md",
  "./assets/bg_classroom.png",
  "./assets/bg_title_first.png",
  "./assets/bg_toilet.png",
  "./assets/char_backdesk.png",
  "./assets/char_deskmate.png",
  "./assets/char_frontdesk.png",
  "./assets/char_hero.png",
  "./assets/char_hooligan.png",
  "./assets/char_strawberry.png",
  "./assets/char_student.png",
  "./assets/char_teacher.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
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

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
