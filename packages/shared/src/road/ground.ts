/**
 * Rogue Riders, lot 4 : le terrain autour du convoi à l'arrêt. Le convoi garde ses cases (rangées 8 à
 * 11, planchers à 10 ft) ; tout le reste devient du sol, avec un marchepied par wagon ouvert.
 * (Aucune règle ici : la carte se compose avec ce fichier.)
 */
import type { SceneId, SceneZone } from '../data/scenes.ts';
import type { Cell, Pos } from '../grid/types.ts';

type XY = readonly [number, number];
/**
 * . sable ; , broussaille ; ~ eau peu profonde ; : boue ; r rocher ; c caisses ; R falaise ;
 * L corniche (10 ft) ; < marche ; T mur ; P pavés
 */
type Glyph = '.' | ',' | '~' | ':' | 'r' | 'c' | 'R' | 'L' | '<' | 'T' | 'P';

const LOOKS: Readonly<Record<Glyph, Partial<Cell>>> = {
  '.': { z: 0, walkable: true },
  ',': { z: 0, walkable: true, decor: 'foliage' },
  '~': { z: 0, walkable: true, terrain: 'difficult', decor: 'water' },
  ':': { z: 0, walkable: true, terrain: 'difficult' },
  r: { z: 1, walkable: false, decor: 'stone' },
  c: { z: 1, walkable: false, decor: 'wood' },
  R: { z: 4, walkable: false, decor: 'ruin' },
  L: { z: 2, walkable: true, decor: 'ruin' },
  '<': { z: 1, walkable: true, stairs: true, decor: 'ruin' },
  T: { z: 2, walkable: false, decor: 'stone' },
  P: { z: 0, walkable: true, decor: 'stone' },
};

