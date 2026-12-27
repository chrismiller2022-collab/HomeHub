// Keeps a copy of the app on the device so it opens without a connection. Always asks the network
// first, so a new deploy shows up on the next load; the copy is only for when that fails.
// The API is never cached here: the app keeps its own last data (js/data.js, restore).
var CACHE = 'hub-app';
// Every file the app needs. test/web.test.js checks that none is missing.
var FILES = ['/', '/app.css', '/app.js', '/icon.svg', '/manifest.webmanifest',
  '/js/api.js', '/js/calendar.js', '/js/celebrate.js', '/js/data.js', '/js/home.js',
  '/js/lock.js', '/js/main.js', '/js/meals.js', '/js/render.js', '/js/report.js',
  '/js/screen.js', '/js/settings.js', '/js/sports.js', '/js/stars.js', '/js/state.js',
  '/js/todos.js', '/js/ui.js', '/js/util.js', '/js/weather.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  // Pages are all '/', whatever follows the ?, so the household key in the address is never stored.
  var name = e.request.mode === 'navigate' ? '/' : url.pathname;
  if (e.request.method !== 'GET' || url.origin !== location.origin || FILES.indexOf(name) < 0) return;
  e.respondWith(caches.open(CACHE).then(function (cache) {
    var network = fetch(e.request).then(function (res) {
      if (res.ok) cache.put(name, res.clone());
      return res;
    });
    // Connected but nothing gets through: don't wait forever.
    var slow = new Promise(function (resolve) { setTimeout(resolve, 5000); }).then(function () { return cache.match(name); });
    return Promise.race([network, slow]).then(function (r) { return r || network; }, function () {
      return cache.match(name).then(function (r) { return r || Response.error(); });
    });
  }));
});
