/**
 * Rogue Road, lot 2 : les trois poursuites d'une partie, en attendant la carte de route. Les chars,
 * les obstacles et les sermons de chacune.
 */
import { CRIER_ID, DRIVER_ID, MIDI_ID, TORCH_ID } from '../data/roadFoes.ts';
import type { GameState } from '../state/types.ts';
import type { ChariotKind, RoadSide } from './types.ts';

export interface Arrival {
  id: string;
  round: number;
  kind: ChariotKind;
  name: string;
  side: RoadSide;
  /** Place, comptée depuis la queue : 0 derrière le convoi, 1 à hauteur du dernier wagon. */
  rear: number;
  crew: readonly string[];
  /** Seulement si un marchandage a mal tourné, ou qu'un vœu l'a promis. */
  extra?: boolean;
  /** Ce que l'on annonce au round précédent. */
  notice?: string;
}

export interface Pursuit {
  name: string;
  /** Où l'on arrive si l'on tient. */
  goal: string;
  rounds: number;
  arches: readonly number[];
  bridges: readonly { round: number; side: RoadSide }[];
  arrivals: readonly Arrival[];
  sermons: Readonly<Record<number, string>>;
  /** La Chaire garde ses distances jusqu'à ce round. */
  pulpit: number;
  /** Pièces et braise trouvées en chemin, si l'on passe. */
  loot: { works: number; fuel: number };
  /** Phrase du départ, et celle de l'arrivée. */
  start: string;
  passed: string;
}

const CAVALIER = 'zenith-cavalier';
const LANCER = 'zenith-lancier';
const SPITTER = 'zenith-cracheur';

/** Le char de plus : promis par Monseigneur, ou par un vœu. */
const PROMISED: Arrival = {
  id: 'char-promis',
  round: 2,
  kind: 'char',
  name: 'Char de la parole donnée',
  side: 'north',
  rear: 0,
  crew: [DRIVER_ID, CAVALIER, LANCER, TORCH_ID],
  extra: true,
};

