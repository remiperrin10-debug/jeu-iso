/** Rogue Riders, lot 5 : qui voyage avec le convoi, ce qu'il apporte, et ce qui le fait descendre. */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { PASSENGERS } from '../data/passengers.ts';
import type { Grievance, PassengerId } from '../data/passengers.ts';
import type { GameState } from '../state/types.ts';

type Riding = Pick<GameState, 'road'>;

export const passengersOf = (s: Riding): readonly PassengerId[] => s.road?.passengers ?? [];
export const rides = (s: Riding, id: PassengerId): boolean => passengersOf(s).includes(id);

/** Places pour des passagers : une, et une de plus avec un Dortoir. */
export const seatsOf = (s: Riding): number =>
  1 + (s.road?.vehicles.some((v) => v.kind === 'dortoir') ? 1 : 0);

/** Pourquoi cette personne ne peut pas monter, ou null. */
export function seatProblem(s: Riding, id: PassengerId): string | null {
  if (rides(s, id)) return `${PASSENGERS[id].name} est déjà à bord.`;
  if (s.road?.met?.includes(id)) return `${PASSENGERS[id].name} ne remontera pas.`;
  return passengersOf(s).length >= seatsOf(s)
    ? 'Plus de place : il faut un Dortoir, ou déposer quelqu’un.'
    : null;
}

export function board(ctx: Ctx, id: PassengerId): void {
  const road = ctx.s.road;
  if (!road || seatProblem(ctx.s, id)) return;
  road.passengers = [...(road.passengers ?? []), id];
  road.met = [...(road.met ?? []), id];
  delete road.seatOffer;
  const p = PASSENGERS[id];
  log(ctx, 'turn', `${p.name} monte à bord. ${p.hello}`);
}

export function dropOff(ctx: Ctx, id: PassengerId): void {
  const road = ctx.s.road;
  if (!road) return;
  road.passengers = passengersOf(ctx.s).filter((x) => x !== id);
  log(ctx, 'info', `${PASSENGERS[id].name} descend, et ne se retourne pas.`);
}

/** On vient de rompre une condition : ceux à qui elle tenait descendent. */
export function gripe(ctx: Ctx, why: Grievance): void {
  const road = ctx.s.road;
  if (!road) return;
  for (const id of passengersOf(ctx.s)) {
    const p = PASSENGERS[id];
    if (p.quits !== why) continue;
    road.passengers = passengersOf(ctx.s).filter((x) => x !== id);
    road.departed = [...(road.departed ?? []), id];
    log(ctx, 'turn', `${p.name} s’en va. ${p.bye}`);
  }
}
