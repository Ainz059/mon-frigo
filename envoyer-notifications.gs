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

function lireFirebase(chemin) {
  const r = UrlFetchApp.fetch(FIREBASE_N + chemin + ".json", { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) { return undefined; }   // erreur : on ne fait rien
  return JSON.parse(r.getContentText());                   // null si le dossier n'existe pas
}

function pousser(cibles, titre, texte) {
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
      url: SITE + "telephone.html"
    })
  });
  const code = r.getResponseCode();
  if (code < 200 || code >= 300) { console.error("OneSignal " + code + " : " + r.getContentText()); return false; }
  return true;   // même si personne n'est abonné : rien à renvoyer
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

    const agenda = lireFirebase("/frigo/agenda");
    if (!agenda) { return; }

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
        UrlFetchApp.fetch(FIREBASE_N + "/frigo/agenda/" + id + ".json", {
          method: "patch", contentType: "application/json", payload: JSON.stringify(maj), muteHttpExceptions: true
        });
      }
    });
  } finally {
    verrou.releaseLock();
  }
}
