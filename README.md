# Mon Frigo

Tableau de bord de cuisine : météo de la semaine, tâches par jour et stock du frigo,
synchronisés entre la tablette et les téléphones grâce à Firebase Realtime Database.

## Fichiers
- `index.html` : page affichée sur la tablette (météo, tâches, stock avec + et −).
- `accueil.html` : page d'ouverture de l'application mobile (boutons Mon Frigo et Mon Linge).
- `linge.html` : Mon Linge : 6 paniers avec jauges et alerte « plein », assistant « Où ranger ce vêtement ? », guide pas à pas pour lancer la machine (cases obligatoires), minuteur partagé. Données sous `/linge` (paniers, reglages, machine, alertes).
- `images/linge/` : photos du guide (voir `LISEZMOI.txt` pour les noms exacts des fichiers).
- `telephone.html` : page de scan des codes-barres pour les téléphones.
- `admin.html` : gestion des profils et des codes PIN (à ouvrir depuis le PC).
- `profil.js` : écran « Qui es-tu ? », code PIN, photo de profil (partagé par les pages téléphone).
- `frigo.html` : « Dans mon frigo », stock complet avec quantités et seuils.
- `notifier.html` : envoyer une tâche ou un événement à tous ou à des profils.
- `juice.js` : animations et retours tactiles (écran d'accueil, transitions, confettis). Désactivable : Juice.off().
- `mobile.js` : corrige l'affichage quand Chrome est resté en « Version pour ordinateur » sur un téléphone.
- `repas.js` : planning des repas, plats enregistrés et idées de recettes (volet Semaine).
- Recettes enregistrées (liens Marmiton, Facebook…) : stockées dans la base sous `/recettes` (hors de `/frigo`, pour ne pas alourdir la tablette) ; gérées par `repas.js`.
- `recettes.js` : base de recettes simples (modifiable).
- `son-notification.m4a` : son joué à l'arrivée d'une tâche ou d'un événement (application ouverte, tablette).
- `nav.js` : barre du bas et volet « Cette semaine » des téléphones.
- `push.js` : notifications push (OneSignal) ; renseigner l'App ID en haut du fichier.
- `sw.js` : service worker (installation, cache, notifications).
- `envoyer-notifications.gs` : script Google Apps Script d'envoi des notifications (à coller sur script.google.com, pas à envoyer sur GitHub).
- `sync-agenda-google.gs` : script Google Apps Script (à coller sur script.google.com, pas à envoyer sur GitHub).
- `capture.html` : ajouter un produit aux courses à partir d'une image (capture d'écran, partage Android) avec lecture du nom (OCR).
- `courses.html` : liste de courses partagée et promos de la semaine.

## Réglages
Dans `index.html`, en haut du script, le bloc `CONFIG` contient :
- la latitude et la longitude pour la météo ;
- l'adresse de la base Firebase.

## Important
Ce dépôt est public : n'y écris jamais de mot de passe ni d'information personnelle.
La base ne contient que des noms de produits, des quantités et des tâches.

## Mettre à jour le site
Modifier le fichier, puis l'envoyer sur GitHub (commit + push).
Le site est mis à jour sur GitHub Pages au bout de quelques minutes.

## Sécurité : code famille
Toutes les données sont rangées dans la base Firebase sous un nœud secret `famille_<code>` (le code n'est jamais écrit dans GitHub).
- Chaque appareil demande le « Code famille » une seule fois (page admin, téléphones, tablette) et le garde en mémoire.
- Lien de partage pratique : `telephone.html#code=VOTRECODE` (le code est enregistré puis effacé de la barre d'adresse).
- Scripts Google : le code se met dans Paramètres du projet > Propriétés du script > `CODE_FAMILLE`.
- `migration-firebase.gs` sert une seule fois à copier les anciennes données ; à supprimer ensuite.

## Mon Linge : tri
L'assistant exige 4 critères (couleur, matière, symbole de lavage, symbole sèche-linge). La lecture d'étiquette lit seulement le texte, sur le téléphone, sans service d'IA externe. Les vêtements « sèche-linge interdit » sont comptés sous `/linge/sansseche` et rappelés à l'étape 5 du guide.
