/**
 * Survie : ce qui attend l'équipe dans chaque lieu de la carte de route. Ce sont des événements
 * comme les autres (events.ts), que l'on ne tire jamais au hasard. L'autel n'y est pas : il ouvre
 * directement le choix d'un pacte.
 */
import type { EventDef } from './events.ts';
import type { PlaceKind } from './region.ts';

export const PLACE_EVENTS: readonly EventDef[] = [
  {
    id: 'lieu-marchand',
    image: 'marchand',
    title: 'Marchand ambulant',
    text: 'Sa charrette grince, sa mule soupire, ses prix sont ronds. « Je ne repasserai pas. Moi non plus, je n’aime pas la région. »',
    choices: [
      {
        label: 'Premier article',
        cost: { ware: 0 },
        stay: true,
        success: { text: '« Excellent choix. Ils le sont tous. »', gift: 0 },
      },
      {
        label: 'Deuxième article',
        cost: { ware: 1 },
        stay: true,
        success: { text: '« Vous avez l’œil. L’autre aussi, j’imagine. »', gift: 1 },
      },
      {
        label: 'Troisième article',
        cost: { ware: 2 },
        stay: true,
        success: { text: '« Celui-là, je l’aurais gardé. »', gift: 2 },
      },
      {
        label: 'Reprendre la route',
        success: {
          text: 'La mule soupire une dernière fois. La charrette disparaît avant le bruit.',
        },
      },
    ],
  },
  {
    id: 'lieu-campement',
    image: 'fievre',
    title: 'Campement',
    text: 'Un cercle de pierres noircies, du bois sec, un ruisseau. Quelqu’un a laissé une couverture pliée, comme on laisse un mot.',
    choices: [
      {
        label: 'Dormir jusqu’à midi',
        calm: true,
        success: {
          text: 'Personne ne sonne l’alarme. Au réveil, il manque une douleur à chacun.',
          rest: true,
        },
      },
      {
        label: 'Recoudre, panser, bander',
        success: {
          text: 'On serre les dents, puis les nœuds. Demain, il n’en restera que des histoires.',
          cure: true,
          item: { id: 'elixir-vie-inferieur', qty: 1 },
        },
      },
      {
        label: 'Veiller et raconter',
        success: {
          text: 'Les mêmes histoires, en mieux. Le feu tient jusqu’à l’aube, vous aussi.',
          scars: ['inspire', 'aguerri'],
        },
      },
    ],
  },
  {
    id: 'lieu-forge',
    image: 'forgeron',
    title: 'La forge abandonnée',
    text: 'Les braises vivent encore sous la cendre. Sur l’enclume, un ouvrage en cours, posé là par quelqu’un qui comptait revenir.',
    choices: [
      {
        label: 'Finir son ouvrage',
        success: { text: 'Trois coups, et la rune prend. Vous saluez l’enclume.', gift: 'rune' },
      },
      {
        label: 'Forger pour le cœur',
        success: {
          text: 'Des cerclages épais comme le bras. Le cœur en battra plus fort.',
          heartUp: true,
          pieces: 4,
        },
      },
      {
        label: 'Tremper une lame dans le froid',
        check: 'crafting',
        hard: 2,
        crit: {
          text: 'Elle chante en sortant de l’eau. Vous n’en ferez pas deux comme celle-là.',
          gift: 'rune',
          heartUp: true,
          pieces: 6,
        },
        success: {
          text: 'Du premier coup. L’apprenti que vous étiez n’en reviendrait pas.',
          gift: 'rune',
          pieces: 8,
        },
        failure: { text: 'Elle se fend d’un bruit sec. Votre main aussi.', scars: ['main'] },
      },
      {
        label: 'Ramasser la ferraille',
        success: { text: 'De quoi faire des clous jusqu’à l’hiver.', pieces: 10 },
      },
    ],
  },
  {
    id: 'lieu-carriere',
    image: 'cache',
    title: 'La carrière',
    text: 'Des blocs déjà taillés, des poutres sous une bâche, des treuils graissés. Les ouvriers ont fui avant de se servir.',
    choices: [
      {
        label: 'Charger plus que de raison',
        check: 'athletics',
        success: { text: 'La charrette proteste jusqu’aux murs. Elle tient.', pieces: 24 },
        failure: {
          text: 'La charrette tient. C’est vous qui lâchez.',
          pieces: 8,
          scars: ['cote'],
        },
      },
      {
        label: 'Ouvrir une nouvelle veine',
        check: 'crafting',
        success: {
          text: 'La roche se fend droit. Il y en aura pour des jours.',
          pieces: 8,
          scars: ['filon'],
        },
        failure: { text: 'La roche se fend de travers.', pieces: 6 },
      },
      {
        label: 'Prendre ce qui est sous la bâche',
        success: { text: 'Bien rangé, bien sec, bien à vous.', pieces: 14 },
      },
    ],
  },
  {
    id: 'lieu-hameau',
    image: 'refugies',
    title: 'Le hameau',
    text: 'Six maisons et un puits. On vous regarde par les volets, puis par les portes, puis on vous apporte à boire.',
    choices: [
      {
        label: 'Lever des volontaires',
        success: {
          text: 'Deux jeunes sortent du rang. Leur mère leur ajuste le col, longtemps.',
          guards: 2,
        },
      },
      {
        label: 'Demander qui sait se battre',
        success: {
          text: 'On vous désigne la dernière maison. « Elle ne se déplace pas pour rien. Mais pour moins cher, oui. »',
          voucher: true,
          gold: 10,
        },
      },
      {
        label: 'Parler sur la place',
        check: 'diplomacy',
        success: {
          text: 'On vous écoute, puis on ouvre les greniers.',
          provisions: 2,
          scars: ['ferveur', 'bon-renom'],
        },
        failure: { text: 'On vous écoute. Puis on referme les volets.', provisions: 1 },
      },
      {
        label: 'Accepter à boire, et repartir',
        success: { text: 'Avec du pain et du fromage pour la route.', provisions: 2 },
      },
    ],
  },
  {
    id: 'lieu-repaire',
    image: 'champion',
    title: 'Le repaire',
    text: 'Des os devant, de la fumée derrière, des ronflements au milieu. Et tout au fond, quelque chose qui brille sans qu’on l’éclaire.',
    choices: [
      {
        label: 'Entrer sans bruit',
        check: 'stealth',
        crit: {
          text: 'Vous repartez avec le trésor, et avec les clés de la grille. Fermée à double tour.',
          relic: true,
          boons: ['affaiblis'],
        },
        success: { text: 'Le ronflement du milieu n’a pas changé de note.', relic: true },
        failure: {
          text: 'Le ronflement du milieu s’arrête.',
          relic: true,
          boons: ['renforces'],
          scars: ['cote'],
        },
      },
      {
        label: 'Entrer en hurlant',
        success: {
          text: 'La surprise dure le temps qu’il faut. Leur colère durera plus longtemps.',
          relic: true,
          boons: ['renforces'],
        },
      },
      {
        label: 'Ne réveiller personne',
        success: { text: 'Une bourse traînait près de l’entrée. Elle ne traîne plus.', gold: 15 },
      },
    ],
  },
  {
    id: 'lieu-tour',
    image: 'eclaireurs',
    title: 'La tour de guet',
    text: 'Cent douze marches, dont quatre manquent. En haut, tout le pays, et la poussière d’une armée en marche.',
    choices: [
      {
        label: 'Dresser la carte de tout ce que l’on voit',
        success: {
          text: 'Vous dessinez jusqu’à la nuit. Vous savez maintenant où ils passeront.',
          reveal: 3,
          boons: ['affaiblis'],
        },
      },
      {
        label: 'Y laisser des guetteurs',
        success: {
          text: 'Un feu par danger, deux feux par grand danger. Ils ont pris beaucoup de bois.',
          reveal: 2,
          scars: ['guetteurs'],
        },
      },
    ],
  },
  {
    id: 'lieu-bibliotheque',
    image: 'spectre',
    title: 'La bibliothèque engloutie',
    text: 'L’eau a pris le premier étage et respecté le second. Un registre des emprunts est ouvert, avec une plume, et une amende à votre nom.',
    choices: [
      {
        label: 'Emprunter des parchemins',
        success: { text: 'Vous signez. L’amende double toute seule.', gift: 'scrolls' },
      },
      {
        label: 'Étudier le rayon interdit',
        check: 'arcana',
        crit: {
          text: 'Le livre se referme quand vous l’avez compris. Il a l’air fier de vous.',
          gift: 'scrolls',
          scars: ['inspire', 'elan'],
          heroPoint: true,
        },
        success: {
          text: 'Trois pages, une nuit, une idée qui ne vous quittera plus.',
          scars: ['inspire'],
          gift: 'scrolls',
        },
        failure: { text: 'C’est le livre qui vous a lu.', scars: ['cauchemars'] },
      },
      {
        label: 'Payer l’amende en silence',
        success: {
          text: 'La plume s’incline. Quelque chose vous accompagne jusqu’à la porte.',
          heroPoint: true,
        },
      },
    ],
  },
  {
    id: 'lieu-caveau',
    image: 'coffre',
    title: 'Le caveau scellé',
    text: 'Une porte de bronze sans gonds ni poignée. Juste une serrure, polie par des siècles de gens déçus.',
    choices: [
      {
        label: 'Tourner la clé',
        cost: { keys: 1 },
        success: {
          text: 'Un déclic, un souffle froid, et trois siècles d’économies.',
          relic: true,
          gold: 60,
        },
      },
      {
        label: 'Arracher la porte',
        check: 'athletics',
        hard: 5,
        success: {
          text: 'Le bronze plie en hurlant. Les gens déçus sont vengés.',
          relic: true,
          gold: 60,
        },
        failure: { text: 'La porte n’a rien senti.', scars: ['cote'] },
      },
      {
        label: 'Polir la serrure, comme les autres',
        success: { text: 'Elle brille. C’est déjà ça.' },
      },
    ],
  },
  // Les surprises d'un lieu inconnu.
  {
    id: 'inconnu-cache',
    image: 'cache',
    title: 'Une cache de contrebandiers',
    text: 'Sous un faux buisson, des caisses numérotées. La douze manque. La treize fait un drôle de bruit.',
    choices: [
      {
        label: 'Chercher la douze',
        check: 'perception',
        success: { text: 'Elle était sous la treize. Forcément.', key: 1, gold: 40 },
        failure: {
          text: 'Vous trouvez surtout son propriétaire, qui revenait la chercher.',
          gold: 15,
          scars: ['traque'],
        },
      },
      {
        label: 'Prendre la une et filer',
        success: { text: 'Des pièces, et un reçu. Vous gardez les deux.', gold: 30 },
      },
    ],
  },
  {
    id: 'inconnu-embuscade',
    image: 'deserteur',
    title: 'Une embuscade',
    text: 'L’arbre en travers du chemin a été coupé, pas arraché. Vous le remarquez une seconde après les archers.',
    choices: [
      {
        label: 'Plonger dans le fossé',
        check: 'reflex',
        success: { text: 'Ils tirent bien, mais une fois. Leur bourse change de fossé.', gold: 35 },
        failure: { text: 'Le fossé était déjà pris.', scars: ['cote'] },
      },
      {
        label: 'Leur ordonner de lâcher leurs arcs',
        check: 'intimidation',
        success: {
          text: 'Ils lâchent. L’un d’eux demande même s’il peut venir. Avec son arc.',
          expert: 'archer',
        },
        failure: { text: 'Le premier a ri. Les autres ont tiré.', scars: ['fievre'] },
      },
      {
        label: 'Jeter la bourse et courir',
        success: { text: 'Vous courez bien. C’est toujours utile à savoir.', gold: -20 },
      },
    ],
  },
  {
    id: 'inconnu-ermite',
    image: 'eclaireurs',
    title: 'L’ermite',
    text: 'Il parle à une chèvre, puis à vous, sans changer de ton. « Vous avez faim, vous avez peur, et vous avez pris le mauvais chemin. »',
    choices: [
      {
        label: 'Partager votre repas',
        cost: { provisions: 1 },
        success: {
          text: 'Il mange tout, puis dessine le pays entier avec un os.',
          reveal: 4,
          heroPoint: true,
        },
      },
      {
        label: 'Demander à la chèvre',
        check: 'nature',
        success: { text: 'Elle sait des choses. Elle vous montre où il les enterre.', key: 1 },
        failure: {
          text: 'Elle vous a mordu. « Elle ne fait jamais ça », dit-il, déçu.',
          scars: ['main'],
        },
      },
      {
        label: 'Reprendre le mauvais chemin',
        success: { text: 'La chèvre vous suit un moment, puis se lasse.' },
      },
    ],
  },
  {
    id: 'inconnu-cercle',
    image: 'orage',
    title: 'Le cercle de pierres',
    text: 'Douze pierres levées, une couchée. L’herbe ne pousse pas au milieu, et vos dents vibrent un peu.',
    choices: [
      {
        label: 'S’allonger sur la treizième',
        check: 'occultism',
        success: {
          text: 'Le ciel tourne une fois. Vous vous relevez plus léger.',
          scars: ['elan', 'aguerri'],
        },
        failure: { text: 'Le ciel tourne deux fois.', scars: ['marque'] },
      },
      {
        label: 'Prier debout',
        check: 'religion',
        success: {
          text: 'Les pierres se taisent. Vos hommes en parleront longtemps.',
          scars: ['ferveur'],
          heroPoint: true,
        },
        failure: { text: 'Ce n’est pas le bon dieu, ni la bonne heure.', scars: ['cauchemars'] },
      },
      {
        label: 'Contourner le cercle',
        success: { text: 'Dans l’herbe, une pièce. Une seule, très vieille.', gold: 10 },
      },
    ],
  },
  {
    id: 'inconnu-chariot',
    image: 'marchand',
    title: 'Le chariot de vivres',
    text: 'Une roue dans l’ornière, des tonneaux intacts, un cheval qui broute. Le cocher n’a laissé que ses gants.',
    choices: [
      {
        label: 'Charger les vivres',
        success: {
          text: 'Jambon, pommes, et un fromage qui aurait pu rentrer seul.',
          provisions: 3,
        },
      },
      {
        label: 'Démonter le chariot',
        success: { text: 'Bon chêne, bons cercles. Le cheval vous suit.', pieces: 12 },
      },
    ],
  },
  {
    id: 'inconnu-source',
    image: 'autel',
    title: 'La source claire',
    text: 'Elle sort d’une statue sans visage. Des béquilles pendent aux branches, bien rangées, par dizaines.',
    choices: [
      {
        label: 'Y tremper ses plaies',
        success: { text: 'Le froid coupe le souffle, puis la douleur.', cure: true },
      },
      {
        label: 'Remplir les gourdes',
        success: {
          text: 'L’eau garde sa lumière une fois en bouteille.',
          item: { id: 'potion-soins-inferieure', qty: 3 },
        },
      },
    ],
  },
];

export const UNKNOWN_IDS: readonly string[] = PLACE_EVENTS.filter((e) =>
  e.id.startsWith('inconnu-'),
).map((e) => e.id);

/** Événement d'un lieu ; un lieu inconnu en tire un, un autel n'en a pas. */
export function placeEventId(kind: PlaceKind): string | null {
  return kind === 'autel' || kind === 'inconnu' ? null : `lieu-${kind}`;
}
