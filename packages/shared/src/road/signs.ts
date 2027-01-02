/**
 * Rogue Riders, lot C : ce que l'on sait d'un lieu avant d'y aller. Une phrase, trois icônes de ce que
 * l'on y trouve, des traces, un danger. Depuis le 01/01/2027, la carte ne ment plus (demande de Rémi) :
 * elle dit de quoi il sera question, jamais combien, ni ce qu'il en coûtera.
 */
import type { Ctx } from '../combat/core.ts';
import type { FootFx } from '../data/foot.ts';
import { FOOT_MAPS } from '../data/foot.ts';
import { ROAD_LANDS, ROAD_OMENS, TRACES } from '../data/lands.ts';
import type { SignId } from '../data/lands.ts';
import { RIDER_TALES } from '../data/riderTales.ts';
import { roadEventById } from '../data/roadEvents.ts';
import type { RoadEvent } from '../data/roadEvents.ts';
import type { Roller } from '../rules/dice.ts';
import { meets, pickEvent } from './encounters.ts';
import { ACTS, STOPS, actOf, ahead, sightOf, stopAt } from './journey.ts';
import { PURSUITS, stageOf } from './stages.ts';
import type { Stop, StopKind, Trip } from './types.ts';

/** Lieux où une aventure attend, en plus de ce que l'on y trouve. */
const EVENTFUL: readonly StopKind[] = ['lieu', 'gisement', 'epave', 'abri', 'autel'];

export const isFight = (x: Stop): boolean => !!x.pursuit;

const pickOne = <T>(dice: Roller, list: readonly T[]): T | undefined =>
  list[dice.die(Math.max(1, list.length)) - 1];

/** Ce que promet un effet, sans dire combien. */
export function signsOfFx(fx: FootFx | undefined): SignId[] {
  if (!fx) return [];
  const out: SignId[] = [];
  if ((fx.gold ?? 0) > 0) out.push('or');
  if ((fx.works ?? 0) > 0 || (fx.wagon ?? 0) > 0 || fx.oldWagon) out.push('metal');
  if ((fx.lead ?? 0) > 0) out.push('braise');
  if ((fx.heal ?? 0) > 0 || (fx.beast ?? 0) > 0) out.push('repos');
  if (fx.thing || fx.card || fx.find) out.push('objet');
  if (fx.guard || fx.passenger) out.push('gens');
  if (fx.rep) out.push(fx.rep[0] === 'eteints' ? 'noir' : 'gens');
  if (fx.fight || fx.trouble) out.push('combat');
  return out;
}

