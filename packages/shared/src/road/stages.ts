/**
 * Rogue Road, lot 2 : les trois poursuites d'une partie, en attendant la carte de route. Les chars,
 * les obstacles et les sermons de chacune.
 */
import { CRIER_ID, DRIVER_ID, MIDI_ID, TORCH_ID } from '../data/roadFoes.ts';
import { SCENES } from '../data/scenes.ts';
import type { SceneId } from '../data/scenes.ts';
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
  id: string;
  name: string;
  /** 1 à 4, comme on l'annonce sur la carte. */
  danger: 1 | 2 | 3 | 4;
  /** Ce que l'on en sait avant d'y aller. */
  summary: string;
  /** Combat de nuit : pas de chars, le noir remonte le convoi (road/night.ts). */
  dark?: boolean;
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
  /** Rencontre à l'arrêt : pas de chars (data/scenes.ts). */
  scene?: SceneId;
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

/** Les rencontres à l'arrêt, telles qu'on les annonce sur la carte. */
const parked = (
  id: SceneId,
  name: string,
  danger: Pursuit['danger'],
  summary: string,
  goal: string,
  loot: Pursuit['loot'],
  passed: string,
): Pursuit => ({
  id,
  scene: id,
  name,
  danger,
  summary,
  goal,
  loot,
  passed,
  rounds: SCENES[id].goal === 'hold' ? SCENES[id].need : 99,
  arches: [],
  bridges: [],
  arrivals: [],
  sermons: {},
  pulpit: 99,
  start: `${SCENES[id].aim.split('.')[0] ?? ''}.`,
});

