/**
 * Rogue Riders, lot 3 : la Route. Une carte qui va toujours vers l'ouest, étape par étape, avec la nuit
 * derrière. On voit des paysages, jamais ce qui s'y passe : voir road/signs.ts pour les indices.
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
import { CAPTAIN_IDS } from '../data/elites.ts';
import { FOOT_IDS } from '../data/foot.ts';
import { LAND_FIXED, LAND_OF } from '../data/lands.ts';

export const START_LEAD = 9;
/** Degré 3 : la nuit part plus tôt. */
export const HASTE_DEGREE = 3;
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
    text: 'Wagons, améliorations, Riders, gardes et pilotes. C’est le seul endroit où acheter.',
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
  captif: {
    name: 'Une créature captive',
    text: 'Libre, elle pourra être appelée une fois par combat, jusqu’au bout.',
  },
  lieu: { name: 'Un lieu-dit', text: 'Le calme, après. On peut souffler, ou réparer.' },
  col: { name: 'Le bout de l’acte', text: 'Quelqu’un vous y attend.' },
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
  ['chasse', 'arret', 'lieu'],
  ['marchand', 'pied', 'gisement'],
  ['chasse', 'arret', 'autel'],
  ['pied', 'gisement', 'marchand'],
  ['chasse', 'arret', 'epave'],
  ['marchand', 'abri', 'captif'],
];

export type ActId = 1 | 2 | 3;
export interface ActDef {
  name: string;
  /** Ce que l'on lit en y entrant. */
  intro: string;
  /** Le lieu du boss. */
  end: { name: string; text: string };
  boss: string;
  fights: readonly (readonly string[])[];
  sites: readonly (readonly string[])[];
}

export const ACTS: Readonly<Record<ActId, ActDef>> = {
  1: {
    name: 'Les Salines',
    intro: 'Du sel, de la poussière, et la Ligne entre les deux. La nuit est loin derrière.',
    end: {
      name: 'La frontière',
      text: 'La Douane roulante y attend tout le monde. Fin du premier acte.',
    },
    boss: 'douane',
    fights: [
      ['ornieres', 'meute'],
      ['salines', 'pelerins'],
      ['gabelous', 'cortege'],
    ],
    sites: [
      ['gue', 'pillards'],
      ['pillards', 'sauvetage', 'barrage', 'veillee'],
      ['defile', 'barrage', 'sauvetage', 'veillee'],
    ],
  },
  2: {
    name: 'Le Miroir',
    intro:
      'Plein jour, et plus une ombre. Le sable a fondu : on roule sur du verre. C’est chez Midi, ici.',
    end: {
      name: 'Le Miroir',
      text: 'Monseigneur Midi vous y donne rendez-vous. Fin du deuxième acte.',
    },
    boss: 'miroir',
    fights: [['faucheurs', 'pelerins'], ['midi'], ['casse', 'cortege']],
    sites: [['sauvetage', 'gue', 'veillee'], [], ['barrage', 'defile', 'pillards']],
  },
  3: {
    name: 'Les Côtes',
    intro:
      'Les os du dieu, enfin, dressés comme des piles de pont. Il fait nuit dessous depuis trente ans. Quelqu’un y a allumé vos lanternes.',
    end: {
      name: 'Le bout de la Route',
      text: 'Un convoi y roule, qui ressemble au vôtre. Fin de la Route.',
    },
    boss: 'avant',
    fights: [
      ['corbillards', 'feux'],
      ['faucheurs', 'corbillards', 'feux'],
      ['casse', 'cortege'],
    ],
    sites: [
      ['veillee', 'pillards'],
      ['defile', 'barrage', 'gue'],
      ['sauvetage', 'veillee', 'barrage'],
    ],
  },
};
export const LAST_ACT = 3;
export const actOf = (t: Trip | undefined): ActId => t?.act ?? 1;

