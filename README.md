# Jeu iso — RPG tactique isométrique (lot 2)

RPG tactique isométrique au tour par tour, multijoueur à terme, sur les règles de Pathfinder 2e Remaster (licence ORC).

**Lot 1** : une carte isométrique jouable en solo, avec hauteurs, escaliers et pont. On déplace au clic un groupe de 4 personnages et on passe d'une carte à l'autre.

**Lot 2** : le combat au tour par tour, sans magie. Quatre personnages prétirés de niveau 1 (Kael guerrier, Lyra rôdeuse, Bram barbare, Sora roublarde) affrontent 4 gobelins près de la boue. Un clic sur un ennemi lance le combat ; les gobelins sont joués par une IA simple. Il n'y a pas encore de réseau.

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
| Lancer un combat                           | Clic sur un ennemi                                       |
| Fiche du personnage                        | C, ou clic sur un portrait pendant un combat             |
| Journal des jets                           | J                                                        |

Au survol, le chemin du premier personnage sélectionné est tracé avec son coût, par exemple « 35 ft · 2 actions Marcher ». Une case inaccessible apparaît en rouge. Avec plusieurs personnages sélectionnés, le premier va sur la case visée et les autres sur les cases libres les plus proches.

### En combat

| Action                         | Commande                                                              |
| ------------------------------ | --------------------------------------------------------------------- |
| Marcher                        | Clic sur une case (en bleu : 1 action, jaune : 2, orange : 3)         |
| Frapper                        | Clic sur un ennemi (corps à corps si possible, sinon arme à distance) |
| Choisir une action de la barre | Touches 1 à 9, ou clic sur le bouton                                  |
| Annuler l'action choisie       | Échap                                                                 |
| Fin du tour                    | Entrée                                                                |
| Réactions automatiques (Kael)  | Cases à cocher de la fiche (C)                                        |
| Recommencer la rencontre       | Bouton en fin de combat (victoire ou défaite)                         |

Au survol d'un ennemi, une infobulle donne les chances de toucher et de critique, les dégâts moyens et le détail du jet (bonus, malus d'attaques multiples, portée, tenaille, abri). Une action impossible est grisée ; son infobulle dit pourquoi.

**Graine des dés** : les jets viennent d'un générateur pseudo-aléatoire. La graine est affichée en tête du journal. Pour rejouer exactement une partie, ouvrez l'adresse avec `?graine=1234` (par exemple `https://…onrender.com/?graine=4242`) et refaites les mêmes actions.

Codes de la grille de debug : chiffre = hauteur z, P = pont (couche 1), X = bloquée, E = escalier, B = boue (difficile), R = ronces (très difficile), T = transition.

## Structure du dépôt

```
jeu-iso/
├─ packages/
│  ├─ shared/        logique pure, sans Phaser (réutilisée telle quelle par le futur serveur)
│  │  ├─ src/grid/          types, projection, index des cases, voisinage, lecture/écriture .tmj
│  │  ├─ src/pathfinding/   A* (états case + parité des diagonales), Dijkstra de référence, tas
│  │  ├─ src/rules/         déplacement PF2e, dés à graine, degrés de réussite, géométrie (allonge, tenaille, abri)
│  │  ├─ src/combat/        core (Frapper, dégâts, mourant), turns (initiative, tours, fin), actions
│  │  ├─ src/ai/            enemyAi.ts : IA simple des ennemis
│  │  ├─ src/data/          armes, armures, bouclier, personnages prétirés, bestiaire
│  │  ├─ src/state/         GameState, Intent, applyIntent, formation de groupe, état initial
│  │  ├─ src/maps/          description en code des deux cartes de test
│  │  └─ test/              tests Vitest
│  └─ client/        Phaser 3 + Vite : affiche l'état et envoie des intentions
│     ├─ src/scenes/        BootScene, WorldScene (monde), UIScene (portraits), CombatHud (combat)
│     ├─ src/render/        textures, blocs, pions, silhouettes, chemin, portée, textes flottants, debug
│     ├─ src/input/         caméra, raccourcis clavier
│     └─ public/maps/       exterieur.tmj, interieur.tmj et images de tuiles pour Tiled
└─ tools/gen-test-maps.ts   génère les cartes de test
```

Principe : le client n'applique jamais lui-même une règle ni ne lance un dé. Il envoie une intention à `applyIntent(state, intent, world)` (paquet `shared`), qui la valide et renvoie le nouvel état. `world` contient les cartes indexées, qui ne font pas partie de l'état. Le `GameState` est entièrement sérialisable en JSON, y compris l'état du générateur de dés : même état + mêmes intentions = même résultat, octet pour octet.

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

