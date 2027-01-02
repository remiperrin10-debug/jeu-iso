/**
 * Rogue Riders, lot 4 : les rencontres à l'arrêt. Le convoi est garé, on se bat autour de lui, wagons,
 * ouvrages et gardes en place. Chacune a son but, son décor (road/ground.ts) et sa faction.
 */
import type { RoadTongue } from '../road/types.ts';
import { REFUGEE_ID, THIEF_ID, WRECKER_ID } from './siteFoes.ts';

export type SceneId =
  'gue' | 'defile' | 'barrage' | 'pillards' | 'sauvetage' | 'pillage' | 'veillee';
export type FactionId = 'cavaliers' | 'compagnie' | 'ferrailleurs' | 'deteles' | 'eteints';
export type SceneGoal =
  /** Tenir tant de rounds. */
  | 'hold'
  /** Un travail à faire à la main (treuil, éboulis), puis repartir. */
  | 'work'
  /** Les vaincre tous. */
  | 'slay'
  /** Ramener des gens à bord. */
  | 'rescue'
  /** Prendre ce qu'on peut, et repartir. */
  | 'loot';

export interface Faction {
  name: string;
  /** Nom court, dans une phrase, et les verbes au bon nombre. */
  short: string;
  the: string;
  likes: string;
  recalls: string;
  creed: string;
  /** Ce que cela change : aimé (+1), allié (+2), mal vu (−1), haï (−2). */
  liked: string;
  allied: string;
  disliked: string;
  hated: string;
  /** Qui vient aider, une fois par acte, quand on est allié. */
  aid: readonly string[];
}

const MORE = 'Leurs rencontres à l’arrêt comptent un ennemi de plus.';
const MOST = 'Leurs rencontres à l’arrêt comptent deux ennemis de plus.';
export const FACTIONS: Readonly<Record<FactionId, Faction>> = {
  cavaliers: {
    name: 'Cavaliers du Zénith',
    short: 'Cavaliers',
    the: 'les Cavaliers',
    likes: 'vous apprécient',
    recalls: 's’en souviendront',
    creed: 'Le dieu n’est pas mort, il regarde. Il faut brûler sous ses yeux.',
    liked: 'Monseigneur Midi se contente de ferraille, au lieu d’un wagon.',
    allied: 'Deux Lanciers montent à bord pour un combat difficile, une fois par acte.',
    disliked: 'Rien encore. On vous a remarqués.',
    hated: 'Un char de plus à chaque poursuite.',
    aid: ['zenith-lancier', 'zenith-lancier'],
  },
  compagnie: {
    name: 'Compagnie des Puits',
    short: 'Compagnie',
    the: 'la Compagnie',
    likes: 'vous apprécie',
    recalls: 's’en souviendra',
    creed: 'L’eau est un contrat.',
    liked:
      'Les marchands baissent le prix des wagons de 1 ferraille. Les barrages vous laissent passer.',
    allied: 'Un Pavois et un Péagiste viennent pour un combat difficile, une fois par acte.',
    disliked: `Les wagons coûtent 1 ferraille de plus. ${MORE}`,
    hated: `Les wagons coûtent 1 ferraille de plus. ${MOST}`,
    aid: ['puits-pavois', 'puits-arbaletrier'],
  },
  ferrailleurs: {
    name: 'Ferrailleurs',
    short: 'Ferrailleurs',
    the: 'les Ferrailleurs',
    likes: 'vous apprécient',
    recalls: 's’en souviendront',
    creed: 'Tout se démonte, même vous.',
    liked: '1 ferraille répare 5 PV de plus à un wagon. À l’essieu, ils vous aident.',
    allied: 'Deux Harponneurs viennent pour un combat difficile, une fois par acte.',
    disliked: MORE,
    hated: MOST,
    aid: ['ferraille-harponneur', 'ferraille-harponneur'],
  },
  deteles: {
    name: 'Dételés',
    short: 'Dételés',
    the: 'les Dételés',
    likes: 'vous apprécient',
    recalls: 's’en souviendront',
    creed: 'Un convoi se mérite, donc il se vole.',
    liked: 'Un Rider coûte 10 po de moins. Au gué, ils poussent aux roues.',
    allied: 'Deux Frondeurs viennent pour un combat difficile, une fois par acte.',
    disliked: MORE,
    hated: `1 ferraille disparaît à chaque étape. ${MOST}`,
    aid: ['detele-frondeur', 'detele-frondeur'],
  },
  eteints: {
    name: 'Éteints',
    short: 'Éteints',
    the: 'les Éteints',
    likes: 'vous apprécient',
    recalls: 's’en souviendront',
    creed: 'Rien. Ils se souviennent, c’est tout.',
    liked: 'La nuit, un Éteint de moins se hisse à bord à chaque round.',
    allied: 'Un Gardien éteint vient pour un combat difficile, une fois par acte.',
    disliked: `La nuit, un Éteint de plus se hisse à bord à chaque round. ${MORE}`,
    hated: `La nuit, un Éteint de plus se hisse à bord à chaque round. ${MOST}`,
    aid: ['eteint-gardien'],
  },
};
export const FACTION_IDS = Object.keys(FACTIONS) as FactionId[];

