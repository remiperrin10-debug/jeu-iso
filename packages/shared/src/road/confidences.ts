/**
 * Rogue Riders : un Rider vient parler au Capitaine (data/riderTales.ts). Cela n'arrive qu'à une halte,
 * quand tout le reste est réglé. Son histoire peut marquer un lieu sur la carte : on y va ou non, et il
 * revient à l'acte suivant tant qu'on n'y est pas allé.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { captainGender, riderGender } from '../data/roadCast.ts';
import { RIDER_TALES } from '../data/riderTales.ts';
import type { RiderId, RiderNode, RiderOption, RiderSceneId } from '../data/riderTales.ts';
import type { Creature, GameState } from '../state/types.ts';
import { applyFx } from './fx.ts';
import { LEGS, actOf, ahead, legOf, stopAt } from './journey.ts';
import { foresee } from './signs.ts';
import type { Stop, Trip } from './types.ts';
import { gainXp } from './xp.ts';

const RIDER: RiderId = 'ysolde';
const SCENE_XP = 60;
const has = (s: GameState, flag: string): boolean => !!s.road?.flags?.includes(flag);
const mark = (s: GameState, flag: string): void => {
  if (s.road && !has(s, flag)) s.road.flags = [...(s.road.flags ?? []), flag];
};

export const riderBody = (s: GameState, id: RiderId = RIDER): Creature | undefined =>
  s.creatures.find((c) => c.companion === id && !c.dead);

/** Une romance n'est possible qu'entre un homme et une femme. */
export function courtable(s: GameState, id: RiderId = RIDER): boolean {
  const me = captainGender(s.survival?.hero?.kit);
  const you = riderGender(id);
  return !!me && !!you && me !== you;
}

/** Étapes faites depuis le départ, tous actes confondus. */
const stepsOf = (s: GameState): number =>
  (actOf(s.road?.trip) - 1) * (LEGS + 1) + (s.road?.trip?.path.length ?? 0);

/** La scène qui attend, ou null. */
export function sceneDue(s: GameState): RiderSceneId | null {
  const road = s.road;
  const trip = road?.trip;
  if (!road || !trip || road.calm || road.step !== 'halt' || road.rider) return null;
  if (road.prize || road.event || road.fate || road.seatOffer || road.walk || s.combat) return null;
  if (!riderBody(s)) return null;
  if (!has(s, 'ysolde-1')) return trip.wins > 0 || actOf(trip) > 1 ? 'veillee' : null;
  if (has(s, 'ysolde-prise') && !has(s, 'ysolde-2')) return 'cercueil';
  if (has(s, 'ysolde-2') && !has(s, 'ysolde-3'))
    return stepsOf(s) - (road.bonds?.[RIDER]?.at ?? 0) >= 2 ? 'nuit' : null;
  return null;
}

/** Sur la carte, le lieu marqué par un Rider. */
export const questStop = (t: Trip | undefined): Stop | undefined => t?.stops.find((x) => x.quest);

/** À deux étapes si possible, sur une piste que l'on peut encore prendre. */
function placeQuest(ctx: Ctx): void {
  const s = ctx.s;
  const trip = s.road?.trip;
  if (!trip || !has(s, 'ysolde-oui') || has(s, 'ysolde-prise') || questStop(trip)) return;
  if (!riderBody(s)) return;
  const near = ahead(trip);
  const open = new Set(near);
  for (const x of open) for (const id of x.next) open.add(stopAt(trip, id) ?? x);
  const free = [...open].filter(
    (x) => x.leg < LEGS && !['captif', 'marchand', 'col'].includes(x.kind) && !x.elite,
  );
  const leg = legOf(trip);
  const spot =
    free.find((x) => x.leg === leg + 2) ??
    free.find((x) => x.leg > leg + 2) ??
    free.find((x) => x.leg === leg + 1);
  if (!spot) return;
  Object.assign(spot, {
    kind: 'chasse',
    land: 'noir',
    pursuit: RIDER_TALES[RIDER].quest.pursuit,
    quest: RIDER,
  });
  for (const k of ['foot', 'event', 'signs', 'omen', 'trace', 'crown', 'danger', 'clear'] as const)
    delete spot[k];
  foresee(ctx);
}

