/**
 * IA simple et déterministe : à état identique, elle décide toujours la même chose.
 * Elle décide une action à la fois (planNextAction), pour s'adapter aux réactions.
 * Elle sert aux ennemis, et aussi au groupe dans les combats simulés des tests.
 */
import { weaponById } from '../data/items.ts';
import { DIRECTIONS } from '../grid/directions.ts';
import { isValidStep } from '../grid/neighbors.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { toPos } from '../grid/mapIndex.ts';
import { shortestPathTree } from '../pathfinding/dijkstra.ts';
import { canAct, distanceFeet, inMeleeReach, isFlankedBy, mapOf } from '../rules/geometry.ts';
import { pathCost } from '../rules/movement.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { evaluateStrike, occupant, templateOf } from '../combat/core.ts';
import type { StrikeEvaluation } from '../combat/core.ts';

/** L'IA ne frappe que si la chance de toucher atteint ce seuil (10 %). */
export const AI_HIT_THRESHOLD = 0.1;

export type PlannedIntent = Intent & { note?: string };

function hitChance(ev: StrikeEvaluation): number {
  return ev.chances.success + ev.chances.critSuccess;
}

function hpRatio(world: World, c: Creature): number {
  return c.hp / Math.max(1, templateOf(world, c).hpMax);
}

function withPos(s: GameState, c: Creature, pos: Pos): { s: GameState; c: Creature } {
  const moved = { ...c, pos: toPos(pos) };
  return { s: { ...s, creatures: s.creatures.map((x) => (x.id === c.id ? moved : x)) }, c: moved };
}

function isEnemyCellFor(s: GameState, mover: Creature, cell: Pos): boolean {
  const o = occupant(s, mover.mapId, cell, mover.id);
  return !!o && o.side !== mover.side;
}

function flanksSomeone(s: GameState, world: World, c: Creature): boolean {
  return s.creatures.some(
    (t) => t.mapId === c.mapId && t.side !== c.side && canAct(t) && isFlankedBy(s, world, t, c),
  );
}

/** Case voisine où un pas met la créature en tenaille, ou null. */
export function flankingStep(s: GameState, world: World, c: Creature): Pos | null {
  const index = mapOf(world, c);
  const from = index.cellAtPos(c.pos);
  if (!from) return null;
  for (const d of DIRECTIONS) {
    for (const cell of index.cellsAt(c.pos.x + d.dx, c.pos.y + d.dy)) {
      if (
        !isValidStep(index, from, cell) ||
        cell.terrain !== 'normal' ||
        occupant(s, c.mapId, cell, c.id)
      )
        continue;
      const moved = withPos(s, c, cell);
      if (flanksSomeone(moved.s, world, moved.c)) return toPos(cell);
    }
  }
  return null;
}

/** Pas de côté gobelin : seulement si le pas crée une prise en tenaille qui n'existait pas. */
export function chooseScuttleStep(s: GameState, world: World, g: Creature): Pos | null {
  if (flanksSomeone(s, world, g)) return null;
  return flankingStep(s, world, g);
}

/**
 * Découpe un chemin en actions Marcher : chacune va le plus loin possible sans dépasser la Vitesse,
 * et ne s'arrête jamais sur une case occupée (on peut traverser un allié, pas finir sur lui).
 */
export function splitStrides(
  cells: Cell[],
  speedFeet: number,
  startParity: 0 | 1,
  isOccupied: (cell: Cell) => boolean = () => false,
): Pos[][] | null {
  const out: Pos[][] = [];
  let start = 0;
  let parity = startParity;
  while (start < cells.length - 1) {
    let best = -1;
    let bestParity = parity;
    let feet = 0;
    let p = parity;
    for (let e = start + 1; e < cells.length; e++) {
      const step = pathCost([cells[e - 1] as Cell, cells[e] as Cell], p);
      feet += step.feet;
      p = step.parity;
      if (feet > speedFeet) break;
      if (e === cells.length - 1 || !isOccupied(cells[e] as Cell)) {
        best = e;
        bestParity = p;
      }
    }
    if (best < 0) return null;
    out.push(cells.slice(start, best + 1).map(toPos));
    start = best;
    parity = bestParity;
  }
  return out;
}

interface Approach {
  target: Creature;
  strides: Pos[][];
  flank: boolean;
  cost: number;
}

