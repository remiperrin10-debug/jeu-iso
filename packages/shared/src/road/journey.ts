/**
 * Rogue Riders, lot 3 : la Route. Elle va toujours vers l'ouest, avec la nuit derrière. Depuis le
 * 02/01/2027 (demande de Rémi), un acte compte trois fourches, puis le boss. À chaque fourche, deux
 * pistes côte à côte : on sait le combat de chacune, et les deux étals de la halte au bout.
 *
 *  - une piste coûte 1 cran d'avance sur la nuit ; 2 s'il y a un lieu en chemin (une aventure, une
 *    carte à pied) ;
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
import type { StallId, Stop, StopKind, Trip, Way } from './types.ts';
import { unsettled, RIDERS_ABOARD } from './halt.ts';
import { CAPTAIN_IDS } from '../data/elites.ts';
import { FOOT_IDS } from '../data/foot.ts';
import { LAND_FIXED, LAND_OF } from '../data/lands.ts';

export const START_LEAD = 7;
/** Degré 3 : la nuit part plus tôt. */
export const HASTE_DEGREE = 3;
/** Étapes d'un acte ; la dernière est le col. */
export const LEGS = 4;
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
    text: 'Des étals, et quelqu’un derrière chacun.',
  },
  gisement: {
    name: 'Un os du dieu',
    text: 'De la braise pour Grand-Mère : 1 cran d’avance gagné en passant.',
  },
  epave: {
    name: 'Une épave',
    text: '3 ferraille à ramasser. On peut démonter : 3 de plus par cran, deux fois au plus.',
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
/** Les cinq étals d'une piste (road/stalls.ts). */
const TRADE_IDS: readonly StallId[] = [
  'marchand',
  'soigneur',
  'atelier',
  'entraineur',
  'mercenaires',
];

function shuffled<T>(dice: Roller, list: readonly T[]): T[] {
  const left = [...list];
  const out: T[] = [];
  while (left.length > 0) out.push(...left.splice(dice.die(left.length) - 1, 1));
  return out;
}

/** Ce que chaque acte propose en chemin, puis le reste s'il y a de la place. */
const FIRST_WAYS: readonly StopKind[] = ['lieu', 'pied', 'captif'];
const MORE_WAYS: readonly StopKind[] = ['lieu', 'pied'];
const SMALL_WAYS: readonly StopKind[] = ['gisement', 'epave', 'autel'];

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

/** Les poursuites où c'est nous qui chassons. */
export const HUNTS: readonly string[] = ['recette', 'reliquaire'];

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
      ['salines', 'pelerins', 'recette'],
      ['gabelous', 'cortege', 'recette'],
    ],
    sites: [
      ['gue', 'pillards'],
      // Le barrage attend une équipe au complet.
      ['pillards', 'sauvetage', 'veillee'],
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
    fights: [['faucheurs', 'pelerins', 'recette'], ['midi'], ['casse', 'cortege', 'reliquaire']],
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
      ['faucheurs', 'corbillards', 'feux', 'reliquaire'],
      ['casse', 'cortege', 'reliquaire'],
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
  // Une fois par acte, la rencontre à l'arrêt peut être un campement mal gardé.
  const camp = dice.die(2) === 1 ? 0 : 2;
  const known = new Set(seen);
  const walks = shuffled(
    dice,
    FOOT_IDS.filter((id) => !known.has(id)),
  );
  /** Le prochain lieu en chemin. */
  const drawWay = (): Way => {
    const want = ways.shift() ?? 'lieu';
    const foot = want === 'pied' ? walks.shift() : undefined;
    const kind: StopKind = want === 'pied' && !foot ? 'lieu' : want;
    const land =
      LAND_FIXED[foot ?? (kind === 'captif' ? `captif-${act}` : '')] ??
      shuffled(dice, LAND_OF[kind])[0] ??
      'piste';
    return { kind, land, ...(foot ? { foot } : {}) };
  };
  /** Du neuf d'abord. */
  const pick = (from: readonly string[]): string | undefined => {
    const fresh = from.filter((id) => !known.has(id));
    const id = shuffled(dice, fresh.length > 0 ? fresh : from)[0];
    if (id) known.add(id);
    return id;
  };
  const ways = [
    ...shuffled(dice, FIRST_WAYS),
    ...shuffled(dice, [...MORE_WAYS, shuffled(dice, SMALL_WAYS)[0] ?? 'epave']),
  ];
  // À chaque fourche, un étal manque, jamais le même ; les quatre autres se partagent les pistes.
  const away = shuffled(dice, TRADE_IDS);
  for (let leg = 0; leg < LEGS - 1; leg++) {
    const alone = def.sites[leg]?.length === 0;
    const kinds: StopKind[] = ['chasse', alone || dice.die(3) === 1 ? 'chasse' : 'arret'];
    const here: StallId[] = shuffled(
      dice,
      TRADE_IDS.filter((x) => x !== away[leg]),
    );
    // Une fois sur trois, un cadeau à la place d'un étal, mais pas à celle du soigneur.
    const swap = here.findIndex((x) => x !== 'soigneur');
    if (dice.die(3) === 1 && swap >= 0) here[swap] = 'cadeau';
    // Une piste au moins passe par quelque chose ; l'autre, une fois sur trois.
    const long = dice.die(2) - 1;
    const both = dice.die(3) === 1;
    const lanes: readonly Lane[] = dice.die(2) === 1 ? [-1, 1] : [1, -1];
    kinds.forEach((kind, k) => {
      const pursuit =
        kind === 'chasse'
          ? // La première piste du troisième combat porte l'élite : jamais une traque.
            pick((def.fights[leg] ?? []).filter((id) => k > 0 || leg < 2 || !HUNTS.includes(id)))
          : leg === camp
            ? 'pillage'
            : pick(def.sites[leg] ?? []);
      // Une élite au troisième combat de l'acte, et une fois sur deux au deuxième (jamais Midi).
      const elite =
        kind === 'chasse' &&
        k === 0 &&
        // Ni Midi, ni une traque : là, c'est la proie qui compte.
        ![...HUNTS, 'midi'].includes(pursuit ?? '') &&
        (leg === 2 || (leg === 1 && dice.die(2) === 1))
          ? shuffled(
              dice,
              CAPTAIN_IDS.filter((id) => !known.has(id)),
            )[0]
          : undefined;
      if (elite) known.add(elite);
      const way = k === long || both ? drawWay() : undefined;
      stops.push({
        id: stops.length,
        leg: leg + 1,
        lane: lanes[k] ?? 0,
        kind,
        land: LAND_FIXED[pursuit ?? ''] ?? shuffled(dice, LAND_OF[kind])[0] ?? 'piste',
        ...(pursuit ? { pursuit } : {}),
        ...(elite ? { elite } : {}),
        ...(way ? { way } : {}),
        stalls: here.slice(2 * k, 2 * k + 2),
        next: [],
      });
    });
  }
  stops.push({
    id: stops.length,
    leg: LEGS,
    lane: 0,
    kind: 'col',
    land: 'borne',
    pursuit: def.boss,
    // Après le boss, une vraie halte : toujours un soigneur, et un étal de plus.
    stalls: [
      'soigneur',
      shuffled(
        dice,
        TRADE_IDS.filter((x) => x !== 'soigneur'),
      )[0] ?? 'atelier',
    ],
    next: [],
  });
  for (const a of stops) a.next = stops.filter((b) => b.leg === a.leg + 1).map((b) => b.id);
  return { act, stops, at: null, lead: START_LEAD, wins: 0, path: [] };
}

