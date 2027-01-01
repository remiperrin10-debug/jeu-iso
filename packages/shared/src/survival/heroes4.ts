/**
 * Rogue Riders, lot 7 (27/12/2026) : les deux héros du convoi, qu'on ne joue que sur la Route.
 * Personnages et pouvoirs inventés pour le jeu. Classes : barbare (Player Core 2) et rôdeur
 * (Player Core). Les effets vivent dans combat/heroPowers4.ts.
 */
import type { KitDef } from './heroes.ts';
import { coded, plainSpec } from './kitTools.ts';

const TOUGH = coded('Robustesse (Toughness)', 'don général 3');

export const TROPIQUEUR: KitDef = {
  id: 'tropiqueur',
  name: 'Tropiqueur',
  title: 'le Magnifique',
  role: 'Humain, barbare des Tropiques',
  color: '#d9782f',
  story:
    'Il vient des Tropiques, si loin devant que le soleil n’y bouge plus et que personne n’y possède de chemise. Il est parti chercher la gloire, les femmes, et une ballade qui parlerait des deux. Il a déjà l’épée.',
  power:
    'Une fois par round, pour 1 action, il fait son numéro : un grand moulinet, 3d6 tranchants à tous les ennemis à 10 ft (Réflexes), plus 1d6 par tranche de 10 PV qu’il y laisse en se découvrant. Il le fait aussi tout seul quand il tombe à 0 PV, si ce n’est pas déjà fait ce round-ci. Si l’un des vôtres le regarde, il se relève à 1 PV. Finir un combat à terre l’affaiblit deux fois moins : 10 % de PV maximum, et −1 à tout une chute sur deux.',
  price: 'Si personne ne le regarde, il meurt vraiment. De vexation, surtout.',
  relic: {
    name: 'Gourde des Tropiques',
    effect: 'Il boit avant chaque combat, et le fait savoir : 10 PV temporaires.',
  },
  question:
    'Tout le convoi s’est tourné vers lui. Au premier rang, une femme sourit. « C’était très beau. Vous le faites pour nous, ou pour vous ? »',
  variants: [
    {
      id: 'a',
      answer: 'Pour vous, madame. Uniquement pour vous.',
      name: 'Tropiqueur le Galant',
      effect: 'Il se relève avec un quart de ses PV, mais ne fait son numéro qu’un round sur deux.',
    },
    {
      id: 'b',
      answer: 'Je ne comprends pas la question.',
      name: 'Tropiqueur l’Unique',
      effect: 'Il n’a plus besoin de public, mais son moulinet fait moitié moins de dégâts.',
    },
  ],
  traits: [
    {
      id: 'bonne-meche',
      name: 'Coup de reins',
      effect: 'Son moulinet fait 1d6 de plus.',
      rarity: 1,
    },
    {
      id: 'cuir-bouilli',
      name: 'Torse huilé',
      effect: 'Quand il se relève, il a 10 PV temporaires.',
      rarity: 1,
    },
    { id: 'modestie', name: 'Modestie', effect: '+10 PV au maximum.', rarity: 1 },
    {
      id: 'galerie',
      name: 'La galerie',
      effect: 'Les gardes, le pilote et les alliés de passage comptent comme public.',
      rarity: 1,
    },
    {
      id: 'cendres-chaudes',
      name: 'Grand format',
      effect: 'Son moulinet touche jusqu’à 15 ft.',
      rarity: 2,
    },
    {
      id: 'on-l-a-vu',
      name: 'Vous avez vu ça ?',
      effect: 'Quand il se relève, chacun de ceux qui l’ont vu gagne 8 PV temporaires.',
      rarity: 2,
    },
    {
      id: 'souffle-court',
      name: 'De la place !',
      effect: 'Un ennemi qui rate sa sauvegarde contre son moulinet est repoussé de 10 ft.',
      rarity: 3,
    },
    {
      id: 'rappel',
      name: 'Rappel',
      effect: 'Il peut faire son numéro deux fois par round.',
      rarity: 3,
    },
  ],
  art: 'bram',
  spec: plainSpec('Tropiqueur', '#d9782f', 'tropiqueur'),
  fighter: {
    id: 'magicien-survie',
    name: 'Tropiqueur',
    summary: 'Humain, barbare',
    ancestry: { hp: 8, speed: 25 },
    classHp: 12,
    attributes: { str: 4, dex: 2, con: 3, int: 0, wis: 1, cha: 0 },
    ranks: {
      perception: 'expert',
      fortitude: 'expert',
      reflex: 'trained',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
      athletics: 'expert',
    },
    armorId: 'leather',
    weapons: ['greatsword', 'compositeShortbow'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'greatsword', qty: 1 },
        { itemId: 'compositeShortbow', qty: 1 },
        { itemId: 'leather', qty: 1 },
        { itemId: 'potion-soins-mineure', qty: 1 },
      ],
      held: ['greatsword'],
    },
    classKey: 'str',
    toughness: true,
    critSpecAt5: { raging: true },
    abilities: { rage: true, rageDamage: 3, suddenCharge: true, toughness: true },
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'trained' },
      religion: { attr: 'wis', rank: 'trained' },
      nature: { attr: 'wis', rank: 'trained' },
    },
    levels: {
      5: {
        ranks: { weapons: 'expert' },
        attributes: { dex: 3, con: 4, wis: 2 },
        feats: [coded('Brutalité (Brutality) : armes expert', 'barbare 5')],
      },
      6: { abilities: { cleave: true }, feats: [coded('Tranchant (Cleave)', 'don de barbare 6')] },
    },
    feats: [
      coded('Rage : +3 dégâts (instinct de la furie)', 'barbare'),
      coded('Charge soudaine (Sudden Charge)', 'don de barbare 1'),
      TOUGH,
    ],
  },
};

