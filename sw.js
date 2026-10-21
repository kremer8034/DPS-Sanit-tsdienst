// Offline-Betrieb: App-Dateien werden beim ersten Aufruf zwischengespeichert.
// Bei jeder Änderung an den Dateien VERSION erhöhen.
const VERSION = 'dps-v1';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/engine.js',
  'js/evaluate.js',
  'js/exercise.js',
  'js/sound.js',
  'js/store.js',
  'js/data/cases.js',
  'js/data/measures.js',
  'js/data/scenarios.js',
  'js/ui/h.js',
  'js/ui/state.js',
  'js/ui/views-debrief.js',
  'js/ui/views-info.js',
  'js/ui/views-run.js',
  'js/ui/views-setup.js',
  'js/ui/views-trainer.js',
  'js/vendor/qrcode.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Erst Netz (damit Updates ankommen), bei fehlendem Netz der Zwischenspeicher.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))),
  );
});
