/**
 * Rogue Road, lot 8 : cinq degrés, ouverts un par un par les victoires. Le cœur bat tous les onze
 * jours, et la Route recommence. Personne ne s'en souvient, sauf votre héros, Quelqu'un, et
 * Monseigneur Midi, qui revient chaque fois plus fort, et plus près de sa question.
 */
import type { Voice } from './voices.ts';

export type RoadDegree = 0 | 1 | 2 | 3 | 4 | 5;
export const MAX_DEGREE = 5;

export interface DegreeDef {
  name: string;
  /** La règle qui s'ajoute aux précédentes. */
  rule: string;
  /** Ce que l'on lit en le choisissant. */
  chapter: string;
  /** Midi, quand il vous trouve ; puis au Miroir. */
  meets: string;
  mirror: string;
  /** Ce qu'il en pense, au bout. */
  won: string;
  lost: string;
}

export const DEGREES: Readonly<Record<Exclude<RoadDegree, 0>, DegreeDef>> = {
  1: {
    name: 'Il se souvient',
    rule: 'Un char de plus à chaque poursuite des Cavaliers.',
    chapter:
      'Le cœur a battu, et la Route a recommencé. Le sel est propre, les wagons sont neufs, et tout le monde vous dit bonjour pour la première fois. Sauf un.',
    meets:
      'Bonjour. Ne dites rien : nous nous sommes déjà vus. Eux ne le savent pas, regardez-les, ils sont tout neufs. Vous m’avez pris mon masque, la dernière fois. J’en ai un autre. J’ai aussi un char de plus. On apprend.',
    mirror:
      'J’ai remis les chaises. Les mêmes, vous voyez. La dernière fois, vous m’avez laissé assis là, et j’ai attendu le soir. Il n’est pas venu. Il y a eu un battement, et c’était de nouveau midi. Alors je vous le demande encore : est-il mort, ou est-ce qu’il regarde ?',
    won: 'Bien. À la prochaine fois. Je ne dis pas cela pour être aimable.',
    lost: 'La dernière fois, c’était l’inverse. Je préfère comme ça. Donnez-leur de l’eau.',
  },
  2: {
    name: 'Il a appris à viser',
    rule: 'Aux actes II et III, un char à mangonneau de plus à chaque poursuite des Cavaliers.',
    chapter:
      'Il a passé onze jours à refaire vos virages sur du papier. Il a trouvé un homme qui sait lancer des pots, et il lui a expliqué où vous seriez.',
    meets:
      'Trois fois que je vous reçois, et trois fois que je vous attends trop près. C’était une politesse. Je me suis mis au large. Voyez-vous le petit bras, là-bas, sur le char ? Il vous salue.',
    mirror:
      'Je calcule très bien, vous savez. Des trajectoires. Je calculais déjà, avant. À quelle heure la lumière touche tel clocher, telle fenêtre, tel enfant sur un mur. Un miroir et deux angles, et l’on peut appeler quelqu’un de très loin. C’est une chose utile. C’était une chose utile.',
    won: 'J’avais tout calculé, sauf vous. C’est agaçant, et c’est la deuxième fois de ma vie.',
    lost: 'Vous étiez exactement où je pensais. J’aurais aimé me tromper.',
  },
  3: {
    name: 'Il n’attend plus',
    rule: 'Midi ne vend plus le passage. Un cran d’avance de moins à chaque acte.',
    chapter:
      'La nuit part plus tôt, cette fois. Quelqu’un a dû lui dire où vous dormiez. Et dans le grand char blanc, on a retiré la deuxième chaise.',
    meets:
      'Je ne vous propose rien. J’ai proposé, trois fois, très honnêtement, et trois fois vous avez refusé en souriant. Ce n’est pas le refus. C’est le sourire. On ne sourit pas à un homme qui compte les jours. Allez. Roulez.',
    mirror:
      'Pas de chaise, non. On ne s’assoit pas avec moi, j’ai compris. Je vais vous dire quand même. J’avais un miroir, et je m’en servais pour l’appeler, le soir, quand il allait trop loin. Un éclat, deux éclats : « Rentre. » Ce jour-là, il était très haut. J’ai fait trois éclats.',
    won: 'Vous n’avez pas souri. J’ai regardé. Merci.',
    lost: 'Il ne fallait pas me laisser le temps de réfléchir. Je n’ai que cela.',
  },
  4: {
    name: 'Il les regarde lui-même',
    rule: 'Chaque char des Cavaliers porte un miroir : tant qu’il en roule un, une Mèche a toujours un témoin.',
    chapter:
      'Il a fait clouer un miroir à la proue de chaque char, tourné vers l’équipage. « Personne ne partira plus sans qu’on le voie. » Il a dit cela très doucement, et deux mille personnes ont pleuré.',
    meets:
      'Vous en avez laissé partir sans les regarder. C’est la seule chose que je ne vous pardonne pas. J’y ai mis des miroirs : ce n’est pas grand-chose, un miroir, mais cela ne cligne pas. Personne ne partira plus tout seul. C’est entendu ?',
    mirror:
      'Trois éclats. Il s’est retourné, il a ri, et il a grimpé encore, pour voir d’où cela venait. Et l’éclat est monté plus haut que lui. Il y avait quelqu’un, plus haut. Avec un œil grand comme une plaine. J’ai vu mon miroir dedans, tout petit. Il a cligné. C’est tout. Il a seulement cligné.',
    won: 'Il a cligné. Je n’ai jamais dit cela à personne. Oubliez-le, au prochain battement.',
    lost: 'On les a tous vus. Tous, un par un. Les vôtres aussi, je vous le promets.',
  },
  5: {
    name: 'Il conduit le dernier convoi',
    rule: 'Au bout de la Route, Midi vient avec le convoi d’avant : il arrive au quatrième round.',
    chapter:
      'Il n’attendra pas au Miroir que vous lui racontiez la fin. Il ira la voir. Il a mis une veste propre.',
    meets:
      'Je viens avec vous, cette fois. Pas à côté : devant. J’ai posé ma question à des gens qui n’en savaient rien, pendant trente ans, et je les ai brûlés quand ils répondaient mal. C’est à lui que je vais la poser. Si vous arrivez avant moi, ne lui dites rien. S’il vous plaît.',
    mirror:
      'Vous l’entendez, n’est-ce pas ? Il vous parle. On me l’a dit, et j’ai ri, et le soir j’ai cassé toute la vaisselle. Trente ans que je dis des noms au soleil, et c’est à vous qu’il répond. Demandez-lui. Non. Ne lui demandez rien. Battez-vous.',
    won: 'Il est quelle heure ?',
    lost: 'J’y étais presque. Vous aussi. Cela nous fait un point commun, mes enfants.',
  },
};

