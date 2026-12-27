/**
 * Rogue Road, lot 3 : la Route. Une carte qui va toujours vers l'ouest, étape par étape, avec la nuit
 * derrière. Les lieux de la prochaine étape sont connus ; au-delà, ce ne sont que des rumeurs.
 *
 *  - une étape coûte 1 braise (2 à partir de cinq wagons) et 1 cran d'avance sur la nuit ; changer
 *    de voie est un détour : 1 cran de plus. Sans braise, chaque mesure manquante coûte 1 cran ;
 *  - s'attarder (fouiller, réparer, se reposer) coûte 1 cran ;
 *  - à zéro, la nuit est là.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import type { GameState } from '../state/types.ts';
import type { Roller } from '../rules/dice.ts';
import { wagonsOf, working } from './layout.ts';
import { rides } from './passengers.ts';
import type { Stop, StopKind, Trip } from './types.ts';
import { FOOT_IDS } from '../data/foot.ts';

export const START_LEAD = 9;
/** Étapes d'un acte ; la dernière est le col. */
export const LEGS = 7;
/** Avance reprise après une nuit passée, ou en lui laissant un wagon. */
export const DAWN_LEAD = 4;
export const DROP_LEAD = 3;
export const MAX_DIGS = 2;

export const STOPS: Readonly<Record<StopKind, { name: string; text: string }>> = {
  chasse: { name: 'Une poursuite', text: 'Les Cavaliers tiennent ce tronçon.' },
  arret: { name: 'Une rencontre à l’arrêt', text: 'Il faudra s’arrêter, et peut-être se battre.' },
  pied: { name: 'À pied', text: 'On peut descendre, et aller voir.' },
  marchand: {
    name: 'Un marchand',
    text: 'Wagons, améliorations, recrues, gardes et pilotes. C’est le seul endroit où acheter.',
  },
  gisement: {
    name: 'Un os du dieu',
    text: '2 braise à ramasser. On peut creuser : 2 de plus par cran, deux fois au plus.',
  },
  epave: {
    name: 'Une épave',
    text: '3 pièces à ramasser. On peut démonter : 3 de plus par cran, deux fois au plus.',
  },
  abri: {
    name: 'Un abri',
    text: 'De l’eau et de l’ombre : se reposer y rend 20 PV à chacun au lieu de 10.',
  },
  autel: {
    name: 'Un autel au bord',
    text: 'On peut y prononcer un vœu, même sans Chapelle noire.',
  },
  col: { name: 'Le col de la Mâchoire', text: 'La fin de l’acte. Quelqu’un vous y attend.' },
};

type Lane = Stop['lane'];
const LANES: readonly Lane[] = [-1, 0, 1];

function shuffled<T>(dice: Roller, list: readonly T[]): T[] {
  const left = [...list];
  const out: T[] = [];
  while (left.length > 0) out.push(...left.splice(dice.die(left.length) - 1, 1));
  return out;
}

/** Ce que chaque étape peut offrir, une case par voie. */
const PLAN: readonly (readonly StopKind[])[] = [
  ['chasse', 'arret'],
  ['marchand', 'pied', 'gisement'],
  ['chasse', 'arret', 'autel'],
  ['pied', 'gisement', 'marchand'],
  ['chasse', 'arret', 'epave'],
  ['marchand', 'abri', 'pied'],
];
const FIGHTS: readonly (readonly string[])[] = [
  ['ornieres', 'meute'],
  ['salines', 'pelerins'],
  ['faucheurs', 'cortege'],
];

/** Rencontres à l'arrêt possibles à ces mêmes étapes. */
const SITES: readonly (readonly string[])[] = [
  ['gue', 'pillards'],
  ['pillards', 'sauvetage', 'barrage', 'veillee'],
  ['defile', 'barrage', 'sauvetage', 'veillee'],
];

export function drawTrip(dice: Roller): Trip {
  const stops: Stop[] = [];
  // Une fois par acte, un campement mal gardé prend la place d'un os du dieu.
  const camp = dice.die(2) === 1 ? 1 : 3;
  const seen = new Set<string>();
  const walks = shuffled(dice, FOOT_IDS);
  PLAN.forEach((plan, i) => {
    const kinds = plan.map((k) => (i === camp && k === 'gisement' ? ('arret' as const) : k));
    const lanes = shuffled(dice, LANES).slice(0, kinds.length);
    // Deux lieux seulement : la voie du milieu en fait partie, pour qu'on y accède toujours.
    if (kinds.length === 2 && !lanes.includes(0)) lanes[0] = 0;
    const fights = shuffled(dice, FIGHTS[i / 2] ?? []);
    kinds.forEach((kind, k) => {
      const lane = lanes[k] ?? 0;
      const other = shuffled(
        dice,
        (Object.keys(STOPS) as StopKind[]).filter((x) => x !== kind && x !== 'col'),
      )[0];
      const pursuit =
        kind === 'chasse'
          ? fights.shift()
          : kind !== 'arret'
            ? undefined
            : i === camp
              ? 'pillage'
              : shuffled(
                  dice,
                  (SITES[i / 2] ?? []).filter((id) => !seen.has(id)),
                )[0];
      if (pursuit) seen.add(pursuit);
      const foot = kind === 'pied' ? walks.shift() : undefined;
      stops.push({
        id: stops.length,
        leg: i + 1,
        lane,
        kind,
        other: other ?? 'epave',
        ...(pursuit ? { pursuit } : {}),
        ...(foot ? { foot } : {}),
        next: [],
      });
    });
  });
  stops.push({
    id: stops.length,
    leg: LEGS,
    lane: 0,
    kind: 'col',
    other: 'col',
    pursuit: 'midi',
    next: [],
  });
  // On passe d'une voie à la voisine ; au col, toutes se rejoignent.
  for (const a of stops) {
    const ahead = stops.filter((b) => b.leg === a.leg + 1);
    const near = ahead.filter((b) => b.kind === 'col' || Math.abs(b.lane - a.lane) <= 1);
    a.next = (near.length > 0 ? near : ahead).map((b) => b.id);
  }
  return { stops, at: null, lead: START_LEAD, wins: 0, path: [] };
}