export const TREIZE: KitDef = {
  id: 'treize',
  name: 'Treize',
  title: 'la Postillonne',
  role: 'Humaine, rôdeuse',
  color: '#6f8f7a',
  story:
    'Treize wagons, c’est le convoi qu’elle a perdu. On l’appelle comme ça depuis. Elle et Grand-Mère ne se quittent plus.',
  power:
    'Elle et Grand-Mère ne font qu’une : une fois par round, à son tour, elle lui donne pour 1 action un ordre de plus que le pilote, d’où qu’elle soit (DD 2 de plus que du siège).',
  price: 'La moitié de chaque blessure de Grand-Mère passe sur elle.',
  relic: { name: 'Sifflet d’os', effect: 'Ses ordres ne coûtent jamais de braise.' },
  question:
    'Grand-Mère a posé la tête sur ses genoux. Le cocher tousse. « Patronne. De vous deux, laquelle est attelée à l’autre ? »',
  variants: [
    {
      id: 'a',
      answer: 'Moi à elle.',
      name: 'Le même sang',
      effect:
        'Grand-Mère regagne 5 PV au début de chaque round, mais les trois quarts de ses blessures passent sur Treize.',
    },
    {
      id: 'b',
      answer: 'Elle à moi.',
      name: 'Chacune sa peau',
      effect: 'Plus rien ne passe sur Treize, mais chacun de ses ordres lui coûte 2 actions.',
    },
  ],
  traits: [
    { id: 'collier', name: 'Collier d’épaule', effect: '+10 PV au maximum.', rarity: 1 },
    { id: 'meme-pied', name: 'Du même pied', effect: 'Elle gagne 10 ft de Vitesse.', rarity: 1 },
    { id: 'flair', name: 'Flair', effect: '+2 aux jets de ses ordres.', rarity: 1 },
    {
      id: 'crins',
      name: 'À pleins crins',
      effect: 'Quand un de ses ordres réussit, Grand-Mère regagne 6 PV.',
      rarity: 1,
    },
    { id: 'cuir-partage', name: 'Cuir partagé', effect: '+1 à la CA.', rarity: 2 },
    {
      id: 'moins-lourd',
      name: 'À deux, c’est moins lourd',
      effect: 'Ce qui passe sur elle est réduit de moitié.',
      rarity: 2,
    },
    {
      id: 'carotte',
      name: 'Une carotte',
      effect: 'Grand-Mère commence chaque combat tendre : un ordre raté devient réussi.',
      rarity: 2,
    },
    {
      id: 'deux-mots',
      name: 'Deux mots à lui dire',
      effect: 'Elle peut donner deux ordres par round.',
      rarity: 3,
    },
  ],
  art: 'lyra',
  spec: plainSpec('Treize', '#6f8f7a', 'treize'),
  fighter: {
    id: 'magicien-survie',
    name: 'Treize',
    summary: 'Humaine, rôdeuse',
    ancestry: { hp: 8, speed: 25 },
    classHp: 10,
    attributes: { str: 1, dex: 4, con: 2, int: 0, wis: 2, cha: 0 },
    ranks: {
      perception: 'expert',
      fortitude: 'expert',
      reflex: 'expert',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
      athletics: 'trained',
    },
    armorId: 'leather',
    weapons: ['compositeShortbow', 'shortsword'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'compositeShortbow', qty: 1 },
        { itemId: 'shortsword', qty: 1 },
        { itemId: 'leather', qty: 1 },
        { itemId: 'potion-soins-mineure', qty: 1 },
      ],
      held: ['compositeShortbow'],
    },
    classKey: 'dex',
    toughness: true,
    critSpecAt5: { prey: true },
    abilities: { huntPrey: true, precisionEdge: true, huntedShot: true, toughness: true },
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'trained' },
      nature: { attr: 'wis', rank: 'expert' },
      medicine: { attr: 'wis', rank: 'trained' },
    },
    levels: {
      5: {
        ranks: { weapons: 'expert' },
        attributes: { str: 2, con: 3, wis: 3 },
        feats: [coded('Expertise martiale du rôdeur', 'rôdeur 5')],
      },
    },
    feats: [
      coded('Chasser une proie, Précision (Hunter’s Edge)', 'rôdeur'),
      coded('Tir du chasseur (Hunted Shot)', 'don de rôdeur 1'),
      coded('Volonté experte (Will Expertise)', 'rôdeur 3'),
      TOUGH,
    ],
  },
};
