const CACHE = 'echo-static-v6';
const ASSETS = ['./','./index.html','./styles.css','./src/app.js','./src/connect.js','./src/data.js','./src/storage.js','./src/ui.js','./src/universe.js','./assets/icon.svg','./assets/og-cover.svg','./manifest.webmanifest','./little-universe/','./little-universe/index.html','./little-universe/style.css','./little-universe/app.mjs','./little-universe/core.mjs','./little-universe/sw.js','./little-universe/icon.svg','./little-universe/manifest.webmanifest','./lumen/','./lumen/index.html','./lumen/style.css','./lumen/app.js','./lumen/src/core.mjs','./lumen/service-worker.js','./lumen/manifest.webmanifest','./lumen/icons/lumen.svg','./continuum/index.html','./continuum/src/app.js','./continuum/src/core.js','./continuum/src/github.js','./continuum/src/storage.js','./continuum/src/demo.js','./continuum/src/styles.css','./continuum/assets/favicon.svg'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('echo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); }
    return response;
  })));
});