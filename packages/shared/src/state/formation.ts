import type { MapIndex } from '../grid/mapIndex.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import type { PathResult } from '../pathfinding/astar.ts';
import { findPath } from '../pathfinding/astar.ts';
import { dijkstraCosts } from '../pathfinding/dijkstra.ts';
import type { Creature, GameState, Intent, World } from './types.ts';

/** Rayon de recherche des cases libres autour d'une cible, en pieds. */
const FORMATION_RADIUS_FEET = 150;

/**
 * Cases candidates autour de `target`, classées par coût de chemin depuis la cible
 * (jamais à vol d'oiseau : pas de case derrière un mur ou en haut d'une terrasse sans accès),
 * puis par clé pour un ordre déterministe. La cible elle-même vient en premier.
 */
export function cellsByDistance(
  index: MapIndex,
  target: Pos,
  isFree: (cell: Cell) => boolean,
  isBlocked?: (cell: Cell) => boolean,
): Cell[] {
  const costs = dijkstraCosts(index, target, FORMATION_RADIUS_FEET, isBlocked ? { isBlocked } : {});
  const out: { cell: Cell; cost: number; key: number }[] = [];
  for (const [key, cost] of costs) {
    const cell = index.cellByKey(key);
    if (cell && isFree(cell)) out.push({ cell, cost, key });
  }
  out.sort((a, b) => a.cost - b.cost || a.key - b.key);
  return out.map((o) => o.cell);
}

/** Créatures vivantes de la carte courante. */
export function livingOnMap(state: GameState, mapId: string): Creature[] {
  return state.creatures.filter((c) => c.mapId === mapId && !c.dead);
}

/**
 * Place `count` personnages autour d'un spawn : le premier sur le spawn, les autres
 * sur les cases libres les plus proches (praticables, hors transitions, hors cases occupées).
 */
export function placeAround(
  index: MapIndex,
  spawn: Pos,
  count: number,
  occupied: (cell: Cell) => boolean = () => false,
): Pos[] {
  const cells = cellsByDistance(
    index,
    spawn,
    (c) => c.walkable && c.transitionId === undefined && !occupied(c),
    occupied,
  );
  if (cells.length < count) {
    throw new Error(
      `Carte ${index.def.id} : pas assez de place autour du spawn pour ${count} personnages.`,
    );
  }
  return cells.slice(0, count).map(toPos);
}

export interface PlannedMove {
  characterId: string;
  result: PathResult;
}

/**
 * Prépare le déplacement d'un groupe vers `target` (exploration) : le premier de `memberIds` va sur
 * la case visée, les autres sur les cases libres les plus proches de celle-ci.
 * Renvoie les intentions dans l'ordre où les appliquer (suiveurs d'abord, meneur en dernier,
 * pour qu'une éventuelle transition se déclenche après tous les déplacements), ou null si
 * le meneur ne peut pas atteindre la cible.
 */
export function planGroupMove(
  world: World,
  state: GameState,
  memberIds: readonly string[],
  target: Pos,
): { leader: PlannedMove; followers: PlannedMove[]; intents: Intent[] } | null {
  const index = world.maps[state.mapId];
  if (!index) return null;
  const living = livingOnMap(state, state.mapId);
  const members = memberIds
    .map((id) =>
      living.find((c) => c.id === id && c.side === 'party' && !c.npcAlly && !c.unconscious),
    )
    .filter((c): c is Creature => c !== undefined);
  const leader = members[0];
  if (!leader) return null;

  const occupiedBy = (cell: Cell, except: string): boolean =>
    living.some((c) => c.id !== except && samePos(c.pos, cell));
  // Lot 7 : un ouvrage du fortin bloque aussi le passage.
  const enemyAt = (cell: Cell): boolean =>
    living.some(
      (c) => (c.side === 'enemy' || (!!c.structure && !c.doorOpen)) && samePos(c.pos, cell),
    );

  const leaderPath = findPath(index, leader.pos, target, {
    isOccupied: (cell) => occupiedBy(cell, leader.id),
    isBlocked: enemyAt,
    speedFeet: leader.speedFeet,
  });
  if (!leaderPath || leaderPath.path.length < 2) return null;
  const leaderMove: PlannedMove = { characterId: leader.id, result: leaderPath };

  const reserved: Pos[] = [target];
  const followers: PlannedMove[] = [];
  const candidates = cellsByDistance(
    index,
    target,
    (c) => c.walkable && c.transitionId === undefined && !living.some((ch) => samePos(ch.pos, c)),
    enemyAt,
  );

  for (const member of members.slice(1)) {
    for (const cell of candidates) {
      if (reserved.some((r) => samePos(r, cell))) continue;
      const res = findPath(index, member.pos, cell, {
        isOccupied: (c) => occupiedBy(c, member.id),
        isBlocked: enemyAt,
        speedFeet: member.speedFeet,
      });
      if (!res || res.path.length < 2) continue;
      reserved.push(toPos(cell));
      followers.push({ characterId: member.id, result: res });
      break;
    }
  }

  const intents: Intent[] = [...followers, leaderMove].map((m) => ({
    type: 'move',
    characterId: m.characterId,
    path: m.result.path,
  }));
  return { leader: leaderMove, followers, intents };
}
