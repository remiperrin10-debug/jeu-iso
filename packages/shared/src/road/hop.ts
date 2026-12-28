/** Rogue Riders : courir jusqu'au bord et bondir sur un autre plancher, en une seule décision. */
import { leapTargets } from '../combat/actions.ts';
import { blocksMovement, occupant } from '../combat/core.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { shortestPathTree } from '../pathfinding/dijkstra.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { ROAD_MAP } from './layout.ts';

export interface Hop {
  /** Course jusqu'au bord (absente : on y est). */
  path?: Pos[];
  to: Pos;
  actions: number;
  /** Course avant le bond, en pieds. */
  run: number;
}

/** Le trajet « Marcher puis Bondir » vers cette case, en deux actions au plus, ou null. */
export function hopPlan(s: GameState, world: World, me: Creature, target: Pos): Hop | null {
  const combat = s.combat;
  const index = world.maps[ROAD_MAP];
  if (!s.road || !combat || !index || me.mapId !== ROAD_MAP || me.prone) return null;
  if (samePos(me.pos, target)) return null;
  const lands = (from: Pos): boolean =>
    leapTargets(s, world, { ...me, pos: from }).some((c) => samePos(c, target));
  if (combat.actionsLeft >= 1 && lands(me.pos)) return { to: toPos(target), actions: 1, run: 0 };
  if (combat.actionsLeft < 2) return null;
  const tree = shortestPathTree(index, me.pos, {
    isBlocked: (c) => blocksMovement(s, me, c),
    startParity: combat.diagonalParity,
  });
  let best: { cell: Cell; cost: number } | null = null;
  for (let y = target.y - 3; y <= target.y + 3; y++)
    for (let x = target.x - 3; x <= target.x + 3; x++)
      for (const cell of index.cellsAt(x, y)) {
        if (!cell.walkable || occupant(s, ROAD_MAP, cell, me.id)) continue;
        const cost = tree.costTo(cell);
        if (cost > me.speedFeet || (best && cost >= best.cost) || !lands(toPos(cell))) continue;
        best = { cell, cost };
      }
  const path = best ? tree.pathTo(best.cell) : null;
  if (!best || !path || path.length < 2) return null;
  return { path: path.map(toPos), to: toPos(target), actions: 2, run: best.cost };
}