/** Les indices vrais d'une aventure, du plus fréquent au plus rare. */
export function signsOfEvent(e: RoadEvent): SignId[] {
  const all = [...e.options, ...(e.walk?.before.options ?? []), ...(e.walk?.after?.options ?? [])];
  const count = new Map<SignId, number>();
  for (const o of all)
    for (const id of [o.ok, o.ko, o.crit].flatMap(signsOfFx))
      count.set(id, (count.get(id) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

const MAIN: Readonly<Partial<Record<StopKind, readonly SignId[]>>> = {
  chasse: ['combat', 'metal'],
  arret: ['combat', 'gens'],
  marchand: ['etal', 'gens'],
  gisement: ['braise'],
  epave: ['metal'],
  abri: ['repos'],
  autel: ['voeu'],
  pied: ['pas', 'objet'],
};

/** Ce que l'on y trouve vraiment. */
export function truthOf(x: Stop): SignId[] {
  const e = roadEventById(x.event);
  return [
    ...new Set([
      ...(x.quest ? (['quete'] as const) : []),
      ...(MAIN[x.kind] ?? []),
      ...(e ? signsOfEvent(e) : []),
    ]),
  ].slice(0, 3);
}

/** Prépare un lieu que l'on voit pour la première fois. */
function sketch(ctx: Ctx, trip: Trip, x: Stop): void {
  const { s, dice } = ctx;
  if (x.signs || x.kind === 'col') return;
  // Ce qui attend en chemin, avant le combat de la piste.
  if (x.way && !x.way.event) {
    const taken = trip.stops.flatMap((y) => [y.event, y.way?.event].flatMap((e) => e ?? []));
    const id =
      x.way.kind === 'captif'
        ? `captif-${actOf(trip)}`
        : x.way.kind === 'lieu' && !s.road?.calm
          ? pickEvent(s, dice, x.way.land, taken)
          : undefined;
    if (id) x.way.event = id;
  }
  if (x.kind === 'captif') x.event = `captif-${actOf(trip)}`;
  else if (
    !x.event &&
    !s.road?.calm &&
    (EVENTFUL.includes(x.kind) || (x.kind === 'marchand' && dice.die(2) === 1))
  ) {
    const taken = ahead(trip).flatMap((y) => (y.event ? [y.event] : []));
    const id = pickEvent(s, dice, x.land ?? 'piste', taken);
    if (id) x.event = id;
  }
  const e = roadEventById(x.event);
  const p = x.pursuit ? PURSUITS[stageOf(x.pursuit)] : undefined;
  x.omen =
    e?.walk?.omen ??
    pickOne(dice, ROAD_OMENS[x.pursuit ?? x.foot ?? x.kind] ?? []) ??
    ROAD_LANDS[x.land ?? 'piste'].far;
  x.signs = truthOf(x).map((id) => ({ id }));
  x.danger = p ? Math.max(1, Math.min(3, p.danger)) : 0;
  x.clear = 1;
  x.trace = pickOne(dice, TRACES[x.danger] ?? []) ?? '';
  if (x.elite) x.crown = true;
}

/** Tout ce que l'on voit d'ici ; avec la cartographe, une étape de plus. */
export function foresee(ctx: Ctx): void {
  const trip = ctx.s.road?.trip;
  if (!trip) return;
  const near = ahead(trip);
  const seen =
    sightOf(ctx.s) > 1
      ? [...near, ...trip.stops.filter((x) => near.some((n) => n.next.includes(x.id)))]
      : near;
  for (const x of seen) sketch(ctx, trip, x);
}

/** On arrive : l'aventure prévue tient-elle toujours ? (Un passager a pu descendre entre-temps.) */
export function eventAt(ctx: Ctx, x: Pick<Stop, 'event' | 'land'>): string | undefined {
  const e = roadEventById(x.event);
  if (!e || ctx.s.road?.tales?.some((t) => t.id === e.id)) return undefined;
  return meets(ctx.s, e.needs) ? e.id : pickEvent(ctx.s, ctx.dice, x.land ?? 'piste');
}

/** Ce qu'il faut montrer (une partie d'avant 2027 peut avoir gardé un indice faux). */
export const signsShown = (x: Stop): SignId[] =>
  (x.signs ?? []).filter((k) => !k.lie).map((k) => k.id);
/** Combat ou non ? Null : on n'en est pas sûr. */
export const fightKnown = (x: Stop): boolean | null =>
  x.kind === 'col' ? true : x.clear ? isFight(x) : null;

/** Le vrai nom d'un lieu : une fois passé, ou très bien observé. */
export function trueName(t: Trip, x: Stop): string {
  if (x.kind === 'col') return ACTS[actOf(t)].end.name;
  if (x.quest) return RIDER_TALES[x.quest].quest.name;
  if (x.pursuit) return PURSUITS[stageOf(x.pursuit)]?.name ?? '';
  if (x.foot) return FOOT_MAPS[x.foot].name;
  return x.kind === 'lieu' ? (roadEventById(x.event)?.name ?? '') : STOPS[x.kind].name;
}

/** Le lieu d'où l'on vient, pour la halte. */
export const landHere = (t: Trip): Stop | undefined => stopAt(t, t.at);
