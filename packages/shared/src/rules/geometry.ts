/**
 * Géométrie du combat : distances, allonge, prise en tenaille, ligne de vue et abri.
 * Flanking : https://2e.aonprd.com/Rules.aspx?ID=2375 · Cover : https://2e.aonprd.com/Rules.aspx?ID=459
 */
import { CELL_FEET } from '../constants.ts';
import { weaponById } from '../data/items.ts';
import { attacksOf } from '../inventory/hands.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import type { Creature, GameState, World } from '../state/types.ts';

/** Distance en pieds, mesurée comme un déplacement (1re diagonale 5 ft, 2e 10 ft…). */
export function distanceFeet(a: Pos, b: Pos): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return CELL_FEET * (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2));
}

export function mapOf(world: World, c: Creature): MapIndex {
  const index = world.maps[c.mapId];
  if (!index) throw new Error(`Carte inconnue : ${c.mapId}`);
  return index;
}

export function zOf(world: World, c: Creature): number {
  return mapOf(world, c).cellAtPos(c.pos)?.z ?? 0;
}

/** Une créature consciente et vivante, capable d'agir. */
export function canAct(c: Creature): boolean {
  // Lot 7 : un ouvrage du fortin (palissade, porte…) n'agit jamais.
  return !c.dead && !c.unconscious && !c.asleep && c.hp > 0 && !c.structure;
}

/**
 * Allonge de 5 ft : cases voisines (8 directions) et au plus 1 niveau de hauteur d'écart
 * (1 niveau = 5 ft).
 */
export function inMeleeReach(world: World, a: Creature, b: Creature): boolean {
  if (a.mapId !== b.mapId) return false;
  const dx = Math.abs(a.pos.x - b.pos.x);
  const dy = Math.abs(a.pos.y - b.pos.y);
  if (Math.max(dx, dy) !== 1) return false;
  return Math.abs(zOf(world, a) - zOf(world, b)) <= 1;
}

export function hasMeleeAttack(world: World, c: Creature): boolean {
  return attacksOf(world, c).some((a) => weaponById(a.weaponId).kind === 'melee');
}

/** Créatures vivantes de la même carte. */
export function creaturesOnMap(state: GameState, mapId: string): Creature[] {
  return state.creatures.filter((c) => c.mapId === mapId && !c.dead);
}

/**
 * La cible est-elle prise en tenaille par l'attaquant ? Il faut un allié de l'attaquant,
 * capable d'agir et d'attaquer au corps à corps, à portée de la cible, sur la case
 * exactement opposée (allonge de 5 ft).
 */
export function isFlankedBy(
  state: GameState,
  world: World,
  target: Creature,
  attacker: Creature,
): boolean {
  if (
    // Lot 7 : un objet (ouvrage du fortin) n'est jamais pris en tenaille.
    target.structure ||
    !canAct(attacker) ||
    !inMeleeReach(world, attacker, target) ||
    !hasMeleeAttack(world, attacker)
  )
    return false;
  const ox = 2 * target.pos.x - attacker.pos.x;
  const oy = 2 * target.pos.y - attacker.pos.y;
  return creaturesOnMap(state, target.mapId).some(
    (ally) =>
      ally.id !== attacker.id &&
      ally.side === attacker.side &&
      canAct(ally) &&
      ally.pos.x === ox &&
      ally.pos.y === oy &&
      inMeleeReach(world, ally, target) &&
      hasMeleeAttack(world, ally),
  );
}

/**
 * Cases traversées par le segment qui relie les centres de deux cases, extrémités exclues.
 * Un segment qui ne fait que frôler un coin ne compte pas les deux cases qui se touchent
 * (voir lineCells pour les obtenir).
 */
export function cellsOnLine(
  a: { x: number; y: number },
  b: { x: number; y: number },
): { x: number; y: number }[] {
  return lineCells(a, b).crossed;
}

/**
 * Cases traversées (crossed) et cases dont le segment frôle seulement un coin (grazed).
 * Lot 2b : un coin de mur frôlé compte comme un obstacle (abri standard, sans couper la vue),
 * un coin de case occupée par une créature donne un abri inférieur.
 */
