// Service worker de Mon Frigo :
// 1) notifications push (OneSignal), même application fermée ;
// 2) réseau d'abord, cache en secours pour les pages du site ;
// 3) réception d'une image ou d'un texte partagé depuis une autre application (Android) ;
// 4) rappel « Ajouter aux courses » affiché en notification.

// IMPORTANT : cet écouteur est déclaré AVANT celui de OneSignal. Pour nos propres notifications,
// on empêche OneSignal de réagir (sinon il ouvre la page d'accueil du site, qui n'existe pas).
self.addEventListener("notificationclick", function (e) {
  var d = e.notification && e.notification.data;
  if (!d || d.mf !== "capture") { return; }
  e.stopImmediatePropagation();
  e.notification.close();
  e.waitUntil(clients.openWindow(d.url || new URL("capture.html", self.registration.scope).href));
});

try { importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js"); } catch (e) {}

var CACHE = "mon-frigo-v5";
var PARTAGE = "mon-frigo-partage";

self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (noms) {
    return Promise.all(noms.filter(function (n) { return n !== CACHE && n !== PARTAGE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url);

  // Partage depuis une autre application : on garde l'image et le texte, puis on ouvre la page de capture.
  if (req.method === "POST" && /\/share-target$/.test(url.pathname)) {
    e.respondWith((async function () {
      try {
        var data = await req.formData();
        var cache = await caches.open(PARTAGE);
        var image = data.get("image");
        var meta = { title: String(data.get("title") || ""), text: String(data.get("text") || ""), url: String(data.get("url") || ""), date: Date.now() };
        await cache.put(new URL("partage-meta", self.registration.scope).href, new Response(JSON.stringify(meta)));
        if (image && image.size) {
          await cache.put(new URL("partage-image", self.registration.scope).href, new Response(image, { headers: { "Content-Type": image.type || "image/png" } }));
        } else {
          await cache.delete(new URL("partage-image", self.registration.scope).href);
        }
      } catch (err) {}
      return Response.redirect(new URL("capture.html?partage=1", self.registration.scope).href, 303);
    })());
    return;
  }

  if (req.method !== "GET" || url.origin !== self.location.origin) { return; }
  if (req.headers.has("range")) { return; }   // lecture du son : le navigateur gère lui-même les morceaux
  // « no-cache » : le navigateur redemande toujours au site si le fichier a changé (réponse très légère s'il est identique).
  // Ainsi une mise à jour envoyée sur GitHub apparaît à l'ouverture suivante, sans attendre la fin du cache (jusqu'à 10 min).
  e.respondWith(
    fetch(req, { cache: "no-cache" }).then(function (rep) {
      if (rep.status === 200) {
        var copie = rep.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copie); });
      }
      return rep;
    }).catch(function () { return caches.match(req); })
  );
});
