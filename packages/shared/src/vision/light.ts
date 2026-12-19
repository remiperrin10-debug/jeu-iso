/**
 * Lot 8 : lumière (Player Core p. 432). Trois niveaux : vive, faible, ténèbres. Une source éclaire
 * en lumière vive jusqu'à son rayon et en lumière faible jusqu'au double. La lumière ne traverse
 * pas les murs (même calcul que la ligne de vue, depuis 5 ft au-dessus du sol de la source).
 *
 * Sources : la lumière ambiante de la carte (vive par défaut : le jour), les sources fixes
 * (braseros), les objets tenus en main (lanterne, torche) et les orbes du sort Lumière.
 */
import { CELL_FEET } from '../constants.ts';
import { ITEMS } from '../data/equipment.ts';
import type { LightLevel, Pos } from '../grid/types.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { GameState, World } from '../state/types.ts';
import { EYE_FEET, sightGrid, sightLine } from './sight.ts';

export const LIGHT_DARK = 0;
export const LIGHT_DIM = 1;
export const LIGHT_BRIGHT = 2;

const LEVELS: Readonly<Record<LightLevel, number>> = { dark: 0, dim: 1, bright: 2 };

export interface LightSourceAt {
  id: string;
  pos: Pos;
  brightFeet: number;
  /** Qui porte la lumière (créature), s'il y a lieu. */
  holderId?: string;
}

/** Sources de lumière d'une carte dans cet état. */
export function lightSources(state: GameState, world: World, mapId: string): LightSourceAt[] {
  const index = world.maps[mapId];
  if (!index) return [];
  const out: LightSourceAt[] = (index.def.lights ?? []).map((l) => ({
    id: l.id,
    pos: l.pos,
    brightFeet: l.brightFeet,
  }));
  for (const c of state.creatures) {
    if (c.mapId !== mapId || c.dead) continue;
    let best = 0;
    for (const id of c.held) best = Math.max(best, ITEMS[id]?.light ?? 0);
    if (best > 0) out.push({ id: `tenue-${c.id}`, pos: c.pos, brightFeet: best, holderId: c.id });
  }
  for (const l of state.lights ?? []) {
    if (l.mapId !== mapId) continue;
    const holder = l.attachedTo ? state.creatures.find((c) => c.id === l.attachedTo) : undefined;
    if (l.attachedTo && (!holder || holder.dead || holder.mapId !== mapId)) continue;
    out.push({
      id: l.id,
      pos: holder ? holder.pos : l.pos,
      brightFeet: l.brightFeet,
      ...(holder ? { holderId: holder.id } : {}),
    });
  }
  return out;
}

const lightCache = new WeakMap<object, Map<string, Uint8Array>>();

/**
 * Niveau de lumière de chaque case (x, y) de la carte : 0 ténèbres, 1 faible, 2 vive.
 * Mis en cache par état.
 */
export function lightGrid(state: GameState, world: World, mapId: string): Uint8Array {
  let byMap = lightCache.get(state);
  const hit = byMap?.get(mapId);
  if (hit) return hit;
  const index = world.maps[mapId];
  if (!index) throw new Error(`Carte inconnue : ${mapId}`);
  const { width, height } = index;
  const ambient = LEVELS[index.def.ambient ?? 'bright'];
  const grid = new Uint8Array(width * height).fill(ambient);
  if (ambient < LIGHT_BRIGHT) {
    const g = sightGrid(state, world, mapId);
    for (const src of lightSources(state, world, mapId)) {
      const srcH = (index.cellAtPos(src.pos)?.z ?? 0) * CELL_FEET + EYE_FEET;
      const reach = Math.ceil((2 * src.brightFeet) / CELL_FEET);
      for (
        let y = Math.max(0, src.pos.y - reach);
        y <= Math.min(height - 1, src.pos.y + reach);
        y++
      ) {
        for (
          let x = Math.max(0, src.pos.x - reach);
          x <= Math.min(width - 1, src.pos.x + reach);
          x++
        ) {
          const i = y * width + x;
          const d = distanceFeet(src.pos, { x, y, layer: 0 });
          if (d > 2 * src.brightFeet) continue;
          const level = d <= src.brightFeet ? LIGHT_BRIGHT : LIGHT_DIM;
          if ((grid[i] ?? 0) >= level) continue;
          if (x !== src.pos.x || y !== src.pos.y) {
            const cell = index.cellAt(x, y, 0);
            if (!cell) continue;
            // La case éclairée : une créature debout dessus, ou le sommet d'un mur.
            const h = cell.walkable ? cell.z * CELL_FEET + EYE_FEET : cell.z * CELL_FEET;
            if (sightLine(g, src.pos, srcH, { x, y }, h).blocked) continue;
          }
          grid[i] = level;
        }
      }
    }
  }
  if (!byMap) {
    byMap = new Map();
    lightCache.set(state, byMap);
  }
  byMap.set(mapId, grid);
  return grid;
}

/** Niveau de lumière d'une case. */
export function lightAt(
  state: GameState,
  world: World,
  mapId: string,
  p: { x: number; y: number },
): number {
  const index = world.maps[mapId];
  if (!index) return LIGHT_BRIGHT;
  return lightGrid(state, world, mapId)[p.y * index.width + p.x] ?? LIGHT_DARK;
}
