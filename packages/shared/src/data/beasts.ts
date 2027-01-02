/**
 * Rogue Riders, lot 8 : trois créatures captives, une par acte, juste avant le boss. Libérée, chacune
 * peut être appelée ; une seule fois par combat, toutes confondues.
 */
import type { RoadEvent } from './roadEvents.ts';

export type BeastId = 'ver' | 'raie' | 'echassiere';

export interface BeastDef {
  id: BeastId;
  act: 1 | 2 | 3;
  name: string;
  /** Ce qu'elle fait quand on l'appelle. */
  effect: string;
  /** Ce que l'on crie, et ce que l'on entend. */
  call: string;
  target: 'char' | 'all' | 'foe';
}

export const BEASTS: Readonly<Record<BeastId, BeastDef>> = {
  ver: {
    id: 'ver',
    act: 1,
    name: 'Monsieur Lent',
    effect:
      'Il surgit sous un char : 8d8, et chacun à bord fait Réflexes DD 20, ou tombe à terre (sur la route, en cas d’échec critique).',
    call: 'Le sel se bombe, puis s’ouvre. Monsieur Lent est arrivé.',
    target: 'char',
  },
  raie: {
    id: 'raie',
    act: 2,
    name: 'Dimanche',
    effect:
      'Son ombre passe sur la route : tous les ennemis sont effrayés 2, et toutes les Mèches allumées s’éteignent.',
    call: 'Une ombre, grande comme un village, passe sur la route. Il fait frais. Plus personne ne crie.',
    target: 'all',
  },
  echassiere: {
    id: 'echassiere',
    act: 3,
    name: 'Berthe',
    effect:
      'Elle emporte un ennemi en vue, pour de bon. Un chef est trop lourd : 8d8, et il tombe à terre.',
    call: 'Une patte se pose, puis l’autre, très loin. Berthe se penche, et choisit.',
    target: 'foe',
  },
};
export const BEAST_LIST: readonly BeastDef[] = Object.values(BEASTS);
export const captiveOf = (act: 1 | 2 | 3): BeastDef =>
  BEAST_LIST.find((b) => b.act === act) ?? BEASTS.ver;
export const beastFlag = (id: BeastId): string => `libre-${id}`;

/** Là où on les trouve. */
export const CAPTIVE_EVENTS: readonly RoadEvent[] = [
  {
    id: 'captif-1',
    fixed: true,
    name: 'La pompe à saumure',
    text: 'Au milieu du sel, une pompe, et sous la pompe, quelque chose de très long qui la fait tourner. La Compagnie l’a mis à la chaîne il y a dix ans. Les ouvriers l’appellent Monsieur Lent, et s’excusent en passant.',
    options: [
      {
        id: 'chaine',
        name: 'Rompre la chaîne',
        check: { skill: 'athletics', dc: 18 },
        ok: {
          text: 'Le dernier maillon saute. Il ne se passe rien pendant une minute entière. Puis tout le sel de la vallée hoche la tête.',
          flag: 'libre-ver',
          rep: ['compagnie', -1],
        },
        ko: {
          text: 'La chaîne tient. Il vous regarde faire, avec ce qui lui sert d’yeux, et pousse un peu de son côté. Trop tard, on vient.',
          harm: { count: 2, sides: 6 },
          rep: ['compagnie', -1],
        },
      },
      {
        id: 'racheter',
        name: 'Le racheter au contremaître',
        cost: { gold: 20 },
        ok: {
          text: 'Il y a un formulaire. « Nature du bien : lent. » Le contremaître signe en souriant : il attendait qu’on lui demande.',
          flag: 'libre-ver',
        },
      },
      {
        id: 'nuit',
        name: 'Attendre la relève, et limer',
        ok: {
          text: 'Deux heures de lime, à voix basse. Il ronfle pour couvrir le bruit. On ne lui avait rien demandé.',
          flag: 'libre-ver',
          lead: -2,
        },
      },
      {
        id: 'passer',
        name: 'Passer en saluant',
        ok: { text: 'La pompe s’arrête un tour, puis reprend.' },
      },
    ],
  },
  {
    id: 'captif-2',
    fixed: true,
    name: 'Sous le verre',
    text: 'Le sable a fondu si vite qu’elle n’a pas eu le temps de partir. Elle est dessous, à plat, grande comme un village, et elle bat encore des ailes, une fois par semaine. Les pèlerins l’appellent Dimanche.',
    options: [
      {
        id: 'chanter',
        name: 'Trouver la note qui le fend',
        check: { skill: 'occultism', dc: 20 },
        ok: {
          text: 'Un la, un peu bas. Le verre chante, puis cède, sur une lieue. Elle sort sans se presser, et l’ombre de ses ailes vous suit un moment.',
          flag: 'libre-raie',
        },
        ko: {
          text: 'Ce n’était pas la bonne note. C’était celle des vitres du convoi.',
          wagon: -10,
        },
      },
      {
        id: 'braise',
        name: 'Faire fondre le verre',
        cost: { lead: 2 },
        ok: {
          text: 'Un feu en cercle, nourri des heures. Le verre redevient du sable, et le sable la laisse passer. Il fait frais, tout à coup.',
          flag: 'libre-raie',
        },
      },
      {
        id: 'rouler',
        name: 'Passer dessus, tous les wagons à la file',
        ok: {
          text: 'Ça casse au quatrième passage. Les essieux aussi, un peu. Elle emporte la moitié de la route en partant.',
          flag: 'libre-raie',
          wagon: -20,
        },
      },
      {
        id: 'passer',
        name: 'Contourner',
        ok: { text: 'Elle bat des ailes, sous vos roues. On ne sait pas si c’est pour vous.' },
      },
    ],
  },
  {
    id: 'captif-3',
    fixed: true,
    name: 'La patte prise',
    text: 'Entre deux Côtes, une échassière haute comme un beffroi, la patte coincée depuis trente ans. Elle a appris à dormir debout. Quelqu’un a peint « BERTHE » sur son tibia, avec une flèche, pour les visiteurs.',
    options: [
      {
        id: 'levier',
        name: 'Faire levier sur l’os',
        check: { skill: 'crafting', dc: 20 },
        ok: {
          text: 'L’os s’écarte, d’un coup. Tout le monde dit « aïe » pour elle. Elle pose la patte à côté, et la regarde, incrédule.',
          flag: 'libre-echassiere',
        },
        ko: {
          text: 'L’os se referme. Elle ne vous en veut pas. Le wagon qui servait de cale, si.',
          wagon: -15,
        },
      },
      {
        id: 'atteler',
        name: 'Atteler Grand-Mère à la Côte',
        ok: {
          text: 'Elle tire jusqu’à ce que l’os cède. Deux vieilles dames se regardent. Il se dit quelque chose, mais pas à vous.',
          flag: 'libre-echassiere',
          beast: -20,
        },
      },
      {
        id: 'veiller',
        name: 'La nourrir, et attendre qu’elle maigrisse de peur',
        ok: {
          text: 'Elle mange pour quatre, se détend, et la patte glisse toute seule. Il suffisait que quelqu’un reste.',
          flag: 'libre-echassiere',
          lead: -2,
        },
      },
      {
        id: 'passer',
        name: 'Passer entre ses pattes',
        ok: { text: 'Elle lève celle qui est libre, par politesse.' },
      },
    ],
  },
];