/** Meilleure case voisine d'une cible, atteignable en au plus `maxStrides` actions Marcher. */
function planApproach(
  s: GameState,
  world: World,
  me: Creature,
  targets: Creature[],
  maxStrides: number,
): Approach | null {
  const combat = s.combat;
  const index = mapOf(world, me);
  const parity = combat?.diagonalParity ?? 0;
  const candidates: (Approach & { key: number })[] = [];
  const tree = shortestPathTree(index, me.pos, {
    isBlocked: (c) => isEnemyCellFor(s, me, c),
    startParity: parity,
  });
  for (const target of targets) {
    for (const d of DIRECTIONS) {
      for (const cell of index.cellsAt(target.pos.x + d.dx, target.pos.y + d.dy)) {
        if (!cell.walkable || occupant(s, me.mapId, cell, me.id)) continue;
        const moved = withPos(s, me, cell);
        if (!inMeleeReach(world, moved.c, target)) continue;
        const path = tree.pathTo(cell);
        if (!path || path.length < 2) continue;
        const cells = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
        const strides = splitStrides(
          cells,
          me.speedFeet,
          parity,
          (c) => !!occupant(s, me.mapId, c, me.id),
        );
        if (!strides || strides.length > maxStrides) continue;
        candidates.push({
          target,
          strides,
          flank: isFlankedBy(moved.s, world, target, moved.c),
          cost: tree.costTo(cell),
          key: index.keyOf(cell),
        });
      }
    }
  }
  candidates.sort(
    (a, b) =>
      hpRatio(world, a.target) - hpRatio(world, b.target) ||
      Number(b.flank) - Number(a.flank) ||
      a.strides.length - b.strides.length ||
      a.cost - b.cost ||
      a.target.id.localeCompare(b.target.id) ||
      a.key - b.key,
  );
  return candidates[0] ?? null;
}

function pickTarget<T extends { target: Creature }>(
  world: World,
  me: Creature,
  options: T[],
): T | undefined {
  return [...options].sort(
    (a, b) =>
      hpRatio(world, a.target) - hpRatio(world, b.target) ||
      distanceFeet(me.pos, a.target.pos) - distanceFeet(me.pos, b.target.pos) ||
      a.target.id.localeCompare(b.target.id),
  )[0];
}

/** Prochaine intention du combattant actif. */
export function planNextAction(s: GameState, world: World): PlannedIntent {
  const combat = s.combat;
  if (!combat) throw new Error('Aucun combat en cours.');
  const me = s.creatures.find((c) => c.id === combat.activeId);
  if (!me) throw new Error('Combattant actif introuvable.');
  const end: PlannedIntent = { type: 'endTurn', creatureId: me.id };
  if (combat.actionsLeft <= 0 || !canAct(me)) return end;
  const targets = s.creatures.filter(
    (c) => c.mapId === me.mapId && c.side !== me.side && canAct(c),
  );
  if (targets.length === 0) return { ...end, note: `${me.name} ne trouve aucune cible.` };
  const t = templateOf(world, me);
  const melee = t.attacks.find((a) => weaponById(a.weaponId).kind === 'melee');
  const ranged = t.attacks.find((a) => weaponById(a.weaponId).kind === 'ranged');

  // 1. Corps à corps immédiat.
  if (melee) {
    const options = targets
      .filter((x) => inMeleeReach(world, me, x))
      .map((x) => ({ target: x, ev: evaluateStrike(s, world, me, x, melee.weaponId) }))
      .filter((o) => o.ev.possible);
    if (options.length > 0) {
      const best = pickTarget(world, me, options);
      if (best && hitChance(best.ev) >= AI_HIT_THRESHOLD) {
        return {
          type: 'strike',
          creatureId: me.id,
          targetId: best.target.id,
          weaponId: melee.weaponId,
          note: `${me.name} vise ${best.target.name} (${Math.round(hitChance(best.ev) * 100)} % de toucher).`,
        };
      }
      const flank = flankingStep(s, world, me);
      if (flank)
        return {
          type: 'step',
          creatureId: me.id,
          to: flank,
          note: `${me.name} se place en tenaille.`,
        };
      return { ...end, note: `${me.name} renonce : chance de toucher trop faible.` };
    }
  }

  // 2. Se rapprocher pour frapper ce tour-ci (en gardant une action pour la Frappe).
  if (melee && combat.actionsLeft >= 2) {
    const plan = planApproach(s, world, me, targets, combat.actionsLeft - 1);
    const first = plan?.strides[0];
    if (plan && first) {
      return {
        type: 'stride',
        creatureId: me.id,
        path: first,
        note: `${me.name} fonce vers ${plan.target.name}${plan.flank ? ' pour le prendre en tenaille' : ''}.`,
      };
    }
  }

  // 3. Tir à distance.
  if (ranged) {
    const options = targets
      .map((x) => ({ target: x, ev: evaluateStrike(s, world, me, x, ranged.weaponId) }))
      .filter((o) => o.ev.possible && hitChance(o.ev) >= AI_HIT_THRESHOLD);
    const best = pickTarget(world, me, options);
    if (best) {
      return {
        type: 'strike',
        creatureId: me.id,
        targetId: best.target.id,
        weaponId: ranged.weaponId,
        note: `${me.name} tire sur ${best.target.name} (${Math.round(hitChance(best.ev) * 100)} % de toucher).`,
      };
    }
  }

  // 4. Se rapprocher de la cible la plus proche.
  const plan = planApproach(s, world, me, targets, Infinity);
  const first = plan?.strides[0];
  if (plan && first) {
    return {
      type: 'stride',
      creatureId: me.id,
      path: first,
      note: `${me.name} se rapproche de ${plan.target.name}.`,
    };
  }
  return { ...end, note: `${me.name} n’a rien d’utile à faire.` };
}

/** Alias explicite pour les ennemis (cahier des charges). */
export const planNextEnemyAction = planNextAction;
