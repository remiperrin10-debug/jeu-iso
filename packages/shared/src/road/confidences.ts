/**
 * Rogue Riders : un Rider vient parler au Capitaine (data/riderTales.ts). Cela n'arrive qu'à une halte,
 * quand tout le reste est réglé. Son histoire peut marquer un lieu sur la carte : on y va ou non, et il
 * revient à l'acte suivant tant qu'on n'y est pas allé.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { LAND_FIXED } from '../data/lands.ts';
import { captainGender, riderGender } from '../data/roadCast.ts';
import { RIDER_TALES } from '../data/riderTales.ts';
import type {
  RiderId,
  RiderNode,
  RiderOption,
  RiderSceneDef,
  RiderSceneId,
} from '../data/riderTales.ts';
import type { Creature, GameState } from '../state/types.ts';
import { applyFx } from './fx.ts';
import { LEGS, actOf, ahead, legOf, stopAt } from './journey.ts';
import { foresee } from './signs.ts';
import type { Stop, Trip } from './types.ts';
import { gainXp } from './xp.ts';

/** Dans l'ordre où ils viennent, s'ils sont plusieurs à avoir quelque chose à dire. */
const TELLERS: readonly RiderId[] = ['ysolde', 'lucien', 'maelys', 'valere', 'zelie', 'orme'];
const SCENE_XP = 60;
const has = (s: GameState, flag: string): boolean => !!s.road?.flags?.includes(flag);
const mark = (s: GameState, flag: string): void => {
  if (s.road && !has(s, flag)) s.road.flags = [...(s.road.flags ?? []), flag];
};

export const riderBody = (s: GameState, id: RiderId): Creature | undefined =>
  s.creatures.find((c) => c.companion === id && !c.dead);

/** Une romance n'est possible qu'entre un homme et une femme. */
export function courtable(s: GameState, id: RiderId): boolean {
  if (RIDER_TALES[id].friendOnly) return false;
  const me = captainGender(s.survival?.hero?.kit);
  const you = riderGender(id);
  return !!me && !!you && me !== you;
}

/** Étapes faites depuis le départ, tous actes confondus. */
const stepsOf = (s: GameState): number =>
  (actOf(s.road?.trip) - 1) * (LEGS + 1) + (s.road?.trip?.path.length ?? 0);

const sceneOf = (id: RiderId, scene: RiderSceneId): RiderSceneDef | undefined =>
  RIDER_TALES[id].scenes[scene];

/**
 * Un seul Rider se confie dès le début : celui que le Capitaine peut courtiser, s'il y en a un. Les
 * autres attendent la fin de l'acte I, pour ne pas enchaîner les dialogues (demande de Rémi,
 * 01/01/2027).
 */
const LATE_LEG = LEGS - 1;
function opensEarly(s: GameState, id: RiderId): boolean {
  // Quelqu'un a déjà commencé : c'était lui, le premier.
  if (TELLERS.some((x) => has(s, `${x}-1`))) return false;
  const aboard = TELLERS.filter((x) => riderBody(s, x));
  return (aboard.find((x) => courtable(s, x)) ?? aboard[0]) === id;
}

/** Ce que celui-ci a à dire maintenant, ou null. */
function dueFor(s: GameState, id: RiderId): RiderSceneId | null {
  if (!riderBody(s, id)) return null;
  const [first, after, night] = RIDER_TALES[id].steps;
  const trip = s.road?.trip;
  if (has(s, `${id}-tard-${actOf(trip)}`)) return null;
  if (!has(s, `${id}-1`)) {
    if (!trip || !(trip.wins > 0 || actOf(trip) > 1)) return null;
    return opensEarly(s, id) || actOf(trip) > 1 || legOf(trip) >= LATE_LEG ? first : null;
  }
  if (has(s, `${id}-prise`) && !has(s, `${id}-2`)) return after;
  if (has(s, `${id}-2`) && !has(s, `${id}-3`))
    return stepsOf(s) - (s.road?.bonds?.[id]?.at ?? 0) >= 1 ? night : null;
  return null;
}

