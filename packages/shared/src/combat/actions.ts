/**
 * Une fonction par intention de combat. Chacune valide, dépense ses actions et résout ses effets
 * sur la copie de travail ctx.s. Une règle non respectée lève une RuleError (intention refusée).
 */
import { weaponById } from '../data/items.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import { isValidStep } from '../grid/neighbors.ts';
import { DEGREE_LABELS, degreeOf } from '../rules/checks.ts';
import {
  canAct,
  coverBetween,
  distanceFeet,
  mapOf,
  nextToCoverFeature,
} from '../rules/geometry.ts';
import { pathCost } from '../rules/movement.ts';
import { chooseScuttleStep } from '../ai/enemyAi.ts';
import type { Creature, Intent } from '../state/types.ts';
import type { Ctx } from './core.ts';
import {
  face,
  fail,
  getCreature,
  log,
  occupant,
  performStrike,
  reactiveStrikers,
  templateOf,
  tryReactiveStrikes,
} from './core.ts';
import { endTurn, enterRage, settle, startCombat } from './turns.ts';

function requireActive(ctx: Ctx, id: string, cost: number): Creature {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, id);
  if (combat.activeId !== id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (combat.actionsLeft < cost) fail('no_actions_left', `${c.name} n’a plus assez d’actions.`);
  return c;
}

function spend(ctx: Ctx, n: number): void {
  if (ctx.s.combat) ctx.s.combat.actionsLeft -= n;
}

function requireEnemyTarget(ctx: Ctx, actor: Creature, targetId: string): Creature {
  const t = getCreature(ctx.s, targetId);
  if (t.dead || t.side === actor.side || t.mapId !== actor.mapId) {
    fail('invalid_target', `${t.name} n’est pas une cible valide.`);
  }
  return t;
}

/** Les cases des ennemis vivants bloquent le passage ; celles des alliés se traversent. */
export function isEnemyCell(ctx: { s: Ctx['s'] }, mover: Creature, cell: Pos): boolean {
  const o = occupant(ctx.s, mover.mapId, cell, mover.id);
  return !!o && o.side !== mover.side;
}

function emitMoved(ctx: Ctx, c: Creature, path: Pos[]): void {
  if (path.length < 2) return;
  ctx.events.push({
    type: 'moved',
    characterId: c.id,
    path: path.map(toPos),
    costFeet: 0,
    strides: 1,
  });
}

/** Pas de côté gobelin : un gobelin dont un allié termine un déplacement à côté de lui fait un pas. */
function goblinScuttle(ctx: Ctx, mover: Creature): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  for (const g of ctx.s.creatures) {
    if (
      g.id === mover.id ||
      g.side !== mover.side ||
      g.mapId !== mover.mapId ||
      !templateOf(ctx.world, g).abilities.goblinScuttle ||
      !canAct(g) ||
      !combat.reactionAvailable[g.id] ||
      Math.max(Math.abs(g.pos.x - mover.pos.x), Math.abs(g.pos.y - mover.pos.y)) !== 1
    ) {
      continue;
    }
    const dest = chooseScuttleStep(ctx.s, ctx.world, g);
    if (!dest) continue;
    combat.reactionAvailable[g.id] = false;
    const from = toPos(g.pos);
    face(g, dest);
    g.pos = toPos(dest);
    ctx.events.push({ type: 'reaction', creatureId: g.id, name: 'Pas de côté gobelin' });
    emitMoved(ctx, g, [from, g.pos]);
    log(ctx, 'reaction', `${g.name} fait un pas de côté pour prendre en tenaille.`);
    goblinScuttle(ctx, g);
  }
}

