/* Mon Frigo - barre du bas + volet « Cette semaine » (tâches et événements). Nécessite profil.js. */
(function () {
  "use strict";
  var JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  var MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var agenda = [], tout = false, ouvert = false;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dateTexte(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function plus(n) { var d = new Date(); d.setDate(d.getDate() + n); return d; }
  function libelle(ds, n) {
    if (n === 0) { return "Aujourd'hui"; }
    if (n === 1) { return "Demain"; }
    var p = ds.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
    var t = JOURS[d.getDay()] + " " + d.getDate() + " " + MOIS[d.getMonth()];
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function moi() { return window.Profil ? window.Profil.courant() : null; }
  function pourMoi(t) {
    if (!t.pour || t.pour.tous) { return true; }
    var me = moi(); return !!(me && t.pour[me.id]);
  }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (txt !== undefined) { n.textContent = txt; }
    return n;
  }

  function css() {
    var s = document.createElement("style");
    s.textContent =
      "body{padding-bottom:calc(86px + env(safe-area-inset-bottom)) !important}" +
      "#nvBar{position:fixed;left:0;right:0;bottom:0;z-index:500;display:flex;background:#1f322c;border-top:1px solid #2c463e;padding-bottom:env(safe-area-inset-bottom)}" +
      "#nvBar a,#nvBar button{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 2px;color:#b9c4b8;text-decoration:none;font-size:11px;background:none;border:0;position:relative;font-family:Arial,Helvetica,sans-serif}" +
      "#nvBar .ic{font-size:21px;line-height:1}" +
      "#nvBar .on{color:#7fd1c0}" +
      "@keyframes nvPop{0%{transform:scale(.4)}60%{transform:scale(1.35)}100%{transform:scale(1)}}#nvBadge.pop{animation:nvPop .5s ease-out}" +
      "#nvBadge{position:absolute;top:2px;left:55%;min-width:18px;height:18px;border-radius:9px;background:#e8573f;color:#fff;font-size:11px;line-height:18px;text-align:center;padding:0 4px;display:none}" +
      "#nvVoile{position:fixed;inset:0;z-index:600;background:rgba(0,0,0,.55);opacity:0;pointer-events:none;transition:opacity .25s}" +
      "#nvVoile.on{opacity:1;pointer-events:auto}" +
      "#nvFeuille{position:fixed;left:0;right:0;bottom:0;z-index:700;height:74%;background:#16221e;color:#edefe6;border-radius:18px 18px 0 0;border-top:2px solid #7fd1c0;transform:translateY(102%);transition:transform .4s cubic-bezier(.22,1,.36,1);display:flex;flex-direction:column;font-family:Arial,Helvetica,sans-serif}" +
      "#nvFeuille.on{transform:none}" +
      ".nvPoignee{width:44px;height:5px;border-radius:3px;background:#2c463e;margin:8px auto 4px}" +
      ".nvTete{display:flex;align-items:center;gap:8px;padding:4px 14px 8px}.nvTete b{flex:1;font-family:Georgia,serif;font-weight:normal;font-size:21px;color:#7fd1c0}" +
      ".nvTete button{border:0;border-radius:6px;background:#2c463e;color:#edefe6;font-size:14px;padding:8px 10px}" +
      "#nvCorps{overflow:auto;padding:0 14px calc(20px + env(safe-area-inset-bottom));flex:1}" +
      ".nvJour{font-family:Georgia,serif;color:#7fd1c0;margin:14px 0 4px;font-size:17px}.nvJour.r{color:#e8573f}" +
      ".nvLigne{display:flex;gap:8px;align-items:center;padding:9px 0;border-top:1px solid #2c463e}" +
      ".nvLigne .t{flex:1;font-size:16px}.nvLigne.fini .t{text-decoration:line-through;color:#8a978c}" +
      ".nvLigne .p{font-size:12px;color:#b9c4b8;margin-top:2px}" +
      ".nvTag{display:inline-block;font-size:11px;background:#2c463e;color:#7fd1c0;border-radius:3px;padding:1px 5px;margin-right:4px}" +
      ".nvTri{color:#e8573f;font-weight:bold}" +
      ".nvLigne button{border:0;border-radius:6px;background:#7fd1c0;color:#16221e;font-size:14px;padding:9px 10px}.nvLigne button.alt{background:#2c463e;color:#edefe6}";
    document.head.appendChild(s);
  }

  function badge() {
    var b = document.getElementById("nvBadge"); if (!b) { return; }
    var auj = dateTexte(new Date()), fin = dateTexte(plus(6)), n = 0;
    agenda.forEach(function (t) {
      if (t.type !== "evenement" && t.statut !== "terminee" && t.date && t.date <= fin && pourMoi(t) && t.date >= "0000") { n++; }
    });
    if (n && String(n) !== b.textContent) { b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
    b.textContent = n; b.style.display = n ? "block" : "none";
  }

  function action(t, patch) {
    window.Profil.db("PATCH", "/frigo/agenda/" + t.id, patch).then(charger).catch(function () { alert("Hors ligne."); });
  }
  function dessiner() {
    var corps = document.getElementById("nvCorps"); if (!corps) { return; }
    corps.innerHTML = "";
    var auj = dateTexte(new Date()), me = moi(), retard = [], parJour = {}, nb = 0;
    agenda.forEach(function (t) {
      if (!t.date || (!tout && !pourMoi(t))) { return; }
      if (t.date < auj) { if (t.statut !== "terminee") { retard.push(t); } return; }
      (parJour[t.date] = parJour[t.date] || []).push(t);
    });
    function ligne(t, enRetard) {
      var fini = t.statut === "terminee";
      var l = el("div", "nvLigne" + (fini ? " fini" : ""));
      var g = el("div", "t");
      if ((t.urgent || enRetard) && !fini) { g.appendChild(el("span", "nvTri", "▲ ")); }
      g.appendChild(el("span", "nvTag", t.type === "evenement" ? "Événement" : "Tâche"));
      g.appendChild(document.createTextNode((t.heure ? t.heure + " · " : "") + t.texte));
      var info = ["Pour : " + (t.pourNoms || "Tous")];
      if (t.statut === "acceptee" && t.parNom) { info.push(t.parNom + " a accepté la tâche"); }
      if (fini) { info.push("Terminé" + (t.parNom ? " par " + t.parNom : "")); }
      if (t.deNom) { info.push("de " + t.deNom); }
      g.appendChild(el("div", "p", info.join(" · ")));
      l.appendChild(g);
      if (t.type !== "evenement" && !fini) {
        if (t.statut !== "acceptee" && me) {
          var a = el("button", "", "Je m'en occupe");
          a.onclick = function () { action(t, { statut: "acceptee", parNom: me.nom }); };
          l.appendChild(a);
        } else if (t.statut === "acceptee") {
          var f = el("button", "", "Terminé");
          f.onclick = function () { action(t, { statut: "terminee" }); };
          l.appendChild(f);
        }
      }
      if (me && t.de === me.id) {
        var x = el("button", "alt", "×");
        x.onclick = function () {
          if (confirm("Supprimer « " + t.texte + " » ?")) { window.Profil.db("DELETE", "/frigo/agenda/" + t.id).then(charger); }
        };
        l.appendChild(x);
      }
      return l;
    }
    if (retard.length) {
      corps.appendChild(el("div", "nvJour r", "En retard"));
      retard.forEach(function (t) { corps.appendChild(ligne(t, true)); nb++; });
    }
    for (var n = 0; n < 7; n++) {
      var ds = dateTexte(plus(n)), lst = parJour[ds];
      if (!lst || !lst.length) { continue; }
      lst.sort(function (a, b) { var x = a.heure || "99:99", y = b.heure || "99:99"; return x < y ? -1 : (x > y ? 1 : 0); });
      corps.appendChild(el("div", "nvJour", libelle(ds, n)));
      lst.forEach(function (t) { corps.appendChild(ligne(t, false)); nb++; });
    }
    if (!nb) { corps.appendChild(el("p", "", tout ? "Rien de prévu cette semaine." : "Rien de prévu pour toi cette semaine.")).style.color = "#b9c4b8"; }
    // Planning des repas, après les tâches et événements
    if (window.Repas) { var sr = el("div"); corps.appendChild(sr); try { window.Repas.afficher(sr); } catch (e) {} }
  }

  // ---------- Son quand quelque chose de nouveau arrive (application ouverte) ----------
  function sonActif() { try { return localStorage.getItem("frigo_son") !== "off"; } catch (e) { return true; } }
  function jouerSon() {
    if (!sonActif()) { return; }
    try { var a = new Audio("son-notification.m4a"); var p = a.play(); if (p && p.catch) { p.catch(function () {}); } } catch (e) {}
    try { if (navigator.vibrate) { navigator.vibrate([120, 60, 120]); } } catch (e) {}
  }
  // Nouvelle tâche/événement pour moi, ou ma demande acceptée/terminée par quelqu'un d'autre.
  // La toute première lecture ne sonne pas (elle sert seulement à mémoriser ce qui existe déjà).
  function sonNouveautes() {
    var me = moi(); if (!me) { return; }
    var cle = "frigo_vus_" + me.id, vus = null, etat = {};
    try { vus = JSON.parse(sessionStorage.getItem(cle) || "null"); } catch (e) {}
    agenda.forEach(function (t) { etat[t.id] = t.statut || "ouverte"; });
    if (vus) {
      var sonne = false;
      agenda.forEach(function (t) {
        var avant = vus[t.id];
        if (avant === undefined) { if (t.de !== me.id && pourMoi(t) && t.statut !== "terminee") { sonne = true; } }
        else if (avant !== etat[t.id] && t.de === me.id && (etat[t.id] === "acceptee" || etat[t.id] === "terminee")) { sonne = true; }
      });
      if (sonne) { jouerSon(); }
    }
    try { sessionStorage.setItem(cle, JSON.stringify(etat)); } catch (e) {}
  }

  function charger() {
    if (!window.Profil) { return Promise.resolve(); }
    return window.Profil.db("GET", "/frigo/agenda").then(function (o) {
      agenda = Object.keys(o || {}).map(function (k) { var t = o[k]; t.id = k; return t; });
      sonNouveautes(); badge(); if (ouvert) { dessiner(); }
    }).catch(function () {});
  }
  // Hauteur du volet : 74 % de l'écran, corrigée si mobile.js a agrandi la page.
  function tailleFeuille() {
    var f = document.getElementById("nvFeuille"); if (!f) { return; }
    var z = parseFloat(document.documentElement.style.zoom) || 1;
    var h = (window.innerHeight || 600) * 0.74 / z;
    f.style.height = Math.round(h) + "px";
  }
  function basculer(v) {
    ouvert = v;
    if (v) { tailleFeuille(); }
    document.getElementById("nvFeuille").classList.toggle("on", v);
    document.getElementById("nvVoile").classList.toggle("on", v);
    if (v) {
      try { dessiner(); } catch (e) {
        var c = document.getElementById("nvCorps");
        if (c) { c.textContent = "Affichage impossible : " + (e && e.message ? e.message : e); c.style.color = "#e8573f"; }
      }
      charger();
    }
  }

  function init() {
    // Pages sans barre du bas (accueil, Mon Linge) : on garde seulement la surveillance des nouveautés (son).
    if (window.MF_SANS_BARRE) { charger(); setInterval(charger, 10000); return; }
    css();
    var page = location.pathname.split("/").pop() || "telephone.html";
    var items = [["telephone.html", "📷", "Scan"], ["frigo.html", "🧊", "Frigo"], [null, "🗓", "Semaine"], ["courses.html", "🛒", "Courses"], ["notifier.html", "🔔", "Notifier"]];
    var nav = el("nav"); nav.id = "nvBar";
    items.forEach(function (it) {
      var e = it[0] ? el("a") : el("button");
      if (it[0]) { e.href = it[0]; if (it[0] === page) { e.className = "on"; } }
      e.appendChild(el("span", "ic", it[1])); e.appendChild(el("span", "", it[2]));
      if (!it[0]) {
        var b = el("span"); b.id = "nvBadge"; e.appendChild(b);
        e.onclick = function () { basculer(!ouvert); };
      }
      nav.appendChild(e);
    });
    document.body.appendChild(nav);

    var voile = el("div"); voile.id = "nvVoile"; voile.onclick = function () { basculer(false); };
    var f = el("div"); f.id = "nvFeuille";
    f.appendChild(el("div", "nvPoignee"));
    var tete = el("div", "nvTete");
    tete.appendChild(el("b", "", "Cette semaine"));
    var bt = el("button", "", "Tout le monde");
    bt.onclick = function () { tout = !tout; bt.textContent = tout ? "Seulement moi" : "Tout le monde"; dessiner(); };
    var bf = el("button", "", "✕"); bf.onclick = function () { basculer(false); };
    tete.appendChild(bt); tete.appendChild(bf); f.appendChild(tete);
    var corps = el("div"); corps.id = "nvCorps"; f.appendChild(corps);
    document.body.appendChild(voile); document.body.appendChild(f);

    window.addEventListener("orientationchange", function () { setTimeout(tailleFeuille, 400); });
    window.addEventListener("resize", tailleFeuille);
    tailleFeuille();
    charger(); setInterval(charger, 10000);
  }

  window.Nav = { init: init, charger: charger, dateTexte: dateTexte, plus: plus, son: jouerSon };
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); } else { init(); }
})();
