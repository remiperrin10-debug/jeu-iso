import { DEFAULT_SPEED_FEET } from '../constants.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import { flyNeighborsOf, neighborsOf } from '../grid/neighbors.ts';
import type { Cell, Pos } from '../grid/types.ts';
import type { DiagonalParity } from '../rules/movement.ts';
import { movementHeuristic, stepCost, stridesNeeded } from '../rules/movement.ts';
import { MinHeap } from './heap.ts';

export interface PathOptions {
  /** Case occupée par un allié : traversable, mais interdite en fin de trajet. */
  isOccupied?: (cell: Cell) => boolean;
  /** Vitesse utilisée pour compter les actions Marcher. */
  speedFeet?: number;
  /** Case infranchissable (occupée par un ennemi, par exemple). */
  isBlocked?: (cell: Cell) => boolean;
  /** Parité des diagonales au départ (0 par défaut). */
  startParity?: DiagonalParity;
  /** Lot 12 : le déplaceur vole. */
  fly?: boolean;
  /** Le terrain difficile ne le ralentit pas (relique « Bottes de brume »). */
  anyTerrain?: boolean;
}

export interface PathResult {
  /** Trajet complet, case de départ comprise. */
  path: Pos[];
  costFeet: number;
  /** Nombre d'actions Marcher : ceil(coût / vitesse). */
  strides: number;
}

/**
 * Plus court chemin au sens des règles PF2e (A* maison).
 * L'état d'un nœud est (case, parité des diagonales), car le coût d'une diagonale dépend
 * du nombre de diagonales déjà parcourues. Renvoie null si la cible est inaccessible.
 */
export function findPath(
  index: MapIndex,
  from: Pos,
  to: Pos,
  options: PathOptions = {},
): PathResult | null {
  const start = index.cellAtPos(from);
  const goal = index.cellAtPos(to);
  if (!start || !goal || !goal.walkable) return null;
  const speed = options.speedFeet ?? DEFAULT_SPEED_FEET;
  if (samePos(start, goal)) return { path: [toPos(start)], costFeet: 0, strides: 0 };
  if (options.isOccupied?.(goal)) return null;

  const stateCount = index.size * 2;
  const g = new Float64Array(stateCount).fill(Infinity);
  const parent = new Int32Array(stateCount).fill(-1);
  const closed = new Uint8Array(stateCount);
  const goalKey = index.keyOf(goal);
  const open = new MinHeap();

  if (options.isBlocked?.(goal)) return null;
  const startParity = options.startParity ?? 0;
  const startState = index.keyOf(start) * 2 + startParity;
  g[startState] = 0;
  open.push(startState, movementHeuristic(start, goal, startParity), 0);

  for (let state = open.pop(); state !== undefined; state = open.pop()) {
    if (closed[state] === 1) continue;
    closed[state] = 1;
    const key = state >> 1;
    const parity = (state & 1) as DiagonalParity;
    const cell = index.cellByKey(key);
    if (!cell) continue;
    const gHere = g[state] ?? Infinity;

    if (key === goalKey) {
      const path: Pos[] = [];
      for (let s = state; s !== -1; s = parent[s] ?? -1) {
        const c = index.cellByKey(s >> 1);
        if (c) path.push(toPos(c));
      }
      path.reverse();
      return { path, costFeet: gHere, strides: stridesNeeded(gHere, speed) };
    }

    const near = options.fly ? flyNeighborsOf(index, cell) : neighborsOf(index, cell);
    for (const n of near) {
      if (options.isBlocked?.(n.cell)) continue;
      const step = stepCost(
        n.diagonal,
        parity,
        options.fly || options.anyTerrain ? 'normal' : n.cell.terrain,
      );
      const nState = index.keyOf(n.cell) * 2 + step.parity;
      if (closed[nState] === 1) continue;
      const ng = gHere + step.feet;
      if (ng < (g[nState] ?? Infinity)) {
        g[nState] = ng;
        parent[nState] = state;
        const h = movementHeuristic(n.cell, goal, step.parity);
        open.push(nState, ng + h, h);
      }
    }
  }
  return null;
}
