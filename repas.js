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
  function planifier(ds, moment, nom, lien) {
    var id = ds + "_" + moment, v = { date: ds, moment: moment, nom: nom, deNom: moi() };
    if (lien) { v.url = lien; }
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
    var rec = el("button", "rpBtn alt", "📖 Recettes"); rec.onclick = function () { ouvrirRecettes(null); };
    var idees = el("button", "rpBtn", "💡 Idées"); idees.onclick = function () { ouvrirIdees(null, null); };
    t.appendChild(rec); t.appendChild(idees); conteneur.appendChild(t);
    for (var n = 0; n < 7; n++) {
      (function (n) {
        var ds = dateTexte(plus(n));
        var j = el("div", "rpJour"); j.appendChild(el("div", "j", libelleJour(n)));
        var ligne = el("div", "rpSlots");
        ["midi", "soir"].forEach(function (mo) {
          var r = cache.repas[ds + "_" + mo], b;
          if (r && r.nom) {
            b = el("button", "rpSlot plein"); b.appendChild(el("small", "", majuscule(mo))); b.appendChild(document.createTextNode(r.nom + (normaliserUrl(r.url) ? " 🔗" : "")));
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

    if (existant && normaliserUrl(existant.url)) {
      var lr = el("div", "rpLigne"), ouvrirR = el("a", "rpBtn alt", "📖 Ouvrir la recette");
      ouvrirR.href = normaliserUrl(existant.url); ouvrirR.target = "_blank"; ouvrirR.rel = "noopener noreferrer";
      ouvrirR.style.cssText = "display:block;text-align:center;text-decoration:none";
      lr.appendChild(ouvrirR); c.appendChild(lr);
    }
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


  // ====================================================================================
  //  Recettes enregistrées : liens (Marmiton, Facebook…) classés par catégorie
  //  Rangées dans /recettes (et NON dans /frigo) pour ne pas alourdir les lectures de la tablette.
  // ====================================================================================
  var CATEGORIES = ["Entrées", "Plats", "Soupes", "Desserts", "Apéro", "Autres"];
  var FRUITS = ["pomme", "poire", "citron", "fraise", "framboise", "abricot", "myrtille", "cerise", "banane", "orange", "peche", "prune", "mirabelle", "rhubarbe", "chocolat", "noix", "coco", "figue", "kiwi", "ananas", "mangue", "flan"];
  var MOTS_CAT = {
    "Soupes": ["soupe", "veloute", "potage", "bouillon", "gaspacho"],
    "Apéro": ["apero", "aperitif", "tapas", "houmous", "guacamole", "feuillete", "bouchee", "toast", "dip", "gougere", "accras", "cake sale", "mini quiche", "nems", "samoussa"],
    "Desserts": ["dessert", "gateau", "fondant", "brownie", "cookie", "mousse", "tiramisu", "flan", "crumble", "clafoutis", "crepe", "pancake", "glace", "sorbet", "chocolat", "charlotte", "panna cotta", "muffin", "madeleine", "brioche", "beignet", "macaron", "eclair", "profiterole", "compote", "salade de fruit", "riz au lait", "pain perdu", "galette des rois", "cheesecake", "cake", "sucre", "creme brulee", "creme caramel", "moelleux", "financier", "tarte tatin", "speculoos", "caramel", "gouter", "biscuit", "pate a crepe"],
    "Entrées": ["entree", "salade", "terrine", "verrine", "bruschetta", "tartare", "carpaccio", "taboule", "crudite", "oeuf mimosa", "oeufs mimosa"],
    "Plats": ["plat", "poulet", "boeuf", "porc", "veau", "agneau", "dinde", "viande", "steak", "saucisse", "poisson", "saumon", "cabillaud", "thon", "crevette", "pate", "riz", "gratin", "lasagne", "curry", "quiche", "pizza", "burger", "hachis", "ratatouille", "couscous", "risotto", "tajine", "roti", "gigot", "lardons", "pomme de terre", "omelette", "wrap", "sandwich", "nouille", "gnocchi", "chili", "bolognaise", "carbonara", "blanquette", "pot au feu", "cassoulet", "tartiflette", "raclette", "fondue", "paella", "lentille", "haricot", "tarte", "legume", "gambas", "brochette", "cuisse", "escalope", "filet", "jambon", "chou", "courgette", "aubergine", "epinard", "champignon"]
  };
  var RESEAUX = /(facebook|fb|instagram|tiktok|youtube|youtu|pinterest)\./;
  var SITES = { "marmiton.org": "Marmiton", "750g.com": "750g", "cuisineaz.com": "CuisineAZ", "ricardocuisine.com": "Ricardo", "facebook.com": "Facebook", "fb.com": "Facebook", "fb.watch": "Facebook",
    "instagram.com": "Instagram", "tiktok.com": "TikTok", "youtube.com": "YouTube", "youtu.be": "YouTube", "pinterest.com": "Pinterest", "pinterest.fr": "Pinterest", "cookpad.com": "Cookpad",
    "journaldesfemmes.fr": "Journal des Femmes", "chefsimon.com": "Chef Simon", "lesfoodies.com": "Les Foodies", "papillesetpupilles.fr": "Papilles et Pupilles" };
  var recettes = {};

  // Lien propre : http(s) uniquement, sans suivi publicitaire ni ancre. Renvoie "" si le lien n'est pas valable.
  function normaliserUrl(u) {
    u = String(u || "").replace(/^\s+|\s+$/g, "");
    if (!u) { return ""; }
    if (!/^https?:\/\//i.test(u)) { if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(u)) { u = "https://" + u; } else { return ""; } }
    try {
      var x = new URL(u);
      if (x.protocol !== "http:" && x.protocol !== "https:") { return ""; }
      x.hash = "";
      Array.from(x.searchParams.keys()).forEach(function (k) { if (/^(utm_|fbclid|igshid|mibextid|gclid)/i.test(k)) { x.searchParams.delete(k); } });
      return x.href.replace(/\/$/, "");
    } catch (e) { return ""; }
  }
  function domaine(url) {
    try {
      var h = new URL(url).hostname.replace(/^(www|m|fr|mobile|web)\./, ""), k;
      for (k in SITES) { if (h === k || h.slice(-(k.length + 1)) === "." + k) { return SITES[k]; } }
      return h;
    } catch (e) { return ""; }
  }
  // Mots de la fin de l'adresse (ex. marmiton : recette_gateau-au-chocolat_12345.aspx). Rien pour les réseaux sociaux.
  function motsUrl(url) {
    try {
      var u = new URL(url);
      if (RESEAUX.test(u.hostname + ".")) { return ""; }
      var segs = u.pathname.split("/").filter(Boolean);
      if (!segs.length) { return ""; }
      var s = decodeURIComponent(segs[segs.length - 1]).replace(/\.(aspx|html?|php)$/i, "").replace(/^recette[_-]/i, "");
      s = s.split("_").filter(function (p) { return /[a-z]{3}/i.test(p); }).join(" ");
      return s.replace(/-r\d+$/i, "").replace(/-\d+$/, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
    } catch (e) { return ""; }
  }
  function titreDepuisUrl(url) {
    var s = motsUrl(url);
    if (s.length < 5 || !/[a-z]{3}/i.test(s)) { return ""; }
    return majuscule(s);
  }
  // Catégorie proposée d'après le titre et les mots de l'adresse. Priorité : soupes, apéro, desserts, entrées, plats.
  function deviner(titre, url) {
    var t = mots(String(titre || "") + " " + motsUrl(url || ""));
    if (t.trim() === "") { return "Autres"; }
    if (t.indexOf(" tarte ") >= 0 && FRUITS.some(function (f) { return t.indexOf(mots(f)) >= 0; })) { return "Desserts"; }
    var ordre = ["Soupes", "Apéro", "Desserts", "Entrées", "Plats"], i, j;
    for (i = 0; i < ordre.length; i++) {
      for (j = 0; j < MOTS_CAT[ordre[i]].length; j++) { if (t.indexOf(mots(MOTS_CAT[ordre[i]][j])) >= 0) { return ordre[i]; } }
    }
    return "Autres";
  }
  function chargerRecettes() { return db("GET", "/recettes").then(function (r) { recettes = r || {}; }).catch(function () {}); }

  function ouvrirRecettes(prefill) {
    css();
    var c = modal("Recettes enregistrées");
    var info = el("div", "rpMsg"); info.style.display = "none"; c.appendChild(info);
    function message(t) { info.style.display = "block"; info.textContent = t; c.scrollTop = 0; }
    var edition = null, catChoisie = null, titreAuto = "", filtre = "Toutes";

    // ----- Formulaire d'ajout / de modification -----
    var form = el("div", "rpCarte");
    var titreForm = el("h3", "", "Ajouter une recette"); form.appendChild(titreForm);
    form.appendChild(el("div", "rpLbl", "Lien de la recette (Marmiton, Facebook…)"));
    var urlIn = el("input"); urlIn.type = "text"; urlIn.placeholder = "https://…"; urlIn.setAttribute("autocapitalize", "off"); urlIn.setAttribute("autocomplete", "off");
    var coller = el("button", "rpBtn alt", "📋 Coller le lien"); coller.style.cssText = "width:100%;margin-bottom:10px";
    form.appendChild(urlIn); form.appendChild(coller);
    form.appendChild(el("div", "rpLbl", "Nom de la recette"));
    var titreIn = el("input"); titreIn.type = "text"; titreIn.placeholder = "Ex : Gâteau au chocolat fondant"; form.appendChild(titreIn);
    form.appendChild(el("div", "rpLbl", "Catégorie"));
    var chipsCat = el("div", "rpChips"); form.appendChild(chipsCat);
    var aideCat = el("div", "rpDispo"); aideCat.style.marginBottom = "10px"; form.appendChild(aideCat);
    var lf = el("div", "rpLigne"), enreg = el("button", "rpBtn", "Enregistrer la recette"), annuler = el("button", "rpBtn alt", "Annuler");
    annuler.style.display = "none"; lf.appendChild(enreg); lf.appendChild(annuler); form.appendChild(lf);
    c.appendChild(form);

    function catEffective() { return catChoisie || deviner(titreIn.value, normaliserUrl(urlIn.value)); }
    function dessinerCats() {
      chipsCat.innerHTML = "";
      var cur = catEffective();
      CATEGORIES.forEach(function (k) {
        var b = el("button", "rpChip" + (k === cur ? " on" : ""), k); b.style.cssText = "padding:8px 14px;background:none";
        b.onclick = function () { catChoisie = k; dessinerCats(); };
        chipsCat.appendChild(b);
      });
      aideCat.textContent = catChoisie ? "Catégorie choisie par toi." : "Catégorie proposée d'après le nom et le lien : touche-en une autre pour la changer.";
    }
    function majTitreAuto() {
      var g = titreDepuisUrl(normaliserUrl(urlIn.value));
      if (!titreIn.value.trim() || titreIn.value === titreAuto) { titreIn.value = g; titreAuto = g; }
    }
    urlIn.oninput = function () { majTitreAuto(); dessinerCats(); };
    titreIn.oninput = dessinerCats;
    coller.onclick = function () {
      navigator.clipboard.readText().then(function (t) {
        var u = normaliserUrl((String(t).match(/https?:\/\/\S+/) || [t])[0]);
        if (!u) { message("Le presse-papiers ne contient pas de lien."); return; }
        urlIn.value = u; majTitreAuto(); dessinerCats();
      }).catch(function () { message("Collage impossible : colle le lien à la main dans le champ."); });
    };
    function vider() {
      edition = null; catChoisie = null; titreAuto = ""; urlIn.value = ""; titreIn.value = "";
      titreForm.textContent = "Ajouter une recette"; enreg.textContent = "Enregistrer la recette"; annuler.style.display = "none"; dessinerCats();
    }
    annuler.onclick = vider;
    enreg.onclick = function () {
      var u = normaliserUrl(urlIn.value), titre = titreIn.value.trim();
      if (!u) { message("Le lien n'est pas valide : il doit ressembler à https://www.marmiton.org/…"); return; }
      if (!titre) { message("Donne un nom à la recette."); return; }
      var doublon = Object.keys(recettes).filter(function (k) { return k !== edition && recettes[k] && normaliserUrl(recettes[k].url) === u; })[0];
      if (doublon) { message("Cette recette est déjà enregistrée : « " + recettes[doublon].titre + " »."); return; }
      var id = edition || ("r" + Date.now() + Math.floor(Math.random() * 1000)), cat = catEffective();
      var v = { titre: titre, url: u, cat: cat, cree: (edition && recettes[id] && recettes[id].cree) || Date.now(), deNom: moi() };
      recettes[id] = v;
      db("PUT", "/recettes/" + id, v).then(function () {
        message("Recette enregistrée : " + titre + " (" + cat + ")."); vider(); dessinerListe();
      }).catch(function () { message("Enregistrement impossible : vérifie la connexion."); });
    };

    // ----- Liste filtrée par catégorie -----
    var filtres = el("div", "rpChips"); filtres.style.marginTop = "6px"; c.appendChild(filtres);
    c.appendChild(el("div", "rpLbl", "Planifier les recettes pour"));
    var lp = el("div", "rpLigne"), selJ = el("select"), selM = el("select");
    for (var n = 0; n < 7; n++) { var o = el("option", "", libelleJour(n)); o.value = dateTexte(plus(n)); selJ.appendChild(o); }
    ["midi", "soir"].forEach(function (m) { var o = el("option", "", majuscule(m)); o.value = m; selM.appendChild(o); });
    var libre = premierCreneauLibre(); selJ.value = libre.ds; selM.value = libre.moment;
    lp.appendChild(selJ); lp.appendChild(selM); c.appendChild(lp);
    var liste = el("div"); liste.style.marginTop = "6px"; c.appendChild(liste);

    function dessinerListe() {
      var tous = Object.keys(recettes).filter(function (k) { return recettes[k] && recettes[k].titre && normaliserUrl(recettes[k].url); })
        .sort(function (a, b) { return (recettes[b].cree || 0) - (recettes[a].cree || 0); });
      filtres.innerHTML = "";
      ["Toutes"].concat(CATEGORIES).forEach(function (k) {
        var nb = k === "Toutes" ? tous.length : tous.filter(function (x) { return recettes[x].cat === k; }).length;
        if (k !== "Toutes" && !nb) { return; }
        var b = el("button", "rpChip" + (k === filtre ? " on" : ""), k + " (" + nb + ")"); b.style.cssText = "padding:8px 14px;background:none";
        b.onclick = function () { filtre = k; dessinerListe(); };
        filtres.appendChild(b);
      });
      liste.innerHTML = "";
      var vus = tous.filter(function (k) { return filtre === "Toutes" || recettes[k].cat === filtre; });
      if (!vus.length) {
        liste.appendChild(el("div", "rpLbl", tous.length ? "Aucune recette dans cette catégorie." : "Aucune recette enregistrée pour le moment. Ajoute ton premier lien ci-dessus."));
        return;
      }
      vus.forEach(function (id) {
        var r = recettes[id], k = el("div", "rpCarte");
        k.appendChild(el("h3", "", r.titre));
        k.appendChild(el("div", "rpDispo", domaine(r.url) + " · " + (r.cat || "Autres") + (r.deNom ? " · ajoutée par " + r.deNom : "")));
        var l1 = el("div", "rpLigne"), ouvrir = el("a", "rpBtn", "📖 Ouvrir");
        ouvrir.href = normaliserUrl(r.url); ouvrir.target = "_blank"; ouvrir.rel = "noopener noreferrer"; ouvrir.style.cssText = "display:block;text-align:center;text-decoration:none";
        var plan = el("button", "rpBtn alt", "Planifier");
        plan.onclick = function () {
          planifier(selJ.value, selM.value, r.titre, normaliserUrl(r.url)).then(function () {
            message("Planifié : " + r.titre + " (" + selJ.options[selJ.selectedIndex].text + ", " + selM.value + ").");
            dessiner();
          }).catch(function () { message("Enregistrement impossible : vérifie la connexion."); });
        };
        l1.appendChild(ouvrir); l1.appendChild(plan); k.appendChild(l1);
        var l2 = el("div", "rpLigne"), mod = el("button", "rpBtn alt", "✏️ Modifier"), sup = el("button", "rpBtn dan", "Supprimer");
        mod.onclick = function () {
          edition = id; urlIn.value = r.url; titreIn.value = r.titre; titreAuto = ""; catChoisie = r.cat || null;
          titreForm.textContent = "Modifier la recette"; enreg.textContent = "Enregistrer les changements"; annuler.style.display = "block";
          dessinerCats(); c.scrollTop = 0;
        };
        sup.onclick = function () {
          if (!confirm("Supprimer la recette « " + r.titre + " » ?")) { return; }
          delete recettes[id]; db("DELETE", "/recettes/" + id).catch(function () {}); dessinerListe();
        };
        l2.appendChild(mod); l2.appendChild(sup); k.appendChild(l2);
        liste.appendChild(k);
      });
    }

    if (prefill && prefill.url) {
      urlIn.value = normaliserUrl(prefill.url) || prefill.url;
      titreIn.value = prefill.titre || ""; majTitreAuto();
    }
    dessinerCats(); dessinerListe();
    chargerRecettes().then(dessinerListe);
  }

  window.Repas = { afficher: afficher, suggestions: suggestions, ouvrirRecettes: ouvrirRecettes,
    outils: { normaliserUrl: normaliserUrl, domaine: domaine, deviner: deviner, titreDepuisUrl: titreDepuisUrl } };
})();
