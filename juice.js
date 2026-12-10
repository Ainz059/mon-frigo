/* Mon Frigo - « juice » : petites animations et retours tactiles qui rendent l'application vivante.
   Se désactive tout seul si l'appareil demande moins d'animations.
   Pour tout couper : localStorage.setItem("frigo_juice", "off") (ou Juice.off() dans la console). */
(function () {
  "use strict";
  var reduit = false, actif = true;
  try {
    reduit = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    actif = localStorage.getItem("frigo_juice") !== "off";
  } catch (e) {}
  if (!actif) { return; }

  var html = document.documentElement;
  var PALETTE = ["#7fd1c0", "#e8573f", "#f2c14e", "#c58be0", "#6fa8e8", "#e8a05a"];
  function zoom() { return parseFloat(html.style.zoom) || 1; }
  function vibrer(ms) { try { if (navigator.vibrate) { navigator.vibrate(ms); } } catch (e) {} }
  function pret(fn) {
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", fn); } else { fn(); }
  }
  function garde(fn) { try { fn(); } catch (e) {} }

  // ---------- Styles ----------
  var st = document.createElement("style");
  st.textContent =
    /* Écran d'accueil : le contenu reste caché pendant l'animation (avec une sécurité 100 % CSS si le script plante) */
    "html.j-splash body{visibility:hidden;animation:jReveal 0s linear 2.8s forwards}" +
    "@keyframes jReveal{to{visibility:visible}}" +
    "@keyframes jFondu{from{opacity:0}to{opacity:1}}" +
    "html.j-fondu body{animation:jFondu .28s ease-out both}" +
    "html.j-sortie body{opacity:0;transition:opacity .15s ease-in}" +
    "button{transition:transform .09s ease,filter .09s ease}" +
    "button:active{transform:scale(.94);filter:brightness(1.15)}" +
    "#nvBar a{transition:transform .09s ease}#nvBar a:active{transform:scale(.9)}" +
    "#jSplash{position:fixed;inset:0;z-index:99999;background:#16221e;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;visibility:visible;font-family:Georgia,serif}" +
    "#jSplash img{width:96px;height:96px;border-radius:22px;box-shadow:0 8px 30px rgba(127,209,192,.28)}" +
    "#jSplash b{font-weight:normal;font-size:30px;color:#7fd1c0}" +
    "#jSplash span{font-size:16px;color:#b9c4b8;font-family:Arial,Helvetica,sans-serif}" +
    ".jIndic{position:absolute;top:0;left:0;width:20%;height:3px;background:#7fd1c0;border-radius:0 0 3px 3px;transition:transform .45s cubic-bezier(.22,1,.36,1);will-change:transform;pointer-events:none}" +
    "#jConfetti{position:fixed;inset:0;z-index:99998;pointer-events:none;overflow:hidden}" +
    "#jConfetti i{position:fixed;display:block;border-radius:2px}" +
    "@media (prefers-reduced-motion: reduce){*{animation:none !important;transition:none !important}}";
  (document.head || html).appendChild(st);

  // ---------- Écran d'accueil (une fois par session) ----------
  var splash = false;
  function lancerSplash() {
    var nom = "";
    try { nom = localStorage.getItem("frigo_profil_nom") || ""; } catch (e) {}
    var h = new Date().getHours();
    var salut = h < 5 ? "Bonne nuit" : (h < 12 ? "Bonjour" : (h < 18 ? "Bon après-midi" : "Bonsoir"));
    var s = document.createElement("div"); s.id = "jSplash";
    var img = document.createElement("img"); img.src = "icon-192.png"; img.alt = "";
    var t = document.createElement("b"); t.textContent = "Mon Frigo";
    var p = document.createElement("span"); p.textContent = salut + (nom ? " " + nom : "");
    s.appendChild(img); s.appendChild(t); s.appendChild(p);
    html.appendChild(s);

    var fini = false;
    function terminer() {
      if (fini) { return; } fini = true;
      var sortie = s.animate ? s.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.06)" }], { duration: 280, easing: "ease-in", fill: "forwards" }) : null;
      html.classList.remove("j-splash");
      setTimeout(function () { if (s.parentNode) { s.parentNode.removeChild(s); } garde(entrees); }, sortie ? 290 : 0);
    }
    if (s.animate) {
      img.animate([{ transform: "scale(.5) rotate(-10deg)", opacity: 0 }, { transform: "scale(1.1) rotate(3deg)", opacity: 1, offset: 0.7 }, { transform: "scale(1) rotate(0)", opacity: 1 }],
        { duration: 650, easing: "cubic-bezier(.2,.9,.3,1)", fill: "backwards" });
      t.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: 220, easing: "ease-out", fill: "backwards" });
      p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 420, easing: "ease-out", fill: "backwards" });
    }
    s.addEventListener("click", terminer);
    setTimeout(terminer, 1250);
  }
  garde(function () {
    if (reduit) { return; }
    if (!sessionStorage.getItem("jSplash")) {
      sessionStorage.setItem("jSplash", "1");
      splash = true;
      html.classList.add("j-splash");
      lancerSplash();
    } else {
      html.classList.add("j-fondu");   // changement de page : simple fondu
    }
  });

  // ---------- Apparition en cascade des blocs ----------
  function entrees() {
    if (reduit) { return; }
    var cibles = document.querySelectorAll("body > h1, body > #pfBar, body > #pushBar, body > .card, body > #liste, body > .liens");
    var i = 0;
    Array.prototype.forEach.call(cibles, function (el) {
      if (!el.animate) { return; }
      el.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 420, delay: Math.min(i, 8) * 60, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" });
      i++;
    });
  }
  pret(function () { if (!splash) { garde(entrees); } });

  // ---------- Sortie de page en fondu ----------
  document.addEventListener("click", function (e) {
    garde(function () {
      if (reduit || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) { return; }
      var a = e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) { return; }
      var href = a.getAttribute("href") || "";
      if (!href || href.charAt(0) === "#" || /^(intent:|mailto:|tel:|javascript:)/i.test(href)) { return; }
      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin) { return; }
      e.preventDefault();
      html.classList.add("j-sortie");
      vibrer(8);
      setTimeout(function () { location.href = a.href; }, 150);
    });
  }, false);
  window.addEventListener("pageshow", function () { html.classList.remove("j-sortie"); });

  // ---------- Confettis ----------
  function confetti(x, y, n) {
    garde(function () {
      if (reduit || !document.body || !document.body.animate) { return; }
      var z = zoom(), zone = document.createElement("div"); zone.id = "jConfetti";
      for (var i = 0; i < (n || 16); i++) {
        var p = document.createElement("i"), taille = 5 + Math.random() * 5;
        p.style.cssText = "left:" + (x / z) + "px;top:" + (y / z) + "px;width:" + taille + "px;height:" + (taille * 1.6) + "px;background:" + PALETTE[i % PALETTE.length];
        var ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, vit = 60 + Math.random() * 110;
        var dx = Math.cos(ang) * vit, dy = Math.sin(ang) * vit, rot = (Math.random() - 0.5) * 720;
        p.animate([
          { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
          { transform: "translate(" + dx + "px," + dy + "px) rotate(" + rot + "deg)", opacity: 1, offset: 0.55 },
          { transform: "translate(" + dx * 1.15 + "px," + (dy + 150) + "px) rotate(" + rot * 1.4 + "deg)", opacity: 0 }
        ], { duration: 750 + Math.random() * 450, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
        zone.appendChild(p);
      }
      document.body.appendChild(zone);
      setTimeout(function () { if (zone.parentNode) { zone.parentNode.removeChild(zone); } }, 1400);
    });
  }
  function pop(el) {
    garde(function () {
      if (reduit || !el.animate) { return; }
      el.animate([{ transform: "scale(.94)" }, { transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 380, easing: "ease-out" });
    });
  }

  // ---------- Retour au toucher : vibration légère + confettis sur les actions « réussies » ----------
  document.addEventListener("click", function (e) {
    garde(function () {
      var b = e.target.closest ? e.target.closest("button") : null;
      if (!b) { return; }
      vibrer(6);
      var t = (b.textContent || "").trim();
      if (/^(Terminé|Fait|Pris|✓)/.test(t)) {
        var x = e.clientX, y = e.clientY;
        if (!x && !y) { var r = b.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
        confetti(x, y, 16);
      }
    });
  }, false);

  // ---------- Messages de réussite (ajout, envoi, planification…) ----------
  function suivreMessage() {
    var m = document.getElementById("msg");
    if (!m || !window.MutationObserver) { return; }
    var dernier = "";
    new MutationObserver(function () {
      garde(function () {
        var t = (m.textContent || "").trim();
        if (!t || t === dernier) { return; }
        dernier = t;
        if (m.offsetParent === null) { return; }
        if (/impossible|hors ligne|erreur|incorrect|manque|introuvable|donne|écris|choisis|reconnu/i.test(t)) { return; }
        if (/ajout|envoy|planifi|import|enregistr|\+\d/i.test(t)) {
          pop(m);
          var r = m.getBoundingClientRect();
          confetti(r.left + r.width / 2, r.top + 8, 12);
        }
      });
    }).observe(m, { childList: true, characterData: true, subtree: true });
  }
  pret(function () { garde(suivreMessage); });

  // ---------- Indicateur qui glisse d'un onglet à l'autre de la barre du bas ----------
  function indicateur(essais) {
    var nav = document.getElementById("nvBar");
    if (!nav) { if (essais < 30) { setTimeout(function () { indicateur(essais + 1); }, 100); } return; }
    var idx = -1;
    Array.prototype.forEach.call(nav.children, function (c, i) { if (c.className && String(c.className).indexOf("on") >= 0) { idx = i; } });
    if (idx < 0) { return; }
    var avant = idx;
    try { var v = parseInt(sessionStorage.getItem("jTab"), 10); if (!isNaN(v)) { avant = v; } sessionStorage.setItem("jTab", String(idx)); } catch (e) {}
    var barre = document.createElement("div"); barre.className = "jIndic";
    barre.style.transform = "translateX(" + (avant * 100) + "%)";
    nav.appendChild(barre);
    void barre.offsetWidth;
    barre.style.transform = "translateX(" + (idx * 100) + "%)";
  }
  pret(function () { garde(function () { indicateur(0); }); });

  window.Juice = {
    confetti: confetti, pop: pop,
    off: function () { try { localStorage.setItem("frigo_juice", "off"); } catch (e) {} },
    on: function () { try { localStorage.removeItem("frigo_juice"); } catch (e) {} }
  };
})();
