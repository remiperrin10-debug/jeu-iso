/**
 * Carte du mode survie (lot 7, étape 2 ; refaite au lot 8, étape 3) : 36 × 36, la nuit.
 *
 * Le sol est à la hauteur 1 (5 ft) : le fossé peut ainsi être plus bas. Un niveau = 5 ft.
 *  - Fossé en anneau (x et y de 7 à 28, 2 cases de large), eau peu profonde : terrain très
 *    difficile, berges en pente (hypothèse : on y patauge, on n'y nage pas). Un pont devant la
 *    porte (est), une passerelle devant la poterne (ouest) ; ailleurs, il faut patauger.
 *  - Une berme d'une case entre le fossé et la palissade (x et y = 9 et 26).
 *  - Palissade en anneau (x et y = 10 et 25, rondins de 15 ft), avec la porte (2 cases, est), la
 *    poterne (ouest), deux brèches fermées par des barricades (nord et sud).
 *  - Chemin de ronde à 10 ft au-dessus de la cour, juste derrière la palissade : on y voit et on y
 *    tire par-dessus les pieux (abri standard), et on y est vu du dehors. Au-dessus de la porte,
 *    de la poterne et des brèches, il passe sur un tablier (on circule dessous).
 *  - Quatre tours d'angle en pierre (3 × 3) : murs de 25 ft percés de meurtrières (abri
 *    important), plate-forme intérieure à 15 ft, reliée au chemin de ronde.
 *  - Le donjon (5 × 5) au centre : murs de 20 ft, porte à l'est, trois fenêtres larges
 *    (franchissables en escaladant) ; le cœur du fortin au rez-de-chaussée ; un escalier mène au
 *    toit-terrasse (15 ft au-dessus de la cour), d'où l'on voit au-dessus de la palissade.
 *  - Dans la cour : caserne, puits, caisses, charrette (abris), braseros.
 *  - Dehors : une butte (20 ft) au nord d'où l'on voit dans la cour, une tour en ruine au
 *    sud-est, deux sous-bois (feuillage : on y est masqué), des rochers, de la boue.
 *  - Escaliers vers le chemin de ronde sur les quatre côtés de la cour.
 * Les créatures du fortin (ouvrages, gardes) sont posées dans le calque « ennemis » (groupe
 * « fortin ») : leur profil les met dans le camp du groupe.
 */
import type { MapDef } from '../grid/types.ts';
import {
  addDeck,
  addEnemy,
  addLight,
  addSpawn,
  createDraft,
  finalizeDraft,
  patchRect,
} from './builder.ts';
import type { MapDraft } from './builder.ts';

export const FORT_SIZE = 36;
/** Anneau de la palissade (x et y de 10 à 25). */
export const FORT_RING = { min: 10, max: 25 } as const;
/** Hauteur du sol dehors et dans la cour. */
export const FORT_GROUND_Z = 1;
export const FORT_GATE: readonly [number, number][] = [
  [25, 17],
  [25, 18],
];
export const FORT_POSTERN: readonly [number, number] = [10, 15];
export const FORT_BARRICADES: readonly [number, number][] = [
  [18, 10],
  [17, 25],
];
export const FORT_HEART: readonly [number, number] = [17, 17];
/** Postes des gardes : sur le chemin de ronde, au nord et au sud. */
export const FORT_GUARDS: readonly [number, number][] = [
  [15, 11],
  [20, 24],
];
/** Chausse-trappes posées devant la porte, la poterne et les brèches au début de la run. */
export const FORT_CALTROPS: readonly [number, number][] = [
  [26, 17],
  [26, 18],
  [9, 15],
  [18, 9],
  [17, 26],
];

/** Case à l'intérieur de la palissade : chemin de ronde, tours, cour, donjon. */
export function insideFort(p: { x: number; y: number }): boolean {
  return p.x > FORT_RING.min && p.x < FORT_RING.max && p.y > FORT_RING.min && p.y < FORT_RING.max;
}

/** Case de l'enceinte : l'intérieur et l'anneau de la palissade (brèches comprises). */
export function withinFortWalls(p: { x: number; y: number }): boolean {
  return (
    p.x >= FORT_RING.min && p.x <= FORT_RING.max && p.y >= FORT_RING.min && p.y <= FORT_RING.max
  );
}

