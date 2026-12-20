/**
 * Mon Frigo : envoi des notifications push (OneSignal).
 * A coller comme DEUXIEME fichier du même projet Apps Script que sync-agenda-google.gs.
 *
 * Clés secrètes : NE PAS les écrire dans ce fichier. Elles se saisissent dans
 * Paramètres du projet > Propriétés du script :
 *   ONESIGNAL_APP_ID   = l'App ID OneSignal
 *   ONESIGNAL_API_KEY  = la clé "REST API Key" de OneSignal
 */

// ---- A MODIFIER SI BESOIN ----
const FIREBASE_N = "https://mon-frigo-e5fa5-default-rtdb.europe-west1.firebasedatabase.app";
const SITE = "https://ainz059.github.io/mon-frigo/";
const AGE_MAX_JOURS = 2;   // on n'envoie pas de notification pour des éléments plus anciens

/** A lancer UNE fois à la main : programme la vérification toutes les minutes. */
function installerNotifications() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "envoyerNotifications") { ScriptApp.deleteTrigger(t); }
  });
  ScriptApp.newTrigger("envoyerNotifications").timeBased().everyMinutes(1).create();
  envoyerNotifications();
}

/** Chemin sécurisé : les données sont rangées sous /famille_<CODE> (propriété du script CODE_FAMILLE). */
function racineN() {
  const brut = PropertiesService.getScriptProperties().getProperty("CODE_FAMILLE");
  const code = String(brut === null ? "" : brut).replace(/^\s+|\s+$/g, "").replace(/^famille_/, "");
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) { throw new Error("Propriété CODE_FAMILLE absente ou invalide (16 à 64 caractères : lettres, chiffres, - et _)."); }
  return "/famille_" + code;
}

function lireFirebase(chemin) {
  const r = UrlFetchApp.fetch(FIREBASE_N + racineN() + chemin + ".json", { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) {   // erreur : on ne fait rien
    console.error("Lecture de " + chemin + " impossible (HTTP " + r.getResponseCode() + ") : règles Firebase ou CODE_FAMILLE incorrect ?");
    return undefined;
  }
  return JSON.parse(r.getContentText());                   // null si le dossier n'existe pas
}

function pousser(cibles, titre, texte, page) {
  const p = PropertiesService.getScriptProperties();
  const appId = p.getProperty("ONESIGNAL_APP_ID"), cle = p.getProperty("ONESIGNAL_API_KEY");
  const r = UrlFetchApp.fetch("https://api.onesignal.com/notifications", {
    method: "post",
    contentType: "application/json; charset=utf-8",
    headers: { Authorization: "key " + cle },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      app_id: appId,
      target_channel: "push",
      include_aliases: { external_id: cibles },
      headings: { en: titre },
      contents: { en: texte },
      url: SITE + (page || "telephone.html")
    })
  });
  const code = r.getResponseCode();
  if (code < 200 || code >= 300) { console.error("OneSignal " + code + " : " + r.getContentText()); return false; }
  return true;   // même si personne n'est abonné : rien à renvoyer
}

// ---------- Mon Linge : panier plein et machine terminée ----------
const NOMS_LINGE = { p1: "Blanc & Très Clair", p2: "Foncé (Coton & Jeans)", p3: "Couleurs Vives & Chaudes", p4: "Synthétique & Sport", p5: "Délicat & Laine", p6: "Linge de maison & Serviettes" };
const SEUIL_LINGE = 12;
const A_ETENDRE = { p4: true, p5: true };   // ces paniers ne vont pas au sèche-linge

function ecrireLinge(methode, chemin, corps) {
  UrlFetchApp.fetch(FIREBASE_N + racineN() + chemin + ".json", { method: methode, contentType: "application/json", payload: JSON.stringify(corps), muteHttpExceptions: true });
}