export function lineCells(
  a: { x: number; y: number },
  b: { x: number; y: number },
): { crossed: { x: number; y: number }[]; grazed: { x: number; y: number }[] } {
  const out: { x: number; y: number }[] = [];
  const grazed: { x: number; y: number }[] = [];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
  // Les centres sont aux coordonnées entières, les bords à ±0,5.
  let tMaxX = dx === 0 ? Infinity : 0.5 * tDeltaX;
  let tMaxY = dy === 0 ? Infinity : 0.5 * tDeltaY;
  let x = a.x;
  let y = a.y;
  const EPS = 1e-9;
  while (!(x === b.x && y === b.y)) {
    if (Math.abs(tMaxX - tMaxY) < EPS) {
      grazed.push({ x: x + stepX, y }, { x, y: y + stepY });
      x += stepX;
      y += stepY;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
    } else if (tMaxX < tMaxY) {
      x += stepX;
      tMaxX += tDeltaX;
    } else {
      y += stepY;
      tMaxY += tDeltaY;
    }
    if (!(x === b.x && y === b.y)) out.push({ x, y });
    if (out.length > 1000) break;
  }
  return { crossed: out, grazed };
}

export type CoverResult = 'none' | 'lesser' | 'standard' | 'blocked';

/**
 * Ligne de vue et abri entre deux créatures (règle du lot 2) :
 * une case de sol traversée est un obstacle si c'est un mur, une haie ou un meuble plus haut que
 * la plus basse des deux créatures, ou un relief plus haut que les deux. Un obstacle plus haut que
 * les deux d'au moins 2 niveaux coupe la ligne de vue. Le tablier d'un pont n'est jamais un obstacle.
 * Sans obstacle, une créature sur la ligne donne un abri inférieur.
 */
export function coverBetween(
  state: GameState,
  world: World,
  from: Creature,
  to: Creature,
): CoverResult {
  return coverOnLine(state, world, from.mapId, from.pos, zOf(world, from), to.pos, zOf(world, to), [
    from.id,
    to.id,
  ]);
}

/** Même règle que coverBetween, entre deux points quelconques (origine d'une zone, case visée). */
export function coverOnLine(
  state: GameState,
  world: World,
  mapId: string,
  a: Pos,
  za: number,
  b: Pos,
  zb: number,
  excludeIds: readonly string[],
): CoverResult {
  const index = world.maps[mapId];
  if (!index) throw new Error(`Carte inconnue : ${mapId}`);
  const low = Math.min(za, zb);
  const high = Math.max(za, zb);
  let standard = false;
  let lesser = false;
  const others = creaturesOnMap(state, mapId).filter((c) => !excludeIds.includes(c.id));
  const isObstacle = (p: { x: number; y: number }): number | null => {
    const ground = index.cellAt(p.x, p.y, 0);
    if (!ground) return null;
    const obstacle = ground.walkable ? ground.z > high : ground.z > low;
    return obstacle ? ground.z : null;
  };
  const { crossed, grazed } = lineCells(a, b);
  // Lot 7 : un ouvrage du fortin (palissade, porte, barricade) donne un abri standard, comme un
  // muret (hypothèse : on tire par-dessus, il ne bloque pas la vue) ; une créature, un abri inférieur.
  const coverAt = (p: { x: number; y: number }): 'standard' | 'lesser' | null => {
    const o = others.find((c) => c.pos.x === p.x && c.pos.y === p.y);
    if (!o) return null;
    return o.structure && o.structure !== 'heart' ? 'standard' : 'lesser';
  };
  for (const p of crossed) {
    const z = isObstacle(p);
    if (z !== null) {
      if (z >= high + 2) return 'blocked';
      standard = true;
    }
    const c = coverAt(p);
    if (c === 'standard') standard = true;
    else if (c === 'lesser') lesser = true;
  }
  for (const p of grazed) {
    if (isObstacle(p) !== null) standard = true;
    const c = coverAt(p);
    if (c === 'standard') standard = true;
    else if (c === 'lesser') lesser = true;
  }
  if (standard) return 'standard';
  return lesser ? 'lesser' : 'none';
}

/** La créature touche-t-elle un obstacle derrière lequel s'abriter (mur, haie, meuble, relief) ? */
export function nextToCoverFeature(world: World, c: Creature): boolean {
  const index = mapOf(world, c);
  const z = zOf(world, c);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const cell = index.cellAt(c.pos.x + dx, c.pos.y + dy, 0);
      if (cell && (!cell.walkable || cell.z > z)) return true;
    }
  }
  return false;
}
