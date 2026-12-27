/* ==========================================================================
   맘케어컨설팅 — Service Worker
   - 정적 자산: cache-first (+ 런타임 캐시)
   - HTML(navigation) / data/*.json: network-first → 오프라인 시 캐시 fallback
     (activities.json · reviews.json · faq.json에 새 항목을 추가하면 즉시 반영되도록)
   ========================================================================== */
const VERSION = 'momcare-v1.2.0';
const CACHE = 'momcare-static-' + VERSION;
const FONT_CACHE = 'momcare-fonts-v1';

const CORE = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './data/activities.json',
  './data/reviews.json',
  './data/faq.json',
  './manifest.webmanifest',
  './assets/logo-icon.png',
  './assets/logo-wordmark.png',
  './assets/logo-wordmark-large.png',
  './assets/logo-wordmark-light.png',
  './assets/logo-full.png',
  './assets/hero-illustration.jpg',
  './assets/brochure.jpg',
  './assets/og-image.jpg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png',
  './assets/favicon.png',
  './assets/favicon-32.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(CORE).catch(function (err) {
        // one missing optional file should not break install
        console.warn('[SW] precache warning:', err);
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== CACHE && key !== FONT_CACHE;
      }).map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  // Cross-origin font CDN (jsdelivr) → runtime cache-first
  if (!sameOrigin) {
    if (url.hostname === 'cdn.jsdelivr.net') {
      event.respondWith(
        caches.open(FONT_CACHE).then(function (cache) {
          return cache.match(req).then(function (hit) {
            if (hit) return hit;
            return fetch(req).then(function (res) {
              if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
              return res;
            });
          });
        }).catch(function () { return fetch(req); })
      );
    }
    return;
  }

  // HTML navigation → network-first, offline fallback to cached page
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        const copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put('./index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (hit) {
          return hit || caches.match('./') || Response.error();
        });
      })
    );
    return;
  }

  // Data JSON → network-first so updated activities/FAQ appear right away
  if (url.pathname.endsWith('.json')) {
    event.respondWith(
      fetch(req).then(function (res) {
        const copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || Response.error();
        });
      })
    );
    return;
  }

  // Static assets → cache-first, fill cache on miss
  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
