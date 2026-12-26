/**
 * Héros de la survie, troisième lot (26/12/2026) : Cendre et le Locataire. Personnages et pouvoirs
 * inventés pour le jeu. Classes : ensorceleuse et barbare (Player Core 2), magicien et roublard
 * (Player Core). Les effets vivent dans combat/heroPowers3.ts.
 */
import type { PregenSpec } from '../data/pregens.ts';
import type { KitDef } from './heroes.ts';
import { coded, plainSpec } from './kitTools.ts';

export const CENDRE: KitDef = {
  id: 'cendre',
  name: 'Cendre',
  title: 'le Cœur en marche',
  role: 'Humaine, ensorceleuse élémentaire',
  color: '#e2572f',
  story:
    'Le socle a cédé pendant le premier assaut. Elle a ramassé le cœur, cherché où le mettre, et s’est souvenue qu’il y avait de la place dans sa poitrine depuis l’incendie. Il bat fort. Les voisins se plaignent.',
  power:
    'Le cœur est en elle : personne ne peut l’atteindre ailleurs, et elle ne perd que la moitié de ce qu’elle subit. Pour 1 action, une fois par tour, il bat : 2d6 de feu à tous les ennemis à 10 ft (Réflexes), pour 5 PV du cœur.',
  price:
    'Tous les ennemis la poursuivent, avec +2 à l’attaque contre elle. Et le cœur, lui, prend chaque coup en entier.',
  relic: {
    name: 'Cage d’os',
    effect: 'Le cœur commence chaque vague avec 10 PV temporaires.',
  },
  question:
    'Le socle est réparé. Tout le monde attend qu’elle le repose. « Lequel des deux porte l’autre, au juste ? »',
  variants: [
    {
      id: 'a',
      answer: 'Moi.',
      name: 'Elle le porte',
      effect:
        'Battement ne coûte plus rien au cœur, mais elle perd les trois quarts de ce qu’elle subit.',
    },
    {
      id: 'b',
      answer: 'Lui.',
      name: 'Il la porte',
      effect: 'Elle ne perd qu’un quart de ce qu’elle subit, mais Battement coûte 10 PV au cœur.',
    },
  ],
  traits: [
    {
      id: 'tison',
      name: 'Tison',
      effect: 'Battement fait 1d6 de plus.',
      rarity: 1,
    },
    {
      id: 'fievre-coeur',
      name: 'Fièvre',
      effect: 'Elle gagne 10 ft de Vitesse.',
      rarity: 1,
    },
    {
      id: 'cotes',
      name: 'Côtes serrées',
      effect: '+10 PV au maximum.',
      rarity: 1,
    },
    {
      id: 'escarbilles',
      name: 'Escarbilles',
      effect:
        'Un ennemi qui rate sa sauvegarde contre Battement est ébloui jusqu’à la fin du prochain tour de Cendre.',
      rarity: 1,
    },
    {
      id: 'onde-large',
      name: 'Il bat plus fort',
      effect: 'Battement touche jusqu’à 20 ft.',
      rarity: 2,
    },
    {
      id: 'attisee',
      name: 'Attisée',
      effect: 'Ses sorts de feu font 1 dégât de plus par ennemi à 10 ft d’elle (5 au plus).',
      rarity: 2,
    },
    {
      id: 'coup-de-sang',
      name: 'Coup de sang',
      effect: 'Un ennemi qui rate sa sauvegarde contre Battement est repoussé de 10 ft.',
      rarity: 2,
    },
    {
      id: 'transfusion',
      name: 'Transfusion',
      effect: 'Chaque ennemi qu’elle abat donne 4 PV temporaires au cœur (20 au plus).',
      rarity: 2,
    },
    {
      id: 'deux-battements',
      name: 'Deux battements',
      effect: 'Battement sert deux fois par tour.',
      rarity: 3,
    },
    {
      id: 'dernier-battement',
      name: 'Dernier battement',
      effect: 'Une fois par vague, le coup qui la mettrait à 0 PV ne blesse que le cœur.',
      rarity: 3,
    },
  ],
  art: 'brunehilde',
  spec: plainSpec('Cendre', '#e2572f', 'cendre'),
  fighter: {
    id: 'magicien-survie',
    name: 'Cendre',
    summary: 'Humaine, ensorceleuse',
    ancestry: { hp: 8, speed: 25 },
    classHp: 6,
    attributes: { str: 0, dex: 2, con: 2, int: 0, wis: 1, cha: 4 },
    ranks: {
      perception: 'trained',
      fortitude: 'trained',
      reflex: 'trained',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'expert',
    },
    armorId: 'clothing',
    weapons: ['dagger'],
    weaponCategories: ['simple'],
    kit: {
      items: [
        { itemId: 'dagger', qty: 1 },
        { itemId: 'clothing', qty: 1 },
        { itemId: 'potion-soins-mineure', qty: 1 },
      ],
      held: ['dagger'],
    },
    classKey: 'cha',
    abilities: { sorcerousPotency: true, reachSpell: true, toughness: true },
    toughness: true,
    skillRanks: {
      nature: { attr: 'wis', rank: 'trained' },
      diplomacy: { attr: 'cha', rank: 'trained' },
      deception: { attr: 'cha', rank: 'trained' },
      acrobatics: { attr: 'dex', rank: 'trained' },
    },
    spellcasting: {
      key: 'cha',
      tradition: 'primal',
      cantrips: ['ignition', 'electricArc', 'causticBlast', 'gougingClaw', 'tangleVine'],
      repertoire: [
        'breatheFire',
        'fear',
        'grease',
        'thunderstrike',
        'floatingFlame',
        'web',
        'resistEnergy',
      ],
      slotsByRank: [4, 3],
      defaultPrepared: [],
      spontaneous: { signature: ['breatheFire', 'floatingFlame'] },
    },
    levels: {
      4: {
        spellcasting: {
          slotsByRank: [4, 4],
          repertoire: [
            'breatheFire',
            'fear',
            'grease',
            'thunderstrike',
            'floatingFlame',
            'web',
            'resistEnergy',
            'acidGrip',
          ],
        },
      },
      5: {
        ranks: { fortitude: 'expert' },
        attributes: { dex: 3, con: 3, wis: 2 },
        spellcasting: {
          slotsByRank: [4, 4, 3],
          repertoire: [
            'breatheFire',
            'fear',
            'grease',
            'thunderstrike',
            'floatingFlame',
            'web',
            'resistEnergy',
            'acidGrip',
            'fireball',
            'slow',
            'haste',
          ],
          spontaneous: { signature: ['breatheFire', 'floatingFlame', 'fireball'] },
        },
        feats: [coded('Vigueur magique (Magical Fortitude) : Vigueur experte', 'ensorceleur 5')],
      },
      6: {
        spellcasting: {
          slotsByRank: [4, 4, 4],
          repertoire: [
            'breatheFire',
            'fear',
            'grease',
            'thunderstrike',
            'floatingFlame',
            'web',
            'resistEnergy',
            'acidGrip',
            'fireball',
            'slow',
            'haste',
            'lightningBolt',
          ],
        },
      },
      7: {
        ranks: { spells: 'expert' },
        speedBonus: 5,
        spellcasting: {
          slotsByRank: [4, 4, 4, 3],
          repertoire: [
            'breatheFire',
            'fear',
            'grease',
            'thunderstrike',
            'floatingFlame',
            'web',
            'resistEnergy',
            'acidGrip',
            'fireball',
            'slow',
            'haste',
            'lightningBolt',
            'wallOfFire',
            'weaponStorm',
            'fly',
          ],
        },
        feats: [
          coded('Incantation experte (Expert Spellcaster)', 'ensorceleur 7'),
          coded('Pied léger (Fleet) : +5 ft de Vitesse', 'don général 7'),
        ],
      },
      8: {
        spellcasting: {
          slotsByRank: [4, 4, 4, 4],
          repertoire: [
            'breatheFire',
            'fear',
            'grease',
            'thunderstrike',
            'floatingFlame',
            'web',
            'resistEnergy',
            'acidGrip',
            'fireball',
            'slow',
            'haste',
            'lightningBolt',
            'wallOfFire',
            'weaponStorm',
            'fly',
            'mountainResilience',
          ],
        },
      },
      9: {
        ranks: { reflex: 'expert' },
        spellcasting: {
          slotsByRank: [4, 4, 4, 4, 3],
          repertoire: [
            'breatheFire',
            'fear',
            'grease',
            'thunderstrike',
            'floatingFlame',
            'web',
            'resistEnergy',
            'acidGrip',
            'fireball',
            'slow',
            'haste',
            'lightningBolt',
            'wallOfFire',
            'weaponStorm',
            'fly',
            'mountainResilience',
            'howlingBlizzard',
            'impalingSpike',
            'toxicCloud',
          ],
        },
        feats: [coded('Réflexes experts (Reflex Expertise)', 'ensorceleur 9')],
      },
      10: {
        attributes: { cha: 5, dex: 4, con: 4, wis: 3 },
        spellcasting: { slotsByRank: [4, 4, 4, 4, 4] },
      },
    },
    feats: [
      coded('Incantation primaire spontanée, 4 emplacements par rang', 'ensorceleur'),
      coded('Puissance ensorcelée (Sorcerous Potency)', 'ensorceleur'),
      coded('Allonge de sort (Reach Spell)', 'don d’ensorceleur 1'),
      coded('Robustesse (Toughness)', 'don général 3'),
    ],
  },
};