/** Endroits d'où l'on arrive (road/ground.ts en donne les cases). */
export type SceneZone = 'north' | 'south' | 'east' | 'post' | 'camp' | 'ledgeN' | 'ledgeS';

export interface SceneWave {
  round: number;
  at: SceneZone;
  crew: readonly string[];
  notice?: string;
}

export interface SceneChoice {
  id: string;
  name: string;
  text: string;
  /** Se battre, ou passer. */
  leads: 'fight' | 'pass';
  /** `gold` : en pièces d'or. */
  cost?: { works?: number; lead?: number; gold?: number };
  /** Ce que la faction en retient. */
  rep?: number;
  /** Un jet : réussi, on passe ; raté, on se bat, contre un de plus. */
  check?: { tongue: RoadTongue | 'religion'; dc: number };
  /** Seulement si la faction vous apprécie. */
  friend?: boolean;
}

export interface Scene {
  id: SceneId;
  faction: FactionId;
  goal: SceneGoal;
  /** Travail à fournir, gens à ramener ou caisses à prendre. */
  need: number;
  /** Ce que l'on fait, en une phrase. */
  aim: string;
  /** Nom de l'action de travail, et de l'endroit. */
  work?: { act: string; at: string };
  /** Ce que rapporte chaque unité (rescapé, caisse). */
  each?: { works: number };
  story: readonly string[];
  choices: readonly SceneChoice[];
  waves: readonly SceneWave[];
  /** Ils tiennent leur poste jusqu'à l'alerte. */
  asleep?: boolean;
}

const X = 'puits-arbaletrier';
const P = 'puits-pavois';
const M = 'puits-contremaitre';
const D = WRECKER_ID;
const H = 'ferraille-harponneur';
const B = 'ferraille-boutefeu';
const V = THIEF_ID;
const F = 'detele-frondeur';
const C = 'detele-capitaine';
const E = 'eteint';
const G = 'eteint-gardien';
const N = 'eteint-porteur';

