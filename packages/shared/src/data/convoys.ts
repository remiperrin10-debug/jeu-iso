/**
 * Rogue Riders, lot 7 : les convois ennemis. Plusieurs wagons attelés, qui roulent à votre hauteur.
 * Chacun est un module : tant qu'il tient, il aide tout l'équipage. Le prendre (plus un ennemi
 * debout à bord, l'un des vôtres dessus) ou le briser retire son avantage. Si le chef tombe, les
 * autres se rendent.
 */
import type { WagonKind } from '../road/types.ts';

export type ModuleFx = 'attack' | 'ac' | 'regen' | 'damage' | 'swarm' | 'doom';

export const MODULES: Readonly<Record<ModuleFx, { name: string; short: string; effect: string }>> =
  {
    attack: {
      name: 'Viseurs',
      short: 'leur attaque +1',
      effect: 'Tous leurs combattants : +1 à l’attaque',
    },
    ac: { name: 'Pavois', short: 'leur CA +1', effect: 'Tous leurs combattants : +1 à la CA' },
    regen: {
      name: 'Infirmerie',
      short: 'les soigne, 5 PV par round',
      effect: 'Chaque round, 5 PV rendus à chacun des leurs',
    },
    damage: {
      name: 'Armurerie',
      short: 'leurs dégâts +2',
      effect: 'Tous leurs combattants : +2 aux dégâts',
    },
    swarm: {
      name: 'Ceux du fond',
      short: 'relève des Éteints',
      effect: 'Un Éteint de plus s’y lève un round sur deux',
    },
    doom: {
      name: 'Prières noires',
      short: 'plus de points d’héroïsme',
      effect: 'Personne ne peut dépenser de point d’héroïsme',
    },
  };

export interface ConvoyCar {
  name: string;
  fx?: ModuleFx;
  crew: readonly string[];
  /** Pas de planches : on n'y vient que par le wagon voisin. */
  sealed?: boolean;
  /** Un mangonneau à bord : il répond à la salve. */
  gun?: boolean;
}

/** Qui a perdu, et avec quoi : le boss du troisième acte. */
export interface GhostConvoy {
  hero: string;
  /** Portrait du héros, si c'est l'un des nôtres. */
  kit?: string;
  recruits: readonly { id: string; name: string }[];
  wagons: readonly WagonKind[];
  /** Le convoi de la Postillonne, faute de défaite à soi. */
  legend?: boolean;
}

export const CHIEF_CUSTOMS = 'puits-directrice';
export const CHIEF_GHOST = 'eteint-capitaine';

/** La Douane roulante : quatre fourgons, la Caisse en queue. */
export const CUSTOMS: readonly ConvoyCar[] = [
  {
    name: 'Le Fourgon des pavois',
    fx: 'ac',
    crew: ['puits-pavois', 'puits-pavois'],
  },
  {
    name: 'Le Fourgon des viseurs',
    fx: 'attack',
    crew: ['puits-arbaletrier', 'puits-arbaletrier'],
  },
  {
    name: 'Le Fourgon-infirmerie',
    fx: 'regen',
    crew: ['puits-arbaletrier'],
  },
  {
    name: 'La Caisse',
    sealed: true,
    crew: [CHIEF_CUSTOMS, 'puits-pavois'],
  },
];

/** Ce que chacun de vos wagons devient de l'autre côté. */
export const GHOST_FX: Readonly<Record<WagonKind, ModuleFx>> = {
  plateau: 'swarm',
  dortoir: 'ac',
  tour: 'attack',
  forge: 'damage',
  serre: 'regen',
  citerne: 'regen',
  chapelle: 'doom',
  cage: 'swarm',
  belier: 'damage',
  catapulte: 'doom',
};

/** Le convoi que Treize a perdu. Personne n'a de défaite à soi la première fois. */
export const LEGEND: GhostConvoy = {
  hero: 'Le Cocher d’avant',
  recruits: [],
  wagons: ['plateau', 'dortoir', 'tour', 'chapelle'],
  legend: true,
};
