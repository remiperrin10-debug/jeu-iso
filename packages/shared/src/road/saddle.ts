/**
 * Rogue Riders : Garance en selle là où le convoi ne roule pas (demande de Rémi, 01/01/2027) : à pied,
 * ou à une rencontre à l'arrêt. En poursuite, Tocsin court entre les chars (road/steed.ts). Ici, le
 * cheval n'est pas une créature de plus : il porte sa cavalière (Player Core, Combat monté, simplifié).
 *
 *  - en selle ou à terre : 1 action ;
 *  - sa Vitesse devient celle du cheval (40 ft) ;
 *  - après un galop d'au moins 20 ft, son prochain coup de lance du tour : +1 et un dé de plus ;
 *  - un coup critique la jette à terre ; monter à bord d'un wagon la fait descendre.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log, setProne, templateOf } from '../combat/core.ts';
import { addEffect, dropEffect } from '../combat/effects.ts';
import type { Creature, GameState } from '../state/types.ts';
import { vehicleAt } from './layout.ts';
import { isNight } from './night.ts';
import { hasSteed } from './steed.ts';

export const STEED_SPEED = 40;
/** Ce qu'il faut parcourir d'une traite pour que la lance prenne son élan. */
export const GALLOP_FEET = 20;
const LABEL = 'En selle';

/** Cette cavalière pourrait-elle monter ici ? Ni en poursuite, ni dans le noir. */
export const saddleGround = (s: GameState, c: Creature): boolean =>
  !!s.road && !!s.combat && hasSteed(c) && !(s.road.step === 'chase' && !s.road.scene);

export function saddleProblem(s: GameState, c: Creature): string | null {
  if (!saddleGround(s, c)) return 'Pas de cheval ici.';
  if (c.saddle) return null;
  if (s.road?.steedDown) return 'Tocsin est tombé : il lui faut une halte.';
  if (isNight(s) && s.road?.step === 'chase') return 'Tocsin n’entre pas dans le noir.';
  if (c.prone) return `${c.name} est à terre.`;
  if (vehicleAt(s, c.pos)) return 'Il faut d’abord descendre du wagon.';
  return null;
}

function getOff(ctx: Ctx, c: Creature): void {
  delete c.saddle;
  delete c.gallop;
  const e = (c.effects ?? []).find((x) => x.label === LABEL);
  if (e) dropEffect(ctx, c, e);
}

/** Monter, ou descendre. */
export function toggleSaddle(ctx: Ctx, c: Creature): void {
  const why = saddleProblem(ctx.s, c);
  if (why) fail('not_allowed', why);
  if (c.saddle) {
    getOff(ctx, c);
    log(ctx, 'info', `${c.name} met pied à terre.`);
    return;
  }
  c.saddle = true;
  addEffect(ctx, c, { kind: 'speed', value: Math.max(0, STEED_SPEED - c.speedFeet), label: LABEL });
  log(ctx, 'info', `Tocsin arrive au galop. ${c.name} saute en selle.`);
}

/** Elle vient de parcourir `feet` : la lance a-t-elle pris son élan ? */
export function galloped(ctx: Ctx, c: Creature, feet: number): void {
  if (c.saddle && feet >= GALLOP_FEET && ctx.s.combat) c.gallop = ctx.s.combat.round;
}

/** Après un coup : un critique la jette à terre. */
export function unseated(ctx: Ctx, c: Creature, critical: boolean): void {
  const firm = !!templateOf(ctx.world, c).abilities.firmSeat;
  if (!c.saddle || !((critical && !firm) || c.hp <= 0 || c.dead)) return;
  getOff(ctx, c);
  if (c.hp > 0 && !c.dead) {
    log(ctx, 'info', `Le coup jette ${c.name} à bas de Tocsin.`);
    if (!c.prone) setProne(ctx, c, 'tombe de cheval');
  }
}

/** Après chaque action : on n'entre pas à cheval dans un wagon. */
export function saddleWatch(ctx: Ctx): void {
  for (const c of ctx.s.creatures)
    if (c.saddle && (!ctx.s.combat || vehicleAt(ctx.s, c.pos))) {
      getOff(ctx, c);
      log(ctx, 'info', `${c.name} met pied à terre, Tocsin reste en bas.`);
    }
}
