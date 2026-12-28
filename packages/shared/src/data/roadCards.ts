/**
 * Rogue Riders : les cartes (demande de Rémi, 27/12/2026). On en trouve après les combats, chez les
 * marchands et dans certains lieux ; elles durent jusqu'au bout de la Route. Quatre familles, trois
 * raretés, et des marques : les cartes d'une même marque se renforcent. Inventions du jeu.
 */
import type { Rarity } from '../survival/cards.ts';

export type RoadCardFamily = 'hero' | 'crew' | 'wagon' | 'beast';
export const ROAD_CARD_FAMILIES: Readonly<Record<RoadCardFamily, string>> = {
  hero: 'Capitaine',
  crew: 'Riders',
  wagon: 'Wagons',
  beast: 'Grand-Mère',
};

/** Ce qui fait que deux cartes se répondent. */
export type RoadCardTag = 'chute' | 'feu' | 'ordre' | 'baliste';
export const ROAD_CARD_TAGS: Readonly<Record<RoadCardTag, string>> = {
  chute: 'Chutes',
  feu: 'Feu',
  ordre: 'Ordres',
  baliste: 'Baliste',
};

export type RoadCardId =
  | 'savon'
  | 'prime'
  | 'epaule'
  | 'vive'
  | 'baches'
  | 'renes'
  | 'mesure'
  | 'carreaux'
  | 'ceinturons'
  | 'cuir'
  | 'planches'
  | 'caisse'
  | 'sifflet'
  | 'trainee'
  | 'incendiaires'
  | 'coup-sec'
  | 'embardee'
  | 'chemin'
  | 'cliquet'
  | 'prend'
  | 'personne'
  | 'toles'
  | 'contrebande'
  | 'mord'
  | 'pied'
  | 'brule'
  | 'salve'
  | 'ensemble'
  | 'serment'
  | 'coeur';

export interface RoadCard {
  id: RoadCardId;
  name: string;
  effect: string;
  rarity: Rarity;
  family: RoadCardFamily;
  tags: readonly RoadCardTag[];
}

const c = (
  id: RoadCardId,
  rarity: Rarity,
  family: RoadCardFamily,
  tags: readonly RoadCardTag[],
  name: string,
  effect: string,
): RoadCard => ({ id, rarity, family, tags, name, effect });

