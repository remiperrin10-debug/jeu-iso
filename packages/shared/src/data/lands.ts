/**
 * Rogue Riders, lot C : les paysages de la carte. On voit où l'on va, jamais ce qui s'y passe : une
 * phrase, jusqu'à trois indices, et un danger.
 */
import type { StopKind } from '../road/types.ts';

export type LandId = 'piste' | 'borne' | 'camp' | 'puits' | 'ruine' | 'os' | 'epave' | 'noir';

export interface Land {
  name: string;
  /** Ce que l'on en dit de très loin. */
  far: string;
}

export const ROAD_LANDS: Readonly<Record<LandId, Land>> = {
  piste: { name: 'La piste nue', far: 'Rien, sur des lieues. C’est toujours ce que l’on croit.' },
  borne: { name: 'Une borne', far: 'Quelque chose de droit, planté au bord de la Route.' },
  camp: { name: 'Des feux', far: 'De la fumée, et des gens dessous.' },
  puits: { name: 'De l’eau', far: 'Une tache sombre, et des oiseaux.' },
  ruine: { name: 'Des murs', far: 'Quatre murs, dont trois debout.' },
  os: { name: 'Un os du dieu', far: 'Cela brille un peu, même en plein jour.' },
  epave: { name: 'De la ferraille', far: 'Des roues en l’air.' },
  noir: { name: 'Le bord du noir', far: 'Là où la lumière s’arrête net.' },
};
export const LAND_IDS = Object.keys(ROAD_LANDS) as LandId[];

/** Paysages où l'on trouve chaque sorte de lieu. */
export const LAND_OF: Readonly<Record<StopKind, readonly LandId[]>> = {
  chasse: ['piste', 'piste', 'borne', 'os'],
  arret: ['camp', 'ruine', 'puits'],
  lieu: LAND_IDS,
  pied: ['ruine'],
  marchand: ['camp', 'borne', 'puits'],
  gisement: ['os'],
  epave: ['epave'],
  abri: ['puits', 'ruine'],
  autel: ['ruine', 'os', 'noir'],
  captif: ['piste'],
  col: ['borne'],
};
/** Quand le contenu impose son paysage. */
export const LAND_FIXED: Readonly<Record<string, LandId>> = {
  gue: 'puits',
  pillards: 'epave',
  sauvetage: 'epave',
  barrage: 'borne',
  defile: 'ruine',
  pillage: 'camp',
  veillee: 'noir',
  mortemain: 'noir',
  troupe: 'camp',
  manque: 'camp',
  chene: 'piste',
  montalbe: 'borne',
  grumeau: 'os',
  'pied-convoi': 'epave',
  'pied-puits': 'puits',
  'pied-cote': 'os',
  'pied-relais': 'ruine',
  'captif-1': 'puits',
  'captif-2': 'piste',
  'captif-3': 'os',
};

/** Ce que l'on croit distinguer. */
export type SignId =
  | 'combat'
  | 'gens'
  | 'or'
  | 'metal'
  | 'braise'
  | 'repos'
  | 'objet'
  | 'voeu'
  | 'noir'
  | 'etal'
  | 'pas'
  | 'quete';
export const SIGNS: Readonly<Record<SignId, string>> = {
  quete: 'Une histoire de Rider',
  combat: 'Des armes',
  gens: 'Des gens',
  or: 'De l’or',
  metal: 'Du métal',
  braise: 'De quoi gagner du temps',
  repos: 'De quoi souffler',
  objet: 'Quelque chose à prendre',
  voeu: 'Un endroit où l’on jure',
  noir: 'Quelque chose d’éteint',
  etal: 'Un étal',
  pas: 'Des traces de pas',
};
export const SIGN_IDS = Object.keys(SIGNS) as SignId[];

/** Les traces, du calme au pire. */
export const TRACES: readonly (readonly string[])[] = [
  [
    'Aucune ornière récente.',
    'Des oiseaux posés, et qui le restent.',
    'Pas une trace depuis la dernière pluie, il y a trente ans.',
  ],
  [
    'Une seule trace de roues, déjà pleine de sable.',
    'Un feu éteint, pour deux personnes au plus.',
    'Quelqu’un est passé, sans s’arrêter.',
  ],
  [
    'Des ornières fraîches, de plusieurs largeurs.',
    'Un gant, une lanterne cassée, et personne.',
    'De la poussière qui ne retombe pas.',
  ],
  [
    'Des ornières partout, et des traînées entre elles.',
    'Des carreaux plantés dans le sable, encore droits.',
    'Même les charognards gardent leurs distances.',
  ],
];