// --- Le Locataire ------------------------------------------------------------------------------

/** Un seul corps : mêmes PV et mêmes affaires pour les trois ; chacun sort les siennes. */
const BODY = {
  id: 'magicien-survie',
  ancestry: { hp: 8, speed: 25 },
  classHp: 8,
  toughness: true,
  armorId: 'leather',
} as const;
const ITEMS = [
  { itemId: 'greataxe', qty: 1 },
  { itemId: 'staff', qty: 1 },
  { itemId: 'rapier', qty: 1 },
  { itemId: 'shortbow', qty: 1 },
  { itemId: 'leather', qty: 1 },
  { itemId: 'potion-soins-mineure', qty: 1 },
  { itemId: 'lanterne', qty: 1 },
];
const TOUGH = coded('Robustesse (Toughness)', 'don général 3');

const GOURDE: PregenSpec = {
  ...BODY,
  name: 'Gourde',
  summary: 'Barbare',
  attributes: { str: 4, dex: 2, con: 2, int: 0, wis: 1, cha: 0 },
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
  weapons: ['greataxe'],
  weaponCategories: ['simple', 'martial'],
  kit: { items: ITEMS, held: ['greataxe'] },
  classKey: 'str',
  critSpecAt5: { raging: true },
  abilities: { rage: true, rageDamage: 3, suddenCharge: true, toughness: true },
  skillRanks: {
    acrobatics: { attr: 'dex', rank: 'untrained' },
    nature: { attr: 'wis', rank: 'trained' },
  },
  levels: {
    5: {
      ranks: { weapons: 'expert' },
      attributes: { dex: 3, con: 3, wis: 2 },
      feats: [coded('Brutalité (Brutality) : armes expert', 'barbare 5')],
    },
    6: { abilities: { cleave: true }, feats: [coded('Tranchant (Cleave)', 'don de barbare 6')] },
    7: {
      ranks: { fortitude: 'master', athletics: 'master' },
      abilities: { saveUpgrades: ['fortitude'], weaponSpecialization: 2, rageDamage: 7 },
      feats: [
        coded('Colosse (Juggernaut) : Vigueur maître, réussite critique', 'barbare 7'),
        coded('Spécialisation martiale : +2 dégâts, Rage +7', 'barbare 7'),
      ],
    },
    9: {
      ranks: { reflex: 'expert' },
      abilities: { ragingResistance: true },
      feats: [coded('Résistance furieuse (Raging Resistance)', 'barbare 9')],
    },
    10: { attributes: { str: 5, dex: 4, con: 4, wis: 3 } },
  },
  feats: [
    coded('Rage : +3 dégâts (instinct de la furie)', 'barbare'),
    coded('Charge soudaine (Sudden Charge)', 'don de barbare 1'),
    TOUGH,
  ],
};

