/**
 * Lot 8 : ligne de vue et ligne d'effet en trois dimensions.
 *
 * Chaque case de sol a un sommet (sa hauteur z × 5 ft) ; un ouvrage du fortin (palissade, porte)
 * monte plus haut que le sol de sa case. Une ligne relie l'œil de l'observateur (5 ft au-dessus de
 * son sol, une créature de taille moyenne) au sommet de la cible (5 ft au-dessus de son sol) ; une
 * case traversée bloque la vue si son sommet dépasse la ligne à cet endroit. Près d'une extrémité
 * (case voisine), on prend la hauteur des yeux de cette extrémité : on regarde par-dessus un muret
 * ou un parapet que l'on touche. Une case dont le sommet atteint la ligne sans la dépasser, ou un
 * coin de mur frôlé, donne un abri standard. Une ouverture (meurtrière, fenêtre) laisse passer la
 * vue : abri important ou standard pour qui se tient derrière. Le tablier d'un pont n'arrête rien.
 *
 * Player Core p. 431 (ligne de vue, ligne d'effet), p. 422 (abri) ; GM Core (meurtrières).
 */
import { CELL_FEET } from '../constants.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { lineCells } from '../rules/geometry.ts';
import type { GameState, World } from '../state/types.ts';

/** Hauteur des yeux (et sommet) d'une créature au-dessus de son sol, en pieds. */
export const EYE_FEET = 5;

export type SightCover = 'none' | 'standard' | 'greater';

export interface SightResult {
  blocked: boolean;
  /** Abri dû au terrain, aux ouvrages et aux ouvertures (pas aux créatures). */
  cover: SightCover;
  /** Lot 8, étape 3 : la ligne traverse du feuillage (sous sa cime) : la cible est masquée. */
  veiled: boolean;
}

/** Lot 8, étape 3 : hauteur du feuillage (buissons, haies) au-dessus de son sol. */
export const FOLIAGE_FEET = 10;

/** Obstacles d'une carte pour la vue (cases de sol seulement). */
export interface SightGrid {
  width: number;
  height: number;
  /** Sommet de chaque case de sol, en pieds (-1 : pas de case). */
  top: Float32Array;
  /** Sol de chaque case, en pieds. */
  floor: Float32Array;
  /** 0 : rien ; 1 : fenêtre ; 2 : meurtrière. */
  opening: Uint8Array;
  /** Lot 8, étape 3 : 1 pour une case de feuillage. */
  veil: Uint8Array;
}

const gridCache = new WeakMap<object, Map<string, SightGrid>>();

/**
 * Obstacles de la carte dans cet état : le relief et les murs, plus les ouvrages debout (un
 * ouvrage détruit n'arrête plus la vue). Mis en cache par état (les états ne sont jamais modifiés).
 */
export function sightGrid(state: GameState | null, world: World, mapId: string): SightGrid {
  const key = state ?? world;
  let byMap = gridCache.get(key);
  const hit = byMap?.get(mapId);
  if (hit) return hit;
  const index = world.maps[mapId];
  if (!index) throw new Error(`Carte inconnue : ${mapId}`);
  const { width, height } = index;
  const top = new Float32Array(width * height).fill(-1);
  const floor = new Float32Array(width * height);
  const opening = new Uint8Array(width * height);
  const veil = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = index.cellAt(x, y, 0);
      if (!c) continue;
      const i = y * width + x;
      top[i] = c.z * CELL_FEET;
      floor[i] = c.z * CELL_FEET;
      if (c.opening) opening[i] = c.opening === 'slit' ? 2 : 1;
      if (c.decor === 'foliage' && !c.trimmed) veil[i] = 1;
    }
  }
  if (state) {
    for (const c of state.creatures) {
      if (c.mapId !== mapId || c.dead || !c.structure || c.doorOpen) continue;
      const t = world.templates[c.templateId];
      const h = t?.structureHeight ?? 0;
      const i = c.pos.y * width + c.pos.x;
      if (h > 0 && (top[i] ?? -1) >= 0) top[i] = (floor[i] ?? 0) + h * CELL_FEET;
    }
  }
  const grid: SightGrid = { width, height, top, floor, opening, veil };
  if (!byMap) {
    byMap = new Map();
    gridCache.set(key, byMap);
  }
  byMap.set(mapId, grid);
  return grid;
}

/** La carte elle-même a changé (véhicules de Rogue Riders). */
export function forgetSight(state: GameState): void {
  gridCache.delete(state);
}

/** Hauteur du sol d'une position (couche 1 : tablier d'un pont), en pieds. */
export function floorFeet(index: MapIndex, p: Pos): number {
  return (index.cellAtPos(p)?.z ?? 0) * CELL_FEET;
}

/**
 * Ligne entre deux points (cases et hauteurs en pieds). `ha` : yeux de l'observateur ; `hb` :
 * point visé (sommet d'une créature, ou sol d'une case). Les extrémités ne sont pas des obstacles.
 */
export function sightLine(
  g: SightGrid,
  a: { x: number; y: number },
  ha: number,
  b: { x: number; y: number },
  hb: number,
): SightResult {
  const { crossed, grazed } = lineCells(a, b);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  let cover: SightCover = 'none';
  let veiled = false;
  const raise = (c: SightCover): void => {
    if (c === 'greater' || (c === 'standard' && cover === 'none')) cover = c;
  };
  const rayAt = (p: { x: number; y: number }): number => {
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    let h = ha + (hb - ha) * t;
    // On regarde par-dessus ce que l'on touche (parapet, muret, créneau).
    if (Math.max(Math.abs(p.x - a.x), Math.abs(p.y - a.y)) <= 1) h = Math.max(h, ha);
    if (Math.max(Math.abs(p.x - b.x), Math.abs(p.y - b.y)) <= 1) h = Math.max(h, hb);
    return h;
  };
  for (const p of crossed) {
    if (p.x < 0 || p.y < 0 || p.x >= g.width || p.y >= g.height) continue;
    const i = p.y * g.width + p.x;
    const top = g.top[i] ?? -1;
    if (top < 0) continue;
    const ray = rayAt(p);
    if (g.veil[i] && ray < (g.floor[i] ?? 0) + FOLIAGE_FEET - 1e-6) veiled = true;
    const open = g.opening[i] ?? 0;
    if (open) {
      // Meurtrière ou fenêtre : on voit au travers ; abri pour qui se tient derrière.
      raise(open === 2 ? 'greater' : 'standard');
      continue;
    }
    if (top > ray + 1e-6) return { blocked: true, cover: 'none', veiled };
    // Un obstacle qui monte jusqu'à moins de 5 ft sous la ligne cache une partie de la cible.
    if (top > ray - EYE_FEET + 1e-6 && top > Math.min(ha, hb) - EYE_FEET + 1e-6) raise('standard');
  }
  for (const p of grazed) {
    if (p.x < 0 || p.y < 0 || p.x >= g.width || p.y >= g.height) continue;
    const i = p.y * g.width + p.x;
    const top = g.top[i] ?? -1;
    if (top < 0) continue;
    // Un coin frôlé ne coupe jamais la vue : abri standard s'il dépasse le bas de la cible.
    if (top > rayAt(p) - EYE_FEET + 1e-6 && top > Math.min(ha, hb) - EYE_FEET + 1e-6)
      raise('standard');
  }
  return { blocked: false, cover, veiled };
}
