/* Mon Frigo - profils : « Qui es-tu ? », code PIN, photo, menu en haut à gauche. */
(function () {
  "use strict";
  var DB = "https://mon-frigo-e5fa5-default-rtdb.europe-west1.firebasedatabase.app";
  var CLE = "frigo_profil";
  var COULEURS = ["#7fd1c0", "#e8a05a", "#c58be0", "#6fa8e8", "#e86f8f", "#9cc56b"];
  var courant = null, liste = {}, tentatives = 0, bloqueJusque = 0;

  // ---------- Code famille : toutes les données sont rangées sous /famille_<code> ----------
  var CLE_CODE = "frigo_code";
  function nettoyerCode(c) { return String(c || "").replace(/^\s+|\s+$/g, "").replace(/^famille_/, ""); }
  function codeValide(c) { return /^[A-Za-z0-9_-]{16,64}$/.test(c); }
  function codeFamille() {
    try { var c = localStorage.getItem(CLE_CODE); return (c && codeValide(c)) ? c : ""; } catch (e) { return ""; }
  }
  function memoriserCode(c) { try { localStorage.setItem(CLE_CODE, c); return true; } catch (e) { return false; } }
  function genererCode() {
    var abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", a = new Uint8Array(24), s = "", i;
    crypto.getRandomValues(a);
    for (i = 0; i < a.length; i++) { s += abc.charAt(a[i] % abc.length); }
    return s;
  }
  function changerCode() {
    if (!confirm("Changer le code famille sur cet appareil ? Tu devras saisir le nouveau code, puis choisir ton profil.")) { return; }
    try { localStorage.removeItem(CLE_CODE); localStorage.removeItem(CLE); localStorage.removeItem(CLE + "_nom"); sessionStorage.clear(); } catch (e) {}
    location.reload();
  }
  function db(methode, chemin, corps) {
    var code = codeFamille();
    if (!code) { return Promise.reject(new Error("code famille manquant")); }
    return fetch(DB + "/famille_" + code + chemin + ".json", { method: methode, body: corps === undefined ? undefined : JSON.stringify(corps) })
      .then(function (r) { if (!r.ok) { throw new Error("HTTP " + r.status); } return r.json(); });
  }
  function hash(id, pin) {
    var enc = new TextEncoder().encode("mon-frigo|" + id + "|" + pin);
    return crypto.subtle.digest("SHA-256", enc).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }
  function couleur(nom) {
    var s = 0, i; nom = String(nom || "?");
    for (i = 0; i < nom.length; i++) { s += nom.charCodeAt(i); }
    return COULEURS[s % COULEURS.length];
  }
  function avatarEl(p, taille) {
    var d = document.createElement("div");
    d.style.cssText = "width:" + taille + "px;height:" + taille + "px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;" +
      "font-family:Georgia,serif;color:#16221e;font-size:" + Math.round(taille * 0.46) + "px;background:" + couleur(p.nom) + ";overflow:hidden";
    if (p.avatar) { d.style.background = "url(" + p.avatar + ") center/cover"; }
    else { d.textContent = String(p.nom || "?").charAt(0).toUpperCase(); }
    return d;
  }
  function chargerListe() {
    return db("GET", "/profils/liste").then(function (l) {
      liste = l || {};
      return Object.keys(liste).map(function (id) { var p = liste[id]; p.id = id; return p; })
        .sort(function (a, b) { return a.nom < b.nom ? -1 : 1; });
    });
  }

  // ---- Styles ----
  function css() {
    var s = document.createElement("style");
    s.textContent =
      "#pfBar{display:flex;align-items:center;margin-bottom:10px}" +
      "#pfBtn{display:flex;align-items:center;gap:8px;background:#1f322c;color:#edefe6;border:0;border-radius:24px;padding:4px 14px 4px 4px;font-size:15px}" +
      "#pfOver{position:fixed;inset:0;z-index:1000;background:#16221e;color:#edefe6;overflow:auto;padding:max(20px,env(safe-area-inset-top)) 16px 24px;font-family:Arial,Helvetica,sans-serif}" +
      "#pfOver h2{font-family:Georgia,serif;font-weight:normal;color:#7fd1c0;text-align:center;margin:12px 0 20px;font-size:26px}" +
      ".pfGrille{display:flex;flex-wrap:wrap;gap:14px;justify-content:center}" +
      ".pfTuile{width:110px;background:#1f322c;border:0;border-radius:12px;padding:14px 6px;color:#edefe6;font-size:16px;display:flex;flex-direction:column;align-items:center;gap:8px}" +
      ".pfCentre{display:flex;flex-direction:column;align-items:center;gap:14px}" +
      ".pfPts{display:flex;gap:14px;margin:6px 0}.pfPts i{width:16px;height:16px;border-radius:50%;border:2px solid #7fd1c0;display:block}.pfPts i.on{background:#7fd1c0}" +
      ".pfPad{display:grid;grid-template-columns:repeat(3,72px);gap:12px}" +
      ".pfPad button{height:62px;font-size:24px;border:0;border-radius:10px;background:#2c463e;color:#edefe6}" +
      ".pfLien{background:none;border:0;color:#7fd1c0;font-size:16px;padding:10px}" +
      ".pfBtn{font-size:17px;border:0;border-radius:8px;padding:12px 16px;background:#7fd1c0;color:#16221e;width:100%}" +
      ".pfBtn.alt{background:#2c463e;color:#edefe6}" +
      ".pfErr{color:#e8573f;min-height:22px;text-align:center}" +
      ".pfIn{width:100%;font-size:18px;padding:13px;border:0;border-radius:8px;background:#edefe6;color:#16221e;box-sizing:border-box}" +
      ".pfNote{color:#b9c4b8;font-size:14px;line-height:1.45;text-align:center;max-width:360px}";
    document.head.appendChild(s);
  }
  function fermerOverlay() { var o = document.getElementById("pfOver"); if (o) { o.parentNode.removeChild(o); } }
  function overlay() {
    fermerOverlay();
    var o = document.createElement("div"); o.id = "pfOver"; document.body.appendChild(o); return o;
  }

  // ---- Bouton en haut à gauche ----
  function majBarre() {
    var b = document.getElementById("pfBar");
    if (!b) {
      b = document.createElement("div"); b.id = "pfBar";
      document.body.insertBefore(b, document.body.firstChild);
    }
    b.innerHTML = "";
    if (!courant) { return; }
    var btn = document.createElement("button"); btn.id = "pfBtn";
    btn.appendChild(avatarEl(courant, 36));
    btn.appendChild(document.createTextNode(courant.nom));
    btn.onclick = menu;
    b.appendChild(btn);
    if (!/accueil\.html$/.test(location.pathname)) {
      var h = document.createElement("a"); h.href = "accueil.html"; h.textContent = "🏠"; h.setAttribute("aria-label", "Accueil");
      h.style.cssText = "margin-left:10px;font-size:22px;text-decoration:none;background:#1f322c;border-radius:24px;width:44px;height:44px;display:flex;align-items:center;justify-content:center";
      b.appendChild(h);
    }
  }

  // ---- Écran de saisie du code famille ----
  function ecranCode() {
    css();
    var o = overlay();
    var c = document.createElement("div"); c.className = "pfCentre"; o.appendChild(c);
    var h = document.createElement("h2"); h.style.margin = "20px 0 0"; h.textContent = "Code famille"; c.appendChild(h);
    var note = document.createElement("div"); note.className = "pfNote";
    note.textContent = "Saisis le code secret de ta famille. Il protège vos données et n'est demandé qu'une fois sur cet appareil.";
    c.appendChild(note);
    var zone = document.createElement("div"); zone.style.cssText = "width:100%;max-width:360px;display:flex;flex-direction:column;gap:10px"; c.appendChild(zone);
    var champ = document.createElement("input"); champ.type = "text"; champ.className = "pfIn"; champ.placeholder = "Code famille";
    champ.setAttribute("autocapitalize", "off"); champ.setAttribute("autocomplete", "off"); champ.setAttribute("autocorrect", "off"); champ.setAttribute("spellcheck", "false");
    zone.appendChild(champ);
    var err = document.createElement("div"); err.className = "pfErr"; zone.appendChild(err);
    var actions = document.createElement("div"); actions.style.cssText = "display:flex;flex-direction:column;gap:10px"; zone.appendChild(actions);
    function bouton(txt, cls, fn) { var b = document.createElement("button"); b.className = cls; b.textContent = txt; b.onclick = fn; return b; }
    function terminer(code) { if (memoriserCode(code)) { location.reload(); } else { err.textContent = "Impossible d'enregistrer le code sur cet appareil (stockage bloqué)."; } }
    function valider() {
      var code = nettoyerCode(champ.value);
      if (!codeValide(code)) { err.textContent = "Le code doit faire 16 à 64 caractères : lettres, chiffres, tiret (-) ou tiret bas (_)."; return; }
      err.style.color = "#b9c4b8"; err.textContent = "Vérification…";
      // Il n'existe aucun moyen de reconnaître un « mauvais » code : on vérifie seulement que des données existent à cet endroit.
      fetch(DB + "/famille_" + code + "/profils.json?shallow=true").then(function (r) {
        if (!r.ok) { throw new Error("HTTP " + r.status); }
        return r.json();
      }).then(function (d) {
        if (d) { terminer(code); return; }
        err.style.color = "#e8a05a";
        err.textContent = "Aucune donnée trouvée avec ce code. Vérifie qu'il est identique à celui des autres appareils. Si c'est un tout nouveau code, continue.";
        actions.innerHTML = "";
        actions.appendChild(bouton("Corriger le code", "pfBtn alt", function () { err.textContent = ""; actions.innerHTML = ""; actions.appendChild(bouton("Valider", "pfBtn", valider)); champ.focus(); }));
        actions.appendChild(bouton("Continuer quand même", "pfBtn", function () { terminer(code); }));
      }).catch(function (e) {
        err.style.color = "#e8573f";
        err.textContent = "Vérification impossible (" + (e && e.message ? e.message : "réseau") + "). Vérifie le Wi-Fi, ou que les règles Firebase ont bien été mises à jour.";
      });
    }
    actions.appendChild(bouton("Valider", "pfBtn", valider));
    champ.onkeydown = function (e) { if (e.key === "Enter") { valider(); } };
    var gen = bouton("Je n'ai pas encore de code : en générer un", "pfLien", function () {
      champ.value = genererCode(); err.style.color = "#7fd1c0";
      err.textContent = "Note bien ce code (gestionnaire de mots de passe, papier) : il faudra le saisir sur chaque appareil.";
    });
    c.appendChild(gen);
  }
  // Lien de partage : « telephone.html#code=XXXX » enregistre le code puis efface le lien de la barre d'adresse
  (function () {
    try {
      var m = /[#&]code=([^&]+)/.exec(location.hash || "");
      if (!m) { return; }
      var c = nettoyerCode(decodeURIComponent(m[1]));
      if (codeValide(c)) { memoriserCode(c); }
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    } catch (e) {}
  })();
  function garde() { if (!codeFamille()) { ecranCode(); } }
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", garde); } else { garde(); }

  // ---- Choix du profil puis code PIN ----
  function choisir() {
    var o = overlay();
    var h = document.createElement("h2"); h.textContent = "Qui es-tu ?"; o.appendChild(h);
    var g = document.createElement("div"); g.className = "pfGrille"; o.appendChild(g);
    chargerListe().then(function (ps) {
      if (!ps.length) {
        var m = document.createElement("p"); m.style.cssText = "text-align:center;color:#b9c4b8";
        m.textContent = "Aucun profil trouvé. Crée-les depuis le PC (page admin.html) ou vérifie que le code famille est le bon.";
        g.appendChild(m);
        var bc = document.createElement("button"); bc.className = "pfLien"; bc.textContent = "🔑 Changer le code famille"; bc.onclick = changerCode;
        g.appendChild(bc); return;
      }
      ps.forEach(function (p) {
        var t = document.createElement("button"); t.className = "pfTuile";
        t.appendChild(avatarEl(p, 64)); t.appendChild(document.createTextNode(p.nom));
        t.onclick = function () { saisirPin(p); };
        g.appendChild(t);
      });
    }).catch(function () {
      var m = document.createElement("p"); m.style.cssText = "text-align:center;color:#e8573f";
      m.textContent = "Connexion impossible. Vérifie le Wi-Fi puis recharge la page.";
      g.appendChild(m);
    });
  }
  function saisirPin(p) {
    var o = overlay(), saisie = "";
    var c = document.createElement("div"); c.className = "pfCentre"; o.appendChild(c);
    c.appendChild(avatarEl(p, 84));
    var h = document.createElement("h2"); h.style.margin = "0"; h.textContent = "Bonjour " + p.nom; c.appendChild(h);
    var inv = document.createElement("div"); inv.style.color = "#b9c4b8"; inv.textContent = "Entre ton code PIN"; c.appendChild(inv);
    var pts = document.createElement("div"); pts.className = "pfPts"; c.appendChild(pts);
    var err = document.createElement("div"); err.className = "pfErr"; c.appendChild(err);
    var pad = document.createElement("div"); pad.className = "pfPad"; c.appendChild(pad);
    function dessiner() {
      pts.innerHTML = "";
      for (var i = 0; i < 4; i++) { var d = document.createElement("i"); if (i < saisie.length) { d.className = "on"; } pts.appendChild(d); }
    }
    function verifier() {
      if (Date.now() < bloqueJusque) { err.textContent = "Trop d'essais. Patiente quelques secondes."; saisie = ""; dessiner(); return; }
      hash(p.id, saisie).then(function (hx) {
        if (hx === p.h) {
          tentatives = 0;
          try { localStorage.setItem(CLE, p.id); localStorage.setItem(CLE + "_nom", p.nom); } catch (e) {}
          courant = p; majBarre(); fermerOverlay();
        } else {
          tentatives++; saisie = ""; dessiner();
          if (tentatives >= 5) { bloqueJusque = Date.now() + 30000; tentatives = 0; err.textContent = "Trop d'essais. Réessaie dans 30 secondes."; }
          else { err.textContent = "Code incorrect."; }
        }
      });
    }
    function touche(v) {
      err.textContent = "";
      if (v === "<") { saisie = saisie.slice(0, -1); }
      else if (saisie.length < 4) { saisie += v; }
      dessiner();
      if (saisie.length === 4) { verifier(); }
    }
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "<"].forEach(function (v) {
      var b = document.createElement("button");
      if (v === "") { b.style.visibility = "hidden"; } else { b.textContent = v === "<" ? "⌫" : v; b.onclick = function () { touche(v); }; }
      pad.appendChild(b);
    });
    var retour = document.createElement("button"); retour.className = "pfLien"; retour.textContent = "← Changer de profil";
    retour.onclick = choisir; c.appendChild(retour);
    dessiner();
  }

  // ---- Menu profil ----
  function redim(fichier) {
    return new Promise(function (ok, ko) {
      var fr = new FileReader();
      fr.onload = function () {
        var im = new Image();
        im.onload = function () {
          var c = document.createElement("canvas"); c.width = c.height = 128;
          var s = Math.min(im.width, im.height), sx = (im.width - s) / 2, sy = (im.height - s) / 2;
          c.getContext("2d").drawImage(im, sx, sy, s, s, 0, 0, 128, 128);
          ok(c.toDataURL("image/jpeg", 0.75));
        };
        im.onerror = ko; im.src = fr.result;
      };
      fr.onerror = ko; fr.readAsDataURL(fichier);
    });
  }
  function menu() {
    var o = overlay();
    var c = document.createElement("div"); c.className = "pfCentre"; o.appendChild(c);
    c.appendChild(avatarEl(courant, 110));
    var h = document.createElement("h2"); h.style.margin = "0"; h.textContent = courant.nom; c.appendChild(h);
    var err = document.createElement("div"); err.className = "pfErr"; c.appendChild(err);
    var zone = document.createElement("div"); zone.style.cssText = "width:100%;max-width:340px;display:flex;flex-direction:column;gap:10px"; c.appendChild(zone);
    var fichier = document.createElement("input"); fichier.type = "file"; fichier.accept = "image/*"; fichier.style.display = "none";
    fichier.onchange = function () {
      if (!fichier.files || !fichier.files[0]) { return; }
      err.style.color = "#b9c4b8"; err.textContent = "Envoi de la photo…";
      redim(fichier.files[0]).then(function (data) {
        return db("PUT", "/profils/liste/" + courant.id + "/avatar", data).then(function () { courant.avatar = data; majBarre(); menu(); });
      }).catch(function () { err.style.color = "#e8573f"; err.textContent = "Photo impossible à enregistrer."; });
    };
    zone.appendChild(fichier);
    function bouton(txt, alt, fn) { var b = document.createElement("button"); b.className = "pfBtn" + (alt ? " alt" : ""); b.textContent = txt; b.onclick = fn; zone.appendChild(b); }
    bouton("Changer ma photo", false, function () { fichier.click(); });
    if (courant.avatar) {
      bouton("Retirer ma photo", true, function () {
        db("DELETE", "/profils/liste/" + courant.id + "/avatar").then(function () { delete courant.avatar; majBarre(); menu(); })
          .catch(function () { err.textContent = "Hors ligne."; });
      });
    }
    function sonOn() { try { return localStorage.getItem("frigo_son") !== "off"; } catch (e) { return true; } }
    bouton("🔔 Son des notifications : " + (sonOn() ? "activé" : "désactivé"), true, function () {
      try { localStorage.setItem("frigo_son", sonOn() ? "off" : "on"); } catch (e) {}
      if (sonOn() && window.Nav && window.Nav.son) { window.Nav.son(); }   // petit aperçu quand on l'active
      menu();
    });
    bouton("🔑 Changer le code famille", true, changerCode);
    bouton("Changer de profil", true, function () {
      try { localStorage.removeItem(CLE); localStorage.removeItem(CLE + "_nom"); } catch (e) {}
      courant = null; majBarre(); choisir();
    });
    bouton("Fermer", true, fermerOverlay);
  }

  // ---- Démarrage ----
  function init() {
    if (!codeFamille()) { return; }   // l'écran « Code famille » est affiché à la place
    css(); majBarre();
    var id = null, nom = null;
    try { id = localStorage.getItem(CLE); nom = localStorage.getItem(CLE + "_nom"); } catch (e) {}
    if (!id) { choisir(); return; }
    chargerListe().then(function (ps) {
      var p = null; ps.forEach(function (x) { if (x.id === id) { p = x; } });
      if (p) { courant = p; majBarre(); } else { choisir(); }
    }).catch(function () { courant = { id: id, nom: nom || "Moi" }; majBarre(); });
  }

  // ---- Raccourcis vers d'autres applications ----
  function httpOk(u) { return /^https?:\/\//i.test(String(u || "")) ? String(u) : ""; }
  function lienRaccourci(r) {
    var ua = navigator.userAgent;
    var tactile = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    var petit = !!(window.screen && window.screen.width <= 700);
    var ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // En "Version pour ordinateur", Chrome n'écrit plus "Android" : on le déduit alors de l'écran tactile étroit.
    var android = !ios && (/android/i.test(ua) || (tactile && petit && /linux|x11/i.test(ua)));
    var paquet = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(r.paquet || "") ? r.paquet : "";
    var store = paquet ? "https://play.google.com/store/apps/details?id=" + paquet : "";
    var lienIos = httpOk(r.ios), web = httpOk(r.web);
    // Une appli : on ouvre sa fiche dans le store du téléphone (bouton "Ouvrir"), jamais un site web.
    if (android && store) { return store; }
    if (ios && lienIos) { return lienIos; }
    return store || lienIos || web;
  }

  window.Profil = { init: init, db: db, hash: hash, avatarEl: avatarEl, liste: chargerListe, courant: function () { return courant; }, lienRaccourci: lienRaccourci, codeFamille: codeFamille, changerCode: changerCode };
})();
