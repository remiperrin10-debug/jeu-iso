/**
 * Ce que font en combat les dons d'archétype des Capitaines (survival/paths.ts, 01/01/2027) : Déblayer et
 * Coup brutal (cogneur), En cadence et Posture d'effroi (maréchale), aura de la maréchale.
 */
import { weaponById } from '../data/items.ts';
import { isSuccess } from '../rules/checks.ts';
import { canAct, distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import type { Ctx, ModifierPart } from './core.ts';
import {
  evaluateStrike,
  fail,
  getCreature,
  log,
  performStrike,
  rollCheck,
  skillCheckParts,
  templateOf,
} from './core.ts';
import { addEffect } from './effects.ts';
import { hasEffect } from './flags.ts';
import { evaluateManeuver, shoveOnce } from './maneuvers.ts';

export const MARSHAL_FEET = 15;
export const CADENCE_LABEL = 'En cadence';
/** Déblayer : autant d'ennemis au plus. */
export const CLEAR_MOST = 5;

/** DD « facile » pour son niveau (GM Core p. 52-53) : 20 au niveau 5, 2 de moins. */
const easyDc = (level: number): number =>
  ([14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27][Math.max(0, Math.min(10, level))] ?? 20) - 2;

const beside = (s: GameState, c: Creature): Creature[] =>
  s.creatures.filter(
    (o) =>
      o.side !== c.side &&
      !o.dead &&
      !o.structure &&
      o.mapId === c.mapId &&
      distanceFeet(c.pos, o.pos) <= 5,
  );

/** Tient-il une arme de corps à corps à deux mains ? */
const bothHands = (c: Creature): boolean =>
  c.held.some((id) => {
    try {
      const w = weaponById(id);
      return w.kind === 'melee' && w.hands === 2 && !(c.oneHanded ?? []).includes(id);
    } catch {
      return false;
    }
  });

// --- Cogneur -------------------------------------------------------------------------------------

export function clearTargets(s: GameState, world: World, c: Creature): Creature[] {
  return beside(s, c)
    .filter((o) => evaluateManeuver(s, world, c, 'shove', o).possible)
    .slice(0, CLEAR_MOST);
}

export function clearProblem(s: GameState, world: World, c: Creature): string | null {
  if (!templateOf(world, c).abilities.clearTheWay) return 'Il ne connaît pas Déblayer.';
  if (!bothHands(c)) return 'Il faut une arme à deux mains, bien en main.';
  return clearTargets(s, world, c).length > 0 ? null : 'Personne à son contact.';
}

/** Chacun son jet, avec le même malus ; il ne monte qu'à la fin. */
export function clearTheWay(ctx: Ctx, c: Creature): void {
  const combat = ctx.s.combat;
  const why = clearProblem(ctx.s, ctx.world, c);
  if (why || !combat) fail('not_allowed', why ?? 'Impossible.');
  combat.actionsLeft -= 2;
  const before = combat.attacksThisTurn;
  const all = clearTargets(ctx.s, ctx.world, c);
  ctx.events.push({ type: 'shout', creatureId: c.id, text: 'Place !' });
  log(ctx, 'info', `${c.name} déblaie autour de lui.`);
  let n = 0;
  for (const o of all) {
    if (o.dead || !canAct(c)) continue;
    combat.attacksThisTurn = before;
    if (!evaluateManeuver(ctx.s, ctx.world, c, 'shove', o).possible) continue;
    shoveOnce(ctx, c, o);
    n += 1;
  }
  combat.attacksThisTurn = before + n;
}

/** Une Frappe, un dé de plus, deux attaques au compte. */
export function viciousSwing(ctx: Ctx, c: Creature, targetId: string, weaponId: string): void {
  const combat = ctx.s.combat;
  if (!combat || !templateOf(ctx.world, c).abilities.viciousSwing)
    fail('not_allowed', `${c.name} ne connaît pas Coup brutal.`);
  if (combat.flourishUsed) fail('not_allowed', 'Une seule action de déluge par tour.');
  if (weaponById(weaponId).kind !== 'melee')
    fail('not_allowed', 'Coup brutal est une Frappe au corps à corps.');
  const target = getCreature(ctx.s, targetId);
  const ev = evaluateStrike(ctx.s, ctx.world, c, target, weaponId, { extraDice: 1 });
  if (!ev.possible) fail(ev.reasonCode ?? 'invalid_target', ev.reason ?? 'Cible impossible.');
  combat.actionsLeft -= 2;
  combat.flourishUsed = true;
  log(ctx, 'info', `${c.name} prend tout son élan : Coup brutal.`);
  performStrike(ctx, c, target, weaponId, { extraDice: 1 });
  combat.attacksThisTurn += 1;
}

// --- Maréchale -------------------------------------------------------------------------------------

/** La maréchale dont l'aura couvre cette créature. */
const marshalOf = (s: GameState, world: World, c: Creature): Creature | undefined =>
  s.creatures.find(
    (m) =>
      m.side === c.side &&
      m.mapId === c.mapId &&
      canAct(m) &&
      distanceFeet(m.pos, c.pos) <= MARSHAL_FEET &&
      !!templateOf(world, m).abilities.marshal,
  );

/** +1 de statut contre la peur, sans cumul avec un autre bonus de statut. */
export function marshalCourage(
  s: GameState,
  world: World,
  c: Creature,
  parts: ModifierPart[],
): ModifierPart[] {
  return marshalOf(s, world, c) ? [...parts, { label: 'aura de la maréchale', value: 1 }] : parts;
}

export const inDreadStance = (s: GameState, world: World, c: Creature): boolean => {
  const m = marshalOf(s, world, c);
  return !!m && hasEffect(m, 'dreadStance');
};

export function takeDreadStance(ctx: Ctx, c: Creature): void {
  const t = templateOf(ctx.world, c);
  const degree = rollCheck(
    ctx,
    c,
    skillCheckParts(ctx.s, c, { label: 'Intimidation', value: t.intimidation }),
    easyDc(t.level),
    { label: 'Posture d’effroi' },
  );
  if (!isSuccess(degree)) {
    log(ctx, 'info', `${c.name} n’impressionne personne.`);
    return;
  }
  addEffect(ctx, c, { kind: 'dreadStance', value: 0, label: 'Posture d’effroi' });
  log(
    ctx,
    'info',
    `${c.name} prend la Posture d’effroi : les siens frappent plus fort autour d’elle.`,
  );
}

export const cadenceMates = (s: GameState, c: Creature): Creature[] =>
  s.creatures.filter(
    (o) =>
      o.side === c.side &&
      o.id !== c.id &&
      !o.structure &&
      !o.mount &&
      !o.npcAlly &&
      o.mapId === c.mapId &&
      canAct(o) &&
      distanceFeet(o.pos, c.pos) <= MARSHAL_FEET,
  );

export function cadenceProblem(s: GameState, world: World, c: Creature): string | null {
  if (!templateOf(world, c).abilities.cadence) return 'Elle ne connaît pas cet ordre.';
  if ((s.survival?.cried ?? []).includes(CADENCE_LABEL)) return 'Déjà fait pendant ce combat.';
  return cadenceMates(s, c).length > 0 ? null : 'Aucun des vôtres à 15 ft.';
}

export function callCadence(ctx: Ctx, c: Creature): void {
  const combat = ctx.s.combat;
  const run = ctx.s.survival;
  const why = cadenceProblem(ctx.s, ctx.world, c);
  if (why || !combat || !run) fail('not_allowed', why ?? 'Impossible.');
  combat.actionsLeft -= 1;
  run.cried = [...(run.cried ?? []), CADENCE_LABEL];
  const all = cadenceMates(ctx.s, c);
  for (const o of all)
    addEffect(ctx, o, { kind: 'quickened', value: 1, label: CADENCE_LABEL, sourceId: o.id });
  ctx.events.push({ type: 'shout', creatureId: c.id, text: 'En cadence !' });
  log(ctx, 'info', `${c.name} donne la cadence : ${all.map((o) => o.name).join(', ')}.`);
}

/** Fin du tour de qui marchait en cadence : l'élan est passé ; s'il a servi, il le paie. */
export function cadenceSpent(ctx: Ctx, c: Creature): void {
  const combat = ctx.s.combat;
  const e = (c.effects ?? []).find((x) => x.kind === 'quickened' && x.label === CADENCE_LABEL);
  if (!combat || !e) return;
  c.effects = (c.effects ?? []).filter((x) => x !== e);
  if ((combat.quickenedLeft ?? 0) > 0) return;
  addEffect(ctx, c, {
    kind: 'slowed',
    value: 1,
    label: 'À bout de souffle',
    sourceId: c.id,
    endsRound: combat.round + 1,
    atTurnEnd: true,
  });
}