/** La scène qui attend, ou null : une seule conversation par halte, sauf au lieu de la quête. */
export function sceneDue(s: GameState): { id: RiderId; scene: RiderSceneId } | null {
  const road = s.road;
  const trip = road?.trip;
  if (!road || !trip || road.calm || road.step !== 'halt' || road.rider) return null;
  // D'abord ce que la halte demande : un Rider à choisir, un cadeau à prendre.
  if (road.hire?.length || road.market?.gifts?.length || trip.onWay || refused(s)) return null;
  if (road.prize || road.event || road.fate || road.seatOffer || road.walk || s.combat) return null;
  const now = stepsOf(s);
  const spoke = TELLERS.some((id) => road.bonds?.[id]?.at === now);
  for (const id of TELLERS) {
    const scene = dueFor(s, id);
    if (scene && (!spoke || scene === RIDER_TALES[id].steps[1])) return { id, scene };
  }
  return null;
}

/** Sur la carte, le lieu marqué par un Rider (par celui-là, ou par n'importe lequel). */
export const questStop = (t: Trip | undefined, id?: RiderId): Stop | undefined =>
  t?.stops.find((x) => (id ? x.quest === id : x.quest));

/** À la prochaine fourche si possible, sur une piste que l'on peut encore prendre. */
function placeQuest(ctx: Ctx, id: RiderId): void {
  const s = ctx.s;
  const trip = s.road?.trip;
  if (!trip || !has(s, `${id}-oui`) || has(s, `${id}-prise`) || questStop(trip, id)) return;
  if (!riderBody(s, id)) return;
  const near = ahead(trip);
  const open = new Set(near);
  for (const x of open) for (const id of x.next) open.add(stopAt(trip, id) ?? x);
  const free = [...open].filter((x) => x.kind !== 'col' && !x.elite && !x.quest);
  const leg = legOf(trip);
  const spot = free.find((x) => x.leg === leg + 1) ?? free.find((x) => x.leg > leg + 1);
  if (!spot) return;
  Object.assign(spot, {
    kind: 'chasse',
    land: LAND_FIXED[RIDER_TALES[id].quest.pursuit] ?? 'piste',
    pursuit: RIDER_TALES[id].quest.pursuit,
    quest: id,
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
  for (const id of TELLERS) placeQuest(ctx, id);
  const due = sceneDue(s);
  if (!due) return;
  const { id, scene } = due;
  const { steps, night, name } = RIDER_TALES[id];
  const warm = courtable(s, id) && (road.bonds?.[id]?.heart ?? 0) >= 2;
  road.rider = {
    id,
    scene,
    node: scene === steps[2] ? (warm ? night.heart : night.friend) : 'debut',
  };
  log(ctx, 'turn', `${name} voudrait vous parler.`);
}

export function riderNode(s: GameState): RiderNode | null {
  const r = s.road?.rider;
  return r ? (sceneOf(r.id, r.scene)?.nodes[r.node] ?? null) : null;
}

const CLOSE: RiderOption = { id: 'clore', name: 'Se lever' };
/** L'envoyer promener, à n'importe quel moment (demande de Rémi, 02/01/2027). */
export const BRUSH_OFF: RiderOption = {
  id: 'bouler',
  name: 'Plus tard. Là, j’ai un convoi à faire rouler.',
};
/** Renvoyé à cette étape : personne d'autre ne vient, et lui repassera à l'acte suivant. */
const refused = (s: GameState): boolean => has(s, `bouler-${stepsOf(s)}`);
/** Ce que l'on peut répondre. */
export function riderOptions(s: GameState): RiderOption[] {
  const r = s.road?.rider;
  if (r?.done) return [CLOSE];
  return [
    ...(riderNode(s)?.options ?? []).filter(
      (o) =>
        (!o.kit || s.survival?.hero?.kit === o.kit) && (!o.heart || (!!r && courtable(s, r.id))),
    ),
    BRUSH_OFF,
  ];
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
  if (o.id === BRUSH_OFF.id) {
    // Pas de rancune : il reviendra à l'acte suivant, et ne dira plus rien d'ici là.
    mark(s, `bouler-${stepsOf(s)}`);
    mark(s, `${r.id}-tard-${actOf(road.trip)}`);
    delete road.rider;
    log(ctx, 'info', `${RIDER_TALES[r.id].name} hausse une épaule, et s’en va.`);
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
  const xp = gainXp(ctx, SCENE_XP, sceneOf(r.id, r.scene)?.name ?? '');
  if (xp) gains.push(xp);
  mark(s, `${r.id}-${RIDER_TALES[r.id].steps.indexOf(r.scene) + 1}`);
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
