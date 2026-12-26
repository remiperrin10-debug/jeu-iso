/**
 * Événements propres à chaque héros (26/12/2026) : trois par héros, qui passent une fois sur trois
 * tant qu'il en reste. Textes inventés pour le jeu ; les scènes empruntent celles d'autres
 * événements en attendant les leurs.
 */
import type { EventDef } from './events.ts';
import { HERO_EVENTS_2 } from './heroEvents2.ts';
import { HERO_EVENTS_3 } from './heroEvents3.ts';

export const HERO_EVENTS: readonly EventDef[] = [
  // --- Vesper ---
  {
    id: 'vesper-embaumeur',
    kit: 'vesper',
    image: 'champion',
    title: 'L’embaumeur vient se faire payer',
    text: '« Madame, vous êtes partie avant la fin. » Il pose sur la table une facture, une aiguille, et un bocal où quelque chose vous reconnaît.',
    choices: [
      {
        label: 'Payer l’autre moitié',
        cost: { gold: 25 },
        success: {
          text: 'Il compte, il recompte, il vous rend le bocal. Ce qu’il y a dedans connaissait vos sorts.',
          recall: 2,
        },
      },
      {
        label: 'Le laisser finir son travail',
        check: 'fortitude',
        success: {
          text: 'Douze points de suture, et une carte de visite. « Au plaisir. »',
          trait: true,
        },
        failure: { text: 'Il siffle en cousant. Vous rêverez de l’air.', scars: ['cauchemars'] },
      },
      {
        label: 'Lui montrer que vous bougez encore',
        success: { text: 'Il s’en va à reculons, en laissant sa trousse.', gold: 10 },
      },
    ],
  },
  {
    id: 'vesper-veuf',
    kit: 'vesper',
    image: 'refugies',
    title: 'Un homme dit être votre mari',
    text: 'Il a gardé votre peigne. Il connaît votre rire, vos colères et la date de vos obsèques. Vous ne l’avez jamais vu.',
    choices: [
      {
        label: 'Lui demander qui vous étiez',
        check: 'perception',
        success: {
          text: 'Il raconte. À la moitié, ce n’est plus lui qui parle : c’est vous, et vous savez la suite.',
          recall: 3,
        },
        failure: {
          text: 'Il raconte une femme meilleure que vous. Vous le laissez à son deuil.',
          scars: ['epuise'],
        },
      },
      {
        label: 'Lui dire que sa femme est morte',
        success: {
          text: '« Je sais. J’y étais. » Il prend une lance et se range avec les autres.',
          guards: 1,
        },
      },
    ],
  },
  {
    id: 'vesper-tombe',
    kit: 'vesper',
    image: 'spectre',
    title: 'Une tombe à votre nom',
    text: 'Elle est fraîche, fleurie, et vide. Sur la pierre, votre écriture : « Laisse-moi quelque chose, cette fois. »',
    choices: [
      {
        label: 'Creuser',
        check: 'athletics',
        crit: {
          text: 'Un coffret, et une lettre qui commence par « Encore toi ».',
          relic: true,
          recall: 1,
        },
        success: { text: 'Un coffret. Vous aviez du goût.', relic: true },
        failure: { text: 'Rien. La terre retombe toute seule.', scars: ['epuise'] },
        fumble: { text: 'Quelque chose vous serre la main, et ne la rend pas.', scars: ['marque'] },
      },
      {
        label: 'Laisser quelque chose',
        cost: { gold: 20 },
        success: {
          text: 'Vous posez une bourse sur la pierre. Au matin, il y a un mot : « Merci. À charge de revanche. »',
          trait: true,
        },
      },
      {
        label: 'Passer votre chemin',
        success: { text: 'Vous évitez de regarder s’il y a de la place à côté.' },
      },
    ],
  },
  // --- Grisk ---
  {
    id: 'grisk-homme-en-noir',
    kit: 'grisk',
    image: 'des',
    title: 'L’homme en noir veut sa revanche',
    text: 'Il est assis à votre feu, avec les mêmes dés. Il n’a toujours pas d’ombre. Il vous regarde comme on regarde un manteau qu’on a perdu.',
    choices: [
      {
        label: 'Jouer, et tricher',
        check: 'deception',
        success: {
          text: 'Il s’en aperçoit, évidemment. Il paie quand même : c’est l’usage, là d’où il vient.',
          trait: true,
          gold: 15,
        },
        failure: {
          text: 'Il gagne, il soupire : « Je ne la reprends pas. Je vous plains. » Il garde l’or.',
          gold: -25,
        },
      },
      {
        label: 'Demander à l’ombre ce qu’elle préfère',
        success: {
          text: 'Elle pose la main sur votre épaule. C’est froid, et presque tendre.',
          scars: ['elan'],
        },
      },
      {
        label: 'Éteindre le feu',
        success: { text: 'Dans le noir, vous êtes trois. Au matin, deux.' },
      },
    ],
  },
  {
    id: 'grisk-proces',
    kit: 'grisk',
    image: 'refugies',
    title: 'Le procès de l’ombre',
    text: 'Des villageois tiennent votre ombre au bout d’une fourche. Elle aurait volé trois poules et une bague. Elle ne nie rien. Elle montre la bague.',
    choices: [
      {
        label: 'Plaider pour elle',
        check: 'society',
        success: {
          text: '« On ne condamne pas un homme pour ce que fait son ombre. » La phrase plaît. On vous garde les poules.',
          provisions: 1,
          gold: 20,
        },
        failure: { text: 'On condamne l’homme aussi, par prudence.', scars: ['mauvais-renom'] },
      },
      {
        label: 'Rembourser les poules',
        cost: { gold: 15 },
        success: { text: 'Elle vous glisse la bague, le soir venu.', relic: true },
      },
      {
        label: 'Dire que vous ne la connaissez pas',
        success: { text: 'Elle rentre seule, tard, et ne vous parle pas de deux jours.' },
      },
    ],
  },
  {
    id: 'grisk-couture',
    kit: 'grisk',
    image: 'marchand',
    title: 'La dame au fil noir',
    text: 'Une couturière examine vos talons. « On vous l’a arrachée sans finir l’ourlet. Je peux reprendre ça. Ou bien l’allonger. »',
    choices: [
      {
        label: 'L’allonger',
        check: 'will',
        success: {
          text: 'Elle coud. Vous sentez le fil passer dans quelque chose qui n’est pas vous.',
          trait: true,
        },
        failure: {
          text: 'Elle coud, elle se trompe, elle s’excuse. Vous boitez de l’ombre.',
          trait: true,
          scars: ['cheville'],
        },
      },
      {
        label: 'Demander à voir ses ciseaux',
        check: 'stealth',
        success: { text: 'Ils coupent la lumière. Ils sont à vous, maintenant.', permanent: true },
        failure: { text: 'Elle claque ses ciseaux près de vos doigts.', scars: ['main'] },
      },
      {
        label: 'Rester comme vous êtes',
        success: { text: '« Comme vous voudrez. Vous reviendrez. Elle, en tout cas. »' },
      },
    ],
  },
  // --- Ost ---
  {
    id: 'ost-lettre',
    kit: 'ost',
    image: 'refugies',
    title: 'Une lettre pour le capitaine',
    text: 'C’est sa fille. Elle demande quand il rentre, et s’il a encore maigri. Personne, dans la cour, ne veut la lire à voix haute.',
    choices: [
      {
        label: 'Répondre à sa place',
        check: 'diplomacy',
        success: {
          text: 'Une page et demie, sans un mensonge. La plume a percé le papier une seule fois.',
          oath: true,
        },
        failure: {
          text: 'Le gantelet ne sait pas tenir une plume. Les hommes ont détourné les yeux.',
          scars: ['moral'],
        },
      },
      {
        label: 'La ranger dans la cuirasse',
        success: { text: 'À l’endroit du cœur, il y avait justement de la place.', pieces: 3 },
      },
    ],
  },
  {
    id: 'ost-forgeron',
    kit: 'ost',
    image: 'forgeron',
    title: 'Le forgeron qui vous a fait',
    text: 'Il frappe sur votre plastron, écoute, frappe encore. « Ça sonne creux. » Un silence. « C’est mieux ainsi. L’autre s’appuyait trop à gauche. »',
    choices: [
      {
        label: 'Se faire redresser',
        cost: { gold: 30 },
        success: { text: 'Il travaille toute la nuit, sans poser de question.', trait: true },
      },
      {
        label: 'Forger avec lui',
        check: 'crafting',
        success: {
          text: 'À quatre mains, dont deux sans personne dedans, l’ouvrage avance vite.',
          pieces: 14,
        },
        failure: { text: 'Vous avez cassé l’enclume. Il a l’air fier.', pieces: 3 },
      },
      {
        label: 'Repartir sans un mot',
        success: { text: 'Il salue l’armure. Il ne salue qu’elle.', pieces: 2 },
      },
    ],
  },
  {
    id: 'ost-corps',
    kit: 'ost',
    image: 'spectre',
    title: 'On a retrouvé le capitaine',
    text: 'Il est petit, sur la civière. Vous aviez gardé le souvenir de quelqu’un qui vous remplissait mieux.',
    choices: [
      {
        label: 'Lui rendre les honneurs',
        check: 'religion',
        success: {
          text: 'Toute la garnison défile. Il y a plus de monde dans les rangs que sur le rôle.',
          oath: true,
          scars: ['ferveur'],
        },
        failure: {
          text: 'La prière s’arrête au milieu. Vous êtes le seul à connaître la fin, et vous n’avez pas de voix.',
          oath: true,
          scars: ['moral'],
        },
      },
      {
        label: 'Lui demander de reprendre sa place',
        check: 'will',
        hard: 5,
        crit: {
          text: 'Un instant, vous pesez de nouveau votre poids. Puis il se retire, poliment.',
          relic: true,
          oath: true,
        },
        success: { text: 'Rien ne se passe, sauf que vous n’avez plus peur.', relic: true },
        failure: { text: 'Il fait froid, là-dedans. Même pour vous.', scars: ['epuise'] },
      },
      {
        label: 'Refermer le drap',
        success: { text: 'Vous reprenez votre ronde. Quelqu’un doit le faire.', heroPoint: true },
      },
    ],
  },
  ...HERO_EVENTS_2,
  ...HERO_EVENTS_3,
];