export const SCENES: Readonly<Record<SceneId, Scene>> = {
  gue: {
    id: 'gue',
    faction: 'deteles',
    goal: 'hold',
    need: 6,
    aim: 'Tenez le temps de tirer les roues de la vase. Ne les laissez pas partir avec votre ferraille.',
    story: [
      'L’eau n’est pas profonde, mais la vase l’est. Les roues s’y enfoncent jusqu’au moyeu, et Grand-Mère renâcle.',
      'Sur les deux rives, des gens se lèvent des roseaux. Ils ont l’air fatigués, et bien organisés.',
    ],
    choices: [
      {
        id: 'don',
        name: 'Leur laisser de quoi manger',
        text: 'Ils prennent, ils poussent aux roues, et ils ne disent pas merci.',
        leads: 'pass',
        cost: { gold: 20 },
        rep: 1,
      },
      {
        id: 'ami',
        name: 'Les saluer par leur nom',
        text: 'Ils vous connaissent. Ils poussent aux roues.',
        leads: 'pass',
        friend: true,
      },
      {
        id: 'tenir',
        name: 'Tenir le gué',
        text: 'Ils visent la cargaison, pas les vies.',
        leads: 'fight',
      },
    ],
    waves: [
      { round: 1, at: 'north', crew: [V, V, F] },
      { round: 1, at: 'south', crew: [V, V, F] },
      {
        round: 3,
        at: 'south',
        crew: [V, V, F],
        notice: 'D’autres Dételés passent l’eau par le sud.',
      },
      { round: 4, at: 'north', crew: [C, V], notice: 'Leur capitaine descend la rive nord.' },
    ],
  },
  defile: {
    id: 'defile',
    faction: 'ferrailleurs',
    goal: 'work',
    need: 8,
    aim: 'Dégagez l’éboulis devant Grand-Mère, puis repartez.',
    work: { act: 'Dégager', at: 'à l’éboulis, devant Grand-Mère' },
    story: [
      'Deux falaises, et entre elles juste la largeur du convoi. Au milieu, un tas de roches qui n’a pas l’air tombé tout seul.',
      'Une voix, en haut : « Bougez pas ! On démonte, et on vous dit combien il reste ! »',
    ],
    choices: [
      {
        id: 'detour',
        name: 'Reculer et contourner',
        text: 'Long, et la nuit n’attend pas.',
        leads: 'pass',
        cost: { lead: 2 },
      },
      { id: 'forcer', name: 'S’engager', text: 'Ils tiennent les hauteurs.', leads: 'fight' },
    ],
    waves: [
      { round: 1, at: 'ledgeN', crew: [H, B] },
      { round: 1, at: 'ledgeS', crew: [H, H] },
      { round: 1, at: 'east', crew: [D, D, D] },
      {
        round: 3,
        at: 'east',
        crew: [H, D, D],
        notice: 'Des Ferrailleurs ferment le défilé derrière vous.',
      },
      { round: 5, at: 'east', crew: [B, H, D], notice: 'D’autres arrivent par l’arrière.' },
    ],
  },
  barrage: {
    id: 'barrage',
    faction: 'compagnie',
    goal: 'work',
    need: 6,
    aim: 'Prenez le poste au nord, tournez le treuil pour lever la barrière, puis repartez.',
    work: { act: 'Tourner le treuil', at: 'au treuil du poste, au nord' },
    story: [
      'Une barrière de rondins en travers de la Route, un poste, un treuil, et une femme qui a un registre.',
      '« Péage de la Compagnie des Puits. Vingt-cinq pièces d’or par convoi. C’est écrit là. Vous savez lire, ou je vous le lis ? »',
    ],
    choices: [
      {
        id: 'payer',
        name: 'Payer le péage',
        text: 'Elle vous donne un reçu.',
        leads: 'pass',
        cost: { gold: 25 },
      },
      {
        id: 'parler',
        name: 'Discuter le tarif',
        text: 'Réussi : elle trouve une ligne qui vous exempte. Raté : elle ferme le registre.',
        leads: 'fight',
        check: { tongue: 'diplomacy', dc: 20 },
      },
      {
        id: 'ami',
        name: 'Montrer vos reçus',
        text: 'Un convoi en règle passe.',
        leads: 'pass',
        friend: true,
      },
      {
        id: 'forcer',
        name: 'Forcer le barrage',
        text: 'Ils sont peu, bien couverts, et ils ont écrit votre nom.',
        leads: 'fight',
        rep: -1,
      },
    ],
    waves: [
      { round: 1, at: 'post', crew: [M, P, X, X] },
      { round: 1, at: 'south', crew: [P, X] },
      {
        round: 4,
        at: 'east',
        crew: [P, X],
        notice: 'Une patrouille de la Compagnie arrive par l’est.',
      },
    ],
  },
  pillards: {
    id: 'pillards',
    faction: 'ferrailleurs',
    goal: 'slay',
    need: 0,
    aim: 'Débarrassez-vous d’eux tous. Les Démonteurs s’attaquent aux wagons.',
    story: [
      'Un essieu qui chauffe, une heure d’arrêt. C’est toujours là qu’ils arrivent.',
      'Ils ont des clés, des pinces et des harpons. L’un d’eux mesure déjà la Tour avec une ficelle.',
    ],
    choices: [
      {
        id: 'troc',
        name: 'Troquer',
        text: 'Quelques pièces, une poignée de main, et ils resserrent même l’essieu.',
        leads: 'pass',
        cost: { gold: 15 },
        rep: 1,
      },
      {
        id: 'ami',
        name: 'Prendre des nouvelles de leur mère',
        text: 'Ils resserrent l’essieu, et ils refusent d’être payés.',
        leads: 'pass',
        friend: true,
      },
      { id: 'battre', name: 'Les chasser', text: 'Ils visent les wagons.', leads: 'fight' },
    ],
    waves: [
      { round: 1, at: 'south', crew: [D, D, H, B] },
      { round: 1, at: 'north', crew: [D, D, H] },
      {
        round: 3,
        at: 'east',
        crew: [D, H, B],
        notice: 'Un second groupe de Ferrailleurs arrive par l’est.',
      },
    ],
  },
  sauvetage: {
    id: 'sauvetage',
    faction: 'deteles',
    goal: 'rescue',
    need: 3,
    aim: 'Dégagez les rescapés, couvrez leur course jusqu’au convoi, puis repartez.',
    work: { act: 'Dégager', at: 'près d’un rescapé, au sud-est' },
    each: { works: 3 },
    story: [
      'Un wagon seul, couché sur le flanc, les roues encore chaudes. Dessous, quelqu’un frappe sur le bois, à intervalles réguliers.',
      'Les Ferrailleurs sont déjà dessus. Ils commencent par les roues. Ils finiront par le reste.',
    ],
    choices: [
      {
        id: 'passer',
        name: 'Ne pas s’arrêter',
        text: 'Les coups continuent un moment derrière vous.',
        leads: 'pass',
        rep: -1,
      },
      {
        id: 'aider',
        name: 'S’arrêter',
        text: 'Trois personnes. Chacune ramenée à bord vous donne ce qu’elle a.',
        leads: 'fight',
      },
    ],
    waves: [
      { round: 1, at: 'camp', crew: [D, H, D] },
      { round: 2, at: 'south', crew: [H, D], notice: 'Des Ferrailleurs arrivent par le sud.' },
      { round: 4, at: 'east', crew: [H, B, D], notice: 'Un autre groupe arrive par l’est.' },
      { round: 7, at: 'east', crew: [H, H, B], notice: 'Ils reviennent, plus nombreux.' },
    ],
  },
  veillee: {
    id: 'veillee',
    faction: 'eteints',
    goal: 'hold',
    need: 5,
    aim: 'Tenez jusqu’à ce que la dernière bougie s’éteigne. Ils ne poursuivent personne après.',
    story: [
      'Des bougies, des centaines, de part et d’autre de la Route. Entre elles, des Éteints assis en rond. Ils veillent quelqu’un. Il n’y a personne au milieu.',
      'Grand-Mère s’est arrêtée d’elle-même. Ils ont tourné la tête, tous, et ils ont fait un peu de place.',
    ],
    choices: [
      {
        id: 'veiller',
        name: 'Veiller avec eux',
        text: 'Réussi : on dit ce qu’il faut, à peu près, et ils s’écartent. Raté : on a dit un nom.',
        leads: 'fight',
        check: { tongue: 'religion', dc: 18 },
      },
      {
        id: 'souffler',
        name: 'Attendre la fin, à distance',
        text: 'Une veillée dure ce qu’elle dure.',
        leads: 'pass',
        cost: { lead: 1 },
      },
      {
        id: 'ami',
        name: 'Prendre la place qu’ils ont gardée',
        text: 'On vous a laissé une bougie.',
        leads: 'pass',
        friend: true,
      },
      {
        id: 'passer',
        name: 'Passer au milieu',
        text: 'Les roues prennent les bougies. Ils se lèvent.',
        leads: 'fight',
        rep: -1,
      },
    ],
    waves: [
      { round: 1, at: 'north', crew: [E, E, E] },
      { round: 1, at: 'south', crew: [G, E, E] },
      { round: 3, at: 'south', crew: [E, E, E], notice: 'Le second cercle se lève, au sud.' },
      {
        round: 4,
        at: 'north',
        crew: [N, E],
        notice: 'Un Porteur de noir quitte le milieu du cercle.',
      },
    ],
  },
  pillage: {
    id: 'pillage',
    faction: 'compagnie',
    goal: 'loot',
    need: 4,
    aim: 'Prenez ce que vous pouvez, et repartez quand vous voulez. Les renforts arrivent dès l’alerte.',
    work: { act: 'Prendre la caisse', at: 'à une caisse du campement, au sud' },
    each: { works: 6 },
    asleep: true,
    story: [
      'Un campement de la Compagnie, au bord de la Route. Quatre caisses, peu de monde, un feu.',
      'Personne ne vous a vus. Personne ne vous a rien fait non plus.',
    ],
    choices: [
      {
        id: 'large',
        name: 'Passer au large',
        text: 'On éteint les lanternes, et on roule au pas.',
        leads: 'pass',
      },
      {
        id: 'attaquer',
        name: 'Attaquer',
        text: 'Quatre caisses : 6 ferraille chacune. La Compagnie s’en souviendra.',
        leads: 'fight',
        rep: -2,
      },
    ],
    waves: [
      { round: 1, at: 'camp', crew: [P, X, X, P] },
      {
        round: 4,
        at: 'east',
        crew: [P, X, X],
        notice: 'Une escorte de la Compagnie arrive par l’est.',
      },
      {
        round: 6,
        at: 'south',
        crew: [M, P, X],
        notice: 'La Contremaîtresse arrive, avec du monde.',
      },
      { round: 8, at: 'east', crew: [P, P, X, X], notice: 'Toute la Compagnie est réveillée.' },
    ],
  },
};

/** Avant ce round, les Ferrailleurs démontent le wagon ; ensuite, ils s'en prennent aux rescapés. */
export const REFUGEE_ROUND = 4;
export const isRefugee = (c: { templateId: string }): boolean => c.templateId === REFUGEE_ID;