/** Lot 8 : braseros (cases occupées, 5 ft de haut) : dans la cour et au bout du pont. */
export const FORT_BRAZIERS: readonly [string, number, number][] = [
  ['brasero-cour-1', 13, 14],
  ['brasero-cour-2', 22, 16],
  ['brasero-cour-3', 14, 22],
  ['brasero-cour-4', 22, 19],
  ['brasero-pont-1', 29, 16],
  ['brasero-pont-2', 29, 19],
];

/**
 * Lot 8, étape 3 : torches fixées en haut de la palissade (rayon de 20 ft, Player Core) : elles
 * éclairent le chemin de ronde et le pied du mur, dehors comme dedans.
 */
export const FORT_TORCHES: readonly [string, number, number][] = [
  ['torche-nord-1', 14, 10],
  ['torche-nord-2', 21, 10],
  ['torche-sud-1', 14, 25],
  ['torche-sud-2', 21, 25],
  ['torche-ouest-1', 10, 13],
  ['torche-ouest-2', 10, 20],
  ['torche-est-1', 25, 14],
  ['torche-est-2', 25, 21],
];

/** Lot 8, étape 3 : lampes du donjon (rez-de-chaussée et toit). */
export const FORT_LAMPS: readonly [string, number, number, 0 | 1][] = [
  ['lampe-donjon', 18, 16, 0],
  ['lampe-toit', 18, 18, 1],
];

/** Points d'arrivée des vagues (spawns « vague-a » à « vague-d »). */
export const WAVE_SPAWNS = ['vague-a', 'vague-b', 'vague-c', 'vague-d'] as const;

/** Tours d'angle : coin nord-ouest de chaque bloc 3 × 3, et côtés extérieurs. */
const TOWERS: readonly { x: number; y: number; outX: number; outY: number }[] = [
  { x: 10, y: 10, outX: 10, outY: 10 },
  { x: 23, y: 10, outX: 25, outY: 10 },
  { x: 10, y: 23, outX: 10, outY: 25 },
  { x: 23, y: 23, outX: 25, outY: 25 },
];

function inTower(x: number, y: number): boolean {
  return TOWERS.some((t) => x >= t.x && x <= t.x + 2 && y >= t.y && y <= t.y + 2);
}

const z = (n: number): number => FORT_GROUND_Z + n;

function cell(d: MapDraft, x: number, y: number, patch: Parameters<typeof patchRect>[5]): void {
  patchRect(d, x, y, x, y, patch);
}

function buildOutside(d: MapDraft): void {
  // Butte au nord : 4 marches de 5 ft, sommet à 20 ft au-dessus du sol (case 14, 3) ; de là-haut,
  // on voit par-dessus la palissade nord dans une partie de la cour.
  for (let y = 0; y <= 6; y++) {
    for (let x = 11; x <= 17; x++) {
      const k = Math.min(x - 11, y, 17 - x, 6 - y);
      cell(d, x, y, { z: z(1 + k), stairs: k < 3 });
    }
  }
  // Sous-bois (feuillage : masque ; terrain difficile) et arbres (infranchissables).
  patchRect(d, 29, 2, 34, 8, { terrain: 'difficult', decor: 'foliage' });
  patchRect(d, 2, 28, 7, 33, { terrain: 'difficult', decor: 'foliage' });
  patchRect(d, 11, 30, 15, 31, { terrain: 'difficult', decor: 'foliage' });
  for (const [x, y] of [
    [30, 3],
    [33, 5],
    [31, 7],
    [3, 29],
    [6, 31],
    [4, 33],
    [13, 30],
  ] as const)
    cell(d, x, y, { z: z(4), walkable: false, decor: 'foliage', terrain: 'normal' });
  // Tour en ruine au sud-est : plate-forme à 15 ft, créneaux, éboulis.
  patchRect(d, 32, 31, 33, 32, { z: z(3), decor: 'ruin' });
  cell(d, 31, 32, { z: z(2), stairs: true, decor: 'ruin' });
  cell(d, 30, 32, { z: z(1), stairs: true, decor: 'ruin' });
  for (const [x, y] of [
    [34, 31],
    [34, 32],
    [32, 30],
    [33, 30],
  ] as const)
    cell(d, x, y, { z: z(4), walkable: false, decor: 'ruin' });
  for (const [x, y, h] of [
    [30, 29, 2],
    [31, 29, 3],
    [29, 31, 2],
    [30, 34, 1],
    [32, 34, 1],
  ] as const)
    cell(d, x, y, { z: z(h), walkable: false, decor: 'ruin' });
  patchRect(d, 29, 33, 33, 33, { terrain: 'difficult', decor: 'ruin' });
  // Rochers.
  for (const [x, y] of [
    [5, 12],
    [4, 23],
    [24, 4],
    [24, 32],
    [31, 22],
  ] as const)
    cell(d, x, y, { z: z(1), walkable: false, decor: 'stone' });
  // Boue.
  patchRect(d, 20, 2, 23, 4, { terrain: 'difficult' });
  patchRect(d, 30, 12, 32, 15, { terrain: 'difficult' });
}