## Règles de combat codées (Pathfinder 2e Remaster)

| Règle                     | Ce que fait le jeu                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| Initiative                | Perception ; à égalité, les ennemis jouent d'abord                                                       |
| Actions                   | 3 actions et 1 réaction par tour                                                                         |
| Degrés de réussite        | ±10 = critique ; 20 naturel monte d'un degré, 1 naturel descend d'un degré                               |
| Attaques multiples        | −5 / −10 ; arme agile −4 / −8 ; les réactions ne comptent pas                                            |
| Portée                    | −2 par facteur de portée au-delà du 1er, 6 facteurs au maximum                                           |
| Critique                  | Dégâts doublés (précision comprise) ; dé mortel ajouté ensuite                                           |
| Pris au dépourvu          | −2 CA ; tenaille = allié sur la case exactement opposée, au contact                                      |
| Abri                      | Inférieur +1, standard +2, supérieur +4 (Se mettre à l'abri) ; ne se cumule pas avec un bouclier levé    |
| Hauteur                   | 1 niveau = 5 ft ; corps à corps seulement à 1 niveau d'écart au plus                                     |
| Effrayé                   | Malus de statut à tout, −1 à la fin de chaque tour de la créature                                        |
| Démoraliser               | Intimidation contre Volonté, 30 ft ; critique effrayé 2, réussite effrayé 1 ; immunité ensuite           |
| Mourant                   | 0 PV : mourant 1 (2 sur un critique) + blessé ; jet de récupération DC 10 + mourant ; mort à mourant 4   |
| Kael (guerrier)           | Frappe réactive, Blocage au bouclier (solidité 5, bouclier brisé à 10 PV)                                |
| Lyra (rôdeuse)            | Chasser une proie (ignore le 2e facteur de portée), Précision +1d8 au 1er coup par round                 |
| Bram (barbare)            | Rage : +3 PV temporaires, +2 dégâts au corps à corps (+1 agile), pas de concentration ; Quick-Tempered   |
| Sora (roublarde, voleuse) | Attaque sournoise 1d6 contre une cible prise au dépourvu ; Dextérité aux dégâts avec une arme de finesse |
| Gobelin guerrier          | Niveau −1, CA 16, 6 PV, coupe-chien et arc court, réaction Pas de côté gobelin                           |

Références : Player Core (combat, états, guerrier, rôdeur, roublard), Player Core 2 (barbare), Monster Core (gobelin guerrier), consultables sur Archives of Nethys (2e.aonprd.com).

## Ajouter une carte Tiled

1. Dans Tiled, créez une carte **isométrique**, tuiles de **64 × 32 px**, format des calques **CSV**, taille finie.
2. Ajoutez une propriété de carte `id` (texte), par exemple `taverne`.
3. Créez les calques suivants (noms exacts) :

| Calque        | Type   | Contenu                                                                      |
| ------------- | ------ | ---------------------------------------------------------------------------- |
| `sol`         | Tuiles | Une tuile = une case existe à cet endroit                                    |
| `hauteur`     | Tuiles | Tuile portant une propriété entière `z` (0 à 7)                              |
| `bloque`      | Tuiles | Toute tuile présente = case non praticable                                   |
| `terrain`     | Tuiles | Propriété `terrain` : `difficult` ou `greaterDifficult`                      |
| `escaliers`   | Tuiles | Toute tuile présente = escalier (autorise un changement de hauteur de 1)     |
| `pont`        | Tuiles | Cases de couche 1 (au-dessus du sol), propriété `z` de la tuile              |
| `transitions` | Objets | Rectangles avec les propriétés `id`, `targetMap`, `targetSpawn`              |
| `spawns`      | Objets | Points nommés (`depart`, `porte_entree`…)                                    |
| `ennemis`     | Objets | Points au nom unique, propriétés `modele` (ex. `goblin-warrior`) et `groupe` |

4. **Incorporez les jeux de tuiles** à la carte (dans Tiled : jeu de tuiles → « Incorporer dans la carte »). Les jeux de tuiles externes ne sont pas lus.
5. Exportez au format JSON (`.tmj`) dans `packages/client/public/maps/`.
6. Ajoutez l'id de la carte dans `MAP_FILES` et son nom dans `MAP_LABELS` (`packages/client/src/config.ts`).

Les ennemis d'un même `groupe` entrent en combat ensemble quand on clique sur l'un d'eux.

Le plus simple est de partir d'une carte existante : ouvrez `exterieur.tmj` dans Tiled, les images de `maps/tuiles/` affichent hauteurs et marqueurs. Si une carte ne respecte pas la convention, le jeu affiche au chargement un message qui explique le problème.

Attention : les deux cartes de test sont générées par `npm run maps` à partir de `packages/shared/src/maps/testMaps.ts`. Une modification faite dans Tiled sur ces deux fichiers serait écrasée à la prochaine génération ; enregistrez plutôt une nouvelle carte.

## Hypothèses retenues au lot 1

| Hypothèse                   | Valeur retenue                                                               | À revoir au lot |
| --------------------------- | ---------------------------------------------------------------------------- | --------------- |
| Hauteur d'un niveau z       | 5 ft depuis le lot 2 (16 px à l'écran)                                       | —               |
| Coût d'un escalier          | Terrain normal                                                               | —               |
| Sens des escaliers          | Aucun : une marche se prend par n'importe quel côté                          | —               |
| Diagonale qui coupe un coin | Interdite si l'une des deux cases longées n'est pas reliée (mur ou dénivelé) | —               |
| Cases des alliés            | Traversables, pas de fin de trajet dessus ; cases ennemies infranchissables  | —               |
| Formation de groupe         | Cases libres classées par coût de chemin depuis la cible                     | 5               |
| Transition                  | Emmène les 4 personnages ; le déclencheur sur le spawn, les autres autour    | 4               |
| Signature d'applyIntent     | `applyIntent(state, intent, world)` : les cartes ne sont pas dans l'état     | 3               |
| Heuristique de l'A*         | `5 × (max + floor((min + p) / 2))`, p = parité : cohérente, donc optimale    | —               |
| Sélection dans le GameState | Une seule sélection partagée                                                 | 4               |
| Version du moteur           | Phaser 3.90.0, jamais Phaser 4                                               | —               |

