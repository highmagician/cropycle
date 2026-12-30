const CACHE_NAME = 'cropycle-pwa-__SW_VERSION__';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/game.html',
  '/play/farm',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png',
];

const HASHED_BUNDLE_RE = /^\/(?:main|chunk|polyfills|styles)-[A-Z0-9]{8,}\.(?:js|css)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept service worker updates, admin app, or same-origin API requests
  if (
    url.pathname === '/sw.js' ||
    url.pathname === '/admin' ||
    url.pathname.startsWith('/admin/') ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // 1. Navigation requests: Network-First with offline SPA fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(event.request)
            .then(
              (cached) =>
                cached ||
                (url.pathname.startsWith('/play')
                  ? caches.match('/game.html') || caches.match('/play/farm')
                  : caches.match('/index.html')),
            ),
        ),
    );
    return;
  }

  // 2. Content-hashed Angular JS/CSS bundles: Cache-First (truly immutable)
  if (HASHED_BUNDLE_RE.test(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then(
        (cached) =>
          cached ||
          fetch(event.request).then((response) => {
            if (response && response.status === 200) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  // 3. Unhashed static files (/assets/*, /icons/*, /favicon.ico, /manifest.webmanifest, etc.):
  //    Stale-While-Revalidate (instant load from cache + background ETag refresh without manual version bumps)
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});
