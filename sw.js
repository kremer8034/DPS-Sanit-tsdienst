// Offline-Betrieb: App-Dateien werden beim ersten Aufruf zwischengespeichert.
// Bei jeder Änderung an den Dateien VERSION erhöhen.
const VERSION = 'dps-v12';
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
  'icons/video-startbild.jpg',
  'js/app.js',
  'js/engine.js',
  'js/evaluate.js',
  'js/exercise.js',
  'js/live.js',
  'js/plan.js',
  'js/sound.js',
  'js/store.js',
  'js/data/cases-leitfaden.js',
  'js/data/cases.js',
  'js/data/measures.js',
  'js/data/scenarios.js',
  'js/ui/h.js',
  'js/ui/state.js',
  'js/ui/teams.js',
  'js/ui/timeline.js',
  'js/ui/views-beamer.js',
  'js/ui/views-debrief.js',
  'js/ui/views-info.js',
  'js/ui/views-lead.js',
  'js/ui/views-run.js',
  'js/ui/views-setup.js',
  'js/ui/views-wizard.js',
  'js/vendor/jsqr.js',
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

// Erst Netz (damit Updates ankommen), sonst der Zwischenspeicher. Der Übungsserver
// (api/) wird nie zwischengespeichert, Video und Druckdatei lädt der Browser direkt.
// Eine 403-Seite beim Aufruf der App ist die Bot-Prüfung des Webhosters: Sie muss
// durchkommen, sonst bliebe der Server gesperrt.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /\/(api|einfuehrung|druck)\//.test(url.pathname)) return;
  const cached = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.status === 403 && e.request.mode === 'navigate') return res;
        if (!res.ok) return cached().then((r) => r || res);
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => cached().then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
