# Carte de sorties vélo

**Ouvrir la carte : https://pupoff.github.io/carte-velo/**

Une carte de France en relief où chaque sortie dissipe un peu de brouillard. Elle compte les cols franchis, les cases explorées et les records.

## Ajouter ses sorties

Bouton **Mes sorties**, puis au choix :

- des fichiers GPX, FIT ou TCX ;
- l'archive zip exportée depuis Garmin, Strava ou Suunto (les autres sports sont écartés).

Il n'y a pas de compte. Les sorties sont lues et gardées dans le navigateur, elles ne sont envoyées nulle part.

## Partager sa carte

**Sorties > Partager** crée un fichier `carte-prenom.json` à envoyer à ses amis. Ils l'ouvrent sur le site et peuvent afficher les deux cartes ensemble.

Ce fichier contient les traces entières, donc aussi le lieu de départ. Il sert également de sauvegarde, ou à passer sur un autre appareil.

## Modifier le site

C'est un site statique, sans étape de construction.

1. Forker le dépôt.
2. Dans **Settings > Pages**, choisir la branche `main` et le dossier `/ (root)`.

Pour l'utiliser sur son ordinateur avec la synchro Garmin, les photos et le carnet d'entretien du vélo, lancer `python3 atelier.py`. Le détail est dans [LISEZMOI.md](LISEZMOI.md).

Ne pas mettre ses sorties dans un dépôt public : `.gitignore` les écarte déjà.

## Sources

Relief [Mapterhorn](https://mapterhorn.com), routes [OpenFreeMap](https://openfreemap.org), cols et routes © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright).
