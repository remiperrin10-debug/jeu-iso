/**
 * Rogue Riders, lots 5 et D : descendre à pied. Quatre petites cartes, cinq places à voir sur chacune,
 * et deux endroits possibles par place (l'autre moitié est dans footMore.ts).
 * Chaque endroit propose des choix, avec leurs chances et leurs effets ; les plus longs coûtent un
 * cran d'avance sur la nuit.
 */
import type { EventCheck } from '../survival/events.ts';
import { FOOT_MORE } from './footMore.ts';
import type { CureId } from './cures.ts';
import type { DrillId } from './drills.ts';
import type { RoadCardId } from './roadCards.ts';
import type { PassengerId } from './passengers.ts';
import type { FindId } from './roadFinds.ts';
import type { FactionId } from './scenes.ts';

export type FootId = 'pied-convoi' | 'pied-puits' | 'pied-cote' | 'pied-relais';

/** Ce qui arrive, avec la phrase qui le raconte. */
export interface FootFx {
  text: string;
  /** Pièces d'or. */
  gold?: number;
  works?: number;
  /** Crans rendus ou perdus. */
  lead?: number;
  /** PV rendus à toute l'équipe (négatif : perdus). */
  heal?: number;
  /** Dégâts à qui a essayé. */
  harm?: { count: number; sides: number };
  /** PV rendus à Grand-Mère, à chaque wagon. */
  beast?: number;
  wagon?: number;
  tender?: boolean;
  heroPoint?: boolean;
  rep?: readonly [FactionId, number];
  /** Une seconde faction, qui l'apprend aussi. */
  also?: readonly [FactionId, number];
  /** Une histoire avance (data/roadEvents.ts). */
  flag?: string;
  /** Le prochain combat aura un ennemi (ou un char) de plus. */
  trouble?: boolean;
  /** Un garde de plus, ou un wagon d'occasion. */
  guard?: boolean;
  oldWagon?: boolean | 'new';
  passenger?: PassengerId;
  /** Une carte de cette rareté, tirée au sort ; un objet ou une arme ; un objet unique. */
  card?: 1 | 2 | 3;
  thing?: boolean;
  find?: FindId;
  /** Cette carte-là ; des soins pour la réserve ; des leçons pour qui agit. */
  give?: RoadCardId;
  cures?: readonly [CureId, number];
  drill?: readonly DrillId[];
  /** Dans une aventure : la suite est plus facile (DD), ou l'on a remarqué quelque chose. */
  ease?: number;
  mark?: string;
  /** Ceux qui sortent de l'ombre : on se bat, puis on touche `spoils`. */
  fight?: readonly string[];
  spoils?: Omit<FootFx, 'fight' | 'spoils'>;
}

export interface FootOption {
  id: string;
  name: string;
  /** `lead` : en crans. */
  cost?: { works?: number; gold?: number; lead?: number };
  check?: { skill: EventCheck; dc: number };
  ok: FootFx;
  crit?: FootFx;
  ko?: FootFx;
  fumble?: FootFx;
}

export interface FootSpot {
  name: string;
  text: string;
  /** Crans que prend cet endroit. */
  crans: 0 | 1;
  /** Objet dessiné sur place (images/decor). */
  prop: string;
  options: readonly FootOption[];
}

export interface FootMap {
  id: FootId;
  name: string;
  summary: string;
  intro: string;
  /**
   * . sable ; , broussaille ; : terrain meuble ; ~ eau ; r rocher ; c caisses ; W planches basses ;
   * # mur ; _ plancher ; P dalles ; b os ; R falaise ; S départ ; 1 à 5 endroits à voir
   */
  plan: readonly string[];
  spots: readonly FootSpot[];
}

const HUSKS = ['eteint-gardien', 'eteint-gardien', 'eteint', 'eteint', 'eteint'] as const;

