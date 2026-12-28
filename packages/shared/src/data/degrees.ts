/**
 * Rogue Riders, lot 8 : cinq degrés, ouverts un par un par les victoires. Le cœur bat tous les onze
 * jours, et la Route recommence. Personne ne s'en souvient, sauf votre héros et Monseigneur Midi, qui revient chaque fois plus fort, et plus près de sa question.
 */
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
      'On me dit que vous êtes arrivés jusqu’à lui, plusieurs fois. J’ai ri, et le soir j’ai cassé toute la vaisselle. Trente ans que je dis des noms au soleil, et c’est vous qui trouvez la porte. Comment est-il ? Non. Ne me dites rien. Battez-vous.',
    won: 'Il est quelle heure ?',
    lost: 'J’y étais presque. Vous aussi. Cela nous fait un point commun, mes enfants.',
  },
};

export const degreeDef = (n: number | undefined): DegreeDef | undefined =>
  n && n >= 1 && n <= MAX_DEGREE ? DEGREES[n as Exclude<RoadDegree, 0>] : undefined;
