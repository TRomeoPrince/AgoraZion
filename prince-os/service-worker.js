// Optional offline support; no background sync or user-data interception.
const CACHE = 'prince-os-echo-shell-v1';
const SHELL_URL = new URL('./index.html', self.registration.scope).href;
const SHELL = [
  './', './index.html', './styles.css', './icon.svg', './manifest.webmanifest',
  './src/app.js', './src/core.js', './src/store.js', './src/icons.js',
  './src/layout.js', './src/forms.js', './src/pages/overview.js',
  './src/pages/projects.js', './src/pages/missions.js', './src/pages/finance.js',
  './src/pages/vault.js', './src/pages/council.js',
  './src/pages/capsule.js', './src/pages/settings.js'
];
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL.map(function (path) { return new URL(path, self.registration.scope).href; })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key.startsWith('prince-os-echo-') && key !== CACHE; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(function () { return caches.match(SHELL_URL); }));
    return;
  }
  // Prefer a fresh version when online; fall back to the cached asset offline.
  event.respondWith(fetch(event.request).then(function (response) {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.put(event.request, copy); }));
    }
    return response;
  }).catch(function () { return caches.match(event.request); }));
});