/** À la halte, une fois le reste réglé : quelqu'un a-t-il quelque chose à dire ? */
export function riderCalls(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  if (!road || road.step !== 'halt') return;
  placeQuest(ctx);
  const scene = sceneDue(s);
  if (!scene) return;
  const warm = courtable(s) && (road.bonds?.[RIDER]?.heart ?? 0) >= 2;
  road.rider = {
    id: RIDER,
    scene,
    node: scene === 'nuit' ? (warm ? 'coeur' : 'amie') : 'debut',
  };
  log(ctx, 'turn', `${RIDER_TALES[RIDER].name} voudrait vous parler.`);
}

export function riderNode(s: GameState): RiderNode | null {
  const r = s.road?.rider;
  return r ? (RIDER_TALES[r.id].scenes[r.scene].nodes[r.node] ?? null) : null;
}

const CLOSE: RiderOption = { id: 'clore', name: 'Se lever' };
/** Ce que l'on peut répondre. */
export function riderOptions(s: GameState): RiderOption[] {
  const r = s.road?.rider;
  if (r?.done) return [CLOSE];
  return (riderNode(s)?.options ?? []).filter(
    (o) => (!o.kit || s.survival?.hero?.kit === o.kit) && (!o.heart || (!!r && courtable(s, r.id))),
  );
}

export function riderIntent(ctx: Ctx, optionId: string): void {
  const s = ctx.s;
  const road = s.road;
  const r = road?.rider;
  const o = riderOptions(s).find((x) => x.id === optionId);
  const who = r ? riderBody(s, r.id) : undefined;
  if (!road || !r || !o) fail('not_allowed', 'Personne ne vous a posé cette question.');
  if (r.done) {
    delete road.rider;
    return;
  }
  const was = road.bonds?.[r.id] ?? { bond: 0, heart: 0 };
  road.bonds = {
    ...road.bonds,
    [r.id]: { ...was, bond: was.bond + (o.bond ?? 0), heart: was.heart + (o.heart ?? 0) },
  };
  const gains: [string, boolean][] = [];
  if (o.fx && who) gains.push(...applyFx(ctx, road, o.fx, who));
  const mood = o.heart
    ? 'coeur'
    : (o.bond ?? 0) > 0
      ? 'bien'
      : (o.bond ?? 0) < 0
        ? 'mal'
        : undefined;
  if (o.to) {
    road.rider = {
      id: r.id,
      scene: r.scene,
      node: o.to,
      ...(mood ? { mood } : {}),
      ...(o.fx ? { text: o.fx.text } : {}),
      ...(gains.length > 0 ? { gains } : {}),
    };
    return;
  }
  // La conversation est finie : le registre s'en souvient.
  const tale = RIDER_TALES[r.id].scenes[r.scene];
  const xp = gainXp(ctx, SCENE_XP, tale.name);
  if (xp) gains.push(xp);
  mark(s, `${r.id}-${{ veillee: 1, cercueil: 2, nuit: 3 }[r.scene]}`);
  if (o.quest) {
    mark(s, `${r.id}-oui`);
    gains.push([`Un lieu de plus sur la carte : ${RIDER_TALES[r.id].quest.name}`, true]);
  }
  road.bonds = { ...road.bonds, [r.id]: { ...(road.bonds[r.id] ?? was), at: stepsOf(s) } };
  road.tales = [
    ...(road.tales ?? []),
    { id: `${r.id}-${r.scene}`, choice: o.name, text: o.fx?.text ?? '' },
  ];
  road.rider = {
    id: r.id,
    scene: r.scene,
    node: r.node,
    done: true,
    ...(mood ? { mood } : {}),
    ...(o.fx ? { text: o.fx.text } : {}),
    gains,
  };
}

/** Le combat du lieu marqué est gagné. */
export function questWon(s: GameState): void {
  const here = stopAt(s.road?.trip ?? ({ stops: [] } as unknown as Trip), s.road?.trip?.at);
  if (here?.quest) mark(s, `${here.quest}-prise`);
}