function buildMoat(d: MapDraft): void {
  for (let y = 7; y <= 28; y++) {
    for (let x = 7; x <= 28; x++) {
      if (x >= 9 && x <= 26 && y >= 9 && y <= 26) continue;
      cell(d, x, y, { z: 0, stairs: true, terrain: 'greaterDifficult', decor: 'water' });
    }
  }
  // Pont devant la porte, passerelle devant la poterne.
  patchRect(d, 27, 17, 28, 18, { z: z(0), stairs: false, terrain: 'normal', decor: 'wood' });
  patchRect(d, 7, 15, 8, 15, { z: z(0), stairs: false, terrain: 'normal', decor: 'wood' });
}

function buildRampart(d: MapDraft): void {
  const passage = new Set(
    [...FORT_GATE, FORT_POSTERN, ...FORT_BARRICADES].map(([x, y]) => {
      // La case du chemin de ronde juste derrière l'ouverture.
      const ix = x === FORT_RING.min ? x + 1 : x === FORT_RING.max ? x - 1 : x;
      const iy = y === FORT_RING.min ? y + 1 : y === FORT_RING.max ? y - 1 : y;
      return `${ix},${iy}`;
    }),
  );
  const lo = FORT_RING.min + 1;
  const hi = FORT_RING.max - 1;
  for (let y = lo; y <= hi; y++) {
    for (let x = lo; x <= hi; x++) {
      if (x !== lo && x !== hi && y !== lo && y !== hi) continue;
      if (inTower(x, y)) continue;
      if (passage.has(`${x},${y}`)) {
        // On passe dessous (sol de la cour) ; le chemin de ronde passe dessus (tablier).
        addDeck(d, x, y, x, y, z(2), 'wood');
        continue;
      }
      cell(d, x, y, { z: z(2), decor: 'wood' });
    }
  }
  // Tours : murs extérieurs de pierre percés de meurtrières, plate-forme à 15 ft.
  for (const t of TOWERS) {
    for (let y = t.y; y <= t.y + 2; y++) {
      for (let x = t.x; x <= t.x + 2; x++) {
        const outer = x === t.outX || y === t.outY;
        if (!outer) {
          cell(d, x, y, { z: z(3), decor: 'stone' });
          continue;
        }
        const corner = x === t.outX && y === t.outY;
        cell(d, x, y, {
          z: z(5),
          walkable: false,
          decor: 'stone',
          ...(corner ? {} : { opening: 'slit' as const }),
        });
      }
    }
  }
  // Marches entre le chemin de ronde (10 ft) et les plates-formes des tours (15 ft).
  for (const [x, y] of [
    [13, 11],
    [11, 13],
    [22, 11],
    [24, 13],
    [11, 22],
    [13, 24],
    [24, 22],
    [22, 24],
  ] as const)
    cell(d, x, y, { stairs: true });
  // Escaliers de la cour vers le chemin de ronde (une marche intermédiaire à 5 ft).
  for (const [x, y] of [
    [15, 12],
    [12, 19],
    [20, 23],
    [23, 14],
  ] as const)
    cell(d, x, y, { z: z(1), stairs: true, decor: 'wood' });
}

/** Lot 12 : case de la porte du donjon (mur est). */
export const KEEP_DOOR = [19, 17] as const;

