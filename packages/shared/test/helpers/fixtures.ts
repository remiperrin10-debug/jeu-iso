import type { Cell, MapDef, MapIndex, Pos, Terrain, World } from '../../src/index.ts';
import {
  buildTestMaps,
  createDraft,
  createWorld,
  finalizeDraft,
  indexMap,
  patchRect,
} from '../../src/index.ts';

export function testWorld(): World {
  return createWorld(buildTestMaps());
}

export function mapIndexOf(world: World, id: string): MapIndex {
  const index = world.maps[id];
  if (!index) throw new Error(`carte ${id} absente`);
  return index;
}

export function cellOf(index: MapIndex, x: number, y: number, layer: 0 | 1 = 0): Cell {
  const c = index.cellAt(x, y, layer);
  if (!c) throw new Error(`pas de case (${x}, ${y}, ${layer})`);
  return c;
}

export const P = (x: number, y: number, layer: 0 | 1 = 0): Pos => ({ x, y, layer });

/** Carte vide w × h à z = 0, modifiable avant indexation. */
export function openMap(
  w: number,
  h: number,
  edit?: (
    patch: (x0: number, y0: number, x1: number, y1: number, p: Partial<Cell>) => void,
  ) => void,
): MapIndex {
  const d = createDraft('test', w, h);
  edit?.((x0, y0, x1, y1, p) => patchRect(d, x0, y0, x1, y1, p));
  return indexMap(finalizeDraft(d));
}

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Grille aléatoire 12 × 12 : murs, hauteurs 0–2, escaliers, boue, ronces et quelques ponts. */
export function randomMap(seed: number, size = 12): MapDef {
  const rand = rng(seed);
  const cells: Cell[] = [];
  const terrains: Terrain[] = ['normal', 'normal', 'normal', 'difficult', 'greaterDifficult'];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      cells.push({
        x,
        y,
        layer: 0,
        z: Math.floor(rand() * 3),
        walkable: rand() > 0.15,
        terrain: terrains[Math.floor(rand() * terrains.length)] ?? 'normal',
        stairs: rand() < 0.35,
      });
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (rand() < 0.08) {
        cells.push({
          x,
          y,
          layer: 1,
          z: 3 + Math.floor(rand() * 2),
          walkable: true,
          terrain: 'normal',
          stairs: false,
        });
      }
    }
  }
  return {
    id: `random-${seed}`,
    width: size,
    height: size,
    cells,
    transitions: [],
    spawns: {},
    enemies: [],
    npcs: [],
    containers: [],
  };
}
