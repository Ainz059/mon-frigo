// Service worker de Mon Frigo : réseau d'abord, cache en secours (pages du site uniquement).
var CACHE = "mon-frigo-v1";
self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (noms) {
    return Promise.all(noms.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) { return; }
  e.respondWith(
    fetch(req).then(function (rep) {
      var copie = rep.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copie); });
      return rep;
    }).catch(function () { return caches.match(req); })
  );
});
