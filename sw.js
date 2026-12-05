// CHANG Golf Shot Tracker Pro v7.6 — Offline-First PWA Service Worker
const CACHE_NAME = 'golf-tracker-v8.0';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './css/style.css?v=8.0',
  './data/courses.js?v=8.0',
  './js/db.js?v=8.0',
  './js/storage.js?v=8.0',
  './js/gps-weather.js?v=8.0',
  './js/practice.js?v=8.0',
  './js/tracker.js?v=8.0',
  './js/analytics.js?v=8.0',
  './js/app.js?v=8.0'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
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

  // Same-origin app files: Network-First, fallback to Cache when offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return resp;
      }).catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
  }
});