const BASE: Readonly<Record<FootId, FootMap>> = {
  'pied-convoi': {
    id: 'pied-convoi',
    name: 'Le Convoi mort',
    summary: 'Trois wagons couchés dans le sable. Quelqu’un a refermé les portes de l’extérieur.',
    intro:
      'Trois wagons, à demi enterrés. La bête qui les tirait n’est plus là, mais son harnais est posé bien à plat, comme on plie un vêtement.',
    plan: [
      'RRRRRRRRRRRRRRRRRRRRRRRRRR',
      'RRRR..,....r.....,...RRRRR',
      'RR.....................RRR',
      'R..WWWWWW.....WWWWWWW....R',
      'R..W____W..r..W_____W....R',
      'R..W_1__W.....W___2_W..r.R',
      'R..W____W.....W_____W....R',
      'R..WW__WW.....WWW__WW...,R',
      'R....,.....c............,R',
      'R.r........5......r......R',
      'R.......c..............c.R',
      'R...WWWWWW......,...:::..R',
      'R...W___3W.........::4::.R',
      'R...W____W....r....:::::.R',
      'R...WW__WW...............R',
      'R....,........S.......,..R',
      'RR.....r............r..RRR',
      'RRRRRRRRRRRRRRRRRRRRRRRRRR',
    ],
    spots: [
      {
        name: 'La fournaise du wagon de tête',
        text: 'La porte est tiède. Il reste de la braise dedans, et quelque chose qui respire autour.',
        crans: 0,
        prop: 'chaudron',
        options: [
          {
            id: 'pinces',
            name: 'La sortir avec les pinces',
            check: { skill: 'crafting', dc: 18 },
            ok: { text: 'Deux morceaux gros comme le poing.', lead: 1 },
            crit: { text: 'Toute la charge vient d’un bloc, sans une étincelle.', lead: 1 },
            ko: {
              text: 'La grille cède. Un morceau, et des cloques.',
              lead: 1,
              harm: { count: 2, sides: 6 },
            },
          },
          {
            id: 'main',
            name: 'Y mettre la main, vite',
            check: { skill: 'reflex', dc: 20 },
            ok: { text: 'Plus vite que la douleur.', lead: 1 },
            ko: { text: 'Moins vite que la douleur.', lead: 1, harm: { count: 4, sides: 6 } },
          },
        ],
      },
      {
        name: 'Le wagon-coffre',
        text: 'Une caisse de fer, boulonnée au plancher. Le cadenas a la forme d’un visage qui dort.',
        crans: 1,
        prop: 'coffre',
        options: [
          {
            id: 'forcer',
            name: 'Forcer le couvercle',
            check: { skill: 'athletics', dc: 20 },
            ok: { text: 'Le visage se réveille, crie, et s’ouvre.', gold: 30 },
            crit: {
              text: 'Le couvercle, les boulons et un bout de plancher.',
              gold: 30,
              thing: true,
            },
            ko: {
              text: 'Il crie. Quelque chose répond, sous le wagon.',
              fight: HUSKS,
              spoils: { text: 'Le coffre s’est ouvert pendant qu’on se battait.', gold: 30 },
            },
          },
          {
            id: 'berceuse',
            name: 'Ne pas le réveiller',
            check: { skill: 'stealth', dc: 18 },
            ok: { text: 'On dévisse, on ne respire pas, on referme.', gold: 30 },
            ko: { text: 'Il bâille. Il dort encore. Le coffre aussi.', gold: 8 },
          },
        ],
      },
      {
        name: 'La porte clouée',
        text: 'Des planches clouées du dehors. À l’intérieur, quelqu’un scie, sans se presser.',
        crans: 0,
        prop: 'porte-brisee',
        options: [
          {
            id: 'ouvrir',
            name: 'Arracher les planches',
            ok: {
              text: 'Une femme pose sa scie. « Vous avez dérangé l’équerrage. » Elle cherche une place.',
              passenger: 'charronne',
            },
          },
          {
            id: 'outils',
            name: 'Lui passer de l’eau, et lui acheter ses outils',
            cost: { gold: 8 },
            ok: {
              text: 'Elle les vend sans regret. Elle en a fait d’autres, dit-elle, avec les clous.',
              wagon: 15,
            },
          },
        ],
      },
      {
        name: 'Le trou',
        text: 'Le sable tourne lentement autour d’un creux. Au fond, un cadre de porte, et des sacs de paie.',
        crans: 0,
        prop: 'debris',
        options: [
          {
            id: 'corde',
            name: 'Descendre encordé',
            check: { skill: 'athletics', dc: 18 },
            ok: { text: 'Les sacs remontent d’abord. C’est vous qui avez insisté.', gold: 20 },
            ko: {
              text: 'Le creux avait deux propriétaires.',
              fight: ['bete-sables', 'bete-sables'],
              spoils: { text: 'Les sacs sont à vous. Ils n’en veulent plus.', gold: 25 },
            },
          },
          {
            id: 'appat',
            name: 'Jeter un appât, et attendre',
            check: { skill: 'nature', dc: 16 },
            ok: { text: 'Ça sort, ça mange, ça s’en va. On se sert.', gold: 20 },
            ko: {
              text: 'Ça sort, avec le petit. Ça préfère les vivants.',
              fight: ['bete-sables', 'bete-sables'],
              spoils: { text: 'Les sacs de paie, un peu mâchés.', gold: 20 },
            },
          },
        ],
      },
      {
        name: 'Le carnet du convoyeur',
        text: 'Un carnet de route, tenu au jour le jour. La dernière page est datée de demain.',
        crans: 0,
        prop: 'sac',
        options: [
          {
            id: 'lire',
            name: 'Le lire jusqu’au bout',
            check: { skill: 'occultism', dc: 18 },
            ok: { text: 'Il parle d’un raccourci. Il était vrai, au moins pour lui.', lead: 1 },
            crit: {
              text: 'Un raccourci, et le nom de celui qui l’a trahi. Ce n’est pas vous.',
              lead: 1,
              card: 2,
            },
            ko: { text: 'Vous lisez votre nom. On referme.', harm: { count: 1, sides: 8 } },
          },
          {
            id: 'bruler',
            name: 'Le donner à Grand-Mère',
            ok: { text: 'Elle le mange page à page, et paraît contente de la fin.', beast: 10 },
          },
        ],
      },
    ],
  },
  'pied-puits': {
    id: 'pied-puits',
    name: 'Le Puits numéro 9',
    summary: 'Un puits de la Compagnie. L’eau est gratuite, il faut juste payer la corde.',
    intro:
      'Un puits, quatre murs, un tarif affiché. En dessous du tarif, quelqu’un a gravé « menteurs », et quelqu’un d’autre a corrigé l’orthographe.',
    plan: [
      'RRRRRRRRRRRRRRRRRRRRRRRRRR',
      'R...,.....RRRRRR......,..R',
      'R.####_###.....r.WWWWW...R',
      'R.#______#.......W___W...R',
      'R.#_2____#.......W_4_W..,R',
      'R.#______#..r....WW_WW...R',
      'R.###__###...............R',
      'R.......................rR',
      'R.r.......PPPPPP.........R',
      'R........PPP~~PPP....,...R',
      'R........PP~1~~PP........R',
      'R...,....PPP~~PPP....WWW.R',
      'R.........PPPPPP.....W3W.R',
      'R.c..................W_W.R',
      'R.c5....r.......,........R',
      'R...........S........r...R',
      'RR....,..............,.RRR',
      'RRRRRRRRRRRRRRRRRRRRRRRRRR',
    ],
    spots: [
      {
        name: 'Le puits',
        text: 'Une poulie, un seau, une fente pour les pièces. L’eau est bonne : elle a le goût de rien.',
        crans: 0,
        prop: 'puits',
        options: [
          {
            id: 'payer',
            name: 'Payer à la fente',
            cost: { gold: 8 },
            ok: {
              text: 'Le seau remonte plein. On boit, on lave les plaies, on remplit les gourdes.',
              heal: 15,
            },
          },
          {
            id: 'tricher',
            name: 'Mettre deux rondelles dans la fente',
            check: { skill: 'crafting', dc: 18 },
            ok: { text: 'La fente avale. Le seau ne fait pas la différence.', heal: 15 },
            ko: {
              text: 'Une cloche. Une vraie. Le garde du toit s’ennuyait.',
              rep: ['compagnie', -1],
              fight: ['puits-pavois', 'puits-pavois', 'puits-arbaletrier', 'puits-arbaletrier'],
              spoils: { text: 'L’eau, au moins, est à vous.', heal: 15, works: 2 },
            },
          },
        ],
      },
      {
        name: 'Le bureau des contrats',
        text: 'Un homme tamponne des feuilles. Il n’y a rien d’écrit dessus. Il dit que cela viendra.',
        crans: 0,
        prop: 'sac',
        options: [
          {
            id: 'monter',
            name: 'Lui proposer une place',
            ok: { text: 'Il plie le bureau. Le bureau se plie.', passenger: 'percepteur' },
          },
          {
            id: 'lire',
            name: 'Lire le contrat, vraiment',
            check: { skill: 'society', dc: 20 },
            ok: {
              text: 'Article douze : c’est la Compagnie qui vous doit de l’eau, et des arriérés.',
              gold: 25,
              rep: ['compagnie', 1],
            },
            ko: {
              text: 'Article douze : c’est vous qui devez. Il a la bonté de ne pas insister.',
              gold: -8,
            },
          },
        ],
      },
      {
        name: 'La cage aux débiteurs',
        text: 'Un homme assis, une seule main, une cuillère. Il gratte le barreau depuis assez longtemps pour y croire.',
        crans: 0,
        prop: 'herse',
        options: [
          {
            id: 'payer',
            name: 'Racheter sa dette',
            cost: { gold: 15 },
            ok: {
              text: '« Vous avez payé trop cher. C’était une petite main. »',
              passenger: 'braconnier',
            },
          },
          {
            id: 'limer',
            name: 'Finir le travail de la cuillère',
            check: { skill: 'stealth', dc: 18 },
            ok: {
              text: 'Le barreau tombe dans l’herbe, sans un bruit. Lui non plus ne dit rien.',
              passenger: 'braconnier',
            },
            ko: {
              text: 'Le barreau tombe sur l’autre barreau.',
              rep: ['compagnie', -1],
              fight: ['puits-pavois', 'puits-pavois', 'puits-arbaletrier', 'puits-arbaletrier'],
              spoils: { text: 'Il enjambe la grille et salue.', passenger: 'braconnier' },
            },
          },
        ],
      },
      {
        name: 'La remise fermée',
        text: 'Des bidons, des bâches, un registre d’entrées et pas de registre de sorties.',
        crans: 1,
        prop: 'caisses',
        options: [
          {
            id: 'signer',
            name: 'Signer comme si l’on travaillait ici',
            check: { skill: 'deception', dc: 18 },
            ok: { text: 'On vous aide même à porter.', works: 6, lead: 1 },
            crit: {
              text: 'On vous aide à porter, et on vous demande des nouvelles du siège.',
              works: 8,
              lead: 1,
            },
            ko: {
              text: 'On vous demande le prénom du chef de poste. Vous partez avec ce que vous avez en main.',
              works: 2,
              rep: ['compagnie', -1],
            },
          },
          {
            id: 'demander',
            name: 'Demander poliment ce qui est périmé',
            check: { skill: 'diplomacy', dc: 16 },
            ok: { text: 'Presque tout, à les entendre.', works: 4 },
            ko: { text: 'Rien. Mais on vous offre un tampon.', works: 1 },
          },
        ],
      },
      {
        name: 'Le vieux qui vend de l’ombre',
        text: 'Une toile, deux piquets, un tabouret. « Dix minutes d’ombre, une pièce. Vous avez l’air d’en avoir besoin de vingt. »',
        crans: 0,
        prop: 'etendard',
        options: [
          {
            id: 'ombre',
            name: 'En acheter vingt minutes',
            cost: { gold: 8 },
            ok: {
              text: 'C’est la meilleure affaire de la semaine. Il raconte la Route, et il ne se trompe qu’une fois.',
              card: 1,
              heal: 5,
            },
          },
          {
            id: 'nouvelles',
            name: 'Lui payer les nouvelles en ferraille',
            cost: { works: 2 },
            ok: { text: 'Il trace un chemin dans le sable, puis l’efface du pied.', lead: 1 },
          },
        ],
      },
    ],
  },
  'pied-cote': {
    id: 'pied-cote',
    name: 'La Côte',
    summary: 'Une côte du dieu, plantée dans le sable. On entend battre, en collant l’oreille.',
    intro:
      'L’os monte plus haut qu’une tour. Le sable est tiède autour, et les pas y laissent des traces de braise qui mettent longtemps à s’éteindre.',
    plan: [
      'RRRRRRRRRRRRRRRRRRRRRRRRRR',
      'RR....bb........bb....RRRR',
      'R....bb..........bb.....RR',
      'R...bb....::::....bb.....R',
      'R...b....::1:::....b..,..R',
      'R...b....:::::.....b.....R',
      'R...bb....:::.....bb.....R',
      'R....b............b......R',
      'R.,.......r...........4..R',
      'R............,..........rR',
      'R..2.....................R',
      'R......bb........bb......R',
      'R.r...bb....3.....bb...,.R',
      'R.....b............b.....R',
      'R..,..bb..........bb..5..R',
      'R...........S...........cR',
      'RR...r.............,...RRR',
      'RRRRRRRRRRRRRRRRRRRRRRRRRR',
    ],
    spots: [
      {
        name: 'La moelle',
        text: 'Une fente dans l’os, et la lumière dedans. On pourrait y tenir le bras entier. D’autres l’ont fait : leurs gants sont là.',
        crans: 1,
        prop: 'chaudron',
        options: [
          {
            id: 'tailler',
            name: 'Tailler au burin',
            check: { skill: 'crafting', dc: 18 },
            ok: { text: 'L’os se défend moins qu’on ne croit.', lead: 2 },
            crit: { text: 'Une esquille entière. Elle éclaire à travers le sac.', lead: 3 },
            ko: { text: 'L’os se défend.', lead: 1, harm: { count: 2, sides: 6 } },
          },
          {
            id: 'ecouter',
            name: 'Y coller l’oreille d’abord',
            check: { skill: 'will', dc: 20 },
            ok: {
              text: 'Le dieu pensait à quelqu’un. Vous l’oubliez aussitôt, mais quelque chose reste.',
              lead: 1,
              heroPoint: true,
            },
            ko: {
              text: 'Le dieu pensait à quelqu’un. C’était vous.',
              lead: 1,
              harm: { count: 3, sides: 6 },
            },
          },
        ],
      },
      {
        name: 'Celui qui attend',
        text: 'Un Éteint, assis, seul. Il tient un billet pour un convoi parti il y a trente ans. Il vous le tend.',
        crans: 0,
        prop: 'lanterne',
        options: [
          {
            id: 'poinconner',
            name: 'Poinçonner son billet',
            check: { skill: 'religion', dc: 16 },
            ok: {
              text: 'Il range le billet, se lève, et marche vers l’ouest. Il reste deux pièces sur la pierre, et du chaud.',
              gold: 12,
              heal: 10,
            },
            ko: {
              text: 'Il attendait un autre mot. D’autres se lèvent derrière lui.',
              fight: HUSKS,
              spoils: { text: 'Le billet est toujours valable. On le garde.', gold: 12 },
            },
          },
          {
            id: 'laisser',
            name: 'S’asseoir un moment avec lui',
            ok: { text: 'Personne ne parle. C’est reposant, au fond.', heal: 5 },
          },
        ],
      },
      {
        name: 'L’autel de dents',
        text: 'Des dents, rangées par taille. Les plus petites sont devant. Une assiette vide attend au milieu.',
        crans: 0,
        prop: 'boule',
        options: [
          {
            id: 'braise',
            name: 'Y veiller une heure',
            cost: { lead: 1 },
            ok: {
              text: 'Les dents se rangent d’elles-mêmes. Grand-Mère, au loin, lève la tête.',
              beast: 20,
              tender: true,
            },
          },
          {
            id: 'prendre',
            name: 'Prendre la plus grosse',
            check: { skill: 'stealth', dc: 20 },
            ok: { text: 'Les autres n’ont pas compté.', works: 6 },
            ko: { text: 'Les autres ont compté.', harm: { count: 3, sides: 6 }, works: 3 },
          },
        ],
      },
      {
        name: 'La voix, derrière l’os',
        text: 'Quelqu’un appelle au secours avec votre voix. Elle est très bien imitée. Il manque juste l’accent.',
        crans: 0,
        prop: 'arbre-mort',
        options: [
          {
            id: 'repondre',
            name: 'Répondre avec la sienne',
            check: { skill: 'occultism', dc: 18 },
            ok: {
              text: 'Un silence vexé. Puis on vous rend ce qu’on avait pris à d’autres.',
              works: 4,
              lead: 1,
            },
            ko: {
              text: 'Elle n’aime pas qu’on l’imite.',
              fight: ['eteint-porteur', 'eteint-gardien', 'eteint'],
              spoils: {
                text: 'Derrière l’os, les sacs de tous ceux qui ont répondu.',
                works: 5,
                lead: 1,
              },
            },
          },
          {
            id: 'chasser',
            name: 'Aller voir, arme au poing',
            ok: {
              text: 'Elle n’était pas seule.',
              fight: ['eteint-porteur', 'eteint-gardien', 'eteint'],
              spoils: {
                text: 'Derrière l’os, les sacs de tous ceux qui sont venus voir.',
                thing: true,
                lead: 1,
              },
            },
          },
        ],
      },
      {
        name: 'Le bivouac de la cartographe',
        text: 'Une tente, une planche à dessin, et une femme qui gomme une montagne. « Elle y était ce matin. »',
        crans: 0,
        prop: 'etendard',
        options: [
          {
            id: 'monter',
            name: 'Lui proposer une place',
            ok: { text: 'Elle roule la montagne sous son bras.', passenger: 'cartographe' },
          },
          {
            id: 'acheter',
            name: 'Lui acheter une copie',
            cost: { gold: 12 },
            ok: {
              text: 'Le tracé est faux en trois endroits, et c’est exactement ceux où il faut passer.',
              lead: 1,
            },
          },
        ],
      },
    ],
  },
  'pied-relais': {
    id: 'pied-relais',
    name: 'Le Relais brûlé',
    summary: 'Une auberge que les Cavaliers ont « éclairée ». La cave a tenu. L’enseigne aussi.',
    intro:
      'L’enseigne dit « Au Dernier Verre ». Le toit est tombé dans la salle, la salle dans la cuisine, et tout le monde est parti très vite, sauf ceux qui sont restés.',
    plan: [
      'RRRRRRRRRRRRRRRRRRRRRRRRRR',
      'R.....,..........,......RR',
      'R..##########....WWWWWW..R',
      'R..#____#___#....W____W..R',
      'R..#_4__#_1_#..r.W_3__W..R',
      'R..#____#___#....W____W..R',
      'R..##_###_###....WW__WW..R',
      'R..#________#............R',
      'R..#__2_____#......,.....R',
      'R..#________#...........rR',
      'R..####__####....PPPPP...R',
      'R...............PPP:PPP..R',
      'R.r.....,.......PP:5:PP..R',
      'R...............PPP:PPP..R',
      'R....c...........PPPPP...R',
      'R....c......S..........,.R',
      'RR....................RRRR',
      'RRRRRRRRRRRRRRRRRRRRRRRRRR',
    ],
    spots: [
      {
        name: 'La cave',
        text: 'La trappe est sous le comptoir. Dessous, il fait frais, et on entend quelqu’un trinquer tout seul.',
        crans: 1,
        prop: 'baril',
        options: [
          {
            id: 'descendre',
            name: 'Descendre trinquer avec lui',
            check: { skill: 'fortitude', dc: 18 },
            ok: {
              text: 'Il est mort depuis longtemps, mais il tient bien l’alcool. Vous aussi.',
              works: 4,
              heal: 15,
            },
            ko: { text: 'Lui, il ne sent plus rien.', works: 4, harm: { count: 2, sides: 6 } },
          },
          {
            id: 'vider',
            name: 'Vider la cave sans lever les yeux',
            check: { skill: 'stealth', dc: 18 },
            ok: { text: 'Six barils, et pas un mot.', works: 6 },
            ko: {
              text: 'Il pose son verre.',
              fight: ['eteint-gardien', 'eteint-gardien', 'eteint-gardien', 'eteint'],
              spoils: { text: 'Six barils, et le verre.', works: 7 },
            },
          },
        ],
      },
      {
        name: 'Le registre des clients',
        text: 'Quarante noms, quarante croix. À la dernière ligne, une main d’enfant a dessiné un soleil avec des dents.',
        crans: 0,
        prop: 'sac',
        options: [
          {
            id: 'lire',
            name: 'Lire les noms à voix haute',
            check: { skill: 'religion', dc: 16 },
            ok: { text: 'À chaque nom, il fait un peu moins froid.', heroPoint: true, heal: 5 },
            ko: {
              text: 'Vous en écorchez un. On vous le fait savoir.',
              harm: { count: 1, sides: 10 },
            },
          },
          {
            id: 'emporter',
            name: 'L’emporter pour les Dételés',
            ok: {
              text: 'Il y a là des cousins, des dettes, et un ou deux oncles. Ils voudront savoir.',
              rep: ['deteles', 1],
            },
          },
        ],
      },
      {
        name: 'Les écuries',
        text: 'Un homme en robe brûlée parle à une stalle vide. Il récite des noms, et il attend une réponse après chacun.',
        crans: 0,
        prop: 'debris',
        options: [
          {
            id: 'monter',
            name: 'Lui proposer une place',
            ok: {
              text: '« Où vous allez, il y en a d’autres ? » Il ramasse son pavillon de cuivre.',
              passenger: 'precheur',
            },
          },
          {
            id: 'denoncer',
            name: 'Lui prendre son pavillon de cuivre',
            check: { skill: 'intimidation', dc: 16 },
            ok: { text: 'Il le tend sans discuter. Il n’a plus la voix.', works: 5 },
            ko: {
              text: 'Il a encore la voix.',
              fight: ['zenith-lancier', 'zenith-lancier', 'zenith-cavalier', 'zenith-cavalier'],
              spoils: {
                text: 'Le cuivre, et ce que les autres avaient sur eux.',
                works: 2,
                thing: true,
              },
            },
          },
        ],
      },
      {
        name: 'La chambre du cocher',
        text: 'Une femme veille un fauteuil. « Il conduisait mieux que personne. Il a juste oublié de s’arrêter. »',
        crans: 0,
        prop: 'lanterne',
        options: [
          {
            id: 'monter',
            name: 'Lui parler de Grand-Mère',
            ok: { text: 'Elle met son manteau avant la fin de la phrase.', passenger: 'veuve' },
          },
          {
            id: 'fouet',
            name: 'Lui demander le fouet du mort',
            check: { skill: 'diplomacy', dc: 18 },
            ok: {
              text: '« Il ne s’en servait pas. C’est pour cela qu’il est bon. »',
              tender: true,
              card: 1,
            },
            ko: { text: '« Non. » Elle rajuste le coussin.', works: 1 },
          },
        ],
      },
      {
        name: 'La cour',
        text: 'Une fosse, comblée vite. La terre bouge un peu, comme une couverture.',
        crans: 0,
        prop: 'fosse',
        options: [
          {
            id: 'prier',
            name: 'Finir l’enterrement',
            check: { skill: 'religion', dc: 18 },
            ok: {
              text: 'La terre se pose. Quelqu’un avait laissé la quête sur une pierre.',
              gold: 15,
              heal: 10,
            },
            ko: {
              text: 'Ils n’avaient pas fini, eux non plus.',
              fight: ['eteint-gardien', 'eteint-gardien', 'eteint', 'eteint', 'eteint', 'eteint'],
              spoils: { text: 'Cette fois, ils dorment. La quête est pour vous.', gold: 20 },
            },
          },
          {
            id: 'bruler',
            name: 'Y rallumer un feu, et attendre qu’il prenne',
            cost: { lead: 1 },
            ok: {
              text: 'Une flamme haute, très droite, et un soupir. Les murs tiédissent. On dort bien, à côté.',
              heal: 20,
            },
          },
        ],
      },
    ],
  },
};
export const FOOT_IDS = Object.keys(BASE) as FootId[];
/** Places d'une carte à pied ; il y a deux endroits possibles pour chacune : n, et n + 5. */
export const FOOT_PLACES = 5;
export const FOOT_MAPS = Object.fromEntries(
  FOOT_IDS.map((id) => [id, { ...BASE[id], spots: [...BASE[id].spots, ...FOOT_MORE[id]] }]),
) as unknown as Readonly<Record<FootId, FootMap>>;
