# Jeu iso — RPG tactique isométrique (lot 1)

RPG tactique isométrique au tour par tour, multijoueur à terme, sur les règles de Pathfinder 2e Remaster (licence ORC).

**Lot 1** : une carte isométrique jouable en solo, avec hauteurs, escaliers et pont. On déplace au clic un groupe de 4 personnages et on passe d'une carte à l'autre. Il n'y a encore ni réseau ni combat.

## Lancer le jeu

Prérequis : **Node.js 22.18 ou plus récent** (il exécute directement le TypeScript du script de cartes).

| Commande            | Effet                                                                      |
| ------------------- | -------------------------------------------------------------------------- |
| `npm install`       | Installe les dépendances (une seule fois)                                  |
| `npm run dev`       | Lance le jeu en développement sur http://localhost:5173                    |
| `npm test`          | Lance les tests unitaires (Vitest)                                         |
| `npm run build`     | Produit le dossier `dist`, autonome, à servir comme site statique          |
| `npm run preview`   | Sert le dossier `dist` en local pour le vérifier                           |
| `npm run lint`      | ESLint + Prettier (interdit notamment tout import de Phaser dans `shared`) |
| `npm run typecheck` | Vérifie les types de tout le dépôt (TypeScript strict)                     |
| `npm run maps`      | Régénère les deux cartes de test (`packages/client/public/maps`)           |

## Commandes de jeu

| Action                                     | Commande                                                 |
| ------------------------------------------ | -------------------------------------------------------- |
| Déplacer la sélection                      | Clic gauche sur une case                                 |
| Sélectionner un personnage                 | Clic sur son pion ou son portrait, ou touches 1 à 4      |
| Ajouter / retirer de la sélection          | Maj + clic, ou Maj + 1 à 4                               |
| Tout le groupe                             | A (le personnage sélectionné en premier reste le meneur) |
| Centrer la caméra sur la sélection         | Espace                                                   |
| Déplacer la caméra                         | ZQSD, flèches, ou clic droit glissé                      |
| Zoom (0,5 à 2)                             | Molette                                                  |
| Grille de debug (hauteur, couche, terrain) | G (ou F1)                                                |
| Compteur d'images par seconde              | P (ou F2)                                                |

Au survol, le chemin du premier personnage sélectionné est tracé avec son coût, par exemple « 35 ft · 2 actions Marcher ». Une case inaccessible apparaît en rouge. Avec plusieurs personnages sélectionnés, le premier va sur la case visée et les autres sur les cases libres les plus proches.

Codes de la grille de debug : chiffre = hauteur z, P = pont (couche 1), X = bloquée, E = escalier, B = boue (difficile), R = ronces (très difficile), T = transition.

## Structure du dépôt

```
jeu-iso/
├─ packages/
│  ├─ shared/        logique pure, sans Phaser (réutilisée telle quelle par le futur serveur)
│  │  ├─ src/grid/          types, projection, index des cases, voisinage, lecture/écriture .tmj
│  │  ├─ src/pathfinding/   A* (états case + parité des diagonales), Dijkstra de référence, tas
│  │  ├─ src/rules/         movement.ts : mesure du déplacement PF2e
│  │  ├─ src/state/         GameState, Intent, applyIntent, formation de groupe, état initial
│  │  ├─ src/maps/          description en code des deux cartes de test
│  │  └─ test/              tests Vitest
│  └─ client/        Phaser 3 + Vite : affiche l'état et envoie des intentions
│     ├─ src/scenes/        BootScene (chargement), WorldScene (monde), UIScene (interface)
│     ├─ src/render/        textures générées, blocs, pions, silhouettes, chemin, debug
│     ├─ src/input/         caméra, raccourcis clavier
│     └─ public/maps/       exterieur.tmj, interieur.tmj et images de tuiles pour Tiled
└─ tools/gen-test-maps.ts   génère les cartes de test
```

Principe : le client n'applique jamais lui-même une règle. Il envoie une intention à `applyIntent(state, intent, world)` (paquet `shared`), qui la valide et renvoie le nouvel état. `world` contient les cartes indexées, qui ne font pas partie de l'état. Le `GameState` est entièrement sérialisable en JSON.

## Règles de déplacement (Pathfinder 2e Remaster, Player Core)

| Règle                  | Valeur                                                              |
| ---------------------- | ------------------------------------------------------------------- |
| Case                   | 5 ft (1,5 m)                                                        |
| Directions             | 8                                                                   |
| Diagonales             | La 1re compte 5 ft, la 2e 10 ft, puis alternance sur tout le trajet |
| Terrain difficile      | +5 ft par case entrée                                               |
| Terrain très difficile | +10 ft par case entrée (sans majoration en diagonale)               |
| Vitesse par défaut     | 25 ft                                                               |
| Actions Marcher        | ceil(coût / vitesse) ; hors combat, aucune limite de distance       |
| Alliés                 | Leurs cases se traversent, mais on ne peut pas y finir              |