export const stopAt = (t: Trip, id: number | null | undefined): Stop | undefined =>
  t.stops.find((x) => x.id === id);
export const legOf = (t: Trip): number => stopAt(t, t.at)?.leg ?? 0;
/** Étapes de cet acte (sept dans les parties d'avant le 02/01/2027). */
export const legsOf = (t: Trip): number => Math.max(LEGS, ...t.stops.map((x) => x.leg));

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
  lead: number;
  /** Il y a un lieu en chemin. */
  way: boolean;
}

export function travelCost(s: GameState, to: Stop): TravelCost {
  // Nine connaît les pistes : un lieu en chemin ne lui prend pas de temps.
  const way = !!to.way;
  return { way, lead: 1 + (way && !rides(s, 'nine') ? 1 : 0) };
}

/** Pourquoi on ne peut pas partir là-bas, ou null. */
export function travelProblem(s: GameState, to: number): string | null {
  const t = s.road?.trip;
  if (!t || s.road?.step !== 'halt') return 'Ce n’est pas le moment.';
  if (s.survival?.pendingLevel) return `Montez d’abord au niveau ${s.survival.pendingLevel}.`;
  if (s.road?.rider) return 'Quelqu’un vous parle.';
  if (t.onWay) return 'Le combat de cette piste est encore devant.';
  if (t.pending !== undefined) return 'La route est déjà choisie.';
  if (unsettled(s)) return unsettled(s);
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
  if (road.site?.kind !== 'epave') return 'Rien à fouiller ici.';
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
  if (s.survival?.works)
    s.survival.works = { ...s.survival.works, points: s.survival.works.points + 3 };
  log(ctx, 'info', 'On fouille encore : 3 ferraille. La nuit gagne un cran.');
}

export const startLead = (degree: number | undefined): number =>
  START_LEAD - ((degree ?? 0) >= HASTE_DEGREE ? 1 : 0);

/**
 * Le premier combat se joue avec un seul Rider, le deuxième avec deux (Rémi, 02/01/2027) : tant que
 * l'équipe n'est pas au complet, ceux d'en face sont moins nombreux. Jamais un conducteur, un chef ou
 * une Mèche de moins.
 */
const RANK_AND_FILE = /^(zenith-(cavalier|lancier)|detele-|ferraille-|puits-(pavois|arbaletrier))/;
export function thinned(s: GameState, crew: readonly string[]): readonly string[] {
  if (!s.road?.trip || s.road.calm || actOf(s.road.trip) > 1) return crew;
  const riders = s.creatures.filter((c) => !!c.companion && !c.dead).length;
  const missing = Math.max(0, RIDERS_ABOARD - riders);
  const out = [...crew];
  for (let n = crew.length >= 4 ? missing : crew.length >= 3 ? missing - 1 : 0; n > 0; n--) {
    const i = out.map((id) => RANK_AND_FILE.test(id)).lastIndexOf(true);
    if (i >= 0) out.splice(i, 1);
  }
  return out;
}
