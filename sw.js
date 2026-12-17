/* Minecart 3D service worker.

   The page itself is network-first: every online load gets the newest
   index.html, and the cached copy is only an offline fallback. Music,
   stems, icons and the manifest are cache-first (they change rarely
   and are large).

   The cache name carries the build version: bump CACHE whenever
   GAME_VERSION changes in index.html, so browsers see a new worker,
   old caches are dropped on activate, and no device can be stuck
   serving a stale build. (That is exactly what happened when CACHE
   stayed at wc-1.0.0 across releases.)

   The game works fully offline after the first visit. */

const CACHE = 'minecart3d-wc-1.0.5';

const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isDocument(req) {
  if (req.mode === 'navigate') return true;
  const path = new URL(req.url).pathname;
  return path.endsWith('/') || path.endsWith('/index.html') || path.endsWith('/index-prev.html');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  if (isDocument(req)) {
    // Network-first for the page: newest build when online,
    // cached copy only when the network fails.
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          const key = new URL(req.url).pathname.endsWith('/index-prev.html') ? './index-prev.html' : './index.html';
          caches.open(CACHE).then((cache) => cache.put(key, copy));
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || caches.match('./index.html', { ignoreSearch: true })))
    );
    return;
  }

  // Cache-first for music, stems, icons and manifest;
  // fill the cache from the network on a miss.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
