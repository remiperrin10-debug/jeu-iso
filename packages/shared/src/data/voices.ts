/**
 * Rogue Road, lot 7 : ce qui se dit aux haltes. Depuis qu'il touche à la braise, le héros entend
 * quelqu'un. Quelqu'un ne donne pas son nom, commente tout, et a un avis sur les virages. On devine au
 * bout de la Route de qui il s'agit. Monseigneur Midi, lui, écrit, crie, ou s'invite.
 */
import { DEGREE_VOICES } from './degrees.ts';

export type Speaker = 'voix' | 'heros' | 'midi' | 'pilote';

export type VoiceCue =
  | 'depart'
  | 'act2'
  | 'act3'
  | 'chief'
  | 'held'
  | 'wagon'
  | 'worn'
  | 'night'
  | 'paid'
  | 'refused'
  | 'beast'
  | 'poor'
  | 'seen'
  | 'idle';

export interface Voice {
  id: string;
  cue: VoiceCue;
  /** Seulement à ce degré (data/degrees.ts). */
  degree?: number;
  lines: readonly (readonly [Speaker, string])[];
}

export const SPEAKERS: Readonly<Record<Exclude<Speaker, 'heros' | 'pilote'>, string>> = {
  voix: 'Quelqu’un',
  midi: 'Monseigneur Midi',
};

