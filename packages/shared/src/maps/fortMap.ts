/**
 * Lot 7, étape 2 : carte du mode survie, 30 × 30, un fortin au centre.
 *
 *  - palissade en anneau (x 10–19, y 10–19), cour intérieure de 8 × 8 (x 11–18, y 11–18) ;
 *  - la porte (2 cases) côté x = 19, deux brèches fermées par des barricades : (14, 10) et (10, 15) ;
 *  - le cœur du fortin au centre (14, 14), deux gardes dans la cour ;
 *  - quatre points d'arrivée des vagues, au milieu de chaque bord ;
 *  - autour : quelques arbres et rochers (infranchissables) et de la boue (terrain difficile).
 * Les créatures du fortin (ouvrages, gardes) sont posées dans le calque « ennemis » (groupe
 * « fortin ») : leur profil les met dans le camp du groupe.
 */
import type { MapDef } from '../grid/types.ts';
import { addEnemy, addLight, addSpawn, createDraft, finalizeDraft, patchRect } from './builder.ts';

export const FORT_RING = { min: 10, max: 19 } as const;
export const FORT_GATE: readonly [number, number][] = [
  [19, 14],
  [19, 15],
];
export const FORT_BARRICADES: readonly [number, number][] = [
  [14, 10],
  [10, 15],
];
export const FORT_HEART: readonly [number, number] = [14, 14];
export const FORT_GUARDS: readonly [number, number][] = [
  [17, 13],
  [12, 13],
];
/** Chausse-trappes posées devant la porte et les barricades au début de la run. */
export const FORT_CALTROPS: readonly [number, number][] = [
  [21, 14],
  [21, 15],
  [14, 8],
  [8, 15],
];
/** Case de la cour intérieure (à l'intérieur de la palissade). */
export function insideFort(p: { x: number; y: number }): boolean {
  return p.x > FORT_RING.min && p.x < FORT_RING.max && p.y > FORT_RING.min && p.y < FORT_RING.max;
}

/** Case de l'enceinte : la cour ou l'anneau de la palissade (brèches comprises). */
export function withinFortWalls(p: { x: number; y: number }): boolean {
  return (
    p.x >= FORT_RING.min && p.x <= FORT_RING.max && p.y >= FORT_RING.min && p.y <= FORT_RING.max
  );
}

/** Lot 8 : braseros (cour et porte). */
export const FORT_BRAZIERS: readonly [string, number, number][] = [
  ['brasero-cour-1', 12, 12],
  ['brasero-cour-2', 17, 17],
  ['brasero-porte-1', 20, 13],
  ['brasero-porte-2', 20, 16],
];

/** Points d'arrivée des vagues (spawns « vague-a » à « vague-d »). */
export const WAVE_SPAWNS = ['vague-a', 'vague-b', 'vague-c', 'vague-d'] as const;

export function buildFortin(): MapDef {
  const d = createDraft('fortin', 30, 30);
  // Lot 8 : la nuit ; des braseros dans la cour et devant la porte (rayon de lumière vive de
  // 20 ft, comme une torche : hypothèse, les règles ne donnent pas de brasero).
  d.ambient = 'dark';
  for (const [id, x, y] of FORT_BRAZIERS) addLight(d, id, x, y, 20);

  // Arbres (hauts) et rochers (bas), infranchissables.
  for (const [x, y] of [
    [4, 5],
    [6, 22],
    [24, 6],
    [25, 24],
    [3, 18],
    [22, 3],
    [27, 10],
    [9, 27],
  ] as const)
    patchRect(d, x, y, x, y, { z: 3, walkable: false });
  patchRect(d, 6, 9, 7, 9, { z: 1, walkable: false });
  patchRect(d, 22, 21, 22, 22, { z: 1, walkable: false });
  // Boue.
  patchRect(d, 12, 3, 16, 5, { terrain: 'difficult' });
  patchRect(d, 23, 12, 25, 17, { terrain: 'difficult' });

  const min: number = FORT_RING.min;
  const max: number = FORT_RING.max;
  const isGate = (x: number, y: number): boolean => FORT_GATE.some(([a, b]) => a === x && b === y);
  const isBarricade = (x: number, y: number): boolean =>
    FORT_BARRICADES.some(([a, b]) => a === x && b === y);
  let n = 0;
  for (let y = min; y <= max; y++) {
    for (let x = min; x <= max; x++) {
      if (x !== min && x !== max && y !== min && y !== max) continue;
      if (isGate(x, y) || isBarricade(x, y)) continue;
      n += 1;
      addEnemy(d, `palissade-${n}`, 'palissade', 'fortin', x, y);
    }
  }
  FORT_GATE.forEach(([x, y], i) => addEnemy(d, `porte-${i + 1}`, 'porte-fortin', 'fortin', x, y));
  FORT_BARRICADES.forEach(([x, y], i) =>
    addEnemy(d, `barricade-${i + 1}`, 'barricade', 'fortin', x, y),
  );
  addEnemy(d, 'coeur', 'coeur-fortin', 'fortin', FORT_HEART[0], FORT_HEART[1]);
  FORT_GUARDS.forEach(([x, y], i) => addEnemy(d, `garde-${i + 1}`, 'garde-fortin', 'fortin', x, y));

  addSpawn(d, 'depart', 16, 15);
  addSpawn(d, 'vague-a', 15, 1);
  addSpawn(d, 'vague-b', 28, 15);
  addSpawn(d, 'vague-c', 15, 28);
  addSpawn(d, 'vague-d', 1, 15);
  return finalizeDraft(d);
}
