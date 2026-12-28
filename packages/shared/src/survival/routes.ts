/**
 * Trajets probables de chaque arrivée ennemie jusqu'au cœur (un par porte ou passage emprunté), montrés pendant les préparatifs et
 * recalculés à chaque ouvrage : les portes s'ouvrent ; s'il n'y a pas d'autre passage, l'ennemi force
 * la porte extérieure ou la barricade, puis, faute de mieux, la palissade.
 */
import { heartCell } from '../combat/heroPowers3.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { DIRECTIONS } from '../grid/directions.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { shortestPathTree } from '../pathfinding/dijkstra.ts';
import type { StructureKind } from '../data/templates.ts';
import type { GameState, World } from '../state/types.ts';
import { cellsByDistance } from '../state/formation.ts';
import { arrivalSides } from './sides.ts';

export interface EnemyRoute {
  side: string;
  path: Pos[];
  /** Part de la troupe de ce côté qui devrait le suivre, de 0 à 1. */
  share: number;
  /** Ouvrages à forcer sur ce trajet. */
  breach: Pos[];
}

const FIXED = ['gap', 'lever', 'seal'] as const;

/** Ce qui arrête l'ennemi, essai après essai : d'abord tout contourner, puis forcer. */
const STOPS: readonly (readonly StructureKind[])[] = [
  // Une porte fermée se contourne ; quand toutes le sont, l'ennemi ouvre celle qui l'arrange.
  [
    'door',
    'gate',
    'barricade',
    'palisade',
    'brazier',
    'ballista',
    'cauldron',
    'barrel',
    'standard',
    'shelf',
    ...FIXED,
  ],
  [
    'gate',
    'barricade',
    'palisade',
    'brazier',
    'ballista',
    'cauldron',
    'barrel',
    'standard',
    'shelf',
    ...FIXED,
  ],
  ['palisade', 'brazier', 'ballista', 'cauldron', 'barrel', 'standard', 'shelf', ...FIXED],
  ['brazier', 'ballista', 'cauldron', 'barrel', 'standard', 'shelf', ...FIXED],
];

/** Ennemis d'un même côté pris en compte : chacun part de sa case, donc peut-être par ailleurs. */
const SQUAD = 8;

let memo: { key: string; routes: EnemyRoute[] } | null = null;

export function enemyRoutes(s: GameState, world: World): EnemyRoute[] {
  const map = survivalMapOf(s);
  const index = world.maps[map.id];
  const sides = arrivalSides(s) ?? [];
  if (!index || sides.length === 0) return [];
  // Recalculé seulement quand un ouvrage ou une arrivée change.
  const works = s.creatures.filter((c) => c.structure && c.mapId === map.id && !c.dead);
  const heart = heartCell(s, map.heart);
  const key = `${map.id}|${heart.join()}|${sides.join()}|${works.map((c) => `${c.structure}${c.doorOpen ? 'o' : ''}${index.keyOf(c.pos)}`).join()}`;
  if (memo?.key === key) return memo.routes;
  const routes = sides.flatMap((side) => sideRoutes(s, index, side, heart));
  memo = { key, routes };
  return routes;
}

/** Trajets d'un côté : un par passage emprunté, le plus suivi d'abord. */
function sideRoutes(
  s: GameState,
  index: MapIndex,
  side: string,
  heart: readonly [number, number],
): EnemyRoute[] {
  const from = index.def.spawns[side];
  if (!from) return [];
  const starts = cellsByDistance(index, from, (c) => c.walkable && c.layer === 0).slice(0, SQUAD);
  const found = new Map<string, { path: Pos[]; n: number }>();
  let total = 0;
  for (const start of starts) {
    const at: Pos = { x: start.x, y: start.y, layer: start.layer };
    let path: Pos[] | null = null;
    for (const stops of STOPS) if ((path = routeTo(s, index, at, heart, stops))) break;
    if (!path) continue;
    total += 1;
    const key = passage(s, index, path, heart);
    const known = found.get(key);
    if (known) known.n += 1;
    else found.set(key, { path, n: 1 });
  }
  return [...found.values()]
    .sort((a, b) => b.n - a.n)
    .map(({ path, n }) => ({ side, path, share: n / total, breach: breaches(s, index, path) }));
}

/** Ce qui distingue deux trajets : les portes franchies, ou à défaut le côté par où ils abordent. */
function passage(
  s: GameState,
  index: MapIndex,
  path: readonly Pos[],
  heart: readonly [number, number],
): string {
  const doors = path
    .filter((p) =>
      s.creatures.some(
        (c) =>
          (c.structure === 'door' || c.structure === 'gate') &&
          c.mapId === index.def.id &&
          index.keyOf(c.pos) === index.keyOf(p),
      ),
    )
    .map((p) => index.keyOf(p));
  if (doors.length > 0) return doors.join();
  const near = path.find((p) => Math.max(Math.abs(p.x - heart[0]), Math.abs(p.y - heart[1])) <= 6);
  if (!near) return '';
  return String(Math.round(Math.atan2(near.y - heart[1], near.x - heart[0]) / (Math.PI / 4)) & 7);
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
    if (
      c.mapId === index.def.id &&
      !c.dead &&
      !c.doorOpen &&
      c.structure &&
      stops.includes(c.structure)
    )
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