export const ROAD_CARDS: readonly RoadCard[] = [
  // Communes
  c(
    'savon',
    1,
    'wagon',
    ['chute'],
    'Planches savonnées',
    'Les ennemis ont −3 pour se rattraper au bord.',
  ),
  c(
    'prime',
    1,
    'crew',
    ['chute'],
    'Prime à la chute',
    'Chaque ennemi tombé sur la route rapporte 3 po après le combat.',
  ),
  c('epaule', 1, 'hero', ['chute'], 'Coup d’épaule', 'Les vôtres ont +2 pour Pousser.'),
  c('vive', 1, 'hero', ['feu'], 'Braise vive', 'Tout feu fait 3 dégâts de plus aux ennemis.'),
  c('baches', 1, 'wagon', ['feu'], 'Bâches mouillées', 'Le feu fait 5 dégâts de moins aux vôtres.'),
  c(
    'renes',
    1,
    'beast',
    ['ordre'],
    'Rênes graissées',
    'Tous les ordres à Grand-Mère sont plus faciles (DD −2).',
  ),
  c('mesure', 1, 'beast', ['ordre'], 'Tenir la mesure', '« Tenir droit » donne aussi +1 à la CA.'),
  c(
    'carreaux',
    1,
    'wagon',
    ['baliste'],
    'Carreaux lourds',
    'Vos balistes font 1d8 de plus, à la salve aussi.',
  ),
  c(
    'ceinturons',
    1,
    'crew',
    [],
    'Ceinturons de route',
    'Vos Riders commencent chaque combat avec 8 PV temporaires.',
  ),
  c('cuir', 1, 'beast', [], 'Cuir épais', 'Grand-Mère a 25 PV de plus.'),
  c(
    'planches',
    1,
    'wagon',
    [],
    'Planches neuves',
    'Tous vos wagons, même futurs, ont 15 PV de plus.',
  ),
  c('caisse', 1, 'wagon', [], 'Double fond', '10 po de plus après chaque combat gagné.'),
  c(
    'sifflet',
    1,
    'crew',
    ['baliste'],
    'Sifflet de sergent',
    'Vos gardes ont +1 à l’attaque, et vos balistes aussi.',
  ),
  // Rares
  c(
    'trainee',
    2,
    'beast',
    ['feu', 'ordre'],
    'Traînée de feu',
    'Galop réussi : chaque ennemi à bord d’un char collé au convoi subit 2d6 de feu.',
  ),
  c(
    'incendiaires',
    2,
    'wagon',
    ['baliste', 'feu'],
    'Carreaux incendiaires',
    'Chaque créature touchée par une baliste subit aussi 1d6 de feu, à la salve aussi.',
  ),
  c(
    'coup-sec',
    2,
    'beast',
    ['ordre', 'chute'],
    'Coup de frein sec',
    'Frein réussi : chaque ennemi à votre bord fait Réflexes DD 18, ou tombe à terre ; sur la route, au bord, en échec critique.',
  ),
  c(
    'embardee',
    2,
    'beast',
    ['ordre', 'chute'],
    'Embardée apprise',
    'Embardée : 2d8 de plus au char, et DD 20 au lieu de 18 pour ceux qui sont à son bord.',
  ),
  c(
    'chemin',
    2,
    'beast',
    ['ordre'],
    'Elle connaît le chemin',
    'Grand-Mère commence chaque combat tendre : une fois, elle rattrape un ordre raté.',
  ),
  c(
    'cliquet',
    2,
    'wagon',
    ['baliste'],
    'Treuil à cliquet',
    'Vos balistes et vos lance-flammes se rechargent en 1 action au lieu de 3.',
  ),
  c(
    'prend',
    2,
    'hero',
    ['chute'],
    'La route les prend',
    'Quand un ennemi tombe sur la route, les autres à 30 ft sont effrayés 1.',
  ),
  c(
    'personne',
    2,
    'crew',
    [],
    'On ne laisse personne',
    'Qui tombe à 0 PV s’affaiblit deux fois moins : 10 % de PV maximum, et −1 à tout une chute sur deux.',
  ),
  c('toles', 2, 'wagon', [], 'Tôles rivées', 'Tous vos wagons ont 3 de Solidité de plus.'),
  c(
    'contrebande',
    2,
    'crew',
    ['feu'],
    'Braise de contrebande',
    '1 braise de plus après chaque combat gagné.',
  ),
  c(
    'mord',
    2,
    'beast',
    [],
    'Elle mord',
    'Au début de chaque round, un ennemi à 5 ft de Grand-Mère subit 2d8.',
  ),
  c(
    'pied',
    2,
    'hero',
    ['chute'],
    'Pied de convoyeur',
    'Les vôtres ont +4 pour se rattraper au bord et pour sauter quand le convoi louvoie.',
  ),
  // Épiques
  c(
    'brule',
    3,
    'hero',
    ['chute', 'feu'],
    'La Route brûle',
    'Un ennemi qui tombe sur la route explose : 2d6 de feu à chaque ennemi à 10 ft de là.',
  ),
  c(
    'salve',
    3,
    'wagon',
    ['baliste'],
    'Seconde salve',
    'Avant l’abordage, chacune de vos balistes tire deux fois.',
  ),
  c(
    'ensemble',
    3,
    'crew',
    ['ordre'],
    'Tous ensemble',
    'Chaque ordre réussi, sauf « Tenir droit », donne 6 PV temporaires aux vôtres sur le convoi.',
  ),
  c('serment', 3, 'crew', [], 'Serment de bord', 'Vos Riders ont +1 à l’attaque et +2 aux dégâts.'),
  c(
    'coeur',
    3,
    'hero',
    [],
    'Cœur au ventre',
    'Chacun commence chaque combat avec un point d’héroïsme de plus (3 au plus).',
  ),
];

export const roadCardById = (id: string | undefined): RoadCard | undefined =>
  ROAD_CARDS.find((x) => x.id === id);
