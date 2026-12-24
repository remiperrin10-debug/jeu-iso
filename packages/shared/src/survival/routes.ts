/**
 * Trajet probable de chaque arrivée ennemie jusqu'au cœur, montré pendant les préparatifs et
 * recalculé à chaque ouvrage : les portes s'ouvrent ; s'il n'y a pas d'autre passage, l'ennemi force
 * la porte extérieure ou la barricade, puis, faute de mieux, la palissade.
 */
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { DIRECTIONS } from '../grid/directions.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { shortestPathTree } from '../pathfinding/dijkstra.ts';
import type { StructureKind } from '../data/templates.ts';
import type { GameState, World } from '../state/types.ts';
import { arrivalSides } from './sides.ts';

export interface EnemyRoute {
  side: string;
  path: Pos[];
  /** Ouvrages à forcer sur ce trajet. */
  breach: Pos[];
}

/** Ce qui arrête l'ennemi, essai après essai : d'abord tout contourner, puis forcer. */
const STOPS: readonly (readonly StructureKind[])[] = [
  ['gate', 'barricade', 'palisade', 'brazier', 'ballista', 'cauldron', 'barrel', 'standard', 'gap'],
  ['palisade', 'brazier', 'ballista', 'cauldron', 'barrel', 'standard', 'gap'],
  ['brazier', 'ballista', 'cauldron', 'barrel', 'standard', 'gap'],
];

export function enemyRoutes(s: GameState, world: World): EnemyRoute[] {
  const map = survivalMapOf(s);
  const index = world.maps[map.id];
  if (!index) return [];
  return (arrivalSides(s) ?? []).flatMap((side) => {
    const from = index.def.spawns[side];
    if (!from) return [];
    const start: Pos = { x: from.x, y: from.y, layer: from.layer };
    for (const stops of STOPS) {
      const path = routeTo(s, index, start, map.heart, stops);
      if (path) return [{ side, path, breach: breaches(s, index, path) }];
    }
    return [];
  });
}

function routeTo(
  s: GameState,
  index: MapIndex,
  from: Pos,
  heart: readonly [number, number],
  stops: readonly StructureKind[],
): Pos[] | null {
  const shut = new Set<number>();
  for (const c of s.creatures)
    if (c.mapId === index.def.id && !c.dead && c.structure && stops.includes(c.structure))
      shut.add(index.keyOf(c.pos));
  const tree = shortestPathTree(index, from, { isBlocked: (c) => shut.has(index.keyOf(c)) });
  let best: Cell | null = null;
  for (const d of DIRECTIONS)
    for (const cell of index.cellsAt(heart[0] + d.dx, heart[1] + d.dy))
      if (cell.walkable && tree.costTo(cell) < (best ? tree.costTo(best) : Infinity)) best = cell;
  return best ? tree.pathTo(best) : null;
}

function breaches(s: GameState, index: MapIndex, path: readonly Pos[]): Pos[] {
  return path.filter((p) =>
    s.creatures.some(
      (c) =>
        c.mapId === index.def.id &&
        !c.dead &&
        (c.structure === 'gate' || c.structure === 'barricade' || c.structure === 'palisade') &&
        index.keyOf(c.pos) === index.keyOf(p),
    ),
  );
}
