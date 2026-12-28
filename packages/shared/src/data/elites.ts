/**
 * Rogue Riders, lot 8 : les élites. Une couronne sur la carte, un capitaine qui a un nom, une règle de
 * plus, et une prise au bout. On peut toujours passer par une autre voie.
 */
import type { RoadEvent } from './roadEvents.ts';

export type EliteId = 'plein-sud' | 'horloger' | 'cadence' | 'brandon';

export interface EliteDef {
  id: EliteId;
  /** Le capitaine. */
  name: string;
  rule: string;
  cry: string;
  /** Encore debout à la fin : il s'en va, et la prise avec lui. */
  bye: string;
}

/** Ce que tout capitaine d'élite a en plus. */
export const CAPTAIN = { hp: 20, attack: 1, damage: 2 };

export const ELITES: Readonly<Record<EliteId, EliteDef>> = {
  'plein-sud': {
    id: 'plein-sud',
    name: 'Rosalie Plein-Sud',
    rule: 'Rosalie a 20 PV de plus que les autres capitaines, +1 à la CA, et ses coups font 2 dégâts de plus.',
    cry: 'Je vous ai gardé une place. Au bord.',
    bye: 'Je reprends ma nappe. Vous ne savez pas recevoir.',
  },
  horloger: {
    id: 'horloger',
    name: 'L’Horloger',
    rule: 'Un char à mangonneau l’accompagne, et répond à votre salve.',
    cry: 'Vous êtes en retard. De quatre secondes. Feu.',
    bye: 'Nous reprendrons à l’heure. Remettez la vôtre.',
  },
  cadence: {
    id: 'cadence',
    name: 'Frère Cadence',
    rule: 'Tous partent avec 8 PV temporaires, et +1 à l’attaque pendant deux rounds.',
    cry: 'En mesure, mes sœurs ! Et… un !',
    bye: 'On reprendra au refrain. Il en reste, du refrain.',
  },
  brandon: {
    id: 'brandon',
    name: 'La mère Brandon',
    rule: 'Toute la famille est venue : un char de plus, dès le deuxième round.',
    cry: 'Tenez-vous droits, les enfants, on vous regarde !',
    bye: 'On rentre, les enfants. Dites au revoir aux messieurs-dames.',
  },
};
export const CAPTAIN_IDS = Object.keys(ELITES) as EliteId[];

/** Ce que l'on prend à une élite. */
export const PRIZE_EVENTS: readonly RoadEvent[] = [
  {
    id: 'prise-plein-sud',
    fixed: true,
    name: 'La prise : Rosalie Plein-Sud',
    text: 'Son char est resté en travers, moteur tiède, une nappe pliée sur le siège. On prend une chose.',
    options: [
      {
        id: 'coffre',
        name: 'Le coffre',
        ok: { text: 'Des pièces, et deux verres propres.', gold: 35 },
      },
      {
        id: 'boisson',
        name: 'La bouteille',
        ok: {
          text: 'Elle avait du goût. Tout le monde en a, ce soir, et la nuit paraît moins près.',
          heal: 20,
          heroPoint: true,
        },
      },
      {
        id: 'piste',
        name: 'Ses cartes',
        ok: {
          text: 'Elle connaissait tous les raccourcis. Elle ne l’avait dit à personne.',
          find: 'cartes',
        },
      },
      {
        id: 'nappe',
        name: 'La nappe',
        ok: {
          text: 'Damassée, et glissante comme une excuse. On l’étale là où ils montent.',
          find: 'nappe',
        },
      },
    ],
  },
  {
    id: 'prise-horloger',
    fixed: true,
    name: 'La prise : l’Horloger',
    text: 'Vingt-deux montres, toutes à midi. Et de quoi réparer à peu près n’importe quoi.',
    options: [
      {
        id: 'pieces',
        name: 'Garder le mangonneau',
        ok: {
          text: 'Il tient sur un chariot à bras. Il a une clé, et la clé a une étiquette : « Doucement. »',
          find: 'mangonneau',
        },
      },
      {
        id: 'braise',
        name: 'Vider les pots',
        ok: { text: 'Quatre pots pleins, bien fermés. Un homme soigneux.', fuel: 5 },
      },
      {
        id: 'garder',
        name: 'Garder les montres',
        ok: {
          text: 'Une chacun, et les autres dans la poche. On part tous ensemble, à la seconde. C’est nouveau.',
          find: 'montres',
        },
      },
      {
        id: 'montres',
        name: 'Rendre les montres',
        ok: {
          text: 'Elles avaient toutes un nom gravé. On les laisse sur une borne, et les gens passent la nuit à les remettre à l’heure.',
          rep: ['deteles', 2],
          heroPoint: true,
        },
      },
    ],
  },
  {
    id: 'prise-cadence',
    fixed: true,
    name: 'La prise : Frère Cadence',
    text: 'Le tambour roule encore un peu, tout seul, puis s’arrête sur un contretemps.',
    options: [
      {
        id: 'tambour',
        name: 'Garder le tambour',
        ok: {
          text: 'Grand-Mère marche mieux avec. Elle a toujours aimé qu’on lui donne le pas.',
          find: 'tambour',
        },
      },
      {
        id: 'baguettes',
        name: 'Garder les baguettes',
        ok: {
          text: 'Du buis, usé d’un seul côté. Avec elles, on peut refaire deux fois le même tour : personne ne sait que c’est le même.',
          find: 'baguettes',
        },
      },
      {
        id: 'quete',
        name: 'Le tronc de la quête',
        ok: { text: 'Il est lourd. On avait la foi, sur ce char.', gold: 25, fuel: 2 },
      },
      {
        id: 'soeurs',
        name: 'Parler à celles qui restent',
        ok: {
          text: 'Elles demandent si l’on peut marcher sans compter. L’une d’elles essaie, et prend un bouclier.',
          guard: true,
          rep: ['cavaliers', 1],
        },
      },
    ],
  },
  {
    id: 'prise-brandon',
    fixed: true,
    name: 'La prise : la famille Brandon',
    text: 'Trois générations assises au bord de la route, qui se disputent pour savoir de qui c’est la faute.',
    options: [
      {
        id: 'wagon',
        name: 'Prendre la roulotte',
        ok: {
          text: 'Elle est à vous. Il y a un chat. Il était déjà là avant eux.',
          oldWagon: true,
          works: 2,
        },
      },
      {
        id: 'argenterie',
        name: 'L’argenterie de la grand-mère',
        ok: { text: 'La grand-mère vous la tend elle-même. « Bon débarras. »', gold: 35 },
      },
      {
        id: 'chat',
        name: 'Emmener le chat',
        ok: {
          text: 'Il vous a déjà choisis. Il dort sur le dernier wagon, et rien ne tombe jamais de là où il dort.',
          find: 'chat',
        },
      },
      {
        id: 'marmite',
        name: 'La marmite',
        ok: {
          text: 'On ne refuse pas. Elle n’est jamais vide, et personne n’a jamais demandé pourquoi.',
          find: 'marmite',
        },
      },
    ],
  },
];
