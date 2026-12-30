# Biclou partout

Carte de mes sorties vélo : un seul monde, du pays à la rue, avec un brouillard qui recule là où j'ai roulé.

## Au quotidien

```
python3 atelier.py            # ouvre la carte sur http://localhost:8017
```

Bouton **Garmin** : récupère les nouvelles sorties. Pour le reste, glisser des GPX ou des photos sur la carte.
Une photo trouve sa place par sa position GPS, sinon par son heure ; déposée sur une sortie ouverte, elle y reste.

Chaque onglet a sa carte : **Accueil** colore les traces (bouton en bas de la carte : chaleur, date, altitude, pente, fantômes) et les rejoue dans l'ordre,
**Sorties** pose les bulles, **Cols** les cols, **Conquête** les cases, les lieux et les coffres.
La vignette en bas à gauche passe de l'exploration au plan. Les lieux à découvrir, tous des bâtiments ou des ouvrages, sont absents de la carte : une sortie à moins de 10 km les fait apparaître.

## L'atelier

`atelier.html` (**Carte | Atelier**, en haut) : le vélo en 3D, chaque pièce avec son âge et ses kilomètres.
À l'ouverture, seules les pièces à prévoir portent un point ; ouvrir une famille montre ses étiquettes, le bouton **Étiquettes** les montre toutes.
Toucher une pièce pour noter un changement (son compteur repart de zéro), un entretien, ou ajuster son repère d'usure.
Les flèches de chaque côté (ou ← →) passent d'un vélo à l'autre, dans l'ordre de `autres`, le vélo principal en dernier. Un vélo gardé à côté du principal a son propre carnet, sans kilomètres puisque les sorties ne disent pas lequel roulait : l'usure y suit seulement l'âge des pièces.
Les kilomètres viennent des sorties : chacune compte pour le vélo que j'avais ce jour-là, d'après les dates d'arrivée et de fin.
Ajouter d'anciennes sorties met donc tous les compteurs à jour.

