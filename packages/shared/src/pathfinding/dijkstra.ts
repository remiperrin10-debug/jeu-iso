import type { MapIndex } from '../grid/mapIndex.ts';
import { neighborsOf } from '../grid/neighbors.ts';
import type { Pos } from '../grid/types.ts';
import type { DiagonalParity } from '../rules/movement.ts';
import { stepCost } from '../rules/movement.ts';
import { MinHeap } from './heap.ts';

/**
 * Dijkstra exhaustif sur les états (case, parité des diagonales), sans heuristique.
 * Renvoie, pour chaque case atteinte, le coût minimal en pieds (clé = index.keyOf).
 * Sert de référence aux tests de l'A* et au placement en formation.
 */
export function dijkstraCosts(
  index: MapIndex,
  from: Pos,
  maxCostFeet = Infinity,
): Map<number, number> {
  const best = new Map<number, number>();
  const start = index.cellAtPos(from);
  if (!start) return best;

  const stateCount = index.size * 2;
  const g = new Float64Array(stateCount).fill(Infinity);
  const closed = new Uint8Array(stateCount);
  const open = new MinHeap();
  const startState = index.keyOf(start) * 2;
  g[startState] = 0;
  open.push(startState, 0);

  for (let state = open.pop(); state !== undefined; state = open.pop()) {
    if (closed[state] === 1) continue;
    closed[state] = 1;
    const key = state >> 1;
    const parity = (state & 1) as DiagonalParity;
    const cost = g[state] ?? Infinity;
    if (!best.has(key)) best.set(key, cost);
    const cell = index.cellByKey(key);
    if (!cell) continue;
    for (const n of neighborsOf(index, cell)) {
      const step = stepCost(n.diagonal, parity, n.cell.terrain);
      const ng = cost + step.feet;
      if (ng > maxCostFeet) continue;
      const nState = index.keyOf(n.cell) * 2 + step.parity;
      if (ng < (g[nState] ?? Infinity)) {
        g[nState] = ng;
        open.push(nState, ng);
      }
    }
  }
  return best;
}

/** Coût minimal de `from` à `to`, ou Infinity si `to` est inaccessible. */
export function dijkstraCost(index: MapIndex, from: Pos, to: Pos): number {
  const goal = index.cellAtPos(to);
  if (!goal) return Infinity;
  return dijkstraCosts(index, from).get(index.keyOf(goal)) ?? Infinity;
}
