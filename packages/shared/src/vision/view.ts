/**
 * Lot 8 : ce que voit une créature (Player Core p. 432-433).
 *
 * Une case est vue si la ligne de vue y passe (vision/sight.ts) et si elle est assez éclairée
 * pour les sens de l'observateur :
 *  - lumière vive : vue nettement ;
 *  - lumière faible : ce qui s'y trouve est masqué (concealed), sauf vision nocturne ou vision
 *    dans le noir ;
 *  - ténèbres : rien n'est vu, sauf avec la vision dans le noir (en noir et blanc).
 * Un observateur dans le noir voit quand même les zones éclairées.
 */
import { CELL_FEET } from '../constants.ts';
import type { Cell } from '../grid/types.ts';
import { templateOf } from '../combat/core.ts';
import { hasEffect, isBlinded, isDazzled } from '../combat/flags.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import {
  LIGHT_BRIGHT,
  LIGHT_DIM,
  crossesDarkness,
  darknessGrid,
  forgetLight,
  lightGrid,
  inMist,
} from './light.ts';
import { EYE_FEET, sightGrid, sightLine } from './sight.ts';

/** Résultat par case : 0 non vue ; 1 vue dans le noir (vision dans le noir) ; 2 masquée (lumière faible) ; 3 vue. */
export const SEEN_NONE = 0;
export const SEEN_DARKVISION = 1;
export const SEEN_CONCEALED = 2;
export const SEEN_CLEAR = 3;

export type VisionKind = 'normal' | 'lowLight' | 'darkvision';

export function visionOf(world: World, c: Creature): VisionKind {
  const s = templateOf(world, c).senses;
  // Lot 10, étape 2 : le sort Vision dans le noir.
  if (s?.darkvision || hasEffect(c, 'darkvision')) return 'darkvision';
  if (s?.lowLightVision) return 'lowLight';
  return 'normal';
}

/** Hauteur visée sur une case : le sommet d'une créature debout, ou le haut d'un mur. */
function targetFeet(cell: Cell): number {
  return cell.walkable || cell.npcId || cell.layer === 1
    ? cell.z * CELL_FEET + EYE_FEET
    : cell.z * CELL_FEET;
}

/** Ce que l'éclairage laisse voir à ce sens. */
export function seenWithLight(light: number, vision: VisionKind): number {
  if (light >= LIGHT_BRIGHT) return SEEN_CLEAR;
  if (light >= LIGHT_DIM) return vision === 'normal' ? SEEN_CONCEALED : SEEN_CLEAR;
  return vision === 'darkvision' ? SEEN_DARKVISION : SEEN_NONE;
}

/** Lot 8, étape 3 : le feuillage masque ce qu'on verrait nettement (vision dans le noir comprise). */
function veil(seen: number, veiled: boolean): number {
  return veiled && (seen === SEEN_CLEAR || seen === SEEN_DARKVISION) ? SEEN_CONCEALED : seen;
}

const viewCache = new WeakMap<object, Map<string, Uint8Array>>();

function viewKey(c: Creature): string {
  return `${c.id}@${c.mapId}:${c.pos.x},${c.pos.y},${c.pos.layer}`;
}

/**
 * Champ de vision d'une créature : une valeur SEEN_* par clé de case de sa carte (MapIndex.keyOf,
 * couches 0 et 1). Mis en cache par état et par observateur.
 */
