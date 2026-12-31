/* ==========================================================================
   맘케어컨설팅 — Service Worker (momcare-v1.2.6)
   - HTML / CSS / JS / data JSON: network-first (no-cache 재검증)
     → 온라인이면 항상 최신 파일을 받고, 오프라인일 때만 캐시로 fallback
     (모바일 Chrome이 옛 CSS/JS를 붙잡지 않도록)
   - 이미지·폰트 등 정적 자산: cache-first (+ 런타임 캐시)
   - install: 새 캐시 준비 후 self.skipWaiting()
   - activate: 이전 이름의 캐시 전부 삭제 + self.clients.claim()
   ========================================================================== */
const VERSION = 'momcare-v1.2.6';
const CACHE = 'momcare-static-' + VERSION;
const FONT_CACHE = 'momcare-fonts-v1';
const Q = '?v=1.2.6';

const CORE = [
  './',
  './index.html',
  './css/style.css' + Q,
  './js/app.js' + Q,
  './data/activities.json',
  './data/reviews.json',
  './data/faq.json',
  './manifest.webmanifest',
  './assets/logo-lockup.webp' + Q,
  './assets/logo-lockup.png' + Q,
  './assets/logo-lockup-full.jpg' + Q,
  './assets/logo-lockup-light.webp' + Q,
  './assets/logo-lockup-light.png' + Q,
  './assets/hero-illustration.jpg' + Q,
  './assets/brochure.jpg' + Q,
  './assets/og-image.jpg' + Q,
  './assets/icon-192.png' + Q,
  './assets/icon-512.png' + Q,
  './assets/icon-maskable-512.png' + Q,
  './assets/apple-touch-icon.png' + Q,
  './assets/favicon.png' + Q,
  './assets/favicon-32.png' + Q
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // no-cache 로 받아 HTTP 캐시의 옛 사본이 새 캐시에 들어가지 않게 한다
      return Promise.all(CORE.map(function (url) {
        return fetch(new Request(url, { cache: 'no-cache' })).then(function (res) {
          if (res && res.ok) return cache.put(url, res);
        }).catch(function () { /* one missing optional file should not break install */ });
      }));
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

  // HTML navigation → network-first (no-cache), offline fallback to cached page
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-cache' }).then(function (res) {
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

  const path = url.pathname;

  // CSS / JS / data JSON → network-first so updates land immediately
  if (/\.(css|js|json|webmanifest)$/.test(path)) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' }).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || Response.error();
        });
      })
    );
    return;
  }

  // Static assets (images, icons) → cache-first, fill cache on miss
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