## Hypothèses retenues au lot 2

| Hypothèse                 | Valeur retenue                                                                                                | À revoir au lot |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------- |
| Sorts                     | Aucun (combat sans magie)                                                                                     | 2b              |
| Ennemis à 0 PV            | Morts immédiatement, pas d'état mourant                                                                       | —               |
| Après une victoire        | Les survivants récupèrent tous leurs PV, perdent mourant/blessé ; le bouclier est réparé ; un mort reste mort | Soins           |
| Défaite                   | Tous les personnages hors de combat ; bouton « Recommencer la rencontre »                                     | —               |
| Ligne de vue et abri      | Mur, haie, meuble ou relief traversé par la ligne entre centres ; une créature = abri inférieur               | Vrais volumes   |
| Se mettre à l'abri        | Seulement en touchant un mur, une haie, un meuble ou un relief                                                | —               |
| Immunité à Démoraliser    | Pour tout le combat (la règle dit 10 minutes)                                                                 | —               |
| Frappe réactive / Blocage | Automatiques, désactivables dans la fiche ; pas de question au joueur                                         | 3 (réseau)      |
| IA                        | Cible la plus blessée, prend en tenaille, ne frappe pas sous 10 % de chances de toucher                       | 4               |
| Démarrage du combat       | Clic sur un ennemi : tout son groupe et tout le groupe de joueurs entrent en combat                           | —               |
| Retour arrière            | Aucun : une action jouée est définitive                                                                       | —               |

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

**Attribution** — This product is based on the following Licensed Material:

- Pathfinder Player Core © 2023 Paizo Inc., Designed by Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, and Mark Seifter.
- Pathfinder Player Core 2 © 2024 Paizo Inc.
- Pathfinder Monster Core © 2024 Paizo Inc.

Pour Player Core 2 et Monster Core, recopiez la liste complète des auteurs depuis la section « ORC Notice » de chaque livre avant toute diffusion publique : elle n'a pas été reproduite ici.

**Reserved Material** — Reserved Material elements in this product include the names of the characters, places and the project itself.

**Expressly Designated Licensed Material** — This product contains no Expressly Designated Licensed Material.

La licence ORC ne couvre pas les marques de Paizo (dont « Pathfinder »). Ce projet n'est ni affilié à Paizo ni approuvé par Paizo. Avant toute diffusion publique, vérifiez les conditions de la licence ORC et la politique de marques de Paizo.
