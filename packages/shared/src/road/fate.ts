/**
 * Rogue Riders : les jets hors combat (événements, à pied, palabres, racket). Tous passent par la roue ;
 * raté avec un point d'héroïsme en poche, c'est au joueur de décider : s'y tenir, ou relancer.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { heroPointsOf } from '../combat/heroPoints.ts';
import { DEGREE_LABELS, degreeOf } from '../rules/checks.ts';
import type { Degree } from '../rules/checks.ts';
import type { Creature, EventRoll } from '../state/types.ts';
import { CHECK_NAMES } from '../survival/events.ts';
import type { EventCheck } from '../survival/events.ts';
import { eventBonus } from '../survival/shop.ts';
import type { RoadResume, RoadState } from './types.ts';

export const throwDegree = (r: EventRoll): Degree => r.faces[r.natural - 1] ?? 'failure';
export const throwOk = (r: EventRoll): boolean => /uccess$/.test(throwDegree(r));

/** « Orme, Nature : 12 + 7 = 19 contre DD 20, échec ». */
export function throwText(name: string, r: EventRoll): string {
  const sum = `${r.natural} ${r.bonus < 0 ? '−' : '+'} ${Math.abs(r.bonus)} = ${r.natural + r.bonus}`;
  return `${name}, ${CHECK_NAMES[r.check]} : ${sum} contre DD ${r.dc}, ${DEGREE_LABELS[throwDegree(r)].toLowerCase()}`;
}

/** Le jet est joué : la roue le montrera, et le journal le garde. */
function settle(ctx: Ctx, road: RoadState, title: string, roll: EventRoll): EventRoll {
  const who = ctx.s.creatures.find((c) => c.id === roll.heroId)?.name ?? '';
  road.thrown = { n: (road.thrown?.n ?? 0) + 1, title, roll };
  log(ctx, 'roll', `${roll.first ? 'Relance. ' : ''}${throwText(who, roll)}.`);
  return roll;
}

/** Lance la roue. Null : le jet est raté, et la décision revient au joueur (settleFate). */
export function castFate(
  ctx: Ctx,
  who: Creature,
  check: EventCheck,
  dc: number,
  title: string,
  then: RoadResume,
): EventRoll | null {
  const road = ctx.s.road;
  if (!road) fail('not_allowed', 'Pas de route.');
  const bonus = eventBonus(ctx.world, who, check);
  const roll: EventRoll = {
    heroId: who.id,
    check,
    natural: ctx.dice.die(20),
    bonus,
    dc,
    faces: Array.from({ length: 20 }, (_, i) => degreeOf(i + 1 + bonus, dc, i + 1)),
  };
  if (throwOk(roll) || heroPointsOf(who) < 1) return settle(ctx, road, title, roll);
  road.fate = { title, roll, then };
  return null;
}

/** S'y tenir, ou relancer : le second jet compte, même pire (Player Core p. 413). */
export function settleFate(ctx: Ctx, reroll: boolean): { roll: EventRoll; then: RoadResume } {
  const road = ctx.s.road;
  if (!road?.fate) fail('not_allowed', 'Aucun jet en attente.');
  const { title, then } = road.fate;
  let { roll } = road.fate;
  if (reroll) {
    const who = ctx.s.creatures.find((c) => c.id === roll.heroId);
    if (!who || heroPointsOf(who) < 1) fail('not_allowed', 'Plus de point d’héroïsme.');
    who.heroPoints = heroPointsOf(who) - 1;
    log(ctx, 'reaction', `${who.name} dépense un point d’héroïsme et relance (${roll.natural}).`);
    roll = { ...roll, natural: ctx.dice.die(20), first: roll.natural };
  } else roll = { ...roll, kept: true };
  delete road.fate;
  return { roll: settle(ctx, road, title, roll), then };
}