export function viewOf(state: GameState, world: World, observer: Creature): Uint8Array {
  let byObs = viewCache.get(state);
  const cacheKey = viewKey(observer);
  const hit = byObs?.get(cacheKey);
  if (hit) return hit;
  const index = world.maps[observer.mapId];
  if (!index) throw new Error(`Carte inconnue : ${observer.mapId}`);
  const out = new Uint8Array(index.size);
  // Lot 9, étape 4 : aveuglé : ne voit rien ; ébloui : tout lui est masqué.
  const asleep = observer.dead || observer.unconscious || observer.asleep || isBlinded(observer);
  const dazzled = isDazzled(observer);
  if (!asleep) {
    const g = sightGrid(state, world, observer.mapId);
    const light = lightGrid(state, world, observer.mapId);
    const vision = visionOf(world, observer);
    const eye = (index.cellAtPos(observer.pos)?.z ?? 0) * CELL_FEET + EYE_FEET;
    // Lot 10, étape 2 : sans vision dans le noir, on ne voit pas au travers des Ténèbres.
    const dark = vision === 'darkvision' ? null : darknessGrid(state, world, observer.mapId);
    for (const cell of index.def.cells) {
      const key = index.keyOf(cell);
      const seen = seenWithLight(light[cell.y * index.width + cell.x] ?? 0, vision);
      if (seen === SEEN_NONE) continue;
      const own = cell.x === observer.pos.x && cell.y === observer.pos.y;
      if (own) {
        out[key] = veil(seen, dazzled);
        continue;
      }
      if (dark && crossesDarkness(dark, index.width, observer.pos, cell)) continue;
      const line = sightLine(g, observer.pos, eye, cell, targetFeet(cell));
      if (line.blocked) continue;
      out[key] = veil(
        seen,
        dazzled ||
          line.veiled ||
          (cell.decor === 'foliage' && !cell.trimmed) ||
          inMist(state, observer.mapId, observer.pos, cell),
      );
    }
  }
  if (!byObs) {
    byObs = new Map();
    viewCache.set(state, byObs);
  }
  byObs.set(cacheKey, out);
  return out;
}

/** Lot 10, étape 2 : la vue change en cours d'action (Ténèbres, Vision dans le noir). */
export function forgetVision(state: GameState): void {
  forgetLight(state);
  viewCache.delete(state);
}

/**
 * Comment l'observateur voit cette créature (même règle que sa case), sans calculer tout son champ.
 * Lot 10, étape 2 : une créature invisible n'est pas vue ; avec Voir l'invisible, elle est masquée.
 */
export function sees(state: GameState, world: World, observer: Creature, target: Creature): number {
  const base = seesCell(state, world, observer, target);
  if (target.id === observer.id || !hasEffect(target, 'invisible')) return base;
  return hasEffect(observer, 'seeUnseen') ? veil(base, true) : SEEN_NONE;
}

function seesCell(state: GameState, world: World, observer: Creature, target: Creature): number {
  if (target.id === observer.id) return SEEN_CLEAR;
  if (target.mapId !== observer.mapId || target.dead) return SEEN_NONE;
  if (observer.dead || observer.unconscious || observer.asleep || isBlinded(observer))
    return SEEN_NONE;
  const dazzled = isDazzled(observer);
  const index = world.maps[observer.mapId];
  if (!index) return SEEN_NONE;
  const cached = viewCache.get(state)?.get(viewKey(observer));
  if (cached) return cached[index.keyOf(target.pos)] ?? SEEN_NONE;
  // (le champ en cache tient déjà compte d'ébloui)
  const cell = index.cellAtPos(target.pos);
  if (!cell) return SEEN_NONE;
  const light = lightGrid(state, world, observer.mapId)[cell.y * index.width + cell.x] ?? 0;
  const vision = visionOf(world, observer);
  const seen = seenWithLight(light, vision);
  if (seen === SEEN_NONE) return SEEN_NONE;
  if (cell.x === observer.pos.x && cell.y === observer.pos.y) return veil(seen, dazzled);
  const dark = vision === 'darkvision' ? null : darknessGrid(state, world, observer.mapId);
  if (dark && crossesDarkness(dark, index.width, observer.pos, cell)) return SEEN_NONE;
  const eye = (index.cellAtPos(observer.pos)?.z ?? 0) * CELL_FEET + EYE_FEET;
  const g = sightGrid(state, world, observer.mapId);
  const line = sightLine(g, observer.pos, eye, cell, targetFeet(cell));
  if (line.blocked) return SEEN_NONE;
  return veil(
    seen,
    dazzled ||
      line.veiled ||
      cell.decor === 'foliage' ||
      inMist(state, observer.mapId, observer.pos, cell),
  );
}