const SOURCIL: PregenSpec = {
  ...BODY,
  name: 'Maître Sourcil',
  summary: 'Magicien',
  attributes: { str: 0, dex: 2, con: 2, int: 4, wis: 1, cha: 0 },
  ranks: {
    perception: 'trained',
    fortitude: 'trained',
    reflex: 'trained',
    will: 'expert',
    weapons: 'trained',
    armor: 'trained',
    intimidation: 'untrained',
  },
  weapons: ['staff'],
  weaponCategories: ['simple'],
  kit: { items: ITEMS, held: ['staff'] },
  classKey: 'int',
  abilities: { reachSpell: true, toughness: true },
  skillRanks: {
    arcana: { attr: 'int', rank: 'expert' },
    society: { attr: 'int', rank: 'trained' },
    crafting: { attr: 'int', rank: 'trained' },
    occultism: { attr: 'int', rank: 'trained' },
    medicine: { attr: 'wis', rank: 'trained' },
    acrobatics: { attr: 'dex', rank: 'untrained' },
  },
  spellcasting: {
    key: 'int',
    tradition: 'arcane',
    cantrips: ['electricArc', 'telekineticProjectile', 'frostbite', 'daze', 'shield'],
    repertoire: ['breatheFire'],
    wholeList: true,
    slotsByRank: [3, 2],
    defaultPrepared: ['breatheFire', 'forceBarrage', 'fear', 'noiseBlast', 'floatingFlame'],
  },
  levels: {
    4: {
      spellcasting: {
        slotsByRank: [3, 3],
        defaultPrepared: [
          'breatheFire',
          'forceBarrage',
          'fear',
          'noiseBlast',
          'floatingFlame',
          'web',
        ],
      },
    },
    5: {
      ranks: { reflex: 'expert' },
      attributes: { dex: 3, con: 3, wis: 2 },
      spellcasting: {
        slotsByRank: [3, 3, 2],
        defaultPrepared: [
          'breatheFire',
          'forceBarrage',
          'fear',
          'noiseBlast',
          'floatingFlame',
          'web',
          'fireball',
          'slow',
        ],
      },
      feats: [coded('Réflexes experts (Reflex Expertise)', 'magicien 5')],
    },
    6: {
      spellcasting: {
        slotsByRank: [3, 3, 3],
        defaultPrepared: [
          'breatheFire',
          'forceBarrage',
          'fear',
          'noiseBlast',
          'floatingFlame',
          'web',
          'fireball',
          'slow',
          'lightningBolt',
        ],
      },
    },
    7: {
      ranks: { spells: 'expert' },
      spellcasting: {
        slotsByRank: [3, 3, 3, 2],
        defaultPrepared: [
          'breatheFire',
          'forceBarrage',
          'fear',
          'noiseBlast',
          'floatingFlame',
          'web',
          'fireball',
          'slow',
          'lightningBolt',
          'wallOfFire',
          'weaponStorm',
        ],
      },
      feats: [coded('Incantation experte (Expert Spellcaster)', 'magicien 7')],
    },
    8: {
      spellcasting: {
        slotsByRank: [3, 3, 3, 3],
        defaultPrepared: [
          'breatheFire',
          'forceBarrage',
          'fear',
          'noiseBlast',
          'floatingFlame',
          'web',
          'fireball',
          'slow',
          'lightningBolt',
          'wallOfFire',
          'weaponStorm',
          'confusion',
        ],
      },
    },
    9: {
      ranks: { fortitude: 'expert' },
      spellcasting: {
        slotsByRank: [3, 3, 3, 3, 2],
        defaultPrepared: [
          'breatheFire',
          'forceBarrage',
          'fear',
          'noiseBlast',
          'floatingFlame',
          'web',
          'fireball',
          'slow',
          'lightningBolt',
          'wallOfFire',
          'weaponStorm',
          'confusion',
          'howlingBlizzard',
          'impalingSpike',
        ],
      },
      feats: [coded('Vigueur magique (Magical Fortitude) : Vigueur experte', 'magicien 9')],
    },
    10: {
      attributes: { int: 5, dex: 4, con: 4, wis: 3 },
      spellcasting: {
        slotsByRank: [3, 3, 3, 3, 3],
        defaultPrepared: [
          'breatheFire',
          'forceBarrage',
          'fear',
          'noiseBlast',
          'floatingFlame',
          'web',
          'fireball',
          'slow',
          'lightningBolt',
          'wallOfFire',
          'weaponStorm',
          'confusion',
          'howlingBlizzard',
          'impalingSpike',
          'toxicCloud',
        ],
      },
    },
  },
  feats: [
    coded('Incantation arcanique préparée', 'magicien'),
    coded('Allonge de sort (Reach Spell)', 'don de magicien 1'),
    TOUGH,
  ],
};

