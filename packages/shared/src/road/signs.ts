/**
 * Rogue Riders, lot C : ce que l'on croit savoir d'un lieu avant d'y aller. Une phrase, deux ou trois
 * indices dont l'un peut être faux, des traces, un danger estimé. Observer l'horizon (Perception)
 * efface les indices faux ; très bien réussi, on sait ce qui attend. La cartographe le fait d'office.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import type { FootFx } from '../data/foot.ts';
import { FOOT_MAPS } from '../data/foot.ts';
import { ROAD_LANDS, ROAD_OMENS, SIGN_IDS, TRACES } from '../data/lands.ts';
import type { SignId } from '../data/lands.ts';
import { roadEventById } from '../data/roadEvents.ts';
import type { RoadEvent } from '../data/roadEvents.ts';
import type { Roller } from '../rules/dice.ts';
import type { Creature, EventRoll, GameState } from '../state/types.ts';
import { castFate, throwDegree, throwOk } from './fate.ts';
import { meets, pickEvent, speakersOf } from './encounters.ts';
import { ACTS, STOPS, actOf, ahead, sightOf, stopAt } from './journey.ts';
import { PURSUITS, stageOf } from './stages.ts';
import type { Stop, StopKind, Trip } from './types.ts';

export const SCOUT_DC = 18;
/** Un indice sur trois lieux ment, à peu près. */
const LIE = 33;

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
  if ((fx.fuel ?? 0) > 0) out.push('braise');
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
  return [...new Set([...(MAIN[x.kind] ?? []), ...(e ? signsOfEvent(e) : [])])].slice(0, 3);
}

/** Prépare un lieu que l'on voit pour la première fois. */
function sketch(ctx: Ctx, trip: Trip, x: Stop): void {
  const { s, dice } = ctx;
  if (x.signs || x.kind === 'col') return;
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
  const truth = truthOf(x);
  const shown: { id: SignId; lie?: boolean }[] = truth.slice(0, 2).map((id) => ({ id }));
  if (dice.die(100) <= LIE) {
    const lie = pickOne(
      dice,
      SIGN_IDS.filter((id) => !truth.includes(id)),
    );
    if (lie) shown.splice(dice.die(shown.length + 1) - 1, 0, { id: lie, lie: true });
  } else if (truth[2]) shown.push({ id: truth[2] });
  x.signs = shown;
  // De loin, on se trompe d'un cran, une fois sur trois.
  const real = p ? Math.max(1, Math.min(3, p.danger)) : 0;
  const off = dice.die(6);
  x.danger = Math.max(0, Math.min(3, real + (off === 1 ? 1 : off === 2 ? (real > 1 ? -1 : 1) : 0)));
  x.trace = pickOne(dice, TRACES[x.danger] ?? []) ?? '';
  if (x.elite || (p && !p.scene && dice.die(5) === 1)) x.crown = true;
}

/** Tout ce que l'on voit d'ici ; avec la cartographe, une étape de plus, et sans indice faux. */
export function foresee(ctx: Ctx): void {
  const trip = ctx.s.road?.trip;
  if (!trip) return;
  const near = ahead(trip);
  const seen =
    sightOf(ctx.s) > 1
      ? [...near, ...trip.stops.filter((x) => near.some((n) => n.next.includes(x.id)))]
      : near;
  for (const x of seen) {
    sketch(ctx, trip, x);
    if (sightOf(ctx.s) > 1 && !x.clear) x.clear = 1;
  }
}

/** On arrive : l'aventure prévue tient-elle toujours ? (Un passager a pu descendre entre-temps.) */
export function eventAt(ctx: Ctx, x: Stop): string | undefined {
  const e = roadEventById(x.event);
  if (!e || ctx.s.road?.tales?.some((t) => t.id === e.id)) return undefined;
  return meets(ctx.s, e.needs) ? e.id : pickEvent(ctx.s, ctx.dice, x.land ?? 'piste');
}

/** Les indices à montrer : les faux partent dès que l'on a bien regardé. */
export const signsShown = (x: Stop): SignId[] =>
  (x.signs ?? []).filter((k) => !(x.clear && k.lie)).map((k) => k.id);
/** Combat ou non ? Null : on n'en est pas sûr. */
export const fightKnown = (x: Stop): boolean | null =>
  x.kind === 'col' ? true : x.clear ? isFight(x) : null;

/** Le vrai nom d'un lieu : une fois passé, ou très bien observé. */
export function trueName(t: Trip, x: Stop): string {
  if (x.kind === 'col') return ACTS[actOf(t)].end.name;
  if (x.pursuit) return PURSUITS[stageOf(x.pursuit)]?.name ?? '';
  if (x.foot) return FOOT_MAPS[x.foot].name;
  return x.kind === 'lieu' ? (roadEventById(x.event)?.name ?? '') : STOPS[x.kind].name;
}

// ---------------------------------------------------------------------------------------------
// Observer l'horizon
// ---------------------------------------------------------------------------------------------

const post = (t: Trip): number => t.at ?? -1;
export function scoutProblem(s: GameState): string | null {
  const road = s.road;
  if (!road?.trip || road.step !== 'halt') return 'Pas d’ici.';
  if (road.scouted === post(road.trip)) return 'C’est tout ce que l’on voit d’ici.';
  return ahead(road.trip).every((x) => x.kind === 'col' || x.clear === 2)
    ? 'On sait déjà ce qui attend.'
    : null;
}

export function scout(ctx: Ctx, whoId?: string): void {
  const s = ctx.s;
  const road = s.road;
  const why = scoutProblem(s);
  if (why || !road?.trip) fail('not_allowed', why ?? 'Pas d’ici.');
  const team = speakersOf(s);
  const who = team.find((c) => c.id === whoId) ?? team[0];
  if (!who) fail('not_allowed', 'Personne ne regarde.');
  road.scouted = post(road.trip);
  const roll = castFate(ctx, who, 'perception', SCOUT_DC, 'Observer l’horizon', {
    do: 'scout',
    who: who.id,
  });
  if (roll) endScout(ctx, who, roll);
}

export function endScout(ctx: Ctx, who: Creature, roll: EventRoll): void {
  const trip = ctx.s.road?.trip;
  if (!trip) return;
  if (!throwOk(roll)) {
    log(ctx, 'info', `${who.name} regarde longtemps. L’horizon aussi.`);
    return;
  }
  const best = throwDegree(roll) === 'critSuccess';
  for (const x of ahead(trip)) x.clear = best ? 2 : (x.clear ?? 1);
  log(
    ctx,
    'info',
    best
      ? `${who.name} voit tout : chaque lieu, par son nom.`
      : `${who.name} fait le tri : plus d’indice faux, et l’on sait où l’on se battra.`,
  );
}

/** Le lieu d'où l'on vient, pour la halte. */
export const landHere = (t: Trip): Stop | undefined => stopAt(t, t.at);
