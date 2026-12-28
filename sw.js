// Snag & Brag offline support.
// The game page is served from the phone's copy, so it opens at once, online or not. The page checks for a newer version
// itself while its loading screen is up, saves it here and restarts (see the script at the top of index.html).
const CACHE = 'backroads-v103';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The stats dashboard is not part of the game: always load it straight from the network.
  if (url.pathname.endsWith('/stats.html')) return;
  // version.txt tells an open game a new version is out: never answer it from the saved copy.
  if (url.pathname.endsWith('/version.txt')) return;

  // The page asking for a new version of itself: always from the network.
  if (url.searchParams.has('fresh')) return;

  // The game page: the saved copy first, the network only if there isn't one yet.
  if (req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname)) {
    e.respondWith(
      caches.open(CACHE).then(c => c.match('./index.html')).then(hit => hit || fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
        return res;
      }))
    );
    return;
  }

  // Our own files: use the saved copy, refresh it in the background.
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(CACHE).then(c =>
        c.match(req, { ignoreSearch: true }).then(hit => {
          const net = fetch(req).then(res => {
            if (res.ok) c.put(req, res.clone());
            return res;
          }).catch(() => hit);
          return hit || net;
        })
      )
    );
  }
});
