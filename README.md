# Biclou partout

*Bagnoles nulle part.*

**Ouvrir la carte : https://pupoff.github.io/biclou-partout/**

Une carte de France en relief où chaque sortie dissipe un peu de brouillard. Elle compte les cols franchis, les cases explorées, les lieux découverts et les records.

## Ajouter ses sorties

Bouton **Mes sorties**, puis au choix :

- des fichiers GPX, FIT ou TCX ;
- l'archive zip exportée depuis Garmin, Strava ou Suunto (les autres sports sont écartés).

Il n'y a pas de compte. Les sorties sont lues et gardées dans le navigateur, elles ne sont envoyées nulle part.

## L'atelier

La page **Atelier** montre son vélo en 3D, avec l'âge et les kilomètres de chaque pièce. On y donne le nom du vélo et sa date d'arrivée, puis on note les pièces changées et les entretiens. Les kilomètres viennent des sorties de la carte.

Six vélos existent en 3D : un BMC URS, un Triban GRVL, un Bianchi Mega Pro L, un Rockrider 5.1, un Sunn Maxe et un Peugeot Performance 5000.

## Partager

**Carte > Sorties > Partager** crée un fichier `carte-prenom.json` à envoyer à ses amis. Il contient les sorties et le carnet du vélo, et s'ouvre avec **Carte d'un ami**, depuis la carte ou depuis l'atelier.

Les traces y sont entières, donc aussi le lieu de départ. Il sert également de sauvegarde, ou à passer sur un autre appareil : là, l'ouvrir avec **Mes sorties**.

## Modifier le site

C'est un site statique, sans étape de construction.

1. Forker le dépôt.
2. Dans **Settings > Pages**, choisir la branche `main` et le dossier `/ (root)`.

Pour l'utiliser sur son ordinateur avec la synchro Garmin et les photos, lancer `python3 atelier.py`. Le détail est dans [LISEZMOI.md](LISEZMOI.md).

Ne pas mettre ses sorties dans un dépôt public : `.gitignore` les écarte déjà.

## Sources

Relief [Mapterhorn](https://mapterhorn.com), routes [OpenFreeMap](https://openfreemap.org), cols et routes © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright).
