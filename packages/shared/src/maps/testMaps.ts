/**
 * Les deux cartes de test du lot 1, décrites en code.
 * tools/gen-test-maps.ts les écrit au format Tiled (.tmj) dans packages/client/public/maps.
 */
import type { MapDef } from '../grid/types.ts';
import { buildFootMaps } from './footMaps.ts';
import {
  addDeck,
  addContainer,
  addEnemy,
  addNpc,
  addSpawn,
  addTransition,
  createDraft,
  finalizeDraft,
  patchRect,
} from './builder.ts';
import { buildFortin } from './fortMap.ts';
import {
  buildCrypte,
  buildEscalier,
  buildPonts,
  buildRoute,
  buildVillage,
} from './survivalMaps.ts';

/**
 * Carte extérieure 30 × 30 (x vers le bas-droite de l'écran, y vers le bas-gauche) :
 *  - sol à z = 0 ;
 *  - terrasse 6 × 6 à z = 2 (x 3–8, y 3–8), escalier de 2 marches à l'est (x 9–10, y 5–6) ;
 *  - zone de boue en terrain difficile (x 4–9, y 19–24) ;
 *  - chemin creux est-ouest à z = 0 (y 14–15), bordé de haies (y 13 et 16) ouvertes à l'ouest ;
 *  - pont à z = 2 (couche 1, x 19–20, y 13–16) au-dessus du chemin, avec un escalier à chaque bout ;
 *  - maison (x 22–27, y 3–8) dont la porte (24, 8) mène à l'intérieur ;
 *  - spawn « depart » pour 4 personnages, et « porte_maison » devant la porte ;
 *  - lot 2 : 4 gobelins guerriers (groupe « gobelins-boue ») à l'est de la boue ;
 *  - lot 2b : 12 gobelins (le triple) dans le même groupe, en quinconce sur 4 rangs.
 */
export function buildExterieur(): MapDef {
  const d = createDraft('exterieur', 30, 30);

  // Terrasse et son escalier.
  patchRect(d, 3, 3, 8, 8, { z: 2 });
  patchRect(d, 9, 5, 9, 6, { z: 2, stairs: true });
  patchRect(d, 10, 5, 10, 6, { z: 1, stairs: true });

  // Boue.
  patchRect(d, 4, 19, 9, 24, { terrain: 'difficult' });

  // Chemin creux et haies (bloquées, hauteur visuelle 1), ouvertes sur x 0–2.
  patchRect(d, 3, 13, 29, 13, { z: 1, walkable: false });
  patchRect(d, 3, 16, 29, 16, { z: 1, walkable: false });

  // Pont au-dessus du chemin et des haies, avec un escalier de 2 marches à chaque bout.
  addDeck(d, 19, 13, 20, 16, 2);
  patchRect(d, 19, 12, 20, 12, { z: 2, stairs: true });
  patchRect(d, 19, 11, 20, 11, { z: 1, stairs: true });
  patchRect(d, 19, 17, 20, 17, { z: 2, stairs: true });
  patchRect(d, 19, 18, 20, 18, { z: 1, stairs: true });

  // Maison : emprise bloquée (murs de hauteur visuelle 3), porte au sol.
  patchRect(d, 22, 3, 27, 8, { z: 3, walkable: false });
  patchRect(d, 24, 8, 24, 8, { z: 0, walkable: true });
  addTransition(d, 24, 8, 0, {
    id: 'porte_maison',
    targetMap: 'interieur',
    targetSpawn: 'porte_entree',
  });

  addSpawn(d, 'depart', 14, 9);
  addSpawn(d, 'porte_maison', 24, 10);

  for (const [i, [x, y]] of [
    [11, 21],
    [13, 21],
    [10, 23],
    [12, 23],
    [15, 21],
    [14, 23],
    [16, 23],
    [11, 25],
    [13, 25],
    [15, 25],
    [12, 19],
    [14, 19],
  ].entries()) {
    addEnemy(d, `gobelin-${i + 1}`, 'goblin-warrior', 'gobelins-boue', x ?? 0, y ?? 0);
  }
  // Lot 5 : Brunehilde la marchande près du départ, Mira devant la maison, le chariot renversé
  // à l'est du camp des gobelins.
  addNpc(d, 'brunehilde', 10, 10);
  addNpc(d, 'mira', 21, 9);
  addContainer(d, 'chariot-brunehilde', 19, 22);
  return finalizeDraft(d);
}

/**
 * Carte intérieure 12 × 10 : sol à z = 0, murs en bordure (hauts au fond, bas devant pour
 * ne pas masquer la pièce), quelques meubles bloqués, porte de sortie (6, 9) vers l'extérieur.
 */
export function buildInterieur(): MapDef {
  const d = createDraft('interieur', 12, 10);

  // Murs du fond (hauts) et de devant (bas).
  patchRect(d, 0, 0, 11, 0, { z: 3, walkable: false });
  patchRect(d, 0, 0, 0, 9, { z: 3, walkable: false });
  patchRect(d, 11, 1, 11, 9, { z: 1, walkable: false });
  patchRect(d, 1, 9, 11, 9, { z: 1, walkable: false });

  // Meubles : table, lit, coffre, étagère.
  patchRect(d, 4, 3, 6, 4, { z: 1, walkable: false });
  patchRect(d, 8, 1, 9, 3, { z: 1, walkable: false });
  patchRect(d, 2, 6, 2, 6, { z: 1, walkable: false });
  patchRect(d, 1, 2, 1, 4, { z: 2, walkable: false });

  // Porte de sortie.
  patchRect(d, 6, 9, 6, 9, { z: 0, walkable: true });
  addTransition(d, 6, 9, 0, {
    id: 'porte_sortie',
    targetMap: 'exterieur',
    targetSpawn: 'porte_maison',
  });

  addSpawn(d, 'porte_entree', 6, 7);
  // Lot 5 : Aldric chez lui, et son vieux coffre posé sur le meuble (case bloquée).
  addNpc(d, 'aldric', 9, 6);
  addContainer(d, 'coffre-aldric', 2, 6);
  return finalizeDraft(d);
}

export function buildTestMaps(): MapDef[] {
  return [
    buildExterieur(),
    buildInterieur(),
    buildFortin(),
    buildVillage(),
    buildPonts(),
    buildCrypte(),
    buildEscalier(),
    buildRoute(),
    ...buildFootMaps(),
  ];
}