export const stopAt = (t: Trip, id: number | null | undefined): Stop | undefined =>
  t.stops.find((x) => x.id === id);
export const legOf = (t: Trip): number => stopAt(t, t.at)?.leg ?? 0;

/** Lieux où l'on peut aller maintenant. */
export function ahead(t: Trip): Stop[] {
  const here = stopAt(t, t.at);
  return here ? here.next.flatMap((id) => stopAt(t, id) ?? []) : t.stops.filter((x) => x.leg === 1);
}

/** Ce que l'on sait d'un lieu : tout, une rumeur (deux possibilités, une vraie), ou rien. */
export function knownOf(t: Trip, x: Stop, sight = 1): 'known' | 'rumor' {
  return x.kind === 'col' || x.leg <= legOf(t) + sight ? 'known' : 'rumor';
}
/** Étapes que l'on voit devant soi : une, ou deux avec la cartographe. */
export const sightOf = (s: GameState): number => (rides(s, 'cartographe') ? 2 : 1);
/** Les deux possibilités d'une rumeur, dans un ordre qui ne dit rien. */
export const rumorOf = (x: Stop): StopKind[] => [x.kind, x.other].sort();

export interface TravelCost {
  fuel: number;
  lead: number;
  detour: boolean;
  /** Mesures de braise qui manquent, payées en crans. */
  short: number;
}

export function travelCost(s: GameState, to: Stop): TravelCost {
  const t = s.road?.trip;
  const here = t ? stopAt(t, t.at) : undefined;
  const need = wagonsOf(s).length >= 5 ? 2 : 1;
  const fuel = Math.min(s.road?.fuel ?? 0, need);
  // Nine connaît les pistes.
  const detour = !!here && to.kind !== 'col' && to.lane !== here.lane && !rides(s, 'nine');
  return { fuel, short: need - fuel, detour, lead: 1 + (detour ? 1 : 0) + (need - fuel) };
}

/** Pourquoi on ne peut pas partir là-bas, ou null. */
export function travelProblem(s: GameState, to: number): string | null {
  const t = s.road?.trip;
  if (!t || s.road?.step !== 'halt') return 'Ce n’est pas le moment.';
  if (s.survival?.pendingLevel) return `Montez d’abord au niveau ${s.survival.pendingLevel}.`;
  if (t.pending !== undefined) return 'La route est déjà choisie.';
  return ahead(t).some((x) => x.id === to) ? null : 'Aucune piste n’y mène d’ici.';
}

// ---------------------------------------------------------------------------------------------
// S'attarder
// ---------------------------------------------------------------------------------------------

export type Linger = 'repair' | 'rest' | 'dig';
export const LINGER_REPAIR = 15;

export const restHp = (s: GameState): number =>
  (s.road?.site?.kind === 'abri' ? 20 : 10) + (rides(s, 'medecin') ? 10 : 0);
export const lingerRepairHp = (s: GameState): number =>
  LINGER_REPAIR * (working(s, 'forge') ? 2 : 1);

export function lingerProblem(s: GameState, what: Linger, world?: Ctx['world']): string | null {
  const road = s.road;
  if (!road?.trip || road.step !== 'halt') return 'Pas de temps à perdre ici.';
  if (road.trip.lead < 2) return 'La nuit est trop proche.';
  if (what === 'repair')
    return wagonsOf(s).some((w) => w.hp < w.hpMax) ? null : 'Aucun wagon abîmé.';
  if (what === 'rest')
    return !world ||
      s.creatures.some(
        (c) => c.side === 'party' && !c.dead && !c.structure && c.hp < maxHpOf(world, c),
      )
      ? null
      : 'Tout le monde est en forme.';
  if (road.site?.kind !== 'gisement' && road.site?.kind !== 'epave') return 'Rien à fouiller ici.';
  return (road.site.digs ?? 0) >= MAX_DIGS ? 'Il ne reste rien.' : null;
}

export function linger(ctx: Ctx, what: Linger): void {
  const s = ctx.s;
  const road = s.road;
  const why = lingerProblem(s, what, ctx.world);
  if (why || !road?.trip) fail('not_allowed', why ?? 'Pas de route.');
  road.trip.lead -= 1;
  if (what === 'repair') {
    const n = lingerRepairHp(s);
    for (const w of wagonsOf(s)) w.hp = Math.min(w.hpMax, w.hp + n);
    log(ctx, 'info', `On répare tout ce qu’on peut : ${n} PV par wagon. La nuit gagne un cran.`);
    return;
  }
  if (what === 'rest') {
    const n = restHp(s);
    for (const c of s.creatures)
      if (c.side === 'party' && !c.dead && !c.structure)
        c.hp = Math.min(maxHpOf(ctx.world, c), c.hp + n);
    log(ctx, 'info', `On dort un peu : ${n} PV chacun. La nuit gagne un cran.`);
    return;
  }
  if (!road.site) return;
  road.site = { ...road.site, digs: (road.site.digs ?? 0) + 1 };
  if (road.site.kind === 'gisement') road.fuel += 2;
  else if (s.survival?.works)
    s.survival.works = { ...s.survival.works, points: s.survival.works.points + 3 };
  log(
    ctx,
    'info',
    `On fouille encore : ${road.site.kind === 'gisement' ? '2 braise' : '3 pièces'}. La nuit gagne un cran.`,
  );
}