export const PURSUITS: readonly Pursuit[] = [
  {
    name: 'Les Ornières',
    goal: 'le relais des Ornières',
    rounds: 7,
    arches: [4],
    bridges: [],
    pulpit: 99,
    loot: { works: 8, fuel: 2 },
    start: 'Des éclaireurs vous ont trouvés. Sept rounds jusqu’au relais des Ornières.',
    passed: 'Les éclaireurs renoncent en vue du relais. Au loin, un miroir accroche le soleil.',
    sermons: { 3: 'Je ne vous connais pas encore. Cela viendra.' },
    arrivals: [
      {
        id: 'char-1',
        round: 1,
        kind: 'char',
        name: 'Char aux grelots',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
      },
      {
        id: 'char-2',
        round: 1,
        kind: 'char',
        name: 'Char au cadran',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, CAVALIER],
      },
      PROMISED,
      {
        id: 'char-3',
        round: 3,
        kind: 'char',
        name: 'Char aux plumes',
        side: 'south',
        rear: 0,
        crew: [DRIVER_ID, CAVALIER, LANCER, TORCH_ID],
        notice: 'Un char léger remonte par le sud, une Mèche à bord.',
      },
      {
        id: 'lourd-1',
        round: 5,
        kind: 'lourd',
        name: 'Char lourd',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, CRIER_ID, LANCER, CAVALIER, TORCH_ID],
        notice: 'Un char lourd approche par le nord : un Crieur à bord.',
      },
    ],
  },
  {
    name: 'La Route de Midi',
    goal: 'le col de la Mâchoire',
    rounds: 10,
    arches: [4],
    bridges: [{ round: 7, side: 'south' }],
    pulpit: 7,
    loot: { works: 9, fuel: 2 },
    start: 'Dix rounds jusqu’au col de la Mâchoire. Tenez.',
    passed:
      'Le col de la Mâchoire se referme derrière vous. La poussière retombe. Vous êtes passés.',
    sermons: {
      2: 'Vous voyez comme ils courent ? Ils courent vers l’ombre. Aidons-les.',
      5: 'Bonjour. Je tenais à être là. C’est important, d’être là.',
      6: 'Le soleil ne court pas, lui. Il attend. Il a toujours raison d’attendre.',
      9: 'Presque ! Ne lâchez pas maintenant, mon enfant, vous le regretteriez.',
    },
    arrivals: [
      {
        id: 'char-1',
        round: 1,
        kind: 'char',
        name: 'Char au soleil rouge',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
      },
      {
        id: 'char-2',
        round: 1,
        kind: 'char',
        name: 'Char aux miroirs',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
      },
      PROMISED,
      {
        id: 'char-3',
        round: 2,
        kind: 'char',
        name: 'Char à cornes',
        side: 'south',
        rear: 0,
        crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
        notice: 'Un autre char léger remonte par le sud.',
      },
      {
        id: 'lourd-1',
        round: 3,
        kind: 'lourd',
        name: 'Char lourd',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, CRIER_ID, LANCER, TORCH_ID, TORCH_ID, CAVALIER],
        notice: 'Un char lourd approche : un Crieur et deux Mèches à bord.',
      },
      {
        id: 'chaire',
        round: 5,
        kind: 'chaire',
        name: 'La Chaire',
        side: 'north',
        rear: 0,
        crew: [DRIVER_ID, MIDI_ID, SPITTER, TORCH_ID, CAVALIER, LANCER],
        notice: 'La Chaire approche : Monseigneur Midi vient prêcher de plus près.',
      },
      {
        id: 'char-4',
        round: 7,
        kind: 'char',
        name: 'Char aux crânes',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, LANCER, LANCER, TORCH_ID],
        notice: 'Un char léger de plus, par le nord.',
      },
      {
        id: 'lourd-2',
        round: 8,
        kind: 'lourd',
        name: 'Char lance-braise',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, SPITTER, LANCER, CAVALIER, CAVALIER, LANCER],
        notice: 'Dernier assaut : un char lance-braise remonte par le sud.',
      },
    ],
  },
  {
    name: 'Le Miroir',
    goal: 'l’ombre des Côtes',
    rounds: 10,
    arches: [3, 9],
    bridges: [
      { round: 5, side: 'north' },
      { round: 8, side: 'south' },
    ],
    pulpit: 5,
    loot: { works: 0, fuel: 0 },
    start: 'Plein jour, plus une ombre. Dix rounds jusqu’aux Côtes.',
    passed: 'L’ombre des Côtes tombe sur le convoi. Les chars s’arrêtent net à sa lisière.',
    sermons: {
      2: 'Cette fois, je suis venu pour vous. Pas pour vos wagons.',
      5: 'Regardez le Miroir. Dites-moi ce que vous y voyez. Moi, je n’y vois plus rien.',
      7: 'Je me souviens de tous ceux que vous avez jetés sur la route. Je dis leurs noms.',
      10: 'Allez à l’ombre, mon enfant. Elle ne vous gardera pas longtemps.',
    },
    arrivals: [
      {
        id: 'char-1',
        round: 1,
        kind: 'char',
        name: 'Char au soleil blanc',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, LANCER, LANCER],
      },
      {
        id: 'char-2',
        round: 1,
        kind: 'char',
        name: 'Char aux paupières',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
      },
      PROMISED,
      {
        id: 'lourd-1',
        round: 2,
        kind: 'lourd',
        name: 'Char aux cloches',
        side: 'south',
        rear: 0,
        crew: [DRIVER_ID, CRIER_ID, LANCER, TORCH_ID, TORCH_ID, CAVALIER],
        notice: 'Un char lourd remonte par le sud : un Crieur et deux Mèches à bord.',
      },
      {
        id: 'chaire',
        round: 3,
        kind: 'chaire',
        name: 'La Chaire',
        side: 'north',
        rear: 0,
        crew: [DRIVER_ID, MIDI_ID, SPITTER, TORCH_ID, CAVALIER, LANCER],
        notice: 'La Chaire est déjà là. Monseigneur Midi ne prêche plus de loin.',
      },
      {
        id: 'char-3',
        round: 5,
        kind: 'char',
        name: 'Char aux ossements',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, LANCER, LANCER, TORCH_ID],
        notice: 'Un char léger remonte par le sud.',
      },
      {
        id: 'lourd-2',
        round: 6,
        kind: 'lourd',
        name: 'Char lance-braise',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, SPITTER, LANCER, CAVALIER, CAVALIER, LANCER],
        notice: 'Un char lance-braise remonte par le nord.',
      },
      {
        id: 'char-4',
        round: 8,
        kind: 'char',
        name: 'Char des derniers',
        side: 'north',
        rear: 0,
        crew: [DRIVER_ID, LANCER, TORCH_ID, TORCH_ID],
        notice: 'Le char des derniers : deux Mèches, et rien à perdre.',
      },
    ],
  },
];

export const LAST_STAGE = PURSUITS.length - 1;

/** La poursuite en cours (ou la prochaine, pendant une halte). */
export const pursuitOf = (s: Pick<GameState, 'road'>): Pursuit =>
  PURSUITS[s.road?.stage ?? 1] ?? (PURSUITS[1] as Pursuit);

/** Le pont étroit de ce round : le côté qui disparaît, ou undefined. */
export const bridgeAt = (s: GameState, round: number): RoadSide | undefined =>
  pursuitOf(s).bridges.find((b) => b.round === round)?.side;