function notificationsLinge() {
  const linge = lireFirebase("/linge");
  if (!linge) { return; }
  const reglages = linge.reglages || {}, paniers = linge.paniers || {}, seuils = reglages.seuils || {}, alertes = linge.alertes || {}, dest = reglages.destinataires;
  let tous = null;
  function cibles() {
    if (!dest || dest.tous || !Object.keys(dest).some(function (k) { return dest[k]; })) {
      if (tous === null) { tous = Object.keys(lireFirebase("/profils/liste") || {}); }
      return tous;
    }
    return Object.keys(dest).filter(function (k) { return k !== "tous" && dest[k]; });
  }

  // 1) Un panier vient d'atteindre son seuil « plein » : une seule notification, puis on réarme quand il repasse sous le seuil
  const maj = {};
  Object.keys(NOMS_LINGE).forEach(function (k) {
    const nb = Number(paniers[k]) || 0, s = Number(seuils[k]) > 0 ? Number(seuils[k]) : SEUIL_LINGE;
    if (nb >= s && !alertes[k]) {
      const c = cibles();
      const ok = c.length ? pousser(c, "🧺 Panier " + k.slice(1) + " plein", NOMS_LINGE[k] + " : " + nb + " / " + s + " vêtements. Machine à lancer !", "linge.html") : true;
      if (ok) { maj[k] = true; }
    } else if (nb < s && alertes[k]) { maj[k] = false; }
  });
  if (Object.keys(maj).length) { ecrireLinge("patch", "/linge/alertes", maj); }

  // 2) Le minuteur de la machine est arrivé à son terme
  const m = linge.machine;
  if (m && m.fin && !m.notifie && Date.now() >= m.fin) {
    let ok = true;
    if (Date.now() - m.fin < 12 * 3600000) {   // un vieux minuteur oublié ne déclenche pas de notification
      const k = "p" + (m.panier || 1), nom = NOMS_LINGE[k] || "";
      const titre = m.etape === "sechage" ? "✅ Séchage terminé · Panier " + (m.panier || 1) : "✅ Lavage terminé · Panier " + (m.panier || 1);
      const suite = m.etape === "sechage" ? "Le linge est prêt à sortir du sèche-linge."
        : (A_ETENDRE[k] ? "À sortir et à étendre (pas de sèche-linge)." : "À sortir : direction le sèche-linge.");
      const c = cibles();
      ok = c.length ? pousser(c, titre, nom + " — " + suite, "linge.html") : true;
    }
    if (ok) { ecrireLinge("patch", "/linge/machine", { notifie: true }); }
  }
}

function quand(t) {
  const p = String(t.date || "").split("-");
  let s = p.length === 3 ? "le " + p[2] + "/" + p[1] : "";
  if (t.heure) { s += " à " + t.heure; }
  return s;
}

function envoyerNotifications() {
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20000)) { return; }
  try {
    const props = PropertiesService.getScriptProperties();
    if (!props.getProperty("ONESIGNAL_APP_ID") || !props.getProperty("ONESIGNAL_API_KEY")) { return; }

    try { notificationsLinge(); } catch (e) { console.error("Linge : " + e.message); }   // n'empêche jamais les notifications des tâches

    const agenda = lireFirebase("/frigo/agenda");
    if (!agenda) { return; }   // vide ou illisible (l'erreur éventuelle est déjà écrite dans le journal)

    // Qu'y a-t-il à envoyer ?
    const limite = Date.now() - AGE_MAX_JOURS * 86400000;
    const taches = [];
    Object.keys(agenda).forEach(function (id) {
      const t = agenda[id];
      if (!t) { return; }
      const nouveau = !t.notifie;
      const accepte = t.statut === "acceptee" && !t.notifAcc && t.de;
      const termine = t.statut === "terminee" && !t.notifFin && t.de && t.parNom;
      if (nouveau || accepte || termine) { taches.push(id); }
    });
    if (!taches.length) { return; }

    const profils = lireFirebase("/profils/liste");
    if (profils === undefined) { return; }
    const tous = Object.keys(profils || {});

    taches.forEach(function (id) {
      const t = agenda[id], maj = {};
      const recent = (t.cree || 0) > limite;

      // 1) Nouvelle tâche ou nouvel événement
      if (!t.notifie) {
        let ok = true;
        if (recent) {
          let cibles = (t.pour && t.pour.tous) ? tous : Object.keys(t.pour || {});
          cibles = cibles.filter(function (c) { return c !== t.de && c !== "tous"; });
          if (cibles.length) {
            const quoi = t.type === "evenement" ? "Nouvel événement" : "Nouvelle tâche";
            const titre = (t.urgent ? "▲ URGENT · " : "") + quoi + (t.deNom ? " de " + t.deNom : "");
            ok = pousser(cibles, titre, t.texte + (quand(t) ? " (" + quand(t) + ")" : ""));
          }
        }
        if (ok) { maj.notifie = true; }
      }
      // 2) Quelqu'un a accepté la tâche -> on prévient celui qui l'a demandée
      if (t.statut === "acceptee" && !t.notifAcc && t.de) {
        const ok = recent ? pousser([t.de], (t.parNom || "Quelqu'un") + " a accepté la tâche", t.texte) : true;
        if (ok) { maj.notifAcc = true; }
      }
      // 3) La tâche est terminée -> on prévient celui qui l'a demandée
      if (t.statut === "terminee" && !t.notifFin && t.de && t.parNom) {
        const ok = recent ? pousser([t.de], t.parNom + " a terminé la tâche", t.texte) : true;
        if (ok) { maj.notifFin = true; }
      }

      if (Object.keys(maj).length) {
        UrlFetchApp.fetch(FIREBASE_N + racineN() + "/frigo/agenda/" + id + ".json", {
          method: "patch", contentType: "application/json", payload: JSON.stringify(maj), muteHttpExceptions: true
        });
      }
    });
  } finally {
    verrou.releaseLock();
  }
}
