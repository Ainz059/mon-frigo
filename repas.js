/* Mon Frigo - planning des repas, plats enregistrés et idées de recettes selon le stock.
   Nécessite profil.js, nav.js (volet Semaine) et recettes.js. */
(function () {
  "use strict";
  var JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  var MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var cache = { repas: {}, plats: {}, stock: {} };
  var conteneur = null, modalEl = null, cssOk = false;

  // ---------- Outils ----------
  function db(m, c, b) { return window.Profil.db(m, c, b); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dateTexte(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function plus(n) { var d = new Date(); d.setDate(d.getDate() + n); return d; }
  function libelleJour(n) {
    if (n === 0) { return "Aujourd'hui"; }
    if (n === 1) { return "Demain"; }
    var d = plus(n), t = JOURS[d.getDay()] + " " + d.getDate() + " " + MOIS[d.getMonth()];
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (txt !== undefined) { n.textContent = txt; }
    return n;
  }
  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/œ/g, "oe").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  }
  function singulier(m) { return m.length > 3 ? m.replace(/[sx]$/, "") : m; }
  function mots(s) { return " " + norm(s).split(" ").map(singulier).join(" ") + " "; }
  function slug(s) { return norm(s).replace(/ /g, "_").slice(0, 60) || "plat"; }
  function majuscule(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---------- Correspondance ingrédient / stock ----------
  function correspond(nomProduit, variante) {
    var p = mots(nomProduit), a = mots(variante);
    if (p.indexOf(a) < 0) { return false; }
    if (a === " pomme " && p.indexOf(" de terre ") >= 0) { return false; }   // « pomme » ne doit pas viser « pomme de terre »
    // « pâtes » (à cuire) ne doit pas viser une pâte à pizza, à tarte, brisée, feuilletée ou à tartiner
    if (a === " pate " && /(pizza|brisee|feuillete|tarte|sablee|tartiner)/.test(p)) { return false; }
    return true;
  }
  function disponible(stock, ingredient) {
    var variantes = ingredient.split("|"), cles = Object.keys(stock || {});
    for (var i = 0; i < cles.length; i++) {
      var p = stock[cles[i]];
      if (!p || !p.nom || !(p.qte > 0)) { continue; }
      for (var j = 0; j < variantes.length; j++) { if (correspond(p.nom, variantes[j])) { return true; } }
    }
    return false;
  }

  // Fonction pure (testable) : recettes proposées selon le stock.
  function suggestions(stock, plats, toutSeulement) {
    var base = (window.RECETTES || []).map(function (r) { return { n: r.n, i: r.i, e: r.e, perso: false }; });
    Object.keys(plats || {}).forEach(function (k) {
      var p = plats[k];
      if (!p || !p.nom || !p.ing) { return; }
      var ing = String(p.ing).split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      if (ing.length) { base.push({ n: p.nom, i: ing, e: "", perso: true }); }
    });
    var res = [];
    base.forEach(function (r) {
      var ok = [], manque = [];
      r.i.forEach(function (ing) {
        var nom = majuscule(ing.split("|")[0]);
        if (disponible(stock, ing)) { ok.push(nom); } else { manque.push(nom); }
      });
      if (ok.length < 1) { return; }
      if (manque.length > (toutSeulement ? 0 : 2)) { return; }
      res.push({ n: r.n, e: r.e, perso: r.perso, ok: ok, manque: manque });
    });
    res.sort(function (a, b) {
      if (a.manque.length !== b.manque.length) { return a.manque.length - b.manque.length; }
      if (a.ok.length !== b.ok.length) { return b.ok.length - a.ok.length; }
      return a.n < b.n ? -1 : 1;
    });
    return res;
  }

  // ---------- Styles ----------
  function css() {
    if (cssOk) { return; } cssOk = true;
    var s = document.createElement("style");
    s.textContent =
      ".rpTitre{display:flex;align-items:center;gap:8px;margin:22px 0 6px}.rpTitre b{flex:1;font-family:Georgia,serif;font-weight:normal;font-size:19px;color:#7fd1c0}" +
      ".rpBtn{border:0;border-radius:8px;background:#7fd1c0;color:#16221e;font-size:14px;padding:9px 11px;font-family:Arial,Helvetica,sans-serif}.rpBtn.alt{background:#2c463e;color:#edefe6}.rpBtn.dan{background:#e8573f;color:#fff}" +
      ".rpJour{border-top:1px solid #2c463e;padding:9px 0}.rpJour .j{font-size:14px;color:#b9c4b8;margin-bottom:6px}" +
      ".rpSlots{display:flex;gap:8px}.rpSlot{flex:1;text-align:left;border:1px dashed #2c463e;background:none;color:#b9c4b8;border-radius:8px;padding:9px;font-size:14px;font-family:Arial,Helvetica,sans-serif}" +
      ".rpSlot.plein{border:1px solid #7fd1c0;background:#1f322c;color:#edefe6}.rpSlot small{display:block;color:#7fd1c0;font-size:11px;margin-bottom:2px}" +
      ".rpModal{position:fixed;inset:0;z-index:900;background:#16221e;color:#edefe6;display:flex;flex-direction:column;font-family:Arial,Helvetica,sans-serif}" +
      ".rpTete{display:flex;align-items:center;padding:max(12px,env(safe-area-inset-top)) 14px 10px;border-bottom:1px solid #2c463e}.rpTete b{flex:1;font-family:Georgia,serif;font-weight:normal;font-size:20px;color:#7fd1c0}" +
      ".rpX{border:0;background:#2c463e;color:#edefe6;border-radius:8px;font-size:16px;padding:9px 12px}" +
      ".rpCorps{flex:1;overflow:auto;padding:14px 14px calc(24px + env(safe-area-inset-bottom))}" +
      ".rpCorps input[type=text],.rpCorps select{width:100%;font-size:17px;padding:11px;border:0;border-radius:6px;background:#edefe6;color:#16221e;margin-bottom:10px;box-sizing:border-box}" +
      ".rpLbl{font-size:13px;color:#b9c4b8;margin:10px 0 5px}" +
      ".rpChips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}.rpChip{display:flex;align-items:center;border:2px solid #2c463e;border-radius:20px;padding:0 0 0 12px;color:#edefe6;font-size:15px}" +
      ".rpChip span{padding:8px 0}.rpChip button{border:0;background:none;color:#b9c4b8;font-size:16px;padding:8px 12px}" +
      ".rpCarte{background:#1f322c;border-radius:10px;padding:12px;margin-bottom:12px}.rpCarte h3{margin:0 0 6px;font-size:17px;font-weight:normal;font-family:Georgia,serif}" +
      ".rpOk{color:#7fd1c0;font-size:14px}.rpManque{color:#e8573f;font-size:14px}.rpDispo{color:#b9c4b8;font-size:13px;margin:4px 0}" +
      ".rpCarte details{margin:8px 0;color:#edefe6;font-size:14px;line-height:1.45}.rpCarte summary{color:#7fd1c0}" +
      ".rpLigne{display:flex;gap:8px;margin-top:10px}.rpLigne>*{flex:1}" +
      ".rpMsg{background:#2c463e;border-left:5px solid #7fd1c0;border-radius:6px;padding:10px;margin-bottom:12px;font-size:14px}" +
      ".rpCoche{display:flex;align-items:center;gap:10px;margin:8px 0 14px;font-size:15px}.rpCoche input{width:22px;height:22px;margin:0}";
    document.head.appendChild(s);
  }

  // ---------- Fenêtres ----------
  function fermer() { if (modalEl && modalEl.parentNode) { modalEl.parentNode.removeChild(modalEl); } modalEl = null; }
  function modal(titre) {
    fermer();
    var o = el("div", "rpModal"), t = el("div", "rpTete");
    t.appendChild(el("b", "", titre));
    var x = el("button", "rpX", "✕"); x.onclick = fermer; t.appendChild(x);
    var c = el("div", "rpCorps"); o.appendChild(t); o.appendChild(c);
    document.body.appendChild(o); modalEl = o;
    return c;
  }

  // ---------- Données ----------
  function charger() {
    return Promise.all([db("GET", "/frigo/repas"), db("GET", "/frigo/plats"), db("GET", "/frigo/stock")]).then(function (r) {
      cache.repas = r[0] || {}; cache.plats = r[1] || {}; cache.stock = r[2] || {};
    }).catch(function () {});
  }
  function moi() { var m = window.Profil && window.Profil.courant(); return m ? m.nom : ""; }
  function planifier(ds, moment, nom) {
    var id = ds + "_" + moment, v = { date: ds, moment: moment, nom: nom, deNom: moi() };
    cache.repas[id] = v;
    return db("PUT", "/frigo/repas/" + id, v);
  }

  // ---------- Section du volet Semaine ----------
  function afficher(c) {
    css(); conteneur = c; dessiner();
    charger().then(dessiner);
  }
  function dessiner() {
    if (!conteneur || !conteneur.parentNode) { return; }
    conteneur.innerHTML = "";
    var t = el("div", "rpTitre"); t.appendChild(el("b", "", "🍽 Repas de la semaine"));
    var idees = el("button", "rpBtn", "💡 Idées"); idees.onclick = function () { ouvrirIdees(null, null); };
    t.appendChild(idees); conteneur.appendChild(t);
    for (var n = 0; n < 7; n++) {
      (function (n) {
        var ds = dateTexte(plus(n));
        var j = el("div", "rpJour"); j.appendChild(el("div", "j", libelleJour(n)));
        var ligne = el("div", "rpSlots");
        ["midi", "soir"].forEach(function (mo) {
          var r = cache.repas[ds + "_" + mo], b;
          if (r && r.nom) {
            b = el("button", "rpSlot plein"); b.appendChild(el("small", "", majuscule(mo))); b.appendChild(document.createTextNode(r.nom));
          } else { b = el("button", "rpSlot", "+ " + majuscule(mo)); }
          b.onclick = function () { ouvrirAjout(ds, mo, n); };
          ligne.appendChild(b);
        });
        j.appendChild(ligne); conteneur.appendChild(j);
      })(n);
    }
  }

  // ---------- Ajouter / modifier un repas ----------
  function ouvrirAjout(ds, moment, n) {
    var existant = cache.repas[ds + "_" + moment];
    var c = modal(libelleJour(n) + " · " + majuscule(moment));
    var info = el("div", "rpMsg"); info.style.display = "none"; c.appendChild(info);

    c.appendChild(el("div", "rpLbl", "Nom du repas"));
    var nom = el("input"); nom.type = "text"; nom.placeholder = "Ex : Lasagnes"; nom.value = existant ? existant.nom : ""; c.appendChild(nom);

    var plats = Object.keys(cache.plats).filter(function (k) { return cache.plats[k] && cache.plats[k].nom; })
      .sort(function (a, b) { return cache.plats[a].nom < cache.plats[b].nom ? -1 : 1; });
    c.appendChild(el("div", "rpLbl", "Mes plats enregistrés (touche pour le remettre)"));
    var chips = el("div", "rpChips"); c.appendChild(chips);
    var ing = el("input"); ing.type = "text"; ing.placeholder = "Ex : pâtes, viande hachée, tomates";
    function dessinerChips() {
      chips.innerHTML = "";
      var ks = Object.keys(cache.plats).filter(function (k) { return cache.plats[k] && cache.plats[k].nom; })
        .sort(function (a, b) { return cache.plats[a].nom < cache.plats[b].nom ? -1 : 1; });
      if (!ks.length) { chips.appendChild(el("div", "rpLbl", "Aucun plat enregistré pour le moment.")); }
      ks.forEach(function (k) {
        var p = cache.plats[k], ch = el("div", "rpChip"), s = el("span", "", p.nom);
        s.onclick = function () { nom.value = p.nom; ing.value = p.ing || ""; };
        var x = el("button", "", "✕");
        x.onclick = function () {
          if (!confirm("Supprimer « " + p.nom + " » de tes plats enregistrés ?")) { return; }
          delete cache.plats[k]; db("DELETE", "/frigo/plats/" + k).catch(function () {}); dessinerChips();
        };
        ch.appendChild(s); ch.appendChild(x); chips.appendChild(ch);
      });
    }
    dessinerChips();

    c.appendChild(el("div", "rpLbl", "Ingrédients (facultatif, séparés par des virgules) : sert aux idées de recettes"));
    c.appendChild(ing);
    var coche = el("label", "rpCoche"), cb = el("input"); cb.type = "checkbox"; cb.checked = true;
    coche.appendChild(cb); coche.appendChild(document.createTextNode("Enregistrer ce plat pour le remettre facilement")); c.appendChild(coche);

    var l1 = el("div", "rpLigne");
    var ok = el("button", "rpBtn", existant ? "Modifier le repas" : "Ajouter au planning");
    ok.onclick = function () {
      var nm = nom.value.trim();
      if (!nm) { info.style.display = "block"; info.textContent = "Écris le nom du repas."; return; }
      var travail = [planifier(ds, moment, nm)];
      if (cb.checked) {
        var id = slug(nm), v = { nom: nm, ing: ing.value.trim() };
        cache.plats[id] = v; travail.push(db("PUT", "/frigo/plats/" + id, v));
      }
      Promise.all(travail).then(function () { fermer(); dessiner(); })
        .catch(function () { info.style.display = "block"; info.textContent = "Enregistrement impossible : vérifie la connexion."; });
    };
    var id2 = el("button", "rpBtn alt", "💡 Idées de recettes");
    id2.onclick = function () { ouvrirIdees(ds, moment); };
    l1.appendChild(ok); l1.appendChild(id2); c.appendChild(l1);

    if (existant) {
      var l2 = el("div", "rpLigne"), ret = el("button", "rpBtn dan", "Retirer ce repas");
      ret.onclick = function () {
        delete cache.repas[ds + "_" + moment];
        db("DELETE", "/frigo/repas/" + ds + "_" + moment).catch(function () {});
        fermer(); dessiner();
      };
      l2.appendChild(ret); c.appendChild(l2);
    }
    setTimeout(function () { nom.focus(); }, 50);
  }

  // ---------- Idées de recettes ----------
  function premierCreneauLibre() {
    for (var n = 0; n < 7; n++) {
      var ds = dateTexte(plus(n));
      var m = ["midi", "soir"];
      for (var k = 0; k < 2; k++) { if (!cache.repas[ds + "_" + m[k]]) { return { ds: ds, moment: m[k] }; } }
    }
    return { ds: dateTexte(plus(0)), moment: "soir" };
  }
  function ajouterAuxCourses(manque, recette) {
    return db("GET", "/frigo/courses").then(function (cs) {
      cs = cs || {};
      var deja = Object.keys(cs).filter(function (k) { return cs[k] && !cs[k].fait; }).map(function (k) { return norm(cs[k].texte); });
      var aAjouter = manque.filter(function (m) {
        var x = norm(m); return !deja.some(function (d) { return d.indexOf(x) === 0; });
      });
      return Promise.all(aAjouter.map(function (m, i) {
        var id = "i" + Date.now() + i + Math.floor(Math.random() * 1000);
        return db("PUT", "/frigo/courses/" + id, { texte: m + " (pour " + recette + ")", fait: false });
      })).then(function () { return aAjouter.length; });
    });
  }
  function ouvrirIdees(ds0, mo0) {
    var c = modal("Idées de recettes");
    var info = el("div", "rpMsg"); info.style.display = "none"; c.appendChild(info);
    var libre = (ds0 && mo0) ? { ds: ds0, moment: mo0 } : premierCreneauLibre();

    c.appendChild(el("div", "rpLbl", "Planifier pour"));
    var ligne = el("div", "rpLigne"), selJ = el("select"), selM = el("select");
    for (var n = 0; n < 7; n++) { var o = el("option", "", libelleJour(n)); o.value = dateTexte(plus(n)); selJ.appendChild(o); }
    ["midi", "soir"].forEach(function (m) { var o = el("option", "", majuscule(m)); o.value = m; selM.appendChild(o); });
    selJ.value = libre.ds; selM.value = libre.moment;
    ligne.appendChild(selJ); ligne.appendChild(selM); c.appendChild(ligne);

    var coche = el("label", "rpCoche"), cb = el("input"); cb.type = "checkbox";
    coche.appendChild(cb); coche.appendChild(document.createTextNode("Seulement les recettes où j'ai tout")); c.appendChild(coche);
    var liste = el("div"); c.appendChild(liste);

    function message(t) { info.style.display = "block"; info.textContent = t; c.scrollTop = 0; }
    function dessinerListe() {
      liste.innerHTML = "";
      var rs = suggestions(cache.stock, cache.plats, cb.checked).slice(0, 15);
      if (!rs.length) {
        liste.appendChild(el("div", "rpLbl", cb.checked
          ? "Aucune recette complète avec ton stock actuel. Décoche la case pour voir celles où il manque peu d'ingrédients."
          : "Aucune idée pour le moment. Ajoute des produits à ton stock, ou enregistre tes plats avec leurs ingrédients."));
        return;
      }
      rs.forEach(function (r) {
        var k = el("div", "rpCarte");
        k.appendChild(el("h3", "", r.n + (r.perso ? " ⭐" : "")));
        k.appendChild(el("div", r.manque.length ? "rpManque" : "rpOk", r.manque.length ? "Il manque : " + r.manque.join(", ") : "✓ Tu as tout ce qu'il faut"));
        k.appendChild(el("div", "rpDispo", "Dans ton frigo : " + r.ok.join(", ")));
        if (r.e) { var d = el("details"); d.appendChild(el("summary", "", "Préparation")); d.appendChild(el("p", "", r.e)); k.appendChild(d); }
        var l = el("div", "rpLigne");
        var p = el("button", "rpBtn", "Planifier");
        p.onclick = function () {
          var jour = selJ.value, mo = selM.value;
          planifier(jour, mo, r.n).then(function () {
            message("Planifié : " + r.n + " (" + selJ.options[selJ.selectedIndex].text + ", " + mo + ").");
            dessiner();
          }).catch(function () { message("Enregistrement impossible : vérifie la connexion."); });
        };
        l.appendChild(p);
        if (r.manque.length) {
          var a = el("button", "rpBtn alt", "Courses");
          a.onclick = function () {
            ajouterAuxCourses(r.manque, r.n).then(function (nb) {
              message(nb ? nb + " article(s) ajouté(s) à la liste de courses." : "Déjà dans ta liste de courses.");
            }).catch(function () { message("Ajout impossible : vérifie la connexion."); });
          };
          l.appendChild(a);
        }
        k.appendChild(l); liste.appendChild(k);
      });
    }
    cb.onchange = dessinerListe;
    dessinerListe();
    charger().then(dessinerListe);   // met à jour avec le stock le plus récent
  }

  window.Repas = { afficher: afficher, suggestions: suggestions };
})();
