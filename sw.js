/* Caches the shell so the app opens instantly and works with no signal.
   Data is never cached here: app.js keeps the last reading in localStorage. */
const SHELL = 'watch-shell-v7';

/* Fonts and icons are byte-identical forever, so they are cache-first.
   The three files that change — the page, the script, the styles — are
   stale-while-revalidate instead: the app still paints from cache instantly,
   but every launch quietly refreshes them, so a new version lands by itself.
   Plain cache-first kept an installed app on an old build until it happened
   to re-check sw.js, which is how v4 failed to reach the phone. */
const FRESH = ['/', '/index.html', '/app.css', '/app.js'];

const FILES = ['./', './index.html', './app.css', './app.js', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  'fonts/plex-ar-400-arabic.woff2',
  'fonts/plex-ar-400-latin.woff2',
  'fonts/plex-ar-600-arabic.woff2',
  'fonts/plex-ar-600-latin.woff2',
  'fonts/plex-ar-700-arabic.woff2',
  'fonts/plex-ar-700-latin.woff2'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;              // the gist is always live
  if (url.hostname.endsWith('githubusercontent.com')) return;

  const path = url.pathname.replace(/\/upwork-watch/, '') || '/';
  const fresh = FRESH.includes(path) || e.request.mode === 'navigate';

  e.respondWith(
    caches.open(SHELL).then(async cache => {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit && !fresh) return hit;

      const net = fetch(e.request).then(res => {
        if (res && res.ok) cache.put(e.request, res.clone());
        return res;
      }).catch(() => null);

      // Painted from cache, updated behind it — unless there is no cache yet.
      if (hit) { e.waitUntil(net); return hit; }
      const res = await net;
      return res || new Response('offline', { status: 503 });
    })
  );
});