const MOUCHE: PregenSpec = {
  ...BODY,
  name: 'Mouche',
  summary: 'Roublarde',
  attributes: { str: 0, dex: 4, con: 2, int: 1, wis: 1, cha: 2 },
  ranks: {
    perception: 'expert',
    fortitude: 'trained',
    reflex: 'expert',
    will: 'expert',
    weapons: 'trained',
    armor: 'trained',
    intimidation: 'trained',
    athletics: 'trained',
  },
  weapons: ['rapier', 'shortbow'],
  weaponCategories: ['simple', 'martial'],
  kit: { items: ITEMS, held: ['rapier'] },
  classKey: 'dex',
  thiefRacket: true,
  abilities: { sneakAttackDice: 1, nimbleDodge: true, toughness: true },
  skillRanks: {
    stealth: { attr: 'dex', rank: 'expert' },
    acrobatics: { attr: 'dex', rank: 'expert' },
    deception: { attr: 'cha', rank: 'trained' },
    diplomacy: { attr: 'cha', rank: 'trained' },
    society: { attr: 'int', rank: 'trained' },
  },
  levels: {
    5: {
      ranks: { weapons: 'expert' },
      attributes: { con: 3, wis: 2, cha: 3 },
      abilities: { sneakAttackDice: 2 },
      feats: [coded('Attaque sournoise 2d6, armes expert', 'roublard 5')],
    },
    7: {
      ranks: { perception: 'master', reflex: 'master' },
      abilities: { saveUpgrades: ['reflex'], weaponSpecialization: 2 },
      feats: [
        coded('Réflexes maître, réussite critique (Evasive Reflexes)', 'roublard 7'),
        coded('Spécialisation martiale (Weapon Specialization) : +2 dégâts', 'roublard 7'),
      ],
    },
    9: {
      ranks: { fortitude: 'expert' },
      feats: [coded('Vigueur experte', 'roublard 9')],
    },
    10: { attributes: { dex: 5, con: 4, wis: 3, cha: 4 } },
  },
  feats: [
    coded('Attaque sournoise 1d6 (Sneak Attack)', 'roublard'),
    coded('Racket du voleur : Dextérité aux dégâts', 'roublard'),
    coded('Esquive agile (Nimble Dodge)', 'don de roublard 1'),
    TOUGH,
  ],
};

