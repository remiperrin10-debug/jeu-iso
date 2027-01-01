import type { MapIndex } from '../grid/mapIndex.ts';
import { flyNeighborsOf, neighborsOf } from '../grid/neighbors.ts';
import type { Cell, Pos } from '../grid/types.ts';
import type { DiagonalParity } from '../rules/movement.ts';
import { stepCost } from '../rules/movement.ts';
import { MinHeap } from './heap.ts';

/**
 * Dijkstra exhaustif sur les états (case, parité des diagonales), sans heuristique.
 * Renvoie, pour chaque case atteinte, le coût minimal en pieds (clé = index.keyOf).
 * Sert de référence aux tests de l'A* et au placement en formation.
 */
export interface DijkstraOptions {
  /** Case infranchissable (occupée par un ennemi, par exemple). */
  isBlocked?: (cell: Cell) => boolean;
  startParity?: DiagonalParity;
  /** Lot 12 : le déplaceur vole (voir grid/neighbors.ts). */
  fly?: boolean;
  /** Le terrain difficile ne le ralentit pas (relique « Bottes de brume »). */
  anyTerrain?: boolean;
  /** Terrain d'une case pour ce déplacement (Traverser : la case d'un ennemi ralentit). */
  terrainOf?: (cell: Cell) => Cell['terrain'];
}

export function dijkstraCosts(
  index: MapIndex,
  from: Pos,
  maxCostFeet = Infinity,
  options: DijkstraOptions = {},
): Map<number, number> {
  const best = new Map<number, number>();
  const start = index.cellAtPos(from);
  if (!start) return best;

  const stateCount = index.size * 2;
  const g = new Float64Array(stateCount).fill(Infinity);
  const closed = new Uint8Array(stateCount);
  const open = new MinHeap();
  const startState = index.keyOf(start) * 2 + (options.startParity ?? 0);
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
    const near = options.fly ? flyNeighborsOf(index, cell) : neighborsOf(index, cell);
    for (const n of near) {
      if (options.isBlocked?.(n.cell)) continue;
      const step = stepCost(
        n.diagonal,
        parity,
        options.fly || options.anyTerrain
          ? 'normal'
          : (options.terrainOf?.(n.cell) ?? n.cell.terrain),
      );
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

export interface PathTree {
  /** Coût minimal jusqu'à une case, ou Infinity. */
  costTo(pos: Pos): number;
  /** Plus court chemin jusqu'à une case (départ compris), ou null. */
  pathTo(pos: Pos): Pos[] | null;
}

/**
 * Arbre des plus courts chemins depuis une case (Dijkstra sur les états case + parité) :
 * un seul calcul, puis autant de chemins que nécessaire.
 */
export function shortestPathTree(
  index: MapIndex,
  from: Pos,
  options: DijkstraOptions = {},
): PathTree {
  const stateCount = index.size * 2;
  const g = new Float64Array(stateCount).fill(Infinity);
  const parent = new Int32Array(stateCount).fill(-1);
  const closed = new Uint8Array(stateCount);
  const start = index.cellAtPos(from);
  if (start) {
    const open = new MinHeap();
    const s0 = index.keyOf(start) * 2 + (options.startParity ?? 0);
    g[s0] = 0;
    open.push(s0, 0);
    for (let state = open.pop(); state !== undefined; state = open.pop()) {
      if (closed[state] === 1) continue;
      closed[state] = 1;
      const cell = index.cellByKey(state >> 1);
      if (!cell) continue;
      const cost = g[state] ?? Infinity;
      const near = options.fly ? flyNeighborsOf(index, cell) : neighborsOf(index, cell);
      for (const n of near) {
        if (options.isBlocked?.(n.cell)) continue;
        const step = stepCost(
          n.diagonal,
          (state & 1) as DiagonalParity,
          options.fly || options.anyTerrain
            ? 'normal'
            : (options.terrainOf?.(n.cell) ?? n.cell.terrain),
        );
        const nState = index.keyOf(n.cell) * 2 + step.parity;
        if (cost + step.feet < (g[nState] ?? Infinity)) {
          g[nState] = cost + step.feet;
          parent[nState] = state;
          open.push(nState, cost + step.feet);
        }
      }
    }
  }
  const bestState = (pos: Pos): number => {
    const cell = index.cellAtPos(pos);
    if (!cell) return -1;
    const k = index.keyOf(cell) * 2;
    const a = g[k] ?? Infinity;
    const b = g[k + 1] ?? Infinity;
    if (a === Infinity && b === Infinity) return -1;
    return a <= b ? k : k + 1;
  };
  return {
    costTo: (pos) => {
      const st = bestState(pos);
      return st < 0 ? Infinity : (g[st] ?? Infinity);
    },
    pathTo: (pos) => {
      const st = bestState(pos);
      if (st < 0) return null;
      const out: Pos[] = [];
      for (let x = st; x !== -1; x = parent[x] ?? -1) {
        const c = index.cellByKey(x >> 1);
        if (c) out.push({ x: c.x, y: c.y, layer: c.layer });
      }
      return out.reverse();
    },
  };
}