function stride(ctx: Ctx, intent: Extract<Intent, { type: 'stride' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const combat = ctx.s.combat;
  if (!combat) return;
  const index = mapOf(ctx.world, c);
  if (intent.path.length < 2)
    fail('path_too_short', 'Le chemin doit contenir au moins deux cases.');
  const cells: Cell[] = intent.path.map((p) => {
    const cell = index.cellAtPos(p);
    if (!cell) fail('unknown_cell', `Case inexistante (${p.x}, ${p.y}).`);
    return cell;
  });
  if (!samePos(cells[0] as Cell, c.pos))
    fail('bad_start', 'Le chemin ne part pas de la position de la créature.');
  for (let i = 1; i < cells.length; i++) {
    const from = cells[i - 1] as Cell;
    const to = cells[i] as Cell;
    if (!isValidStep(index, from, to))
      fail('invalid_step', `Pas impossible vers (${to.x}, ${to.y}).`);
    if (isEnemyCell(ctx, c, to)) fail('invalid_step', 'On ne traverse pas la case d’un ennemi.');
  }
  const last = cells[cells.length - 1] as Cell;
  if (occupant(ctx.s, c.mapId, last, c.id))
    fail('destination_occupied', 'La case d’arrivée est occupée.');
  const cost = pathCost(cells, combat.diagonalParity);
  if (cost.feet > c.speedFeet) {
    fail(
      'too_far',
      `Trop loin pour une action Marcher : ${cost.feet} ft pour une Vitesse de ${c.speedFeet} ft.`,
    );
  }
  spend(ctx, 1);
  combat.diagonalParity = cost.parity;
  c.cover = 'none';

  // Frappe réactive : au départ (action de déplacement) ou en quittant une case à l'allonge.
  let segmentStart = 0;
  let alive = true;
  for (let i = 0; i < cells.length - 1 && alive; i++) {
    c.pos = toPos(cells[i] as Cell);
    if (reactiveStrikers(ctx.s, ctx.world, c).length === 0) continue;
    // Le déplacement jusqu'au point de déclenchement est animé avant la réaction.
    emitMoved(ctx, c, intent.path.slice(segmentStart, i + 1));
    segmentStart = i;
    alive = tryReactiveStrikes(ctx, c);
  }
  if (alive) {
    c.pos = toPos(last);
    const prev = cells[cells.length - 2] as Cell;
    face(c, { x: last.x + (last.x - prev.x), y: last.y + (last.y - prev.y), layer: last.layer });
    emitMoved(ctx, c, intent.path.slice(segmentStart));
    log(ctx, 'info', `${c.name} marche (${cost.feet} ft).`);
    goblinScuttle(ctx, c);
  }
  settle(ctx);
}

function step(ctx: Ctx, intent: Extract<Intent, { type: 'step' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const index = mapOf(ctx.world, c);
  const from = index.cellAtPos(c.pos);
  const to = index.cellAtPos(intent.to);
  if (!from || !to) fail('unknown_cell', 'Case inexistante.');
  if (!isValidStep(index, from, to)) fail('invalid_step', 'Pas impossible vers cette case.');
  if (to.terrain !== 'normal')
    fail('invalid_step', 'On ne peut pas faire un pas en terrain difficile.');
  if (occupant(ctx.s, c.mapId, to, c.id)) fail('destination_occupied', 'La case est occupée.');
  spend(ctx, 1);
  const start = toPos(c.pos);
  face(c, to);
  c.pos = toPos(to);
  c.cover = 'none';
  emitMoved(ctx, c, [start, c.pos]);
  log(ctx, 'info', `${c.name} fait un pas.`);
  goblinScuttle(ctx, c);
  settle(ctx);
}

function strike(ctx: Ctx, intent: Extract<Intent, { type: 'strike' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const target = requireEnemyTarget(ctx, c, intent.targetId);
  const weapon = weaponById(intent.weaponId);
  if (!templateOf(ctx.world, c).attacks.some((a) => a.weaponId === intent.weaponId)) {
    fail('not_allowed', `${c.name} n’a pas cette arme.`);
  }
  spend(ctx, 1);
  // Une attaque à distance à l'allonge d'un ennemi déclenche sa Frappe réactive.
  if (weapon.kind === 'ranged' && !tryReactiveStrikes(ctx, c)) {
    settle(ctx);
    return;
  }
  performStrike(ctx, c, target, intent.weaponId);
  settle(ctx);
}

function raiseShield(ctx: Ctx, intent: Extract<Intent, { type: 'raiseShield' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const t = templateOf(ctx.world, c);
  if (!t.shieldId) fail('not_allowed', `${c.name} n’a pas de bouclier.`);
  if (c.shieldBroken) fail('not_allowed', 'Le bouclier est brisé.');
  if (c.shieldRaised) fail('not_allowed', 'Le bouclier est déjà levé.');
  spend(ctx, 1);
  c.shieldRaised = true;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Bouclier levé' });
  log(ctx, 'info', `${c.name} lève son bouclier (+2 CA).`);
}

function takeCover(ctx: Ctx, intent: Extract<Intent, { type: 'takeCover' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  if (c.cover === 'taken') fail('not_allowed', `${c.name} est déjà à l’abri.`);
  if (!nextToCoverFeature(ctx.world, c)) {
    fail(
      'not_allowed',
      'Il faut toucher un obstacle (mur, haie, meuble, relief) pour se mettre à l’abri.',
    );
  }
  spend(ctx, 1);
  c.cover = 'taken';
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'À l’abri' });
  log(ctx, 'info', `${c.name} se met à l’abri.`);
}

function demoralize(ctx: Ctx, intent: Extract<Intent, { type: 'demoralize' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const combat = ctx.s.combat;
  if (!combat) return;
  const target = requireEnemyTarget(ctx, c, intent.targetId);
  if (c.raging) fail('not_allowed', 'Pas d’action de concentration pendant la rage.');
  if (distanceFeet(c.pos, target.pos) > 30)
    fail('out_of_range', `${target.name} est à plus de 30 ft.`);
  if ((combat.demoralizeImmune[target.id] ?? []).includes(c.id)) {
    fail('not_allowed', `${target.name} est immunisé contre les tentatives de ${c.name}.`);
  }
  spend(ctx, 1);
  const tc = templateOf(ctx.world, c);
  const tt = templateOf(ctx.world, target);
  const natural = ctx.dice.die(20);
  const modifier = tc.intimidation - c.frightened;
  const dc = 10 + tt.will - target.frightened;
  const total = natural + modifier;
  const degree = degreeOf(total, dc, natural);
  ctx.events.push({
    type: 'roll',
    creatureId: c.id,
    targetId: target.id,
    detail: { label: 'Démoraliser', natural, modifier, total, dc, degree },
  });
  log(
    ctx,
    'roll',
    `${c.name} démoralise ${target.name} : d20 ${natural} + ${modifier} = ${total} contre DD ${dc} → ${DEGREE_LABELS[degree]}.`,
  );
  const value = degree === 'critSuccess' ? 2 : degree === 'success' ? 1 : 0;
  if (value > target.frightened) {
    target.frightened = value;
    ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: `Effrayé ${value}` });
  }
  combat.demoralizeImmune[target.id] = [...(combat.demoralizeImmune[target.id] ?? []), c.id];
}

function rage(ctx: Ctx, intent: Extract<Intent, { type: 'rage' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  if (!templateOf(ctx.world, c).abilities.rage)
    fail('not_allowed', `${c.name} ne sait pas entrer en rage.`);
  if (c.raging) fail('not_allowed', `${c.name} est déjà en rage.`);
  spend(ctx, 1);
  enterRage(ctx, c);
}

function huntPrey(ctx: Ctx, intent: Extract<Intent, { type: 'huntPrey' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  if (!templateOf(ctx.world, c).abilities.huntPrey)
    fail('not_allowed', `${c.name} ne sait pas chasser une proie.`);
  if (c.raging) fail('not_allowed', 'Pas d’action de concentration pendant la rage.');
  const target = requireEnemyTarget(ctx, c, intent.targetId);
  if (coverBetween(ctx.s, ctx.world, c, target) === 'blocked') {
    fail('no_line_of_sight', `${c.name} ne voit pas ${target.name}.`);
  }
  spend(ctx, 1);
  c.preyId = target.id;
  ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Proie' });
  log(ctx, 'info', `${c.name} désigne ${target.name} comme proie.`);
}

function engage(ctx: Ctx, intent: Extract<Intent, { type: 'engage' }>): void {
  if (ctx.s.combat) fail('in_combat', 'Un combat est déjà en cours.');
  const target = getCreature(ctx.s, intent.targetId);
  if (target.side !== 'enemy' || target.dead || target.mapId !== ctx.s.mapId) {
    fail('invalid_target', `${target.name} n’est pas un ennemi présent sur cette carte.`);
  }
  if (!ctx.s.creatures.some((c) => c.side === 'party' && c.mapId === ctx.s.mapId && canAct(c))) {
    fail('not_allowed', 'Aucun personnage capable de combattre.');
  }
  startCombat(ctx, target);
}

export function applyCombatIntent(ctx: Ctx, intent: Intent): void {
  switch (intent.type) {
    case 'engage':
      return engage(ctx, intent);
    case 'stride':
      return stride(ctx, intent);
    case 'step':
      return step(ctx, intent);
    case 'strike':
      return strike(ctx, intent);
    case 'raiseShield':
      return raiseShield(ctx, intent);
    case 'takeCover':
      return takeCover(ctx, intent);
    case 'demoralize':
      return demoralize(ctx, intent);
    case 'rage':
      return rage(ctx, intent);
    case 'huntPrey':
      return huntPrey(ctx, intent);
    case 'endTurn': {
      requireActive(ctx, intent.creatureId, 0);
      return endTurn(ctx);
    }
    default:
      fail('not_allowed', 'Intention non gérée en combat.');
  }
}
