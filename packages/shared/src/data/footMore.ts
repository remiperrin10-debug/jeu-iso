/**
 * Rogue Riders, lot D : à pied, l'autre endroit de chaque place. Chaque carte a cinq places, et deux
 * endroits possibles par place : on ne tombe presque jamais deux fois sur la même visite.
 */
import type { FootId, FootSpot } from './foot.ts';

const HUSKS = ['eteint-gardien', 'eteint-gardien', 'eteint', 'eteint', 'eteint'] as const;
const GUARDS = ['puits-pavois', 'puits-pavois', 'puits-arbaletrier', 'puits-arbaletrier'] as const;

export const FOOT_MORE: Readonly<Record<FootId, readonly FootSpot[]>> = {
  'pied-convoi': [
    {
      name: 'La cuisine du wagon de tête',
      text: 'Une marmite, douze bols, et une treizième place mise un peu à l’écart. La soupe est froide. Elle n’a pas eu le temps de l’être beaucoup.',
      crans: 0,
      prop: 'chaudron',
      options: [
        {
          id: 'gouter',
          name: 'Goûter la soupe',
          check: { skill: 'fortitude', dc: 18 },
          ok: { text: 'Trop de sel, et juste assez d’affection.', heal: 15 },
          ko: {
            text: 'Quelqu’un avait mis autre chose que du sel. Pas pour vous.',
            harm: { count: 3, sides: 6 },
          },
        },
        {
          id: 'placard',
          name: 'Fouiller les placards en faisant l’inventaire',
          check: { skill: 'perception', dc: 16 },
          ok: {
            text: 'Derrière la farine, la caisse des repas. Tout le monde a cotisé.',
            gold: 18,
          },
          ko: { text: 'De la farine. Beaucoup de farine. Elle est à vous.', gold: 4 },
        },
      ],
    },
    {
      name: 'Les couchettes',
      text: 'Vingt lits superposés, faits au carré. Sur chaque oreiller, une chaussure. Une seule.',
      crans: 1,
      prop: 'sac',
      options: [
        {
          id: 'paires',
          name: 'Chercher l’autre chaussure',
          check: { skill: 'perception', dc: 20 },
          ok: { text: 'Elles sont toutes sous le plancher, avec les économies.', gold: 32 },
          crit: {
            text: 'Sous le plancher, les économies, et une boîte à musique qui n’a jamais servi.',
            gold: 32,
            card: 1,
          },
          ko: { text: 'On en trouve une. Elle est à vous. Depuis quand ?', gold: 8 },
        },
        {
          id: 'dormir',
          name: 'S’allonger, juste une minute',
          ok: {
            text: 'C’était une heure. On ne s’était pas senti aussi bien depuis longtemps.',
            heal: 25,
          },
        },
      ],
    },
    {
      name: 'L’atelier du bout',
      text: 'Un établi, un étau, et dans l’étau, une main de fer qui serre encore quelque chose.',
      crans: 0,
      prop: 'treuil',
      options: [
        {
          id: 'desserrer',
          name: 'Desserrer les doigts, un par un',
          check: { skill: 'crafting', dc: 18 },
          ok: {
            text: 'Au creux de la paume, une pièce de rechange, polie à force d’attendre.',
            works: 5,
          },
          crit: {
            text: 'La paume s’ouvre d’elle-même au troisième doigt. Elle vous serre la main, ensuite.',
            works: 5,
            thing: true,
          },
          ko: {
            text: 'Le quatrième doigt n’était pas d’accord.',
            works: 2,
            harm: { count: 2, sides: 6 },
          },
        },
        {
          id: 'reparer',
          name: 'Se servir de l’établi, tant qu’on y est',
          cost: { works: 1 },
          ok: {
            text: 'Un bon établi ne se refuse pas. Celui-ci tend presque les outils.',
            wagon: 20,
          },
        },
      ],
    },
    {
      name: 'La roue qui tourne',
      text: 'Une roue couchée, à demi dans le sable, qui tourne toute seule. Elle ralentit quand on la regarde.',
      crans: 0,
      prop: 'debris',
      options: [
        {
          id: 'arreter',
          name: 'L’arrêter à deux mains',
          check: { skill: 'athletics', dc: 18 },
          ok: {
            text: 'Elle s’arrête. Le vent aussi. On démonte vite, avant qu’ils ne changent d’avis.',
            works: 6,
          },
          ko: {
            text: 'Elle vous emporte sur trois mètres, et ce qui la faisait tourner sort voir.',
            fight: ['bete-sables', 'bete-sables'],
            spoils: { text: 'La roue est à vous. Elle ne tourne plus.', works: 7 },
          },
        },
        {
          id: 'pousser',
          name: 'La relancer',
          check: { skill: 'nature', dc: 16 },
          ok: {
            text: 'Elle part vers l’ouest, toute droite. On n’a plus qu’à suivre la trace.',
            lead: 1,
          },
          ko: {
            text: 'Elle fait le tour de vous, et se recouche. On y a passé un moment.',
            works: 1,
          },
        },
      ],
    },
    {
      name: 'Le harnais plié',
      text: 'Le harnais de l’autre bête. Le cuir est usé aux mêmes endroits que celui de Grand-Mère.',
      crans: 0,
      prop: 'etendard',
      options: [
        {
          id: 'apporter',
          name: 'Le lui apporter',
          ok: {
            text: 'Elle le renifle très longtemps. Puis elle pose la tête dessus, et ne bouge plus jusqu’au départ.',
            tender: true,
            beast: 10,
          },
        },
        {
          id: 'boucles',
          name: 'Prendre les boucles, sans rien dire',
          check: { skill: 'stealth', dc: 18 },
          ok: { text: 'De l’argent, sous la crasse. Personne n’a rien vu.', gold: 22 },
          ko: {
            text: 'Elle a levé la tête, là-bas. Elle vous regarde. On repose tout.',
            beast: -5,
          },
        },
      ],
    },
  ],
  'pied-puits': [
    {
      name: 'La voix du puits',
      text: 'On ne l’a pas encore touché, et le seau descend déjà. Quelqu’un, en bas, le remplit. Il a l’air pressé.',
      crans: 0,
      prop: 'puits',
      options: [
        {
          id: 'crier',
          name: 'Demander si tout va bien',
          check: { skill: 'diplomacy', dc: 18 },
          ok: {
            text: '« Très bien, merci, c’est ma pause. » Le seau remonte avec l’eau, et un pourboire. À l’envers, mais un pourboire.',
            heal: 10,
            gold: 12,
          },
          ko: { text: '« On n’a pas le droit de parler. » Il coupe la corde.', heal: 5 },
        },
        {
          id: 'corde',
          name: 'Lui envoyer une corde plus longue',
          cost: { works: 1 },
          ok: {
            text: 'Il sort, il cligne des yeux, il signe vos papiers au nom de la Compagnie, et s’en va à pied.',
            guard: true,
          },
        },
      ],
    },
    {
      name: 'La salle d’attente',
      text: 'Des bancs, un guichet fermé, un distributeur de numéros. Vous tirez le 8. On appelle le 7 depuis onze ans.',
      crans: 0,
      prop: 'lanterne',
      options: [
        {
          id: 'sept',
          name: 'Répondre « présent » pour le 7',
          check: { skill: 'deception', dc: 18 },
          ok: {
            text: 'Le guichet s’ouvre. On vous remet ce qui l’attendait, avec les intérêts.',
            gold: 28,
          },
          ko: {
            text: '« Vous n’avez pas une tête de 7. » On note votre vrai nom.',
            rep: ['compagnie', -1],
            gold: 4,
          },
        },
        {
          id: 'monter',
          name: 'Emmener l’employé du guichet',
          ok: {
            text: 'Il baisse le rideau, plie le guichet, et demande s’il y a un formulaire pour monter.',
            passenger: 'percepteur',
          },
        },
      ],
    },
    {
      name: 'La cage d’en face',
      text: 'La cage est ouverte. Son occupant est assis devant, la clé à la main. « Dedans, j’étais nourri. »',
      crans: 0,
      prop: 'herse',
      options: [
        {
          id: 'nourrir',
          name: 'Lui promettre deux repas par jour',
          cost: { gold: 8 },
          ok: {
            text: 'Il ferme la cage à clé derrière lui. Par politesse.',
            passenger: 'braconnier',
          },
        },
        {
          id: 'cle',
          name: 'Lui racheter la clé, au culot',
          check: { skill: 'intimidation', dc: 18 },
          ok: {
            text: 'Elle ouvre aussi la réserve, derrière. Il l’ignorait. Ou il attendait qu’on demande.',
            works: 6,
          },
          ko: {
            text: 'Il souffle dans un sifflet que l’on n’avait pas vu.',
            fight: GUARDS,
            spoils: { text: 'La clé, le sifflet, et la réserve.', works: 6, gold: 10 },
          },
        },
      ],
    },
    {
      name: 'La pesée',
      text: 'Une balance énorme, pour les chariots. Le cadran marque déjà votre poids, à l’once près. Personne n’est monté dessus.',
      crans: 1,
      prop: 'treuil',
      options: [
        {
          id: 'demonter',
          name: 'La démonter, pendant qu’elle compte',
          check: { skill: 'crafting', dc: 20 },
          ok: {
            text: 'Le cuivre, les ressorts, et un contrepoids en forme de percepteur.',
            works: 8,
          },
          ko: { text: 'Elle sonne. On garde les ressorts.', works: 3, rep: ['compagnie', -1] },
        },
        {
          id: 'regler',
          name: 'La régler honnêtement, pour les suivants',
          ok: {
            text: 'Les suivants le sauront. Il y en a déjà un, derrière vous, qui pleure un peu.',
            rep: ['deteles', 1],
            heroPoint: true,
          },
        },
      ],
    },
    {
      name: 'Le tonneau des plaintes',
      text: 'Un tonneau fendu d’une fente, marqué « Réclamations ». Il est plein. Il y a une queue pour le vider, d’une personne, endormie.',
      crans: 0,
      prop: 'baril',
      options: [
        {
          id: 'lire',
          name: 'Lire les plaintes',
          check: { skill: 'society', dc: 16 },
          ok: {
            text: 'L’une d’elles explique, avec un plan, comment éviter le prochain péage.',
            lead: 1,
          },
          crit: {
            text: 'Un plan, et une plainte si bien écrite que l’on apprend quelque chose.',
            lead: 1,
            card: 1,
          },
          ko: {
            text: 'Quarante fois la même. C’est la vôtre. Vous ne l’avez pas encore écrite.',
            gold: 2,
          },
        },
        {
          id: 'payer',
          name: 'Payer le dormeur pour sa place',
          cost: { gold: 10 },
          ok: {
            text: 'Il se réveille, il compte, il vous laisse son tour et son oreiller. Il y avait quelque chose dans l’oreiller.',
            thing: true,
          },
        },
      ],
    },
  ],
  'pied-cote': [
    {
      name: 'La cicatrice',
      text: 'L’os a été cassé, puis ressoudé, il y a très longtemps. Quelqu’un avait donc eu le temps de s’en occuper.',
      crans: 1,
      prop: 'lanterne',
      options: [
        {
          id: 'suivre',
          name: 'Suivre la soudure du doigt',
          check: { skill: 'medicine', dc: 18 },
          ok: {
            text: 'Du beau travail. Au bout, le soigneur a laissé sa trousse, et sa signature.',
            heal: 15,
            card: 1,
          },
          ko: {
            text: 'La cicatrice tire encore, par temps sec.',
            harm: { count: 2, sides: 6 },
            lead: 1,
          },
        },
        {
          id: 'gratter',
          name: 'Gratter ce qui dépasse',
          check: { skill: 'crafting', dc: 16 },
          ok: { text: 'De la braise en croûte, vieille et douce. Elle brûle lentement.', lead: 1 },
          ko: {
            text: 'On n’aurait pas dû tirer sur le fil.',
            lead: 1,
            harm: { count: 1, sides: 8 },
          },
        },
      ],
    },
    {
      name: 'Les chaussures',
      text: 'Trente paires, alignées face à l’ouest, bien lacées. Les pas partent de là, et ne reviennent pas.',
      crans: 0,
      prop: 'sac',
      options: [
        {
          id: 'suivre',
          name: 'Suivre les pas',
          check: { skill: 'perception', dc: 18 },
          ok: {
            text: 'Ils vont tout droit, eux. On gagne une bonne heure à leur faire confiance.',
            lead: 1,
          },
          ko: {
            text: 'Les pas s’arrêtent. Ceux qui les ont faits aussi.',
            fight: HUSKS,
            spoils: { text: 'On leur rend leurs chaussures. Ils laissent leur bourse.', gold: 22 },
          },
        },
        {
          id: 'semelles',
          name: 'Regarder sous les semelles',
          check: { skill: 'stealth', dc: 18 },
          ok: {
            text: 'C’est là qu’on cache l’argent du retour. Ils n’en ont pas eu besoin.',
            gold: 24,
          },
          ko: {
            text: 'Une paire vous donne un coup de pied. Elle avait raison.',
            harm: { count: 1, sides: 10 },
            gold: 8,
          },
        },
      ],
    },
    {
      name: 'Le lit',
      text: 'Un lit de fer, au milieu de rien, avec de vrais draps. Une pancarte : « Réservé ».',
      crans: 0,
      prop: 'debris',
      options: [
        {
          id: 'border',
          name: 'Le border, et laisser une braise au pied',
          cost: { lead: 1 },
          ok: {
            text: 'Le sol soupire, sous le lit, sous vous, sous tout. Il y a longtemps que personne n’avait bordé quelqu’un d’aussi grand.',
            heroPoint: true,
            heal: 12,
          },
        },
        {
          id: 'ressorts',
          name: 'Emporter les ressorts',
          check: { skill: 'crafting', dc: 16 },
          ok: { text: 'Huit ressorts parfaits. Ils grincent encore un peu, d’habitude.', works: 5 },
          ko: {
            text: 'Il se referme. C’était un lit pliant.',
            works: 2,
            harm: { count: 2, sides: 6 },
          },
        },
      ],
    },
    {
      name: 'L’arbre aux clochettes',
      text: 'Un arbre mort couvert de clochettes. Il n’y a pas de vent. Elles sonnent l’une après l’autre, comme si quelqu’un descendait.',
      crans: 0,
      prop: 'arbre-mort',
      options: [
        {
          id: 'attendre',
          name: 'Attendre qu’il ait fini de descendre',
          check: { skill: 'will', dc: 18 },
          ok: {
            text: 'La dernière clochette sonne à votre hauteur. On vous met quelque chose dans la main.',
            thing: true,
          },
          ko: {
            text: 'Il n’était pas seul dans l’arbre.',
            fight: ['eteint-porteur', 'eteint-gardien', 'eteint'],
            spoils: {
              text: 'Les clochettes se taisent. On en garde une, et le reste.',
              thing: true,
              lead: 1,
            },
          },
        },
        {
          id: 'decrocher',
          name: 'En décrocher une poignée',
          ok: {
            text: 'Du bronze, léger, bien accordé. Les autres se sont tues par discrétion.',
            works: 3,
          },
        },
      ],
    },
    {
      name: 'Le camp des tailleurs d’os',
      text: 'Trois hommes, des scies, un feu. Ils débitent le dieu en tranches régulières. Ils ont l’air d’y prendre soin.',
      crans: 0,
      prop: 'etendard',
      options: [
        {
          id: 'acheter',
          name: 'Leur acheter une tranche',
          cost: { gold: 12 },
          ok: {
            text: 'Coupée dans l’épaisseur, emballée, pesée large. « C’est pour offrir ? »',
            lead: 2,
          },
        },
        {
          id: 'chasser',
          name: 'Leur dire que ça ne se fait pas',
          check: { skill: 'religion', dc: 18 },
          ok: {
            text: 'Ils posent leurs scies. Le plus vieux demande, très bas, si l’on peut recoller.',
            rep: ['eteints', 1],
            lead: 1,
          },
          ko: {
            text: '« Et avec quoi on nourrit les petits, mon bon monsieur ? » Il a une grande scie.',
            harm: { count: 3, sides: 6 },
          },
        },
      ],
    },
  ],
  'pied-relais': [
    {
      name: 'Le garde-manger',
      text: 'Une porte épaisse, intacte. Derrière, tout a cuit en même temps que le reste. Cela sent merveilleusement bon, et l’on s’en veut.',
      crans: 0,
      prop: 'caisses',
      options: [
        {
          id: 'manger',
          name: 'Manger, et s’en vouloir ensuite',
          ok: {
            text: 'Le jambon était parfait. On ne le dira pas aux Dételés.',
            heal: 20,
            rep: ['deteles', -1],
          },
        },
        {
          id: 'trier',
          name: 'Trier ce qui se vend',
          check: { skill: 'society', dc: 18 },
          ok: {
            text: 'Trois meules, un tonneau, du sel fin. Le sel fin n’a pas de prix, donc on lui en trouve un.',
            gold: 24,
          },
          ko: { text: 'Tout ce qui se vend a fondu. Tout ce qui a fondu colle.', gold: 6 },
        },
      ],
    },
    {
      name: 'Le piano',
      text: 'Il a brûlé d’un seul côté. Les graves marchent encore. Quelqu’un joue, d’une main, sans être là.',
      crans: 0,
      prop: 'coffre',
      options: [
        {
          id: 'jouer',
          name: 'Jouer l’autre main',
          check: { skill: 'diplomacy', dc: 18 },
          ok: {
            text: 'On finit le morceau. Le couvercle s’ouvre, tout seul : la recette de la soirée.',
            gold: 20,
            heroPoint: true,
          },
          ko: {
            text: 'On n’est pas dans le ton. On vous rabat le couvercle sur les doigts.',
            harm: { count: 2, sides: 6 },
            gold: 8,
          },
        },
        {
          id: 'cordes',
          name: 'Prendre les cordes graves',
          check: { skill: 'crafting', dc: 16 },
          ok: {
            text: 'Elles tiennent un wagon, celles-là. Elles chantent dans les descentes.',
            works: 5,
          },
          ko: { text: 'Le do s’est défendu.', works: 2, harm: { count: 1, sides: 8 } },
        },
      ],
    },
    {
      name: 'Le prêche',
      text: 'Un homme en robe brûlée prêche à des sacs d’avoine. Il fait les réponses lui-même, en changeant de place.',
      crans: 0,
      prop: 'debris',
      options: [
        {
          id: 'amen',
          name: 'Faire une réponse',
          ok: {
            text: 'Il s’arrête net. On ne lui avait jamais répondu. Il descend de l’estrade, et prend son sac.',
            passenger: 'precheur',
          },
        },
        {
          id: 'avoine',
          name: 'Prendre les fidèles',
          check: { skill: 'stealth', dc: 18 },
          ok: {
            text: 'Trois sacs, pendant le sermon. Grand-Mère se convertit aussitôt.',
            beast: 25,
          },
          ko: {
            text: '« Ils partent avant la fin ! » D’autres, dehors, l’ont entendu.',
            fight: ['zenith-lancier', 'zenith-lancier', 'zenith-cavalier', 'zenith-cavalier'],
            spoils: { text: 'L’avoine, et la quête du jour.', beast: 20, gold: 20 },
          },
        },
      ],
    },
    {
      name: 'La chambre 6',
      text: 'La seule porte encore debout. Un carton : « Ne pas déranger ». Derrière, une femme parle à quelqu’un qui ronfle, et personne ne ronfle.',
      crans: 0,
      prop: 'porte-fermee',
      options: [
        {
          id: 'frapper',
          name: 'Frapper doucement',
          ok: {
            text: '« Il dort », dit-elle. Puis elle écoute. « Non. Il ne dort plus. » Elle prend son manteau.',
            passenger: 'veuve',
          },
        },
        {
          id: 'serrure',
          name: 'Regarder par la serrure de la chambre 7',
          check: { skill: 'perception', dc: 18 },
          ok: {
            text: 'Quelqu’un y a tout laissé, pour courir plus vite. On court moins vite, on prend tout.',
            thing: true,
          },
          ko: {
            text: 'Un œil. On se recule en même temps.',
            harm: { count: 1, sides: 8 },
            gold: 5,
          },
        },
      ],
    },
    {
      name: 'La table dressée',
      text: 'Dans la cour, une table pour six, nappe blanche, pas un grain de suie. Le menu est écrit à la main. Le plat du jour, c’est « vous verrez ».',
      crans: 1,
      prop: 'lanterne',
      options: [
        {
          id: 'asseoir',
          name: 'S’asseoir, et voir',
          check: { skill: 'will', dc: 18 },
          ok: {
            text: 'On ne voit rien. On mange quand même. En se levant, on est plus lourd, et plus léger.',
            heal: 20,
            card: 2,
          },
          ko: {
            text: 'Le service est assuré par la maison. Toute la maison.',
            fight: ['eteint-gardien', 'eteint-gardien', 'eteint-gardien', 'eteint'],
            spoils: { text: 'On débarrasse. L’argenterie en était.', gold: 32 },
          },
        },
        {
          id: 'pourboire',
          name: 'Laisser un pourboire, et s’en aller',
          cost: { gold: 6 },
          ok: {
            text: 'La chaise se recule toute seule pour vous laisser passer. On vous souhaite bonne route, et la route s’en souvient.',
            heroPoint: true,
          },
        },
      ],
    },
  ],
};
