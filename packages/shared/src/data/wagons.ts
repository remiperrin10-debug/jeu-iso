/**
 * Rogue Riders : les wagons (lot 2, 27/12/2026). Inventions du jeu, d'après la bible de l'univers :
 * chacun a un rôle, un point faible, et deux améliorations dont l'une exclut l'autre.
 */
import type { WagonKind } from '../road/types.ts';

export interface WagonUpgrade {
  name: string;
  text: string;
}

export interface WagonDef {
  kind: WagonKind;
  name: string;
  /** « à hauteur du Plateau ». */
  of: string;
  hp: number;
  /** 1 commun (on peut partir avec), 2 peu commun, 3 rare. */
  rarity: 1 | 2 | 3;
  /** Prix en pièces de construction, à l'atelier. */
  cost: number;
  text: string;
  weak: string;
  /** Parois pleines : on ne l'aborde pas par le flanc. */
  walled?: boolean;
  /** Le feu y fait double dégât. */
  burns?: boolean;
  a: WagonUpgrade;
  b: WagonUpgrade;
}

/** Prix d'une amélioration, en pièces. */
export const UPGRADE_COST = 3;
export const MAX_WAGONS = 6;
export const WAGON_RARITY: Readonly<Record<1 | 2 | 3, string>> = {
  1: 'commun',
  2: 'peu commun',
  3: 'rare',
};

