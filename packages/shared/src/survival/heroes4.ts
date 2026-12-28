/**
 * Rogue Riders, lot 7 (27/12/2026) : les deux héros du convoi, qu'on ne joue que sur la Route.
 * Personnages et pouvoirs inventés pour le jeu. Classes : barbare (Player Core 2) et rôdeur
 * (Player Core). Les effets vivent dans combat/heroPowers4.ts.
 */
import type { KitDef } from './heroes.ts';
import { coded, plainSpec } from './kitTools.ts';

const TOUGH = coded('Robustesse (Toughness)', 'don général 3');

export const SOURDINE: KitDef = {
  id: 'sourdine',
  name: 'Sourdine',
  title: 'que personne n’a vu',
  role: 'Humain, barbare, ancien Cavalier du Zénith',
  color: '#d9782f',
  story:
    'Il s’est allumé, il a sauté, il a crié « Soyez témoins ! », et tout le monde regardait de l’autre côté. Il s’est relevé dans un trou fumant, très gêné.',
  power:
    'Une fois par round, pour 1 action, il s’allume : 3d6 de feu à tous les ennemis à 10 ft (Réflexes), plus 1d6 par tranche de 10 PV qu’il y laisse. Il s’allume aussi tout seul quand il tombe à 0 PV, si ce n’est pas déjà fait ce round-ci. Si l’un des vôtres le voit, il se relève à 1 PV. Finir un combat à terre l’affaiblit deux fois moins : 10 % de PV maximum, et −1 à tout une chute sur deux.',
  price: 'Si personne ne le voit, il meurt vraiment.',
  relic: {
    name: 'Allumette d’avance',
    effect: 'Il commence chaque combat avec 10 PV temporaires.',
  },
  question:
    'Tout le convoi s’est tourné vers lui. Un enfant lève la main. « Monsieur, on vous a vu. Vous allez arrêter, maintenant ? »',
  variants: [
    {
      id: 'a',
      answer: 'Oui. Une dernière fois, peut-être.',
      name: 'Sourdine, vu',
      effect: 'Il se relève avec un quart de ses PV, mais ne s’allume qu’un round sur deux.',
    },
    {
      id: 'b',
      answer: 'Tu as bien regardé, tu es sûr ?',
      name: 'Sourdine, encore',
      effect: 'Il n’a plus besoin de témoin, mais son feu fait moitié moins de dégâts.',
    },
  ],
  traits: [
    { id: 'bonne-meche', name: 'Bonne mèche', effect: 'Son feu fait 1d6 de plus.', rarity: 1 },
    {
      id: 'cuir-bouilli',
      name: 'Cuir bouilli',
      effect: 'Quand il se relève, il a 10 PV temporaires.',
      rarity: 1,
    },
    { id: 'modestie', name: 'Modestie', effect: '+10 PV au maximum.', rarity: 1 },
    {
      id: 'galerie',
      name: 'La galerie',
      effect: 'Les gardes, le pilote et les alliés de passage comptent comme témoins.',
      rarity: 1,
    },
    {
      id: 'cendres-chaudes',
      name: 'Cendres chaudes',
      effect: 'Son feu touche jusqu’à 15 ft.',
      rarity: 2,
    },
    {
      id: 'on-l-a-vu',
      name: 'On l’a vu !',
      effect: 'Quand il se relève, chacun de ses témoins gagne 8 PV temporaires.',
      rarity: 2,
    },
    {
      id: 'souffle-court',
      name: 'Souffle court',
      effect: 'Un ennemi qui rate sa sauvegarde contre son feu est repoussé de 10 ft.',
      rarity: 3,
    },
    {
      id: 'rappel',
      name: 'Rappel',
      effect: 'Il peut s’allumer deux fois par round.',
      rarity: 3,
    },
  ],
  art: 'bram',
  spec: plainSpec('Sourdine', '#d9782f', 'sourdine'),
  fighter: {
    id: 'magicien-survie',
    name: 'Sourdine',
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
    weapons: ['greataxe', 'compositeShortbow'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'greataxe', qty: 1 },
        { itemId: 'compositeShortbow', qty: 1 },
        { itemId: 'leather', qty: 1 },
        { itemId: 'potion-soins-mineure', qty: 1 },
      ],
      held: ['greataxe'],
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
