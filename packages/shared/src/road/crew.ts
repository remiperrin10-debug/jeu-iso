/**
 * Rogue Riders : les Riders montent un par un (demande de Rémi, 02/01/2027). Le premier au départ,
 * parmi trois, avec un bonus à choisir ; les deux autres à chacune des deux haltes suivantes.
 */
import type { Ctx } from '../combat/core.ts';
import { fail } from '../combat/core.ts';
import { riderGender, unmixed } from '../data/roadCast.ts';
import { RIDER_STARTS } from '../data/riderStart.ts';
import type { RiderStart, StartGift } from '../data/riderStart.ts';
import { COMPANION_IDS } from '../data/pregens.ts';
import type { CompanionId } from '../data/pregens.ts';
import type { GameState } from '../state/types.ts';
import { offered } from '../survival/shop.ts';
import { applyFx } from './fx.ts';
import { RIDERS_ABOARD, welcomeRider } from './halt.ts';
import { ridersAboard } from './stalls.ts';

/** Riders que ce joueur a ouverts. */
export const roadRecruits = (s: GameState): string[] =>
  COMPANION_IDS.filter(
    (id) => offered(s, `renfort-${id}`) && (!s.road?.riders || s.road.riders.includes(id)),
  );

/** Trois Riders au hasard, pas encore à bord, et des deux genres tant que c'est possible. */
export function drawRiders(ctx: Ctx, n = 3): string[] {
  const s = ctx.s;
  const aboard = ridersAboard(s).flatMap((c) => (c.companion ? [c.companion] : []));
  let left = roadRecruits(s).filter(
    (id) => !aboard.includes(id) && !unmixed(s.survival?.hero?.kit, [...aboard, id]),
  );
  const out: string[] = [];
  while (out.length < n && left.length > 0) {
    // Le dernier tiré rétablit l'équilibre si les autres sont tous du même genre.
    const same = out.length === n - 1 && new Set(out.map(riderGender)).size === 1;
    const other = same ? left.filter((id) => riderGender(id) !== riderGender(out[0] ?? '')) : [];
    const from = other.length > 0 ? other : left;
    const id = from[ctx.dice.die(from.length) - 1];
    if (!id) break;
    out.push(id);
    left = left.filter((x) => x !== id);
  }
  return out;
}

/** À cette halte, quelqu'un attend-il près du feu ? */
export function callRiders(ctx: Ctx): void {
  const road = ctx.s.road;
  if (!road?.trip || road.calm || ridersAboard(ctx.s).length >= RIDERS_ABOARD) return;
  const list = drawRiders(ctx);
  if (list.length > 0) road.hire = list;
}

export const startOf = (id: string): RiderStart | undefined => RIDER_STARTS[id as CompanionId];
/** Le Rider qui propose un bonus avant le départ, et ce qu'il propose. */
export function startGift(
  s: GameState,
): { id: string; start: RiderStart; gifts: readonly StartGift[] } | null {
  const id = s.road?.step === 'crew' ? s.road.dowry : undefined;
  const start = id ? startOf(id) : undefined;
  return id && start ? { id, start, gifts: start.gifts } : null;
}

/** Le premier Rider monte, et pose trois choses sur la table. */
export function firstRider(ctx: Ctx, id: string): void {
  const road = ctx.s.road;
  if (road?.step !== 'crew' || !road.hire?.includes(id)) fail('not_allowed', 'Rider inconnu.');
  if (!welcomeRider(ctx, id)) fail('not_allowed', 'Plus de place à bord.');
  if (startOf(id)) road.dowry = id;
}

export function takeStart(ctx: Ctx, index: number): void {
  const s = ctx.s;
  const road = s.road;
  const g = startGift(s)?.gifts[index];
  const who = ridersAboard(s).find((c) => c.companion === road?.dowry);
  if (!road || !g || !who) fail('not_allowed', 'Aucun bonus à prendre.');
  delete road.dowry;
  road.gains = applyFx(ctx, road, g.fx, who).map(([t]) => t);
}