export const WAGONS: Readonly<Record<WagonKind, WagonDef>> = {
  plateau: {
    kind: 'plateau',
    rarity: 1,
    name: 'Le Plateau',
    of: 'du Plateau',
    hp: 70,
    cost: 3,
    text: 'Une grande surface libre pour vos ouvrages et vos combattants.',
    weak: 'Aucun abri.',
    a: {
      name: 'Rambardes',
      text: 'Une secousse n’y jette personne sur la route, et les vôtres y ont +2 aux Réflexes contre les secousses.',
    },
    b: { name: 'Plancher de fer', text: '+40 PV, et 5 de Solidité en plus.' },
  },
  dortoir: {
    kind: 'dortoir',
    rarity: 1,
    name: 'Le Dortoir',
    of: 'du Dortoir',
    hp: 90,
    cost: 4,
    text: 'Un homme d’armes et un passager de plus. Ses parois ne s’abordent pas.',
    weak: 'Prend feu : le feu y fait double dégât.',
    walled: true,
    burns: true,
    a: { name: 'Couchettes', text: 'Encore un homme d’armes de plus.' },
    b: { name: 'Infirmerie', text: 'À la halte, chaque élixir rend 5 PV de plus.' },
  },
  tour: {
    kind: 'tour',
    rarity: 1,
    name: 'La Tour',
    of: 'de la Tour',
    hp: 70,
    cost: 4,
    text: 'Une plate-forme pour vos tireurs, et une baliste. Un parapet y abrite vos gardes : +2 à la CA.',
    weak: 'L’arche basse et les embardées.',
    a: { name: 'Seconde baliste', text: 'Une baliste de plus sur la plate-forme.' },
    b: {
      name: 'Parapet',
      text: 'L’arche basse et les secousses n’y touchent plus personne.',
    },
  },
  forge: {
    kind: 'forge',
    rarity: 2,
    name: 'La Forge',
    of: 'de la Forge',
    hp: 80,
    cost: 5,
    text: 'En combat, 2 actions à la Forge rendent 15 PV à un wagon, une fois par round. À la halte, 1 ferraille répare 20 PV au lieu de 10.',
    weak: 'Occupe quelqu’un.',
    a: { name: 'Enclume double', text: 'Réparer ne prend plus qu’une action.' },
    b: { name: 'Plaques rivetées', text: 'Tous les wagons ont 3 de Solidité en plus.' },
  },
  serre: {
    kind: 'serre',
    rarity: 1,
    name: 'La Serre',
    of: 'de la Serre',
    hp: 50,
    cost: 4,
    text: 'Des simples en pots : après chaque combat, 2 décoctions de plus dans la réserve (10 PV chacune).',
    weak: 'Fragile, et le feu y fait double dégât.',
    burns: true,
    a: { name: 'Carré de simples', text: '4 décoctions au lieu de 2.' },
    b: {
      name: 'Fourrage',
      text: 'Après chaque combat, Grand-Mère regagne 15 PV et repart tendre.',
    },
  },
  citerne: {
    kind: 'citerne',
    rarity: 1,
    name: 'La Citerne',
    of: 'de la Citerne',
    hp: 80,
    cost: 4,
    text: 'L’eau se vend : 12 po après chaque poursuite. En combat, 2 actions à la Citerne éteignent une Mèche allumée à 60 ft.',
    weak: 'Tout le monde la veut : les chars la visent d’abord.',
    a: { name: 'Lance à eau', text: 'Éteindre une Mèche ne prend plus qu’une action.' },
    b: { name: 'Contrats', text: '24 po au lieu de 12.' },
  },
  chapelle: {
    kind: 'chapelle',
    rarity: 2,
    name: 'La Chapelle noire',
    of: 'de la Chapelle noire',
    hp: 60,
    cost: 4,
    text: 'À l’arrêt, vous pouvez prononcer un vœu pour la poursuite suivante.',
    weak: 'Un vœu se paie.',
    a: { name: 'Second autel', text: 'Deux vœux par poursuite.' },
    b: {
      name: 'Ossuaire',
      text: 'Après une poursuite, 2 ferraille par tranche de 5 ennemis tombés pendant la poursuite.',
    },
  },
  cage: {
    kind: 'cage',
    rarity: 3,
    name: 'La Cage',
    of: 'de la Cage',
    hp: 70,
    cost: 5,
    text: 'Une bête des sables, à lâcher une fois par poursuite (1 action).',
    weak: 'Elle attaque le plus proche, ami ou ennemi.',
    a: { name: 'Muselière', text: 'Elle ne s’en prend qu’aux ennemis.' },
    b: { name: 'Vieille mère', text: 'Une bête bien plus grosse, qui frappe bien plus fort.' },
  },
  belier: {
    kind: 'belier',
    rarity: 2,
    name: 'Le Bélier',
    of: 'du Bélier',
    hp: 100,
    cost: 5,
    text: 'Des flancs ferrés et des tonnes de pierre : l’embardée lui vient mieux et fait 2 dés de dégâts de plus.',
    weak: 'Lourd : le galop vient moins bien à Grand-Mère.',
    a: { name: 'Éperons', text: 'Encore 2 dés de plus à chaque embardée.' },
    b: { name: 'Lest mobile', text: 'Une embardée ne prend plus qu’une action au pilote.' },
  },
  catapulte: {
    kind: 'catapulte',
    rarity: 3,
    name: 'La Catapulte',
    of: 'de la Catapulte',
    hp: 70,
    cost: 6,
    text: 'Une fois par combat, 2 actions : une munition explose à 10 ft autour du point choisi, jusqu’à 150 ft. 6d6 de feu (8d6 au niveau 5), Réflexes de base, la caisse des chars comprise.',
    weak: 'Un seul tir par combat, et chaque munition se paie. L’explosion brûle aussi les vôtres.',
    a: { name: 'Grosse cuillère', text: 'L’explosion porte à 15 ft au lieu de 10.' },
    b: { name: 'Artificier', text: 'Les munitions coûtent moitié prix.' },
  },
};

export type VowId = 'braise' | 'chair' | 'effroi';
/** Vœux de la Chapelle noire : pour la poursuite qui suit. */
export const VOWS: Readonly<Record<VowId, { name: string; gain: string; price: string }>> = {
  braise: {
    name: 'Vœu de hâte',
    gain: '+1 cran d’avance tout de suite',
    price: 'un char de plus vous attend',
  },
  chair: {
    name: 'Vœu de chair',
    gain: '12 PV temporaires pour chacun des vôtres au départ',
    price: 'Grand-Mère perd 10 PV',
  },
  effroi: {
    name: 'Vœu d’effroi',
    gain: 'chaque Cavalier arrive effrayé 2',
    price: 'aucun point d’héroïsme pendant la poursuite',
  },
};
