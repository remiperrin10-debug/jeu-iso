/**
 * Rogue Riders, lot 7 (27/12/2026) : les deux héros du convoi, qu'on ne joue que sur la Route.
 * Personnages et pouvoirs inventés pour le jeu. Classes : guerrier et rôdeur (Player Core).
 * Les effets vivent dans combat/heroPowers4.ts.
 */
import type { KitDef } from './heroes.ts';
import { coded, plainSpec } from './kitTools.ts';

const TOUGH = coded('Robustesse (Toughness)', 'don général 3');

export const TROPIQUEUR: KitDef = {
  id: 'tropiqueur',
  name: 'Tropiqueur',
  title: 'le Magnifique',
  role: 'Humain, guerrier des Tropiques',
  color: '#d9782f',
  story:
    'Il vient des Tropiques, si loin devant que le soleil n’y bouge plus et que personne n’y possède de chemise. Il est parti chercher la gloire, les femmes, et une ballade qui parlerait des deux. Il a déjà l’épée.',
  power:
    'Une fois par round, pour 2 actions, son grand moulinet : 3d6 tranchants à tous les ennemis à 10 ft (Réflexes). Il bondit jusqu’à 30 ft, par-dessus les têtes et sans jamais manquer le bord, d’un wagon à un char. Il Pousse même l’épée à deux mains. Et quand il regarde quelqu’un de travers, cela se voit.',
  price: 'Après son moulinet, il ne se garde plus : pris au dépourvu jusqu’à son prochain tour.',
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
      effect:
        'Quand il atterrit d’un grand bond, chacun des vôtres à 30 ft gagne 5 PV temporaires ; mais son moulinet fait 1d6 de moins.',
    },
    {
      id: 'b',
      answer: 'Je ne comprends pas la question.',
      name: 'Tropiqueur l’Unique',
      effect:
        'Son moulinet fait 2d6 de plus s’il n’a aucun des vôtres à 10 ft, et 1d6 de moins sinon.',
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
      effect: 'Les coups glissent : son moulinet ne le découvre plus.',
      rarity: 1,
    },
    { id: 'modestie', name: 'Modestie', effect: '+10 PV au maximum.', rarity: 1 },
    {
      id: 'galerie',
      name: 'La galerie',
      effect:
        'Quand il démoralise quelqu’un, l’ennemi le plus proche à 10 ft de là prend peur aussi.',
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
      effect:
        'Quand son moulinet blesse deux ennemis ou plus, chacun des vôtres qui l’a vu gagne 8 PV temporaires.',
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
      effect: 'Son moulinet ne coûte plus qu’une action.',
      rarity: 3,
    },
  ],
  art: 'bram',
  spec: plainSpec('Tropiqueur', '#d9782f', 'tropiqueur'),
  fighter: {
    id: 'magicien-survie',
    name: 'Tropiqueur',
    summary: 'Humain, guerrier',
    ancestry: { hp: 8, speed: 25 },
    classHp: 10,
    attributes: { str: 4, dex: 2, con: 3, int: 0, wis: 0, cha: 1 },
    ranks: {
      perception: 'expert',
      fortitude: 'expert',
      reflex: 'expert',
      will: 'expert',
      weapons: 'expert',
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
    critSpecAt5: { groups: ['sword'] },
    abilities: {
      reactiveStrike: true,
      suddenCharge: true,
      toughness: true,
      greatLeap: 30,
      shoveArmed: true,
      prowess: 1,
    },
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'trained' },
      nature: { attr: 'wis', rank: 'trained' },
      performance: { attr: 'cha', rank: 'trained' },
    },
    levels: {
      5: {
        ranks: { weapons: 'master', intimidation: 'expert' },
        attributes: { dex: 3, con: 4, cha: 2 },
        feats: [
          coded('Maîtrise martiale (Fighter Weapon Mastery) : maître', 'guerrier 5'),
          coded('Intimidation experte', 'guerrier 5'),
        ],
      },
      6: {
        abilities: { cleave: true },
        feats: [coded('Et le suivant ! (Tranchant, Cleave), pris au barbare', 'héros')],
      },
      7: {
        ranks: { perception: 'master', athletics: 'master' },
        abilities: { weaponSpecialization: 3, incredibleInitiative: true },
        feats: [
          coded('Spécialisation martiale (Weapon Specialization) : +3 dégâts', 'guerrier 7'),
          coded(
            'Vétéran du champ de bataille : Perception maître, +2 à l’initiative',
            'guerrier 7',
          ),
        ],
      },
    },
    feats: [
      coded('Frappe réactive (Reactive Strike)', 'guerrier 1'),
      coded('Charge soudaine (Sudden Charge)', 'don de guerrier 1'),
      coded(
        'Prestance intimidante (Intimidating Prowess) : +1 pour Démoraliser',
        'don de compétence 2',
      ),
      coded('Bravoure (Bravery) : Volonté experte', 'guerrier 3'),
      coded('Grand bond : jusqu’à 30 ft pour 2 actions, sans jet', 'héros'),
      coded('Coup d’épaule : il Pousse les deux mains prises', 'héros'),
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
    'Elle et Grand-Mère ne font qu’une : une fois par round, à son tour, elle lui donne pour 1 action un ordre de plus que le pilote, d’où qu’elle soit (de loin, il lui vient un peu moins bien).',
  price: 'La moitié de chaque blessure de Grand-Mère passe sur elle.',
  relic: {
    name: 'Sifflet d’os',
    effect: 'Ses ordres ne faiblissent pas quand ils répètent celui du round d’avant.',
  },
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
    {
      id: 'flair',
      name: 'Flair',
      effect: 'Ses ordres donnés de loin ne faiblissent plus.',
      rarity: 1,
    },
    {
      id: 'crins',
      name: 'À pleins crins',
      effect: 'À chacun de ses ordres, Grand-Mère regagne 6 PV.',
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
      effect:
        'Grand-Mère commence chaque combat tendre : une fois, elle améliore un ordre d’un degré.',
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
