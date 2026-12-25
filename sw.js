/* Caches the shell so the app opens instantly and works with no signal.
   Data is never cached here: app.js keeps the last reading in localStorage. */
const SHELL = 'watch-shell-v1';
const FILES = ['./', './index.html', './app.css', './app.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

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
  if (url.hostname.endsWith('githubusercontent.com')) return;   // always live
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
