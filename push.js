/* Mon Frigo - notifications push avec OneSignal. Nécessite profil.js. */
(function () {
  "use strict";
  // ---- A REMPLIR : l'App ID OneSignal (il est public, il peut rester dans ce fichier) ----
  var ONESIGNAL_APP_ID = "7c851d04-44b4-4ff0-8a66-628c164bd0ba";

  if (!ONESIGNAL_APP_ID || ONESIGNAL_APP_ID.indexOf("COLLE") === 0) { return; }

  var base = location.pathname.replace(/[^\/]*$/, "");          // ex : "/mon-frigo/"
  var iphone = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var installee = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  var OS = null, dernierId = null;

  window.OneSignalDeferred = window.OneSignalDeferred || [];
  var sdk = document.createElement("script");
  sdk.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
  sdk.defer = true;
  document.head.appendChild(sdk);
  window.OneSignalDeferred.push(async function (OneSignal) {
    await OneSignal.init({
      appId: ONESIGNAL_APP_ID,
      serviceWorkerPath: base.slice(1) + "sw.js",
      serviceWorkerParam: { scope: base }
    });
    OS = OneSignal;
  });

  function bandeau() {
    var ancien = document.getElementById("pushBar");
    var barre = document.getElementById("pfBar");
    var texte = null, bouton = false;
    if (iphone && !installee) {
      texte = "🔔 Pour recevoir les notifications sur iPhone, ajoute d'abord l'application à l'écran d'accueil (Partager > Sur l'écran d'accueil), puis ouvre-la depuis son icône.";
    } else if (!("Notification" in window)) {
      return;
    } else if (Notification.permission === "denied") {
      texte = "🔔 Notifications bloquées : autorise-les dans les réglages du navigateur pour ce site.";
    } else if (Notification.permission === "default") {
      texte = "🔔 Reçois les tâches et événements même quand l'application est fermée."; bouton = true;
    }
    if (!texte) { if (ancien) { ancien.parentNode.removeChild(ancien); } return; }
    if (ancien && ancien.getAttribute("data-t") === texte) { return; }
    if (ancien) { ancien.parentNode.removeChild(ancien); }
    if (!barre) { return; }
    var d = document.createElement("div");
    d.id = "pushBar"; d.setAttribute("data-t", texte);
    d.style.cssText = "background:#1f322c;border-left:4px solid #7fd1c0;border-radius:6px;padding:10px 12px;margin-bottom:10px;font-size:14px;color:#edefe6;line-height:1.4";
    d.appendChild(document.createTextNode(texte));
    if (bouton) {
      var b = document.createElement("button");
      b.textContent = "Activer les notifications";
      b.style.cssText = "display:block;width:100%;margin-top:8px;border:0;border-radius:6px;padding:11px;font-size:16px;background:#7fd1c0;color:#16221e";
      b.onclick = function () {
        if (!OS) { alert("Le service de notifications n'est pas encore chargé. Réessaie dans quelques secondes."); return; }
        OS.Notifications.requestPermission().then(bandeau).catch(function () {});
      };
      d.appendChild(b);
    }
    barre.parentNode.insertBefore(d, barre.nextSibling);
  }

  // Associe l'appareil au profil choisi, pour cibler les notifications par personne.
  setInterval(function () {
    bandeau();
    if (!OS || !window.Profil) { return; }
    var me = window.Profil.courant();
    if (me && me.id !== dernierId) { dernierId = me.id; OS.login(String(me.id)); }
    else if (!me && dernierId) { dernierId = null; OS.logout(); }
  }, 2000);
})();