/** `seen` : ce que l'on a déjà vécu, qu'on évite de resservir. */
export function drawTrip(dice: Roller, act: ActId = 1, seen: readonly string[] = []): Trip {
  const def = ACTS[act];
  const stops: Stop[] = [];
  // Une fois par acte, un campement mal gardé prend la place d'un os du dieu.
  const camp = dice.die(2) === 1 ? 1 : 3;
  const known = new Set(seen);
  const walks = shuffled(
    dice,
    FOOT_IDS.filter((id) => !known.has(id)),
  );
  /** Du neuf d'abord. */
  const pick = (from: readonly string[]): string | undefined => {
    const fresh = from.filter((id) => !known.has(id));
    const id = shuffled(dice, fresh.length > 0 ? fresh : from)[0];
    if (id) known.add(id);
    return id;
  };
  PLAN.forEach((plan, i) => {
    const leg = i / 2;
    const kinds: StopKind[] =
      // Une seule piste : c'est lui qui vous a trouvés.
      def.sites[leg]?.length === 0
        ? ['chasse']
        : plan.map((k) =>
            i === camp && k === 'gisement'
              ? 'arret'
              : k === 'pied' && walks.length < 1
                ? 'epave'
                : // Un combat annoncé sur quatre n'en est pas un.
                  // Celui de l'élite, au troisième, en est toujours un.
                  (k === 'arret' || (k === 'chasse' && leg < 2)) && dice.die(4) === 1
                  ? 'lieu'
                  : k,
          );
    const lanes = shuffled(dice, LANES).slice(0, kinds.length);
    // Deux lieux seulement : la voie du milieu en fait partie, pour qu'on y accède toujours.
    if (kinds.length <= 2 && !lanes.includes(0)) lanes[0] = 0;
    kinds.forEach((kind, k) => {
      const lane = lanes[k] ?? 0;
      const pursuit =
        kind === 'chasse'
          ? pick(def.fights[leg] ?? [])
          : kind !== 'arret'
            ? undefined
            : i === camp
              ? 'pillage'
              : pick(def.sites[leg] ?? []);
      const foot = kind === 'pied' ? walks.shift() : undefined;
      // Une élite au troisième combat de l'acte, et une fois sur deux au deuxième (jamais Midi).
      const elite =
        kind === 'chasse' && pursuit !== 'midi' && (leg === 2 || (leg === 1 && dice.die(2) === 1))
          ? shuffled(
              dice,
              CAPTAIN_IDS.filter((id) => !known.has(id)),
            )[0]
          : undefined;
      if (elite) known.add(elite);
      const real: StopKind = kind === 'pied' && !foot ? 'epave' : kind;
      const land =
        LAND_FIXED[pursuit ?? foot ?? (real === 'captif' ? `captif-${act}` : '')] ??
        shuffled(dice, LAND_OF[real])[0] ??
        'piste';
      stops.push({
        id: stops.length,
        leg: i + 1,
        lane,
        kind: real,
        land,
        ...(pursuit ? { pursuit } : {}),
        ...(foot ? { foot } : {}),
        ...(elite ? { elite } : {}),
        next: [],
      });
    });
  });
  stops.push({
    id: stops.length,
    leg: LEGS,
    lane: 0,
    kind: 'col',
    land: 'borne',
    pursuit: def.boss,
    next: [],
  });
  // On passe d'une voie à la voisine ; au col, toutes se rejoignent.
  for (const a of stops) {
    const ahead = stops.filter((b) => b.leg === a.leg + 1);
    const near = ahead.filter((b) => b.kind === 'col' || Math.abs(b.lane - a.lane) <= 1);
    a.next = (near.length > 0 ? near : ahead).map((b) => b.id);
  }
  return { act, stops, at: null, lead: START_LEAD, wins: 0, path: [] };
}

export const stopAt = (t: Trip, id: number | null | undefined): Stop | undefined =>
  t.stops.find((x) => x.id === id);
export const legOf = (t: Trip): number => stopAt(t, t.at)?.leg ?? 0;

/** Lieux où l'on peut aller maintenant. */
export function ahead(t: Trip): Stop[] {
  const here = stopAt(t, t.at);
  return here ? here.next.flatMap((id) => stopAt(t, id) ?? []) : t.stops.filter((x) => x.leg === 1);
}

/** Un lieu assez proche pour qu'on y devine quelque chose, ou un simple paysage. */
export function knownOf(t: Trip, x: Stop, sight = 1): 'known' | 'rumor' {
  return x.kind === 'col' || x.leg <= legOf(t) + sight ? 'known' : 'rumor';
}
/** Étapes que l'on voit devant soi : une, ou deux avec la cartographe. */
export const sightOf = (s: GameState): number => (rides(s, 'cartographe') ? 2 : 1);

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
  if (s.road?.rider) return 'Quelqu’un vous parle.';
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

export const startLead = (degree: number | undefined): number =>
  START_LEAD - ((degree ?? 0) >= HASTE_DEGREE ? 1 : 0);