/** Tirage stable d'une case (0 à 1). */
function noise(x: number, y: number, k: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

export interface Ground {
  /** Ce qui se travaille, ou se prend : cases infranchissables, on se tient à côté. */
  spots: Pos[];
  /** Là où attendent les gens à ramener. */
  folk: Pos[];
  zones: Readonly<Record<SceneZone, XY>>;
}

/** Milieu du convoi : le décor se centre dessus. */
const middle = (end: number): number => Math.round((6 + end) / 2);
const at = (x: number, y: number): Pos => ({ x, y, layer: 0 });

/** Où sont les choses sur ce terrain, pour un convoi qui finit à la colonne `end`. */
export function groundOf(id: SceneId, end: number): Ground {
  const m = middle(end);
  const zones: Record<SceneZone, XY> = {
    north: [m, 0],
    south: [m + 2, 19],
    east: [Math.min(56, end + 12), 10],
    post: [m, 2],
    camp: [m + 2, 17],
    ledgeN: [m - 4, 3],
    ledgeS: [m + 6, 16],
  };
  switch (id) {
    case 'defile':
      return {
        spots: Array.from({ length: 14 }, (_, i) => at(0, i + 3)),
        folk: [],
        zones,
      };
    case 'barrage':
      return { spots: [at(m, 0)], folk: [], zones };
    case 'sauvetage':
      return {
        spots: [],
        folk: [at(end + 5, 15), at(end + 8, 14), at(end + 9, 17)],
        zones: { ...zones, camp: [end + 11, 16], south: [end - 2, 19] },
      };
    case 'pillage':
      return {
        spots: [at(m - 7, 17), at(m - 1, 18), at(m + 5, 17), at(m + 10, 18)],
        folk: [],
        zones: { ...zones, south: [m - 8, 19] },
      };
    default:
      return { spots: [], folk: [], zones };
  }
}

function glyphAt(id: SceneId, x: number, y: number, end: number): Glyph {
  const m = middle(end);
  const n = noise(x, y, id.length);
  const north = y < 8;
  /** Distance au convoi, en rangées : 1 au pied des wagons. */
  const away = north ? 8 - y : y - 11;
  const scatter = (rock: number, bush: number): Glyph =>
    away > 2 && n < rock ? 'r' : away > 1 && n < rock + bush ? ',' : '.';
  switch (id) {
    case 'gue': {
      if (y <= 1 || y >= 18) return n < 0.35 ? ',' : '.';
      if (y === 2 || y === 17) return n < 0.5 ? ':' : '.';
      return away > 2 && n < 0.05 ? 'r' : '~';
    }
    case 'defile': {
      const edge = Math.min(y, 19 - y);
      if (x === 0 && y >= 3 && y <= 16) return 'r';
      if (edge <= 1) return 'R';
      const mid = north ? m - 4 : m + 6;
      const d = Math.abs(x - mid);
      if (edge <= 3) return d <= 5 ? 'L' : d <= 6 && edge === 3 ? '<' : edge === 2 ? 'R' : '.';
      return away > 2 && n < 0.06 ? 'r' : n < 0.16 ? ':' : '.';
    }
    case 'barrage': {
      if (x === 0 && y >= 3 && y <= 16) return 'c';
      const d = Math.abs(x - m);
      // Le poste : trois murs, une ouverture de trois cases face au convoi.
      if (y <= 4 && d <= 6) {
        if (y === 4) return d <= 1 ? 'P' : 'T';
        if (d === 6) return 'T';
        if (y === 0 && d >= 4) return 'L';
        if (y === 1 && d === 4) return '<';
        if (y === 1 && d === 5) return 'L';
        return 'P';
      }
      if (!north && y >= 14 && y <= 15 && [m - 5, m - 4, m + 3, m + 4].includes(x)) return 'c';
      return scatter(0.03, 0.06);
    }
    case 'veillee': {
      // Deux cercles autour de rien.
      const d = Math.hypot(x - m, (away - 4) * 1.6);
      if (d < 1.6) return 'P';
      return Math.abs(d - 5.5) < 0.5 && n < 0.55 ? 'r' : scatter(0.03, 0.04);
    }
    case 'pillards':
      return away > 2 && n > 0.95 ? 'c' : scatter(0.06, 0.05);
    case 'sauvetage': {
      // Le wagon couché.
      if (x >= end + 6 && x <= end + 7 && y >= 14 && y <= 17) return 'c';
      if (x === end + 8 && (y === 15 || y === 16)) return 'c';
      return scatter(0.05, 0.05);
    }
    case 'pillage': {
      const d = Math.abs(x - m - 2);
      if (y >= 15 && d <= 13) {
        // Des tentes basses, et des caisses en guise d'enceinte.
        if (y === 15) return [2, 3, 7, 8, 12].includes(d) ? 'c' : '.';
        return 'P';
      }
      return scatter(0.05, 0.08);
    }
  }
}

/** Ce que le décor montre sur une case d'objectif. */
const PROPS: Readonly<Partial<Record<SceneId, string>>> = {
  defile: 'rocher',
  barrage: 'treuil',
  pillage: 'coffre',
};

/** Une case de sol autour du convoi garé. `steps` : marchepieds ; `taken` : caisses déjà prises. */
export function groundCell(
  id: SceneId,
  x: number,
  y: number,
  end: number,
  steps: ReadonlySet<string>,
  gone: ReadonlySet<string>,
): Cell {
  const key = `${x},${y}`;
  const make = (look: Partial<Cell>): Cell => ({
    x,
    y,
    layer: 0,
    z: 0,
    walkable: true,
    terrain: 'normal',
    stairs: false,
    ...look,
  });
  if (steps.has(key)) return make({ z: 1, stairs: true, decor: 'wood' });
  const { spots, folk } = groundOf(id, end);
  if (spots.some((p) => p.x === x && p.y === y)) {
    if (gone.has(key)) return make(LOOKS['.']);
    const prop = PROPS[id];
    return make({ ...LOOKS[id === 'pillage' ? 'c' : 'r'], ...(prop ? { prop } : {}) });
  }
  if (folk.some((p) => p.x === x && p.y === y)) return make(LOOKS['.']);
  // Le pied du convoi reste dégagé, devant et derrière compris.
  const beside = y >= 7 && y <= 12;
  const g = glyphAt(id, x, y, end);
  return make(LOOKS[beside && x > 0 && !'~:.'.includes(g) ? '.' : g]);
}
