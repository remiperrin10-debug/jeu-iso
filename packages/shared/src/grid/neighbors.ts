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

export interface Neighbor {
  cell: Cell;
  diagonal: boolean;
}

/** Cases atteignables en un pas depuis `from`, dans l'ordre de DIRECTIONS puis des couches. */
export function neighborsOf(index: MapIndex, from: Cell): Neighbor[] {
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