const COMMON: readonly Voice[] = [
  {
    id: 'depart-1',
    cue: 'depart',
    lines: [
      ['voix', 'Vers l’ouest, donc.'],
      ['heros', 'Qui a dit ça ?'],
      [
        'voix',
        'Personne. Vous venez de mettre la main dans la braise, cela fait parler. Continuez, vous faites cela très bien.',
      ],
      ['heros', 'Je n’ai encore rien fait.'],
      ['voix', 'C’est bien ce que je dis.'],
    ],
  },
  {
    id: 'act2-1',
    cue: 'act2',
    lines: [
      ['midi', 'Vous voilà chez moi. Essuyez vos pieds, c’est du verre.'],
      ['voix', 'Je ne l’aime pas, celui-là. Il parle de moi comme s’il me connaissait.'],
      ['heros', 'Il parle du soleil.'],
      ['voix', 'Oui. Bon. Avancez.'],
    ],
  },
  {
    id: 'act3-1',
    cue: 'act3',
    lines: [
      ['voix', 'Ah. Oui. Les Côtes.'],
      ['heros', 'Vous connaissez ?'],
      ['voix', 'De l’intérieur. Marchez doucement, à gauche, c’est encore sensible.'],
      ['heros', '…'],
      ['voix', 'Je n’ai rien dit.'],
    ],
  },
  {
    id: 'act3-2',
    cue: 'act3',
    lines: [
      ['pilote', 'Il y a des lanternes, devant. Les nôtres.'],
      ['heros', 'Les nôtres sont à bord.'],
      ['voix', 'Je vous avais prévenu. Enfin, je l’avais prévenu, lui. La fois d’avant.'],
    ],
  },
  {
    id: 'chief-1',
    cue: 'chief',
    lines: [
      ['voix', 'Vous avez vu sa tête ?'],
      ['heros', 'C’est vous qui m’avez dit « à gauche ».'],
      ['voix', 'À la mienne, de gauche. On ne va pas chipoter, il est par terre.'],
    ],
  },
  {
    id: 'chief-2',
    cue: 'chief',
    lines: [
      ['midi', 'On me rapporte que vous gagnez. Je suis content pour vous. Je viendrai voir.'],
      ['heros', 'Il est toujours content ?'],
      ['voix', 'Toujours. C’est ce qui fait peur aux enfants.'],
    ],
  },
  {
    id: 'held-1',
    cue: 'held',
    lines: [
      ['voix', 'Nous sommes passés. J’insiste sur « nous ».'],
      ['heros', 'Vous étiez où, pendant ce temps-là ?'],
      [
        'voix',
        'Je regardais. C’est un travail à plein temps, regarder. Demandez à l’autre, avec son miroir.',
      ],
    ],
  },
  {
    id: 'wagon-1',
    cue: 'wagon',
    lines: [
      ['voix', 'Il manque un wagon.'],
      ['heros', 'Je sais.'],
      ['voix', 'Celui de derrière.'],
      ['heros', 'Je sais.'],
      ['voix', 'Je le dis pour l’autre, dans le noir, qui compte aussi.'],
    ],
  },
  {
    id: 'wagon-2',
    cue: 'wagon',
    lines: [
      ['pilote', 'Grand-Mère tire mieux, avec un de moins.'],
      ['heros', 'Elle le fait exprès.'],
      ['pilote', 'Elle fait tout exprès.'],
    ],
  },
  {
    id: 'worn-1',
    cue: 'worn',
    lines: [
      ['voix', 'Tombé à terre, et debout le lendemain. De mon temps, on appelait cela un miracle.'],
      ['heros', 'Maintenant ?'],
      [
        'voix',
        'Une mauvaise couture. Cela tiendra jusqu’à celui qui vous attend au bout. Tâchez de le battre, ça aide à dormir.',
      ],
    ],
  },
  {
    id: 'worn-2',
    cue: 'worn',
    lines: [
      [
        'midi',
        'L’un des vôtres boite. J’ai fait dire une prière. Pas pour qu’il guérisse : pour qu’on le voie boiter.',
      ],
      ['voix', 'Vous voyez. C’est exactement ce genre de choses.'],
    ],
  },
  {
    id: 'night-1',
    cue: 'night',
    lines: [
      ['heros', 'C’était quoi, là-dedans ?'],
      ['voix', 'Des gens. Il faisait plus clair, avant, ils avaient des métiers.'],
      ['heros', 'Et vous ?'],
      ['voix', 'Moi aussi.'],
    ],
  },
  {
    id: 'paid-1',
    cue: 'paid',
    lines: [
      ['midi', 'Merci. Je prends soin de tout ce qu’on me laisse. Vous le reverrez.'],
      ['voix', 'C’est une menace ou une politesse ?'],
      ['heros', 'Chez lui, c’est la même phrase.'],
    ],
  },
  {
    id: 'refused-1',
    cue: 'refused',
    lines: [
      [
        'midi',
        'On me dit rarement non. On me crie des choses, on me lance des objets. Non, c’est rare. J’ai trouvé cela reposant.',
      ],
      ['heros', 'Il en reste, si vous voulez.'],
      ['voix', 'Ah ! Bien. Très bien. Je la note, celle-là.'],
    ],
  },
  {
    id: 'beast-1',
    cue: 'beast',
    lines: [
      ['pilote', 'Elle saigne. Elle fait comme si de rien n’était, mais elle saigne.'],
      [
        'voix',
        'Donnez-lui de la braise. À la main. Elle préfère. Ne me demandez pas comment je le sais.',
      ],
    ],
  },
  {
    id: 'poor-1',
    cue: 'poor',
    lines: [
      ['heros', 'On n’a plus rien.'],
      ['voix', 'Vous avez une bête, trois planches et moi.'],
      ['heros', 'C’est ce que je dis.'],
    ],
  },
  {
    id: 'seen-1',
    cue: 'seen',
    lines: [
      ['voix', 'Elle avait quel âge, celle qui a sauté ?'],
      ['heros', 'Je n’ai pas regardé.'],
      ['voix', 'Si. C’est bien pour cela qu’elle a sauté.'],
    ],
  },
  {
    id: 'idle-1',
    cue: 'idle',
    lines: [
      ['voix', 'Vous prenez les virages trop large.'],
      ['heros', 'Il n’y a pas de virage.'],
      ['voix', 'C’est dire.'],
    ],
  },
  {
    id: 'idle-2',
    cue: 'idle',
    lines: [
      ['heros', 'Vous dormez, vous ?'],
      ['voix', 'J’ai essayé. On m’est monté dessus avec des wagons.'],
    ],
  },
  {
    id: 'idle-3',
    cue: 'idle',
    lines: [
      ['pilote', 'Vous parlez tout seul, patron.'],
      ['heros', 'Non.'],
      ['pilote', 'Tant mieux. Dites-lui que la barrière, tout à l’heure, je l’avais vue.'],
    ],
  },
  {
    id: 'idle-4',
    cue: 'idle',
    lines: [
      [
        'voix',
        'Tous ces gens qui vont vers l’ouest. Vous leur avez demandé ce qu’il y a, à l’ouest ?',
      ],
      ['heros', 'Et alors, qu’est-ce qu’il y a ?'],
      ['voix', 'Je demandais. Je ne suis pas dans la meilleure position pour voir.'],
    ],
  },
  {
    id: 'idle-5',
    cue: 'idle',
    lines: [
      [
        'midi',
        'Je dis chaque jour à midi le nom de ceux qui sont tombés. Hier, j’ai failli dire le vôtre, par habitude.',
      ],
      ['heros', 'Prenez votre temps.'],
      ['midi', 'C’est ce que je fais.'],
    ],
  },
  {
    id: 'idle-6',
    cue: 'idle',
    lines: [
      ['voix', 'Il me manque quelque chose. Un détail. Avec cinq doigts.'],
      ['heros', 'Une main ?'],
      ['voix', 'Vous êtes passés à côté ? Grande, ouverte ? Non ? Tant pis. On la croisera.'],
    ],
  },
  {
    id: 'idle-7',
    cue: 'idle',
    lines: [
      ['heros', 'Pourquoi moi ?'],
      ['voix', 'Vous étiez le seul à avoir les mains sales.'],
    ],
  },
  {
    id: 'idle-8',
    cue: 'idle',
    lines: [
      ['midi', 'On m’a dit que vous entendiez une voix. Que dit-elle de moi ?'],
      [
        'voix',
        'Répondez-lui que je n’ai jamais dit de brûler personne. Jamais. J’ai dit : « Il fait chaud. »',
      ],
    ],
  },
];

export const VOICES: readonly Voice[] = [...COMMON, ...DEGREE_VOICES];
