import { DIRECTIONS } from './directions.ts';
import type { MapIndex } from './mapIndex.ts';
import type { Cell } from './types.ts';

/**
 * Peut-on passer de `from` à `to`, en supposant les cases adjacentes ?
 * La case d'arrivée doit être praticable, et la hauteur identique,
 * ou différente de 1 si l'une des deux cases est un escalier.
 */
export function canStep(from: Cell, to: Cell): boolean {
  if (!to.walkable) return false;
  const dz = Math.abs(to.z - from.z);
  if (dz === 0) return true;
  return dz === 1 && (from.stairs || to.stairs);
}

/** Existe-t-il, à la position (x, y), une case reliée à `from` (toutes couches confondues) ? */
function linkedAt(index: MapIndex, from: Cell, x: number, y: number): boolean {
  return index.cellsAt(x, y).some((c) => canStep(from, c));
}

/**
 * Un pas d'une case à une case voisine (8 directions) est-il valide ?
 * Une diagonale est interdite si l'une des deux cases orthogonales qu'elle longe
 * n'est pas reliée à la case de départ (mur, ou dénivelé sans escalier) : on ne coupe pas les coins.
 */
export function isValidStep(index: MapIndex, from: Cell, to: Cell): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
  if (!canStep(from, to)) return false;
  if (dx !== 0 && dy !== 0) {
    return linkedAt(index, from, from.x + dx, from.y) && linkedAt(index, from, from.x, from.y + dy);
  }
  return true;
}

/**
 * Lot 12 : vol simplifié. Un volant se déplace en volant et se pose toujours à la fin : il passe
 * au-dessus du relief, des ouvrages (palissade, porte) et des toits bas, sans terrain difficile ni
 * coin à contourner. Une case infranchissable plus haute que 15 ft au-dessus de la case qu'il
 * quitte (mur de tour, mur du donjon) l'arrête (hypothèse : il ne monte pas plus haut d'un coup).
 */
export const FLY_CLEARANCE_LEVELS = 3;

export function isValidFlyStep(from: Cell, to: Cell, index?: MapIndex): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
  // Sous un toit (une case de l'étage au-dessus) : on n'y vole qu'à hauteur du sol, comme on y
  // marche ; on ne traverse pas le toit.
  if (index) {
    const roofed = (c: Cell): boolean =>
      c.layer === 0 && index.cellsAt(c.x, c.y).some((o) => o.layer === 1);
    if (roofed(to) && from.z > to.z + 1) return false;
    if (roofed(from) && to.z > from.z + 1) return false;
  }
  if (to.walkable) return true;
  // Souterrain : la roche touche le plafond.
  if (index?.def.indoor) return false;
  return to.z <= from.z + FLY_CLEARANCE_LEVELS;
}

/** Lot 12 : voisins d'une case pour un volant (toutes couches). */
export function flyNeighborsOf(index: MapIndex, from: Cell): readonly Neighbor[] {
  return remembered(FLY, index, from, () => computeFly(index, from));
}

function computeFly(index: MapIndex, from: Cell): Neighbor[] {
  const out: Neighbor[] = [];
  for (const d of DIRECTIONS) {
    for (const cell of index.cellsAt(from.x + d.dx, from.y + d.dy)) {
      if (isValidFlyStep(from, cell, index)) out.push({ cell, diagonal: d.dx !== 0 && d.dy !== 0 });
    }
  }
  return out;
}

/** Les cartes ne changent pas : les voisins de chaque case ne se calculent qu'une fois. */
type NeighborCache = WeakMap<MapIndex, (readonly Neighbor[] | undefined)[]>;
const WALK: NeighborCache = new WeakMap();
const FLY: NeighborCache = new WeakMap();

function remembered(
  cache: NeighborCache,
  index: MapIndex,
  from: Cell,
  compute: () => Neighbor[],
): readonly Neighbor[] {
  let list = cache.get(index);
  if (!list) cache.set(index, (list = []));
  const key = index.keyOf(from);
  // Une case d'une autre définition (test) ne se met pas en mémoire.
  if (index.cellByKey(key) !== from) return compute();
  return (list[key] ??= compute());
}

export interface Neighbor {
  cell: Cell;
  diagonal: boolean;
}

/** Cases atteignables en un pas depuis `from`, dans l'ordre de DIRECTIONS puis des couches. */
export function neighborsOf(index: MapIndex, from: Cell): readonly Neighbor[] {
  return remembered(WALK, index, from, () => computeWalk(index, from));
}

function computeWalk(index: MapIndex, from: Cell): Neighbor[] {
  const out: Neighbor[] = [];
  for (const d of DIRECTIONS) {
    for (const cell of index.cellsAt(from.x + d.dx, from.y + d.dy)) {
      if (isValidStep(index, from, cell)) {
        out.push({ cell, diagonal: d.dx !== 0 && d.dy !== 0 });
      }
    }
  }
  return out;
}
