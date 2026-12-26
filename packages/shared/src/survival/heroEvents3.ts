/** Événements de Cendre et du Locataire (26/12/2026). Textes inventés pour le jeu. */
import type { EventDef } from './events.ts';

export const HERO_EVENTS_3: readonly EventDef[] = [
  // --- Cendre ---
  {
    id: 'cendre-medecin',
    kit: 'cendre',
    image: 'fievre',
    title: 'Le médecin écoute longtemps',
    text: 'Il pose l’oreille sur votre poitrine, puis recule. « J’en entends deux. » Il écoute encore. « Non. Un seul. C’est l’autre qui m’inquiète. »',
    choices: [
      {
        label: 'Le laisser opérer',
        check: 'fortitude',
        success: {
          text: 'Il n’a rien enlevé. Il a seulement fait de la place.',
          heartUp: true,
          trait: true,
        },
        failure: {
          text: 'Il s’est brûlé les mains, et vous a facturé les gants.',
          scars: ['cote'],
          gold: -15,
        },
      },
      {
        label: 'Demander combien de temps il reste',
        cost: { gold: 20 },
        success: {
          text: '« À lui, mille ans. » Il a rangé ses instruments sans finir.',
          trait: true,
        },
      },
      {
        label: 'Refermer son manteau',
        success: { text: 'Le bouton du haut a fondu. Vous le gardez en souvenir.', gold: 5 },
      },
    ],
  },
  {
    id: 'cendre-pelerins',
    kit: 'cendre',
    image: 'refugies',
    title: 'Des pèlerins, à genoux devant vous',
    text: 'Ils ont marché onze jours pour voir le cœur. Ils l’imaginaient plus grand, et sans personne autour.',
    choices: [
      {
        label: 'Les laisser toucher',
        check: 'diplomacy',
        success: {
          text: 'Une main, puis vingt. Aucune ne s’est brûlée. Vous n’avez pas pleuré, c’était la fumée.',
          guards: 1,
          scars: ['ferveur'],
        },
        failure: {
          text: 'Le premier a crié. Les autres ont trouvé cela très saint.',
          scars: ['mauvais-renom'],
        },
      },
      {
        label: 'Leur vendre de la cendre',
        success: { text: 'Un sachet chacun. Vous en refaites tous les matins.', gold: 25 },
      },
      {
        label: 'Leur dire que c’est fermé',
        success: {
          text: 'Ils campent devant. Ils apportent du bois, au cas où vous auriez froid.',
          pieces: 2,
        },
      },
    ],
  },
  {
    id: 'cendre-incendie',
    kit: 'cendre',
    image: 'spectre',
    title: 'La maison qui a brûlé',
    text: 'Il reste la porte, debout, sans mur. Quelqu’un l’a repeinte. Derrière, on a laissé votre chaise.',
    choices: [
      {
        label: 'Frapper avant d’entrer',
        check: 'will',
        success: {
          text: 'On vous a répondu « Entrez ». Vous connaissiez la voix : elle disait votre nom comme une question.',
          relic: true,
        },
        failure: {
          text: 'Personne. Le cœur a accéléré tout seul, longtemps après.',
          scars: ['cauchemars'],
        },
      },
      {
        label: 'Démonter la porte',
        success: {
          text: 'C’est du bon chêne. Il a déjà brûlé une fois, il ne recommencera pas.',
          pieces: 6,
        },
      },
      {
        label: 'S’asseoir un moment',
        success: {
          text: 'Le cœur ralentit. C’est la première fois qu’il vous attend.',
          heroPoint: true,
        },
      },
    ],
  },
  // --- Le Locataire ---
  {
    id: 'locataire-voisin',
    kit: 'locataire',
    image: 'marchand',
    title: 'Le quatrième vient visiter',
    text: '« On m’a dit qu’il y avait une chambre. » Il est mort de ce matin, il a encore son parapluie. En dedans, les trois autres font semblant de ne pas être là.',
    choices: [
      {
        label: 'Lui faire faire le tour',
        check: 'deception',
        success: {
          text: 'Il a trouvé cela humide. Il a tout de même laissé un acompte.',
          trait: true,
          gold: 15,
        },
        failure: {
          text: 'Il a adoré. Il chante, le soir, dans la cage thoracique.',
          scars: ['epuise'],
        },
      },
      {
        label: 'Demander une caution',
        success: { text: 'Il ne l’a pas. Il a votre âge, et l’air de l’apprendre.', gold: 15 },
      },
      {
        label: 'Dire que c’est pris',
        success: { text: '« C’est toujours pris. » Il ouvre son parapluie, et traverse le mur.' },
      },
    ],
  },
  {
    id: 'locataire-dispute',
    kit: 'locataire',
    image: 'champion',
    title: 'Réunion des occupants',
    text: 'Gourde veut le bras droit. Maître Sourcil a rédigé un règlement de quarante pages. Mouche a vendu les deux chaussures gauches.',
    choices: [
      {
        label: 'Voter à main levée',
        check: 'society',
        success: {
          text: 'Trois voix, une seule main. Le procès-verbal est magnifique.',
          trait: true,
          heroPoint: true,
        },
        failure: {
          text: 'La main s’est levée contre vous. Vous vous êtes giflé en public.',
          scars: ['cheville'],
        },
      },
      {
        label: 'Racheter des chaussures',
        cost: { gold: 20 },
        success: {
          text: 'Trois paires, une pointure. Personne n’est content, donc c’est juste.',
          permanent: true,
        },
      },
      {
        label: 'Reporter la réunion',
        success: { text: 'On la reporte depuis quatre ans. Cela tient la maison.' },
      },
    ],
  },
  {
    id: 'locataire-proprietaire',
    kit: 'locataire',
    image: 'refugies',
    title: 'Quelqu’un reconnaît le corps',
    text: '« Tu as grossi », dit la vieille dame, et elle vous prend la joue. Elle a gardé votre chambre. Ce n’est la chambre d’aucun de vous trois.',
    choices: [
      {
        label: 'Répondre à sa place',
        check: 'will',
        hard: 2,
        success: {
          text: 'Une voix a dit « Oui, maman ». Aucun des trois ne l’avait jamais entendue. Elle avait très bien rangé ses affaires.',
          relic: true,
        },
        failure: {
          text: 'Vous avez répondu tous les trois en même temps.',
          scars: ['cauchemars'],
        },
      },
      {
        label: 'Rester dîner',
        success: {
          text: 'Trois assiettes. Elle n’a rien demandé, elle a seulement compté.',
          provisions: 1,
        },
      },
      {
        label: 'Dire qu’elle se trompe',
        success: { text: 'Elle s’excuse, et vous donne quand même le pull.', gold: 10 },
      },
    ],
  },
];