Référence : chapitre « Movement » du Player Core, consultable sur Archives of Nethys (2e.aonprd.com).

## Ajouter une carte Tiled

1. Dans Tiled, créez une carte **isométrique**, tuiles de **64 × 32 px**, format des calques **CSV**, taille finie.
2. Ajoutez une propriété de carte `id` (texte), par exemple `taverne`.
3. Créez les calques suivants (noms exacts) :

| Calque        | Type   | Contenu                                                                  |
| ------------- | ------ | ------------------------------------------------------------------------ |
| `sol`         | Tuiles | Une tuile = une case existe à cet endroit                                |
| `hauteur`     | Tuiles | Tuile portant une propriété entière `z` (0 à 7)                          |
| `bloque`      | Tuiles | Toute tuile présente = case non praticable                               |
| `terrain`     | Tuiles | Propriété `terrain` : `difficult` ou `greaterDifficult`                  |
| `escaliers`   | Tuiles | Toute tuile présente = escalier (autorise un changement de hauteur de 1) |
| `pont`        | Tuiles | Cases de couche 1 (au-dessus du sol), propriété `z` de la tuile          |
| `transitions` | Objets | Rectangles avec les propriétés `id`, `targetMap`, `targetSpawn`          |
| `spawns`      | Objets | Points nommés (`depart`, `porte_entree`…)                                |

4. **Incorporez les jeux de tuiles** à la carte (dans Tiled : jeu de tuiles → « Incorporer dans la carte »). Les jeux de tuiles externes ne sont pas lus.
5. Exportez au format JSON (`.tmj`) dans `packages/client/public/maps/`.
6. Ajoutez l'id de la carte dans `MAP_FILES` et son nom dans `MAP_LABELS` (`packages/client/src/config.ts`).

Le plus simple est de partir d'une carte existante : ouvrez `exterieur.tmj` dans Tiled, les images de `maps/tuiles/` affichent hauteurs et marqueurs. Si une carte ne respecte pas la convention, le jeu affiche au chargement un message qui explique le problème.

Attention : les deux cartes de test sont générées par `npm run maps` à partir de `packages/shared/src/maps/testMaps.ts`. Une modification faite dans Tiled sur ces deux fichiers serait écrasée à la prochaine génération ; enregistrez plutôt une nouvelle carte.

## Hypothèses retenues au lot 1

| Hypothèse                   | Valeur retenue                                                               | À revoir au lot |
| --------------------------- | ---------------------------------------------------------------------------- | --------------- |
| Hauteur d'un niveau z       | Purement visuelle (16 px), sans équivalent en pieds                          | 2 (chute, saut) |
| Coût d'un escalier          | Terrain normal                                                               | 2               |
| Sens des escaliers          | Aucun : une marche se prend par n'importe quel côté                          | 2               |
| Diagonale qui coupe un coin | Interdite si l'une des deux cases longées n'est pas reliée (mur ou dénivelé) | 2               |
| Cases des alliés            | Traversables, pas de fin de trajet dessus                                    | 2               |
| Formation de groupe         | Cases libres classées par coût de chemin depuis la cible                     | 5               |
| Transition                  | Emmène les 4 personnages ; le déclencheur sur le spawn, les autres autour    | 4               |
| Signature d'applyIntent     | `applyIntent(state, intent, world)` : les cartes ne sont pas dans l'état     | 3               |
| Heuristique de l'A*         | `5 × (max + floor((min + p) / 2))`, p = parité : cohérente, donc optimale    | —               |
| Sélection dans le GameState | Une seule sélection partagée                                                 | 4               |
| Version du moteur           | Phaser 3.90.0, jamais Phaser 4                                               | —               |

## Mise en ligne sur Render (site statique)

Dans Render : **New → Static Site**, choisissez ce dépôt, puis :

| Réglage           | Valeur                    |
| ----------------- | ------------------------- |
| Build Command     | `npm ci && npm run build` |
| Publish Directory | `dist`                    |

Le dossier `dist` utilise des chemins relatifs : il fonctionne aussi servi depuis n'importe quel autre hébergement statique.

## Licence des règles (ORC)

Ce projet utilise des règles de jeu de Pathfinder Second Edition Remaster, publiées par Paizo sous licence ORC.

**ORC Notice** — This product is licensed under the ORC License to be held in the Library of Congress and available online at various locations including paizo.com/orclicense, azoralaw.com/orclicense, and others. All warranties are disclaimed as set forth therein.

**Attribution** — This product is based on the following Licensed Material: Pathfinder Player Core © 2023 Paizo Inc., Designed by Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, and Mark Seifter.

**Reserved Material** — Reserved Material elements in this product include the names of the characters, places and the project itself.

**Expressly Designated Licensed Material** — This product contains no Expressly Designated Licensed Material.

La licence ORC ne couvre pas les marques de Paizo (dont « Pathfinder »). Ce projet n'est ni affilié à Paizo ni approuvé par Paizo. Avant toute diffusion publique, vérifiez les conditions de la licence ORC et la politique de marques de Paizo.