export const degreeDef = (n: number | undefined): DegreeDef | undefined =>
  n && n >= 1 && n <= MAX_DEGREE ? DEGREES[n as Exclude<RoadDegree, 0>] : undefined;

/** Ce qui se dit aux haltes, à ce degré et à lui seul. */
export const DEGREE_VOICES: readonly Voice[] = [
  // Un
  {
    id: 'd1-depart',
    degree: 1,
    cue: 'depart',
    lines: [
      ['voix', 'Encore vous.'],
      ['heros', 'On est arrivés. Je m’en souviens. Il y avait une main.'],
      [
        'voix',
        'Oui. Et puis un battement. Je m’excuse pour le battement, je n’y peux rien, c’est tous les onze jours.',
      ],
      ['heros', 'Et les autres ? Le pilote m’a demandé comment je m’appelle.'],
      ['voix', 'Dites-lui. Il aime bien apprendre votre nom. Il fait la même tête à chaque fois.'],
    ],
  },
  {
    id: 'd1-act2',
    degree: 1,
    cue: 'act2',
    lines: [
      [
        'midi',
        'Vous revoilà. J’ai laissé vos traces, sur le verre, pour que vous vous retrouviez.',
      ],
      ['heros', 'Il se souvient aussi.'],
      ['voix', 'Oui.'],
      ['heros', 'Pourquoi lui ?'],
      [
        'voix',
        'Il doit regarder très fort. Moi, je dors, d’habitude, quand cela bat. Lui, non. Il ne dort jamais, cet homme. Ce n’est pas sain.',
      ],
    ],
  },
  {
    id: 'd1-refused',
    degree: 1,
    cue: 'refused',
    lines: [
      ['midi', 'Vous avez refusé avec les mêmes mots. J’ai comparé.'],
      ['heros', 'Et vous, vous avez demandé la même chose.'],
      ['midi', 'C’est que l’on ne m’a pas encore répondu.'],
    ],
  },
  {
    id: 'd1-act3',
    degree: 1,
    cue: 'act3',
    lines: [
      ['voix', 'Doucement, à gauche. C’est toujours sensible.'],
      ['heros', 'C’est vous, tout ça. Les os.'],
      ['voix', '…'],
      ['voix', 'J’étais plus grand, avant. Cela arrive à des gens très bien.'],
    ],
  },
  // Deux
  {
    id: 'd2-depart',
    degree: 2,
    cue: 'depart',
    lines: [
      ['heros', 'Troisième fois. J’ai compté les bornes.'],
      ['voix', 'Et vous continuez vers l’ouest.'],
      ['heros', 'Vous préférez que je m’arrête ?'],
      ['voix', 'Non ! Non. Je disais cela comme ça. On est bien, là. On est plusieurs.'],
    ],
  },
  {
    id: 'd2-act2',
    degree: 2,
    cue: 'act2',
    lines: [
      [
        'midi',
        'Vous avez vu le petit bras ? Il est précis à une main près. J’ai donné les angles moi-même.',
      ],
      ['heros', 'Il est fier.'],
      ['voix', 'Il a toujours su viser. C’est bien là le malheur.'],
      ['heros', 'Vous le connaissiez.'],
      ['voix', 'Je l’ai vu une fois. Une seconde. Lui, je crois qu’il y est encore.'],
    ],
  },
  {
    id: 'd2-idle',
    degree: 2,
    cue: 'idle',
    lines: [
      ['voix', 'Racontez-moi le soleil.'],
      ['heros', 'Il est là. Il ne bouge pas.'],
      [
        'voix',
        'Il est lourd. On ne le dirait pas, d’en bas. Très lourd, et il brûle un peu. Il faut changer de main.',
      ],
      ['heros', 'Et vous changiez de main ?'],
      ['voix', 'Vers quatre heures. Personne n’a jamais rien remarqué.'],
    ],
  },
  {
    id: 'd2-act3',
    degree: 2,
    cue: 'act3',
    lines: [
      ['pilote', 'On dirait des côtes.'],
      ['heros', 'C’en est.'],
      ['pilote', 'Il était mort avant de tomber, ou après ?'],
      ['voix', 'Quelle question. Répondez-lui « pendant ». C’est ce qu’il y a de plus juste.'],
    ],
  },
  // Trois
  {
    id: 'd3-depart',
    degree: 3,
    cue: 'depart',
    lines: [
      ['voix', 'Il a retiré la chaise.'],
      ['heros', 'Quelle chaise ?'],
      [
        'voix',
        'Celle d’en face. J’aimais bien cette chaise. On pouvait se dire qu’un jour, quelqu’un s’assiérait.',
      ],
    ],
  },
  {
    id: 'd3-act2',
    degree: 3,
    cue: 'act2',
    lines: [
      [
        'midi',
        'Trois éclats, cela veut dire « tout de suite ». Il le savait très bien. Il savait compter jusqu’à cent.',
      ],
      ['heros', 'De qui parle-t-il ?'],
      ['voix', 'Vous le savez.'],
      ['heros', 'Et vous ?'],
      ['voix', 'Roulez. S’il vous plaît. Roulez.'],
    ],
  },
  {
    id: 'd3-idle',
    degree: 3,
    cue: 'idle',
    lines: [
      ['heros', 'Vous ne dites rien, aujourd’hui.'],
      [
        'voix',
        'Je cherche comment le dire. Ça fait trente ans que je cherche, remarquez. J’en suis à « il faisait beau ».',
      ],
    ],
  },
  {
    id: 'd3-act3',
    degree: 3,
    cue: 'act3',
    lines: [
      ['voix', 'Il va vous dire que c’était son miroir.'],
      ['heros', 'C’était son miroir ?'],
      [
        'voix',
        'Oui. Mais j’en avais vu d’autres. Des éclairs, des comètes. On cligne, et on tient bon. Ce n’est pas pour un miroir qu’on lâche le soleil.',
      ],
      ['heros', 'Alors pour quoi ?'],
      ['voix', 'Attention à la marche.'],
    ],
  },
  // Quatre
  {
    id: 'd4-depart',
    degree: 4,
    cue: 'depart',
    lines: [
      ['heros', 'Il a mis des miroirs partout.'],
      [
        'voix',
        'Pour qu’elles ne sautent pas toutes seules. C’est gentil. C’est épouvantable, et c’est gentil.',
      ],
      ['heros', 'Vous le plaignez.'],
      ['voix', 'J’ai fait du tort à cet homme. Je n’ai jamais trouvé le moment.'],
    ],
  },
  {
    id: 'd4-seen',
    degree: 4,
    cue: 'seen',
    lines: [
      [
        'midi',
        'Elle a sauté, et on l’a vue. Vous comprenez, maintenant ? C’est tout ce que je demande. Que quelqu’un ait vu.',
      ],
      ['voix', 'Quelqu’un a vu.'],
      ['heros', 'Je lui dis ?'],
      ['voix', 'Pas comme ça. Pas entre deux chars.'],
    ],
  },
  {
    id: 'd4-act2',
    degree: 4,
    cue: 'act2',
    lines: [
      [
        'midi',
        'Il a cligné. Voilà ce que je sais, et que vous ne savez pas. On tombe d’un mur, et le ciel cligne.',
      ],
      ['voix', 'C’est vrai.'],
      ['heros', 'Et ensuite ?'],
      [
        'voix',
        'Ensuite, lui, il a fermé les yeux. Il n’a pas vu la suite. Personne n’a vu la suite, sauf moi.',
      ],
    ],
  },
  {
    id: 'd4-act3',
    degree: 4,
    cue: 'act3',
    lines: [
      ['voix', 'Un détail, avec cinq doigts. Vous vous souvenez ?'],
      ['heros', 'La main, au bout. Ouverte.'],
      ['voix', 'Elle n’est pas ouverte. Regardez mieux, cette fois. Elle est arrondie.'],
    ],
  },
  // Cinq
  {
    id: 'd5-depart',
    degree: 5,
    cue: 'depart',
    lines: [
      ['voix', 'Il a mis une veste propre.'],
      ['heros', 'Il vient chercher sa réponse.'],
      [
        'voix',
        'Alors il faut que je vous la donne à vous d’abord. Que je m’entraîne. J’avais un bras sur le soleil, et un enfant qui tombait.',
      ],
      ['heros', '…'],
      ['voix', 'Je n’ai que deux bras. L’autre servait à tenir debout.'],
    ],
  },
  {
    id: 'd5-act2',
    degree: 5,
    cue: 'act2',
    lines: [
      ['midi', 'Dites-moi seulement s’il a eu peur.'],
      ['heros', 'Il demande si le petit a eu peur.'],
      ['voix', 'Il riait. Il a ri jusqu’en bas. Il croyait que c’était moi, le jeu.'],
      ['heros', 'Il riait.'],
      ['midi', 'Vous mentez très bien. Continuez à rouler.'],
    ],
  },
  {
    id: 'd5-idle',
    degree: 5,
    cue: 'idle',
    lines: [
      ['heros', 'Vous avez lâché le soleil.'],
      ['voix', 'Oui.'],
      ['heros', 'Le jour s’est arrêté. Il fait nuit pour la moitié du monde depuis trente ans.'],
      [
        'voix',
        'Oui. Je sais compter, moi aussi. C’était un, d’un côté, et tout le monde, de l’autre. J’ai compté après.',
      ],
    ],
  },
  {
    id: 'd5-act3',
    degree: 5,
    cue: 'act3',
    lines: [
      ['heros', 'Vous l’avez eu ?'],
      ['voix', 'Demandez-moi autre chose.'],
      ['heros', 'Vous l’avez rattrapé, oui ou non ?'],
      ['voix', 'Avancez jusqu’à la main. Et ne criez pas, en arrivant. S’il vous plaît. Il dort.'],
    ],
  },
];