/** La phrase de chaque lieu, avant qu'on y aille : par poursuite, par rencontre, par sorte de lieu. */
export const ROAD_OMENS: Readonly<Record<string, readonly string[]>> = {
  ornieres: [
    'La piste a été creusée par des gens qui revenaient toujours.',
    'Ça sent l’huile chaude et la prière.',
  ],
  meute: [
    'On entend compter, au loin. À voix haute, et à plusieurs.',
    'Trois poussières qui n’en font plus qu’une.',
  ],
  mortemain: [
    'Des corbillards vernis, au pas. Ysolde a remis ses gants.',
    'Une odeur de lis et de cire. Quelqu’un a laissé une place vide, et l’époussette.',
  ],
  troupe: [
    'Des lampions en plein désert. Un orgue de Barbarie joue un peu trop vite.',
    'Une affiche clouée sur un piquet. Lucien l’a déjà décollée.',
  ],
  manque: [
    'Une potence, toute seule. La corde est coupée, et on a planté des fleurs dessous.',
    'Des cavaliers avec une corde au cou, qui ont l’air de bonne humeur.',
  ],
  chene: [
    'De la poussière, et au-dessus, des feuilles.',
    'Le sol tremble par petits coups, comme si quelqu’un apprenait à marcher.',
  ],
  montalbe: [
    'Une cloche de mariage, ou d’enterrement. Le vent hésite.',
    'Du velours noir en plein soleil. Ils doivent y tenir beaucoup.',
  ],
  grumeau: [
    'Quelque chose appelle, très grave, et s’arrête comme pour écouter.',
    'La piste est collante. Elle sent le caramel et l’éther.',
  ],
  salines: [
    'Le sel craque sous des roues qui ne sont pas les vôtres.',
    'Une ligne blanche, et des points noirs dessus.',
  ],
  pelerins: ['Des chants, un peu faux. Ils avancent.', 'Une procession, ou un embouteillage.'],
  gabelous: [
    'Quelqu’un a balayé la Route. C’est rarement bon signe.',
    'Des gilets, au loin, et de la ponctualité.',
  ],
  recette: [
    'Un fourgon tout seul, très propre, qui se dépêche.',
    'Cela tinte. Cela tinte beaucoup, et cela s’éloigne.',
  ],
  reliquaire: [
    'Un éclat doré qui s’en va, comme quelqu’un qu’on dérange.',
    'On prie, devant. On prie vite.',
  ],
  cortege: [
    'Un tambour. Il s’est mis à votre allure.',
    'On voit briller quelque chose, à intervalles réguliers.',
  ],
  faucheurs: [
    'L’horizon a des dents, et elles tournent.',
    'Rien ne pousse ici, et pourtant c’est tondu.',
  ],
  midi: ['Il fait midi. Il fait midi depuis un moment.'],
  casse: [
    'Un bruit de marteaux, qui se rapproche sans se presser.',
    'Des gens démontent l’horizon.',
  ],
  corbillards: [
    'Des lanternes noires. On ne savait pas que cela existait.',
    'On roule au pas, là-bas, et en rang.',
  ],
  feux: [
    'Des lumières qui dansent, juste à la hauteur des yeux.',
    'On dirait une fête. On n’entend personne.',
  ],
  gue: [
    'L’eau est basse, et les roseaux sont trop calmes.',
    'Des roues sont entrées dans la vase. On cherche celles qui en sont sorties.',
  ],
  pillards: [
    'Quelqu’un propose de l’aide, avec un pied-de-biche.',
    'Des essieux, rangés par taille.',
  ],
  sauvetage: [
    'On frappe sur du bois, trois coups, puis trois coups.',
    'Un wagon seul, couché, encore tiède.',
  ],
  barrage: ['Une barrière, au milieu de rien, avec une cloche.', 'Un panneau. Il est très long.'],
  defile: [
    'La Route passe entre deux murs, et les murs ont l’air de regarder.',
    'Des cailloux tombent. Un seul à la fois.',
  ],
  pillage: [
    'Un campement endormi. Quelqu’un ronfle avec un tampon à la main.',
    'Quatre caisses, et peu de monde.',
  ],
  veillee: [
    'Des bougies, au bord du noir. Quelqu’un les abrite de la main.',
    'On parle bas, là-bas. On vous attendait peut-être.',
  ],
  'pied-convoi': ['Un convoi entier, à l’arrêt, et pas une porte ouverte.'],
  'pied-puits': ['Un puits, avec un guichet.'],
  'pied-cote': ['Une côte sort du sable, plus haute qu’une tour. Il y a des pas autour.'],
  'pied-relais': ['Une auberge brûlée. Une fenêtre est éclairée quand même.'],
  marchand: [
    'Une cloche, un auvent, et quelqu’un qui sourit déjà.',
    'Des roulottes en cercle, et de la musique, pas chère.',
    'Ça marchande. Même de loin, on reconnaît l’épaule.',
  ],
  gisement: [
    'Le sable est tiède, et il luit entre les pierres.',
    'Une odeur de forge, sans forge.',
  ],
  epave: [
    'Des tôles, un silence, et une roue qui tourne encore.',
    'Quelqu’un a tout laissé, en ordre.',
  ],
  abri: ['De l’ombre. On avait oublié la couleur.', 'Un toit, et rien dessous qui bouge.'],
  autel: [
    'Des rubans noués à une pierre. L’un d’eux est neuf.',
    'Quelqu’un a promis quelque chose, ici, et l’a tenu.',
  ],
  lieu: [
    'Il ne s’y passe rien. C’est écrit dessus.',
    'On ne saurait pas dire quoi, mais on ralentit.',
  ],
};
