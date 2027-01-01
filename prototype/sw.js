// Keeps the app's own files, so it opens without internet. It never sees the journal.
'use strict';
importScripts('./precache.js');
const prefix = 'ebenezer:' + self.registration.scope + ':', cacheName = prefix + version;
const entry = new URL('index.html', self.registration.scope).href;
// Some hosts answer index.html with a redirect. Browsers refuse to open a page from a redirected copy, so it is made plain.
const plain = saved => saved?.redirected ? new Response(saved.body, {status: saved.status, statusText: saved.statusText, headers: saved.headers}) : saved;
const bundled = new Set(files.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  // A failed download leaves the previous complete version in charge.
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...bundled].map(url => new Request(url, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  url.search = url.hash = '';
  const key = url.href === self.registration.scope ? entry : url.href;
  if (event.request.method !== 'GET' || !bundled.has(key)) return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(key)).then(saved => plain(saved) || fetch(event.request)));
});