function buildKeep(d: MapDraft): void {
  const k0 = 15;
  const k1 = 19;
  for (let y = k0; y <= k1; y++) {
    for (let x = k0; x <= k1; x++) {
      const wall = x === k0 || x === k1 || y === k0 || y === k1;
      if (wall) cell(d, x, y, { z: z(4), walkable: false, decor: 'stone' });
      else cell(d, x, y, { decor: 'stone' });
    }
  }
  // Porte à l'est, fenêtres larges à l'ouest, au nord et au sud.
  cell(d, KEEP_DOOR[0], KEEP_DOOR[1], { z: z(0), walkable: true, decor: 'wood' });
  for (const [x, y] of [
    [15, 17],
    [17, 15],
    [17, 19],
  ] as const)
    cell(d, x, y, { opening: 'window' });
  // Escalier vers le toit (5 puis 10 ft), toit-terrasse à 15 ft (tablier).
  cell(d, 16, 18, { z: z(1), stairs: true });
  cell(d, 16, 17, { z: z(2), stairs: true });
  for (const [x, y] of [
    [16, 16],
    [17, 16],
    [18, 16],
    [17, 17],
    [18, 17],
    [17, 18],
    [18, 18],
  ] as const)
    addDeck(d, x, y, x, y, z(3), 'wood');
}

function buildCourtyard(d: MapDraft): void {
  // Caserne (10 ft), puits et caisses (5 ft), charrette.
  patchRect(d, 20, 20, 22, 21, { z: z(2), walkable: false, decor: 'wood' });
  cell(d, 13, 13, { z: z(1), walkable: false, decor: 'stone' });
  for (const [x, y] of [
    [21, 13],
    [14, 20],
    [13, 21],
  ] as const)
    cell(d, x, y, { z: z(1), walkable: false, decor: 'wood' });
  // Braseros : une vasque sur pied (5 ft), infranchissable.
  for (const [, x, y] of FORT_BRAZIERS) cell(d, x, y, { z: z(1), walkable: false, decor: 'stone' });
}

export function buildFortin(): MapDef {
  const d = createDraft('fortin', FORT_SIZE, FORT_SIZE);
  patchRect(d, 0, 0, FORT_SIZE - 1, FORT_SIZE - 1, { z: FORT_GROUND_Z });
  // Lot 8 : la nuit ; des braseros (rayon de lumière vive de 20 ft, comme une torche : hypothèse,
  // les règles ne donnent pas de brasero).
  d.ambient = 'dark';
  for (const [id, x, y] of [...FORT_BRAZIERS, ...FORT_TORCHES]) addLight(d, id, x, y, 20);
  for (const [id, x, y, layer] of FORT_LAMPS) addLight(d, id, x, y, 20, layer);
  buildOutside(d);
  buildMoat(d);
  buildRampart(d);
  buildKeep(d);
  buildCourtyard(d);

  // Ouvrages : la palissade (hors tours et ouvertures), la porte, la poterne, les barricades.
  const min: number = FORT_RING.min;
  const max: number = FORT_RING.max;
  const at = (list: readonly (readonly [number, number])[], x: number, y: number): boolean =>
    list.some(([a, b]) => a === x && b === y);
  let n = 0;
  for (let y = min; y <= max; y++) {
    for (let x = min; x <= max; x++) {
      if (x !== min && x !== max && y !== min && y !== max) continue;
      if (inTower(x, y) || at(FORT_GATE, x, y) || at(FORT_BARRICADES, x, y)) continue;
      if (x === FORT_POSTERN[0] && y === FORT_POSTERN[1]) continue;
      n += 1;
      addEnemy(d, `palissade-${n}`, 'palissade', 'fortin', x, y);
    }
  }
  FORT_GATE.forEach(([x, y], i) => addEnemy(d, `porte-${i + 1}`, 'porte-fortin', 'fortin', x, y));
  addEnemy(d, 'poterne', 'poterne', 'fortin', FORT_POSTERN[0], FORT_POSTERN[1]);
  FORT_BARRICADES.forEach(([x, y], i) =>
    addEnemy(d, `barricade-${i + 1}`, 'barricade', 'fortin', x, y),
  );
  addEnemy(d, 'coeur', 'coeur-fortin', 'fortin', FORT_HEART[0], FORT_HEART[1]);
  // Lot 12 : la porte du donjon (ouverte au départ ; les deux camps l'ouvrent et la ferment).
  addEnemy(d, 'porte-donjon', 'porte-donjon', 'fortin', KEEP_DOOR[0], KEEP_DOOR[1]);
  FORT_GUARDS.forEach(([x, y], i) => addEnemy(d, `garde-${i + 1}`, 'garde-fortin', 'fortin', x, y));

  addSpawn(d, 'depart', 21, 17);
  addSpawn(d, 'vague-a', 18, 1);
  addSpawn(d, 'vague-b', 34, 18);
  addSpawn(d, 'vague-c', 18, 34);
  addSpawn(d, 'vague-d', 1, 18);
  return finalizeDraft(d);
}
