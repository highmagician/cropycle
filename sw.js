const CACHE_NAME = 'cropycle-pwa-v16';
const CORE_ASSETS = [
  './',
  './index.html',
  './firebase-config.js',
  './manifest.webmanifest',
  './assets/diorama-farm-spring.jpg',
  './assets/diorama-bg.jpg',
  './assets/diorama-farm-autumn.jpg',
  './assets/diorama-farm-winter.jpg',
  './assets/diorama-village-spring.jpg',
  './assets/diorama-village-bg.jpg',
  './assets/diorama-village-autumn.jpg',
  './assets/diorama-village-winter.jpg',
  './assets/npc-grandpa.jpg',
  './assets/npc-somsri.jpg',
  './assets/npc-kamphon.jpg',
  './assets/npc-tom.jpg',
  './assets/npc-mint.jpg',
  './assets/banner-npc-grandpa.jpg',
  './assets/banner-npc-somsri.jpg',
  './assets/banner-npc-kamphon.jpg',
  './assets/banner-npc-tom.jpg',
  './assets/banner-npc-mint.jpg',
  './assets/chibi-player.png',
  './assets/chibi-grandpa.png',
  './assets/chibi-somsri.png',
  './assets/chibi-kamphon.png',
  './assets/chibi-tom.png',
  './assets/chibi-mint.png',
  './assets/station-plot.png',
  './assets/station-mill.png',
  './assets/station-loom.png',
  './assets/station-greenhouse.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && (response.status === 200 || response.type === 'opaque')) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