export const PURSUITS: readonly Pursuit[] = [
  {
    id: 'ornieres',
    name: 'Les Ornières',
    danger: 1,
    summary: 'Des éclaireurs du Zénith : trois chars légers, puis un lourd et son Crieur.',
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
    id: 'midi',
    name: 'La Route de Midi',
    danger: 3,
    summary: 'Monseigneur Midi en personne, sa Chaire et toute sa cour. Une arche, un pont étroit.',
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
    id: 'miroir',
    name: 'Le Miroir',
    danger: 4,
    summary: 'Monseigneur Midi, en plein jour, et cette fois il vient pour vous.',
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
  {
    id: 'meute',
    name: 'La Meute',
    goal: 'le bout de la plaine',
    danger: 1,
    summary: 'Quatre chars légers, rapides, presque pas de tireurs. Ils abordent tôt.',
    rounds: 6,
    arches: [],
    bridges: [],
    pulpit: 99,
    loot: { works: 6, fuel: 2 },
    start: 'De jeunes Cavaliers, venus faire leurs preuves. Six rounds jusqu’au bout de la plaine.',
    passed: 'La Meute se disperse en hurlant de rire. Ils raconteront que c’est eux qui ont gagné.',
    sermons: { 2: 'Ce sont des enfants. Soyez patients avec eux. Ils ne le seront pas avec vous.' },
    arrivals: [
      {
        id: 'char-1',
        round: 1,
        kind: 'char',
        name: 'Char des cadets',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, CAVALIER, CAVALIER],
      },
      {
        id: 'char-2',
        round: 1,
        kind: 'char',
        name: 'Char aux rubans',
        side: 'south',
        rear: 0,
        crew: [DRIVER_ID, CAVALIER, CAVALIER],
      },
      PROMISED,
      {
        id: 'char-3',
        round: 2,
        kind: 'char',
        name: 'Char au tambour',
        side: 'north',
        rear: 0,
        crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
        notice: 'Un troisième char léger remonte par le nord.',
      },
      {
        id: 'char-4',
        round: 4,
        kind: 'char',
        name: 'Char de la petite sœur',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, CAVALIER, TORCH_ID],
        notice: 'Le dernier char de la Meute arrive par le sud, une Mèche à bord.',
      },
    ],
  },
  {
    id: 'salines',
    name: 'Les Salines',
    goal: 'la digue de sel',
    danger: 2,
    summary: 'Deux chars lourds qui jettent leurs grappins, sur une piste de sel. Un pont étroit.',
    rounds: 8,
    arches: [],
    bridges: [{ round: 5, side: 'north' }],
    pulpit: 99,
    loot: { works: 8, fuel: 2 },
    start: 'Le sel craque sous les roues. Huit rounds jusqu’à la digue.',
    passed: 'La digue de sel casse derrière vous. Les lourds n’osent pas s’y engager.',
    sermons: { 3: 'Le sel garde tout. Il vous gardera aussi, si vous lui laissez le temps.' },
    arrivals: [
      {
        id: 'lourd-1',
        round: 1,
        kind: 'lourd',
        name: 'Char aux chaînes',
        side: 'north',
        rear: 0,
        crew: [DRIVER_ID, LANCER, CAVALIER, CAVALIER, CAVALIER],
      },
      {
        id: 'char-1',
        round: 1,
        kind: 'char',
        name: 'Char blanc de sel',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, LANCER],
      },
      PROMISED,
      {
        id: 'lourd-2',
        round: 3,
        kind: 'lourd',
        name: 'Char à l’ancre',
        side: 'south',
        rear: 0,
        crew: [DRIVER_ID, SPITTER, LANCER, CAVALIER, CAVALIER],
        notice: 'Un second char lourd remonte par le sud, un Cracheur de feu à bord.',
      },
      {
        id: 'char-2',
        round: 6,
        kind: 'char',
        name: 'Char aux pelles',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, LANCER, CAVALIER, CAVALIER],
        notice: 'Un char léger de plus, par le nord.',
      },
    ],
  },
  {
    id: 'pelerins',
    name: 'Les Pèlerins',
    goal: 'la borne de midi',
    danger: 2,
    summary: 'Une procession de Mèches, et deux Crieurs pour les regarder. Une arche.',
    rounds: 7,
    arches: [5],
    bridges: [],
    pulpit: 99,
    loot: { works: 8, fuel: 2 },
    start: 'Ils chantent. Sept rounds jusqu’à la borne de midi.',
    passed: 'Les chants s’éteignent un à un. Celles qui restent n’ont plus personne pour les voir.',
    sermons: { 2: 'Écoutez-les. Il n’y en a pas une qui chante faux.' },
    arrivals: [
      {
        id: 'char-1',
        round: 1,
        kind: 'char',
        name: 'Char des novices',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, CAVALIER, TORCH_ID, TORCH_ID],
      },
      {
        id: 'lourd-1',
        round: 1,
        kind: 'lourd',
        name: 'Char du chœur',
        side: 'north',
        rear: 0,
        crew: [DRIVER_ID, CRIER_ID, CAVALIER, CAVALIER, LANCER],
      },
      PROMISED,
      {
        id: 'char-2',
        round: 3,
        kind: 'char',
        name: 'Char des vœux',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, LANCER, TORCH_ID, TORCH_ID],
        notice: 'Un char remonte par le nord : deux Mèches à bord.',
      },
      {
        id: 'lourd-2',
        round: 4,
        kind: 'lourd',
        name: 'Char du second chœur',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, CRIER_ID, LANCER, CAVALIER, TORCH_ID],
        notice: 'Le second chœur arrive par le sud : un Crieur et une Mèche.',
      },
    ],
  },
  {
    id: 'faucheurs',
    name: 'Les Faucheurs',
    goal: 'les blés morts',
    danger: 3,
    summary: 'Des Lanciers d’expérience et deux Cracheurs de feu. Une arche, un pont étroit.',
    rounds: 8,
    arches: [3],
    bridges: [{ round: 6, side: 'south' }],
    pulpit: 99,
    loot: { works: 10, fuel: 3 },
    start: 'Ceux-là ne crient pas. Huit rounds jusqu’aux blés morts.',
    passed: 'Les Faucheurs lèvent leurs lances, tous ensemble. C’est peut-être un salut.',
    sermons: { 4: 'Mes meilleurs. Je vous les prête. Rendez-les-moi si vous pouvez.' },
    arrivals: [
      {
        id: 'char-1',
        round: 1,
        kind: 'char',
        name: 'Char à la faux',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, LANCER, LANCER, CAVALIER],
      },
      {
        id: 'char-2',
        round: 1,
        kind: 'char',
        name: 'Char aux gerbes',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, LANCER, CAVALIER, CAVALIER],
      },
      PROMISED,
      {
        id: 'lourd-1',
        round: 3,
        kind: 'lourd',
        name: 'Char au four',
        side: 'south',
        rear: 0,
        crew: [DRIVER_ID, SPITTER, LANCER, CAVALIER, CAVALIER],
        notice: 'Un char lourd remonte par le sud, un Cracheur de feu à bord.',
      },
      {
        id: 'lourd-2',
        round: 5,
        kind: 'lourd',
        name: 'Char de la moisson',
        side: 'north',
        rear: 0,
        crew: [DRIVER_ID, SPITTER, LANCER, LANCER, TORCH_ID],
        notice: 'Le dernier char lourd arrive par le nord : un Cracheur et une Mèche.',
      },
    ],
  },
  {
    id: 'cortege',
    name: 'Le Cortège',
    goal: 'le pont des Pleureuses',
    danger: 3,
    summary: 'Une Chaire vide, que l’on promène pour ceux qui l’ont mérité. Deux arches.',
    rounds: 8,
    arches: [4, 7],
    bridges: [],
    pulpit: 4,
    loot: { works: 10, fuel: 3 },
    start: 'On enterre quelqu’un, et vous êtes sur le chemin. Huit rounds jusqu’au pont.',
    passed:
      'Le Cortège s’arrête au pont. Il y a une place vide sur la Chaire. Il y en aura toujours.',
    sermons: { 3: 'C’est la Chaire de Tison. Elle a sauté bien avant vous. Tenez-vous droits.' },
    arrivals: [
      {
        id: 'chaire',
        round: 1,
        kind: 'chaire',
        name: 'La Chaire vide',
        side: 'north',
        rear: 0,
        crew: [DRIVER_ID, CRIER_ID, SPITTER, LANCER, CAVALIER],
      },
      {
        id: 'char-1',
        round: 1,
        kind: 'char',
        name: 'Char des couronnes',
        side: 'south',
        rear: 1,
        crew: [DRIVER_ID, LANCER, CAVALIER, CAVALIER],
      },
      PROMISED,
      {
        id: 'char-2',
        round: 3,
        kind: 'char',
        name: 'Char de la veuve',
        side: 'south',
        rear: 0,
        crew: [DRIVER_ID, LANCER, TORCH_ID, TORCH_ID],
        notice: 'Un char remonte par le sud : deux Mèches à bord.',
      },
      {
        id: 'lourd-1',
        round: 5,
        kind: 'lourd',
        name: 'Char aux offrandes',
        side: 'north',
        rear: 1,
        crew: [DRIVER_ID, LANCER, LANCER, CAVALIER, CAVALIER],
        notice: 'Un char lourd arrive par le nord.',
      },
    ],
  },
  {
    id: 'nuit',
    name: 'La Nuit',
    goal: 'le petit jour',
    danger: 4,
    summary: 'Le noir remonte le convoi, et ceux qu’il a déjà pris marchent dedans.',
    dark: true,
    rounds: 8,
    arches: [],
    bridges: [],
    pulpit: 99,
    loot: { works: 0, fuel: 0 },
    start: 'La nuit est là. Huit rounds avant la lueur. Restez dans la lumière.',
    passed: 'Une ligne grise à l’ouest. Le noir hésite, puis redescend du convoi, wagon par wagon.',
    sermons: {},
    arrivals: [],
  },
  parked(
    'gue',
    'Le Gué',
    1,
    'Les roues s’enlisent, et des Dételés attendent dans les roseaux. Ils volent plus qu’ils ne tuent.',
    'l’autre rive',
    { works: 6, fuel: 2 },
    'Les roues mordent enfin le gravier. Grand-Mère sort de l’eau sans se presser.',
  ),
  parked(
    'pillards',
    'L’Essieu',
    2,
    'Une panne, et des Ferrailleurs qui viennent démonter vos wagons pendant que vous les défendez.',
    'la route dégagée',
    { works: 10, fuel: 2 },
    'L’essieu tient. Ils ont laissé leurs outils, et ce sont de bons outils.',
  ),
  parked(
    'barrage',
    'Le Barrage',
    3,
    'La Compagnie des Puits fait payer le passage. On paie, on discute, ou on tourne le treuil soi-même.',
    'l’autre côté de la barrière',
    { works: 7, fuel: 2 },
    'La barrière est restée levée. Quelqu’un, derrière, écrit déjà le rapport.',
  ),
  parked(
    'sauvetage',
    'Le Wagon couché',
    2,
    'Trois personnes coincées sous leur wagon, et des Ferrailleurs déjà au travail. On peut aussi ne pas s’arrêter.',
    'la route',
    { works: 4, fuel: 1 },
    'Personne ne se retourne. Au bout d’un moment, quelqu’un demande s’il y a de l’eau.',
  ),
  parked(
    'defile',
    'Le Défilé',
    3,
    'Une embuscade de Ferrailleurs : des tireurs sur les corniches, un éboulis devant, du monde derrière.',
    'la sortie du défilé',
    { works: 10, fuel: 3 },
    'La dernière roche roule sur le côté. Grand-Mère passe dessus quand même, par principe.',
  ),
  parked(
    'veillee',
    'La Veillée',
    2,
    'Des Éteints veillent quelqu’un au milieu de la Route. On se tait, on attend, ou on passe sur les bougies.',
    'la fin de la veillée',
    { works: 8, fuel: 3 },
    'La dernière bougie s’éteint. Ils se rassoient, là où ils sont, et ne regardent plus personne.',
  ),
  parked(
    'pillage',
    'Un campement de la Compagnie',
    2,
    'Quatre caisses, peu de gardes, personne ne vous a vus. C’est vous, cette fois, qui attaqueriez.',
    'la route',
    { works: 0, fuel: 0 },
    'On ne parle pas beaucoup, après. On compte les caisses.',
  ),
];

/** Dernière poursuite d'une partie sans carte de route (lot 2). */
export const LAST_STAGE = 2;
export const stageOf = (id: string): number => PURSUITS.findIndex((p) => p.id === id);

/** La poursuite en cours (ou la prochaine, pendant une halte). */
export const pursuitOf = (s: Pick<GameState, 'road'>): Pursuit =>
  PURSUITS[s.road?.stage ?? 1] ?? (PURSUITS[1] as Pursuit);

/** Le pont étroit de ce round : le côté qui disparaît, ou undefined. */
export const bridgeAt = (s: GameState, round: number): RoadSide | undefined =>
  pursuitOf(s).bridges.find((b) => b.round === round)?.side;
