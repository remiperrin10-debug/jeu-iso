/**
 * Rogue Road : état d'une poursuite (lot 1 : « La Route de Midi »).
 *
 * Le convoi reste fixe à l'écran, la route défile dessous. Les chars ennemis glissent le long de
 * bandes parallèles : proche (on saute à bord) ou lointaine, au nord ou au sud.
 */
export type RoadSide = 'north' | 'south';
export type RoadLane = 'near' | 'far';

export type WagonKind = 'plateau' | 'dortoir' | 'tour';
export type ChariotKind = 'char' | 'lourd' | 'chaire';

/** Manœuvre annoncée un round d'avance, jouée au début du round suivant. */
export type Manoeuvre =
  /** Glisse le long du convoi jusqu'à cette position. */
  | { kind: 'slide'; slot: number }
  /** Se colle au convoi : on peut sauter d'un bord à l'autre. */
  | { kind: 'close' }
  /** S'écarte. */
  | { kind: 'drift' }
  /** Change de côté : la bande disparaît. */
  | { kind: 'merge' }
  /** Heurte le wagon d'en face. */
  | { kind: 'ram' }
  /** Jette ses planches et ses grappins. */
  | { kind: 'hook' }
  /** Accroché : tire sur le wagon, qui s'arrache. */
  | { kind: 'haul' }
  /** Reste où il est. */
  | { kind: 'hold' };

export interface RoadVehicle {
  id: string;
  kind: WagonKind | ChariotKind;
  name: string;
  /** Coin nord-ouest, en cases. */
  x: number;
  y: number;
  hp: number;
  hpMax: number;
  /** Chars : leur place à côté du convoi. */
  side?: RoadSide;
  lane?: RoadLane;
  slot?: number;
  /** Qui tient les rênes de ce char. */
  driverId?: string;
  /** Planches et grappins en place. */
  hooked?: boolean;
  plan?: Manoeuvre;
  /** Au début de ce round, il quitte la route avec ceux qui sont restés dessus. */
  leaving?: number;
}

export type RoadOrder = 'steady' | 'weave' | 'brake' | 'gallop' | 'swerve';
/** Allure du convoi : elle gêne les attaques de tout le monde. */
export type RoadPace = 'steady' | 'rough' | 'bolt';

/** Une Mèche allumée vise cette case : elle y sautera à son prochain tour. */
export interface Fuse {
  creatureId: string;
  at: { x: number; y: number };
}

export interface RoadReport {
  result: 'passed' | 'paid' | 'lost';
  text: string;
  /** Ce que Monseigneur en pense. */
  midi: string;
}

export interface RoadTally {
  /** Mèches parties sous les yeux des leurs ; Mèches qui n'ont pas osé, faute de témoin. */
  seen: string[];
  unseen: string[];
  /** Tombés sur la route : ennemis, et les nôtres. */
  thrown: number;
  lost: string[];
  wagons: string[];
  chariots: number;
}

export type RoadAnswer = 'accept' | 'refuse' | 'bargain' | 'faithful';
export type RoadTongue = 'diplomacy' | 'deception' | 'intimidation';

export interface RoadParley {
  /** Déjà tenté (une fois chacun). */
  bargained?: boolean;
  spoke?: boolean;
  /** Prix demandé : le dernier wagon, ou deux mesures de braise après un marchandage réussi. */
  price: 'wagon' | 'braise';
  /** Ce que la dernière tentative a donné. */
  note?: { ok: boolean; text: string; roll: string };
}

export interface RoadState {
  /** crew : on compose l'équipage ; offer : Monseigneur parle ; chase : poursuite ; over : fini. */
  step: 'setup' | 'crew' | 'offer' | 'chase' | 'over';
  vehicles: RoadVehicle[];
  /** Mesures de braise. */
  fuel: number;
  pace: RoadPace;
  /** Dernier ordre donné, et le round où il l'a été. */
  order?: { round: number; by: string; kind: RoadOrder; failed?: boolean };
  /** Le convoi zigzague : sauter d'un bord à l'autre demande un jet, jusqu'à la fin de ce round. */
  weaving?: number;
  /** Pilote recruté (absent : le Cocher). */
  pilot?: string;
  /** Le pilote est tombé (annoncé une fois). */
  pilotDown?: boolean;
  parley: RoadParley;
  /** Renforts déjà sur la route. */
  arrived: string[];
  /** Un char de plus, promis à qui marchande mal. */
  extra?: boolean;
  /** Fanatiques qui doutent : autant de Mèches qui n'oseront pas. */
  doubt: number;
  /** Monseigneur se souvient : ses Cavaliers partent galvanisés. */
  grudge?: boolean;
  fuses: Fuse[];
  /** Jusqu'à la fin de ce round, les Cavaliers portés par une Mèche ont +1 à l'attaque. */
  zeal?: number;
  /** Monseigneur s'est retiré. */
  midiGone?: boolean;
  /** Le col est atteint. */
  passed?: boolean;
  tally: RoadTally;
  report?: RoadReport;
}