export const LOCATAIRE: KitDef = {
  id: 'locataire',
  name: 'Le Locataire',
  title: 'trois clés, une serrure',
  role: 'Humain, trois âmes : barbare, magicien, roublarde',
  color: '#7f8f5a',
  story:
    'Le corps appartenait à quelqu’un de très ordonné. Il a sous-loué. Gourde était bouchère, Maître Sourcil notaire, Mouche passait par la fenêtre. Le bail est échu depuis longtemps, mais personne n’ose demander qui doit partir.',
  power:
    'Trois âmes se relaient, une par round : Gourde, puis Maître Sourcil, puis Mouche. Chacune a sa classe, ses armes et un cadeau d’arrivée : Gourde entre en rage, Maître Sourcil a une action de plus, et la cible de la première Frappe de Mouche est prise au dépourvu.',
  price:
    'Il ne choisit pas son tour. Et un coup critique reçu en réveille une autre au hasard, sur-le-champ : c’est elle qui jouera le prochain round.',
  relic: {
    name: 'Trousseau de clés',
    effect: 'Avant chaque vague, vous choisissez l’âme qui joue le premier round.',
  },
  question:
    'Le propriétaire est revenu. Il a gardé son chapeau à la main. « Lequel de vous trois est mort en premier ? »',
  variants: [
    {
      id: 'a',
      answer: 'Personne ici n’est mort, monsieur.',
      name: 'Colocation',
      effect:
        'Une fois par tour, pour 1 action, il passe la main à l’âme de son choix, mais plus aucune n’a de cadeau d’arrivée.',
    },
    {
      id: 'b',
      answer: 'On ne sait plus. On a fait un roulement.',
      name: 'Bail à vie',
      effect: 'Les cadeaux d’arrivée sont doublés, mais l’ordre des âmes est tiré au hasard.',
    },
  ],
  traits: [
    {
      id: 'clefs',
      name: 'Double des clés',
      effect: 'Chaque changement d’âme donne 5 PV temporaires.',
      rarity: 1,
    },
    {
      id: 'couperet',
      name: 'Le couperet',
      effect: 'Gourde fait 3 dégâts de plus au corps à corps.',
      rarity: 1,
    },
    {
      id: 'clause',
      name: 'Clause abusive',
      effect: 'Les sorts de Maître Sourcil font 2 dégâts de plus.',
      rarity: 1,
    },
    {
      id: 'lucarne',
      name: 'La lucarne',
      effect: 'Mouche gagne 15 ft de Vitesse.',
      rarity: 1,
    },
    {
      id: 'mitoyen',
      name: 'Mur mitoyen',
      effect: '+1 à la CA, quelle que soit l’âme.',
      rarity: 2,
    },
    {
      id: 'etat-des-lieux',
      name: 'État des lieux',
      effect: 'Un changement d’âme efface la peur et un état néfaste, saignement compris.',
      rarity: 2,
    },
    {
      id: 'insomnie',
      name: 'Insomnie',
      effect: 'L’âme réveillée par un critique frappe aussitôt l’ennemi, s’il est à sa portée.',
      rarity: 2,
    },
    {
      id: 'tapage',
      name: 'Tapage nocturne',
      effect: 'Quand une âme arrive, les ennemis à 10 ft sont effrayés 1.',
      rarity: 2,
    },
    {
      id: 'quatrieme',
      name: 'Le quatrième locataire',
      effect: 'Une fois par vague, à 0 PV, un inconnu tient le corps debout avec 15 PV.',
      rarity: 3,
    },
    {
      id: 'fete',
      name: 'Fête des voisins',
      effect: 'Au premier round de chaque vague, l’âme qui joue reçoit les trois cadeaux.',
      rarity: 3,
    },
  ],
  art: 'magicien-human',
  spec: { ...plainSpec('Le Locataire', '#7f8f5a', 'locataire'), soul: 1 },
  // Entre deux vagues, c'est le notaire qui tient les comptes, et le grimoire.
  fighter: SOURCIL,
  souls: [GOURDE, SOURCIL, MOUCHE],
};
