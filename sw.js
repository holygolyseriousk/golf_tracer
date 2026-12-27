// CHANG Golf Shot Tracker Pro v8.5 — Auto-Updating Offline-First PWA Service Worker
const CACHE_NAME = 'golf-tracker-v8.5';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css?v=8.5',
  './data/courses.js?v=8.5',
  './js/db.js?v=8.5',
  './js/storage.js?v=8.5',
  './js/gps-weather.js?v=8.5',
  './js/practice.js?v=8.5',
  './js/tracker.js?v=8.5',
  './js/analytics.js?v=8.5',
  './js/app.js?v=8.5'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        CORE_ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'no-store' }))
            .then((resp) => (resp && resp.ok ? cache.put(url, resp) : null))
            .catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Skip live API calls (Open-Meteo weather, Gemini Vision AI)
  if (url.hostname.includes('open-meteo.com') || url.hostname.includes('googleapis.com')) {
    return;
  }

  // CDN libraries (Tailwind, Chart.js): Cache-First with background refresh
  if (url.hostname.includes('cdn.tailwindcss.com') || url.hostname.includes('cdn.jsdelivr.net')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req).then((resp) => {
          if (resp && (resp.ok || resp.type === 'opaque')) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return resp;
        }).catch(() => cached);
        return cached || netFetch;
      })
    );
    return;
  }

  // Same-origin app files: Network-First (bypass HTTP cache) with offline fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        try {
          const isNav = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
          const freshReq = new Request(req, { cache: isNav ? 'no-store' : 'no-cache' });
          const resp = await fetch(freshReq);
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return resp;
        } catch (err) {
          const cached = await caches.match(req);
          return cached || caches.match('./index.html');
        }
      })()
    );
  }
});
