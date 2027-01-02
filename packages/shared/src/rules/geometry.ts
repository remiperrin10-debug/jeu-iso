/**
 * Géométrie du combat : distances, allonge, prise en tenaille, ligne de vue et abri.
 * Flanking : https://2e.aonprd.com/Rules.aspx?ID=2375 · Cover : https://2e.aonprd.com/Rules.aspx?ID=459
 */
import { CELL_FEET } from '../constants.ts';
import { weaponById } from '../data/items.ts';
import { attacksOf } from '../inventory/hands.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { vehicleAt } from '../road/layout.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { EYE_FEET, sightGrid, sightLine } from '../vision/sight.ts';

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
  // Lot 9, étape 3 : étourdi : ne peut pas agir (Player Core p. 445).
  return (
    !c.dead &&
    !c.leftBehind &&
    // Rendu : il ne fait plus rien.
    c.broken !== 'yield' &&
    !c.unconscious &&
    !c.asleep &&
    c.hp > 0 &&
    !c.structure &&
    !((c.stunned ?? 0) > 0) &&
    // Paralysie.
    !(c.effects ?? []).some((e) => e.kind === 'paralyzed')
  );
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

/**
 * Allonge de 10 ft : deux cases dans toutes les directions (Player Core p. 421 : la 2e diagonale
 * compte), et deux niveaux de hauteur. La ligne de vue se vérifie à part (evaluateStrike).
 */
export function inLongReach(world: World, a: Creature, b: Creature): boolean {
  if (a.mapId !== b.mapId) return false;
  const far = Math.max(Math.abs(a.pos.x - b.pos.x), Math.abs(a.pos.y - b.pos.y));
  return far >= 1 && far <= 2 && Math.abs(zOf(world, a) - zOf(world, b)) <= 2;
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
  // En bande (roublard 6) : il suffit que l'allié ait aussi la cible à portée.
  const anywhere = !!world.templates[attacker.templateId]?.abilities.gangUp;
  return creaturesOnMap(state, target.mapId).some(
    (ally) =>
      ally.id !== attacker.id &&
      ally.side === attacker.side &&
      canAct(ally) &&
      (anywhere || (ally.pos.x === ox && ally.pos.y === oy)) &&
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

export type CoverResult = 'none' | 'lesser' | 'standard' | 'greater' | 'blocked';

/**
 * Ligne de vue et abri entre deux créatures. Lot 8 : la ligne est calculée en trois dimensions
 * (vision/sight.ts) : un mur, un relief ou un ouvrage qui dépasse la ligne entre les yeux de
 * l'une et le sommet de l'autre la coupe ; sinon il donne un abri standard s'il en cache une
 * partie ; une meurtrière donne un abri important, une fenêtre un abri standard. Le tablier d'un
 * pont n'est jamais un obstacle. Sans obstacle, une créature sur la ligne donne un abri inférieur.
 */
export function coverBetween(
  state: GameState,
  world: World,
  from: Creature,
  to: Creature,
): CoverResult {
  const cover = coverOnLine(
    state,
    world,
    from.mapId,
    from.pos,
    zOf(world, from),
    to.pos,
    zOf(world, to),
    [from.id, to.id],
  );
  // Rogue Riders : un parapet protège le servant de la baliste, en haut de la Tour.
  if ((cover === 'none' || cover === 'lesser') && behindParapet(state, from, to)) return 'standard';
  return cover;
}

function behindParapet(state: GameState, from: Creature, to: Creature): boolean {
  if (!state.road || !to.npcAlly || from.side === to.side) return false;
  const on = vehicleAt(state, to.pos);
  if (on?.kind !== 'tour' || vehicleAt(state, from.pos) === on) return false;
  // La plate-forme : trois cases de côté, au fond de la Tour (road/layout.ts).
  const [x, y] = [to.pos.x - on.x, to.pos.y - on.y];
  return x >= 3 && x <= 5 && y >= 1 && y <= 2;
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
  if (!world.maps[mapId]) throw new Error(`Carte inconnue : ${mapId}`);
  const g = sightGrid(state, world, mapId);
  const line = sightLine(g, a, za * CELL_FEET + EYE_FEET, b, zb * CELL_FEET + EYE_FEET);
  if (line.blocked) return 'blocked';
  if (line.cover === 'greater') return 'greater';
  if (line.cover === 'standard') return 'standard';
  // Une créature sur la ligne (ou dont la case est frôlée) donne un abri inférieur ; un ouvrage
  // est déjà compté comme un obstacle.
  const { crossed, grazed } = lineCells(a, b);
  const on = new Set([...crossed, ...grazed].map((p) => `${p.x},${p.y}`));
  const lesser = creaturesOnMap(state, mapId).some(
    (c) => !excludeIds.includes(c.id) && !c.structure && on.has(`${c.pos.x},${c.pos.y}`),
  );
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