Pour les trajets sans GPS, toucher le kilométrage en haut du panneau et recopier le compteur du vélo (le champ « Total km » de l'Edge) : c'est un relevé.
Ce que les sorties n'expliquent pas entre deux relevés est réparti jour par jour, et chaque pièce en prend sa part. Après le dernier relevé, seules les sorties s'ajoutent.
Un relevé est un total : importer une sortie en retard ou en relever un autre ne compte rien deux fois. Il se retire dans **Carnet**.
En haut de la carte, « en tout » ajoute ces kilomètres sans trace à ceux des sorties. Ceux des vélos gardés à côté du principal, inconnus, n'y sont pas.

Dans `data/velo.js`, `autres` liste les autres vélos, `usage` est la mention sous le nom (gravel, vélotaf…), `millesime` l'année du modèle, `modifie` la date d'une refonte, `raison` ce qui est arrivé à un vélo parti (perdu, vendu…), `depuis` et `fin` peuvent n'être qu'une année, `usure: false` (ou l'absence de `depuis`) montre les pièces d'un autre vélo sans âge ni carnet, `entre` marque une pose dont la date est approximative (`le` est alors le milieu),
et `sans_trace` les sorties sans GPS : absentes de la carte, mais leurs kilomètres comptent pour les pièces.

## La première fois

```
python3 atelier.py installer  # bibliothèques Garmin et photos, dans .libs/
python3 atelier.py garmin     # demande e-mail, mot de passe et code ; garde seulement un jeton dans ~/.garminconnect
```

Les sorties de 2021 à novembre 2024 viennent de ma montre Suunto (import unique du 27 décembre 2026, identifiants en `x…`).
Son altimètre se trompait : leur altitude et leur dénivelé sont calculés d'après le relief de la carte.

## Partager

**Envoyer sa carte :** onglet **Sorties > Partager**. Le bouton crée un petit fichier `carte-….json` à envoyer aux amis.
Il contient les traces entières, départs compris, et le vélo avec son carnet. C'est aussi la sauvegarde des deux pages.

**Ouvrir la carte d'un ami :** bouton **+ Carte d'un ami** en haut du panneau, ou glisser son fichier sur la carte. On passe ensuite de l'un à l'autre
avec **Moi | Léa | Ensemble**, et le **+** ajoute quelqu'un d'autre. Un nouvel envoi remplace l'ancien. Pour l'enlever : **Retirer cette carte**, en bas de son accueil.

**Le site pour les amis :**

```
python3 atelier.py essayer    # ouvre le site comme le verra un ami, sur http://localhost:8020
python3 atelier.py exporter   # prépare publication/, à déposer chez un hébergeur
```

Ce site ne contient aucune de mes sorties. Chacun y ajoute les siennes (GPX, FIT, TCX, ou l'archive zip de Garmin, Strava ou Suunto),
elles restent dans son navigateur. Pour changer d'appareil : **Partager > Créer ma carte à envoyer**, puis ouvrir ce fichier là-bas.
Pour y mettre les miennes : dans mon atelier, créer ma carte, puis l'ouvrir sur le site avec **Mes sorties** (ou **Atelier > Ma carte**).
Le site ne renvoie rien à mon atelier : je note mes entretiens ici, puis je refais le fichier. Entre deux carnets de vélo, le site garde le plus récent. Les sorties renommées et leurs notes suivent la même règle.
À refaire après de nouvelles sorties : seules les nouvelles s'ajoutent.
Les photos et la synchro Garmin n'existent qu'avec `atelier.py`.

**Mettre à jour le site en ligne,** après une modification du code (jamais nécessaire pour de nouvelles sorties) :

```
git add -A && git commit -m "Ce qui change" && git push
```

`.gitignore` écarte tout ce qui est personnel (sorties, vélo, photos, GPX d'origine) : seul le code irait dans un dépôt.

Pour publier quand même mes sorties, en lecture seule : `python3 atelier.py exporter --avec-mes-sorties`, après avoir créé `reglages.json` :

```json
{ "zones_privees": [ { "lat": 45.7600, "lon": 4.8350, "rayon": 500 } ] }
```

## Ce qu'il y a dans le dossier

| | |
|---|---|
| `data/sorties.js`, `data/velo.js`, `photos/`, `brut/` | mes données (à sauvegarder) |
| `js/carte.js` | le style, le relief continu et le brouillard |
| `js/jouets.js` | arbres, bateaux, nuages, et les lieux qui sortent de terre une fois découverts |
| `js/monuments.js` | les lieux à découvrir, de l’architecture uniquement ; en ajouter un = une ligne dans `LIEUX` |
| `js/jeu.js` | cases, cols, coffres : tout est recalculé à partir des sorties |
| `js/vues.js` | les affichages de l'accueil ; en ajouter un = une entrée dans `TOUS` |
| `js/app.js` | le carnet, les onglets, les marqueurs, la relecture et le film |
| `js/lecture.js` | lit GPX, FIT, TCX et zip dans le navigateur, avec les mêmes calculs que `atelier.py` |
| `js/carnets.js` | ce que garde le navigateur : mes sorties et les cartes des amis |
| `js/panneau.js` | le panneau repliable, commun aux deux pages |
| `js/entretien.js` | les pièces du vélo, leurs repères d'usure et le calcul des âges |
| `js/velo3d.js` | les vélos en 3D, pièce par pièce, en millimètres : l'outillage, le BMC et le Triban |
| `js/velos.js` | le Bianchi, le Rockrider, le Sunn et le Peugeot ; chacun donne ses cotes et monte ses propres pièces (`montage`) |
| `js/scene.js`, `js/atelier.js` | le décor et la caméra de l'atelier ; son panneau et ses étiquettes |
| `fond/` | relief, arbres, cols, lacs, rivières et grandes routes vus de loin, fabriqués une fois par `outils/fabriquer_fond.py` |
| `data/demo.js`, `photos/demo-*` | sorties d'exemple, cachées dès la première vraie sortie |

Données : relief Mapterhorn, routes OpenFreeMap / OpenStreetMap, cols OpenStreetMap.
