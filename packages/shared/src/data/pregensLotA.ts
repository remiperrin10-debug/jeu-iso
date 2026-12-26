/**
 * Renforts du lot A (demande de Rémi, 26/12/2026) : Aldis, championne de la justice ; Aubin, moine au
 * style du tigre ; Orme, druide de l'ordre de l'orage ; Zélie, alchimiste bombardière. Mêmes règles
 * de fiche que les autres prétirés (pregens.ts) ; progressions du champion (Player Core 2 p. 86-90),
 * du moine (p. 114-117), de l'alchimiste (p. 56-62) et du druide (Player Core p. 122-127).
 */
import type { PregenSpec } from './pregens.ts';

const potion = { itemId: 'potion-soins-mineure', qty: 1 };
const FLEET = {
  name: 'Pied léger (Fleet) : +5 ft de Vitesse',
  source: 'don général 7',
  coded: true,
};
const TOUGH = { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true };

const ALDIS: PregenSpec = {
  id: 'aldis',
  name: 'Aldis',
  summary: 'Naine, championne de la justice',
  ancestry: { hp: 10, speed: 20, senses: { darkvision: true } },
  // Fer sans fardeau (don de nain 1) : le malus de Vitesse de l'armure ne compte pas.
  speedBonus: 5,
  classHp: 10,
  attributes: { str: 4, dex: 0, con: 3, int: 0, wis: 2, cha: 0 },
  ranks: {
    perception: 'trained',
    fortitude: 'expert',
    reflex: 'trained',
    will: 'expert',
    weapons: 'trained',
    armor: 'trained',
    intimidation: 'trained',
    athletics: 'trained',
  },
  armorId: 'fullPlate',
  shieldId: 'steelShield',
  weapons: ['warhammer'],
  weaponCategories: ['simple', 'martial'],
  kit: {
    items: [
      { itemId: 'warhammer', qty: 1 },
      { itemId: 'steelShield', qty: 1 },
      { itemId: 'fullPlate', qty: 1 },
      potion,
    ],
    held: ['warhammer'],
  },
  classKey: 'str',
  abilities: { shieldBlock: true, retributiveStrike: true, defensiveAdvance: true },
  skillRanks: { religion: { attr: 'wis', rank: 'trained' } },
  spellcasting: {
    key: 'cha',
    tradition: 'divine',
    cantrips: [],
    repertoire: [],
    slotsByRank: [],
    focus: { points: 1, spells: ['layOnHands'] },
    defaultPrepared: [],
  },
  feats: [
    {
      name: 'Frappe de représailles : un ennemi frappe un allié à 15 ft, il subit 2 + niveau dégâts de moins',
      source: 'cause de la justice',
      coded: true,
      note: 'et une Frappe en retour s’il est à portée ; seulement contre les Frappes',
    },
    { name: 'Imposition des mains (Lay on Hands)', source: 'champion 1', coded: true },
    { name: 'Blocage au bouclier (Shield Block)', source: 'champion 1', coded: true },
    {
      name: 'Avancée défensive (Defensive Advance) : bouclier levé, Marcher et Frapper pour 2 actions',
      source: 'don de champion 1',
      coded: true,
    },
    {
      name: 'Fer sans fardeau (Unburdened Iron) : l’armure ne la ralentit pas',
      source: 'don de nain 1',
      coded: true,
    },
  ],
  levels: {
    3: {
      ranks: { athletics: 'expert' },
      toughness: true,
      abilities: { toughness: true },
      shieldId: 'blessedShield',
      feats: [
        {
          name: 'Bouclier béni (Blessed Shield) : Solidité 8, 64 PV',
          source: 'bénédiction du dévot 3',
          coded: true,
        },
        TOUGH,
      ],
    },
    5: {
      ranks: { weapons: 'expert' },
      attributes: { dex: 1, con: 4, wis: 3, cha: 1 },
      feats: [{ name: 'Armes expertes', source: 'champion 5', coded: true }],
    },
    6: {
      abilities: { shieldWarden: true },
      feats: [
        {
          name: 'Gardien au bouclier (Shield Warden) : son blocage protège aussi un allié voisin',
          source: 'don de champion 6',
          coded: true,
        },
      ],
    },
    7: {
      ranks: { armor: 'expert', athletics: 'master' },
      abilities: { weaponSpecialization: 2 },
      shieldId: 'blessedShield7',
      speedBonus: 5,
      feats: [
        { name: 'Armures expertes', source: 'champion 7', coded: true },
        { name: 'Spécialisation martiale : +2 dégâts', source: 'champion 7', coded: true },
        FLEET,
      ],
    },
    8: {
      abilities: { quickShieldBlock: true },
      feats: [
        {
          name: 'Blocage rapide (Quick Shield Block) : une réaction de plus pour bloquer',
          source: 'don de champion 8',
          coded: true,
        },
      ],
    },
    9: {
      ranks: { classDc: 'expert', spells: 'expert', reflex: 'expert', fortitude: 'master' },
      abilities: { saveUpgrades: ['fortitude'] },
      feats: [
        {
          name: 'Corps sacré (Sacred Body) : Vigueur maître, réussite critique',
          source: 'champion 9',
          coded: true,
        },
        {
          name: 'Réaction implacable (Relentless Reaction)',
          source: 'champion 9',
          coded: false,
          note: 'les dégâts d’esprit persistants ne sont pas codés',
        },
      ],
    },
    10: {
      attributes: { str: 5, dex: 2, con: 5, wis: 4 },
      shieldId: 'blessedShield10',
    },
  },
};

const AUBIN: PregenSpec = {
  id: 'aubin',
  name: 'Aubin',
  summary: 'Humain, moine au style du tigre',
  ancestry: { hp: 8, speed: 25 },
  classHp: 10,
  attributes: { str: 3, dex: 4, con: 1, int: 0, wis: 1, cha: 0 },
  ranks: {
    perception: 'trained',
    fortitude: 'expert',
    reflex: 'expert',
    will: 'expert',
    weapons: 'trained',
    armor: 'expert',
    intimidation: 'trained',
    athletics: 'trained',
  },
  armorId: 'clothing',
  weapons: ['bandelettes'],
  weaponCategories: ['simple'],
  kit: {
    items: [{ itemId: 'bandelettes', qty: 1 }, { itemId: 'clothing', qty: 1 }, potion],
    held: ['bandelettes'],
  },
  classKey: 'dex',
  critSpecAt5: { groups: ['brawling'] },
  abilities: { flurryOfBlows: true, tigerStance: true, incredibleInitiative: true },
  skillRanks: {
    acrobatics: { attr: 'dex', rank: 'trained' },
    stealth: { attr: 'dex', rank: 'trained' },
  },
  feats: [
    {
      name: 'Déluge de coups (Flurry of Blows) : deux Frappes à mains nues pour 1 action',
      source: 'moine',
      coded: true,
      note: 'une seule cible ; si le premier coup la met hors de combat, le second va à un voisin',
    },
    { name: 'Poings puissants (Powerful Fist) : 1d6', source: 'moine', coded: true },
    {
      name: 'Posture du tigre (Tiger Stance) : griffes 1d8, saignement 1d4 au critique, pas de 10 ft',
      source: 'don de moine 1',
      coded: true,
    },
    {
      name: 'Formation générale (General Training) → Initiative incroyable : +2 à l’initiative',
      source: 'don d’humain 1',
      coded: true,
    },
  ],
  levels: {
    2: {
      abilities: { stunningBlows: true },
      feats: [
        {
          name: 'Coups étourdissants (Stunning Blows) : après un Déluge qui blesse, Vigueur ou étourdi 1',
          source: 'don de moine 2',
          coded: true,
        },
      ],
    },
    3: {
      ranks: { athletics: 'expert' },
      toughness: true,
      abilities: { toughness: true },
      speedBonus: 10,
      feats: [
        {
          name: 'Déplacement extraordinaire (Incredible Movement) : +10 ft',
          source: 'moine 3',
          coded: true,
        },
        TOUGH,
      ],
    },
    4: {
      abilities: { deflectProjectile: true },
      feats: [
        {
          name: 'Dévier un projectile (Deflect Projectile) : réaction, +4 à la CA contre un tir',
          source: 'don de moine 4',
          coded: true,
        },
      ],
    },
    5: {
      ranks: { weapons: 'expert', perception: 'expert' },
      attributes: { str: 4, con: 2, wis: 2 },
      feats: [
        { name: 'Coups experts, Perception experte', source: 'moine 5', coded: true },
        {
          name: 'Effet critique des poings : Vigueur ou ralenti 1',
          source: 'moine 5',
          coded: true,
        },
      ],
    },
    6: {
      abilities: { tigerSlash: true },
      feats: [
        {
          name: 'Entaille du tigre (Tiger Slash) : 2 actions, deux dés de plus, repousse de 5 ft',
          source: 'don de moine 6',
          coded: true,
        },
      ],
    },
    7: {
      ranks: { reflex: 'master', athletics: 'master' },
      abilities: { saveUpgrades: ['reflex'], weaponSpecialization: 2 },
      speedBonus: 10,
      feats: [
        {
          name: 'Voie de la perfection : Réflexes maître, réussite critique',
          source: 'moine 7',
          coded: true,
        },
        { name: 'Spécialisation martiale : +2 dégâts', source: 'moine 7', coded: true },
        { name: 'Déplacement extraordinaire : +15 ft', source: 'moine 7', coded: true },
        FLEET,
      ],
    },
    9: {
      ranks: { classDc: 'expert' },
      feats: [{ name: 'Moine expert : DD de classe', source: 'moine 9', coded: true }],
    },
    10: { attributes: { dex: 5, con: 3, wis: 3 } },
  },
};

const ORME: PregenSpec = {
  id: 'orme',
  name: 'Orme',
  summary: 'Gnome, druide de l’orage',
  ancestry: { hp: 8, speed: 25, senses: { lowLightVision: true } },
  classHp: 8,
  attributes: { str: -1, dex: 2, con: 2, int: 1, wis: 4, cha: 1 },
  ranks: {
    perception: 'trained',
    fortitude: 'trained',
    reflex: 'trained',
    will: 'expert',
    weapons: 'trained',
    armor: 'trained',
    intimidation: 'untrained',
  },
  armorId: 'leather',
  shieldId: 'steelShield',
  weapons: ['staff'],
  weaponCategories: ['simple'],
  kit: {
    items: [
      { itemId: 'staff', qty: 1 },
      { itemId: 'steelShield', qty: 1 },
      { itemId: 'leather', qty: 1 },
      potion,
    ],
    held: ['staff'],
  },
  classKey: 'wis',
  abilities: { shieldBlock: true },
  skillRanks: {
    acrobatics: { attr: 'dex', rank: 'trained' },
    medicine: { attr: 'wis', rank: 'trained' },
    nature: { attr: 'wis', rank: 'trained' },
  },
  spellcasting: {
    key: 'wis',
    tradition: 'primal',
    wholeList: true,
    cantrips: ['electricArc', 'frostbite', 'tangleVine', 'guidance', 'stabilize'],
    repertoire: [],
    slotsByRank: [2],
    focus: { points: 1, spells: ['tempestSurge'] },
    defaultPrepared: ['heal', 'thunderstrike'],
  },
  feats: [
    {
      name: 'Ordre de l’orage : Déferlante de tempête',
      source: 'druide',
      coded: true,
    },
    { name: 'Blocage au bouclier (Shield Block)', source: 'druide', coded: true },
    {
      name: 'Enfant de l’orage (Storm Born), Voix de la nature',
      source: 'druide',
      coded: false,
      note: 'ni météo ni animaux à qui parler dans le jeu',
    },
  ],
  levels: {
    2: {
      abilities: { reachSpell: true },
      spellcasting: { slotsByRank: [3], defaultPrepared: ['heal', 'heal', 'thunderstrike'] },
      feats: [{ name: 'Allonge de sort (Reach Spell)', source: 'don de druide (2)', coded: true }],
    },
    3: {
      ranks: { fortitude: 'expert', perception: 'expert' },
      skillRanks: { nature: { attr: 'wis', rank: 'expert' } },
      toughness: true,
      abilities: { toughness: true },
      spellcasting: {
        slotsByRank: [3, 2],
        defaultPrepared: ['heal', 'heal', 'thunderstrike', 'heal', 'acidGrip'],
      },
      feats: [{ name: 'Vigueur et Perception expertes', source: 'druide 3', coded: true }, TOUGH],
    },
    4: {
      abilities: { widenSpell: true },
      spellcasting: {
        slotsByRank: [3, 3],
        defaultPrepared: ['heal', 'heal', 'thunderstrike', 'heal', 'acidGrip', 'floatingFlame'],
      },
      feats: [
        { name: 'Élargissement de sort (Widen Spell)', source: 'don de druide (4)', coded: true },
      ],
    },
    5: {
      ranks: { reflex: 'expert' },
      attributes: { dex: 3, con: 3, cha: 2, int: 2 },
      spellcasting: {
        slotsByRank: [3, 3, 2],
        defaultPrepared: [
          'heal',
          'thunderstrike',
          'thunderstrike',
          'heal',
          'heal',
          'acidGrip',
          'lightningBolt',
          'fireball',
        ],
      },
      feats: [{ name: 'Réflexes experts', source: 'druide 5', coded: true }],
    },
    6: {
      spellcasting: {
        slotsByRank: [3, 3, 3],
        defaultPrepared: [
          'heal',
          'thunderstrike',
          'thunderstrike',
          'heal',
          'heal',
          'acidGrip',
          'heal',
          'lightningBolt',
          'fireball',
        ],
      },
    },
    7: {
      ranks: { spells: 'expert' },
      speedBonus: 5,
      spellcasting: {
        slotsByRank: [3, 3, 3, 2],
        defaultPrepared: [
          'heal',
          'thunderstrike',
          'thunderstrike',
          'heal',
          'heal',
          'acidGrip',
          'heal',
          'lightningBolt',
          'fireball',
          'heal',
          'fireball',
        ],
      },
      feats: [
        { name: 'Incantation experte (Expert Spellcaster)', source: 'druide 7', coded: true },
        FLEET,
      ],
    },
    8: {
      spellcasting: {
        slotsByRank: [3, 3, 3, 3],
        defaultPrepared: [
          'heal',
          'thunderstrike',
          'thunderstrike',
          'heal',
          'heal',
          'acidGrip',
          'heal',
          'lightningBolt',
          'fireball',
          'heal',
          'fireball',
          'wallOfFire',
        ],
      },
    },
    9: {
      spellcasting: {
        slotsByRank: [3, 3, 3, 3, 2],
        defaultPrepared: [
          'heal',
          'thunderstrike',
          'thunderstrike',
          'heal',
          'heal',
          'acidGrip',
          'heal',
          'lightningBolt',
          'fireball',
          'heal',
          'fireball',
          'wallOfFire',
          'howlingBlizzard',
          'heal',
        ],
      },
    },
    10: {
      attributes: { wis: 5, dex: 4, con: 4 },
      spellcasting: {
        slotsByRank: [3, 3, 3, 3, 3],
        defaultPrepared: [
          'heal',
          'thunderstrike',
          'thunderstrike',
          'heal',
          'heal',
          'acidGrip',
          'heal',
          'lightningBolt',
          'fireball',
          'heal',
          'fireball',
          'wallOfFire',
          'howlingBlizzard',
          'heal',
          'impalingSpike',
        ],
      },
    },
  },
};

const ZELIE: PregenSpec = {
  id: 'zelie',
  name: 'Zélie',
  summary: 'Halfeline, alchimiste bombardière',
  ancestry: { hp: 6, speed: 25 },
  classHp: 8,
  attributes: { str: -1, dex: 3, con: 1, int: 4, wis: 2, cha: 0 },
  ranks: {
    perception: 'trained',
    fortitude: 'expert',
    reflex: 'expert',
    will: 'trained',
    weapons: 'trained',
    armor: 'trained',
    intimidation: 'trained',
  },
  armorId: 'leather',
  weapons: ['bombe-feu', 'bombe-foudre', 'bombe-givre', 'fiole-instable'],
  weaponCategories: ['simple'],
  kit: { items: [{ itemId: 'leather', qty: 1 }, potion], held: [] },
  classKey: 'int',
  // 2 + Intelligence fioles polyvalentes, et quatre bombes de l'alchimie avancée.
  abilities: { bombs: 10, halflingLuck: true },
  skillRanks: {
    acrobatics: { attr: 'dex', rank: 'trained' },
    crafting: { attr: 'int', rank: 'expert' },
    arcana: { attr: 'int', rank: 'trained' },
    society: { attr: 'int', rank: 'trained' },
  },
  feats: [
    {
      name: 'Alchimie rapide : 10 bombes par vague, puis des fioles instables sans limite',
      source: 'alchimiste',
      coded: true,
      note: '6 fioles et 4 des 8 objets de l’alchimie avancée ; les quatre autres ne sont pas joués',
    },
    {
      name: 'Bombardière (Bomber) : l’éclaboussure épargne ses alliés',
      source: 'champ de recherche',
      coded: true,
      note: 'si l’un d’eux est touché, elle se limite à la cible',
    },
    {
      name: 'Bombardier rapide (Quick Bomber) : préparer et lancer pour 1 action',
      source: 'don d’alchimiste 1',
      coded: true,
    },
    { name: 'Chance des halfelins (Halfling Luck)', source: 'don de halfelin 1', coded: true },
  ],
  levels: {
    3: {
      toughness: true,
      abilities: { toughness: true },
      feats: [
        {
          name: 'Bombes modérées : deux dés, +1 d’objet à l’attaque',
          source: 'formules de niveau 3',
          coded: true,
        },
        TOUGH,
      ],
    },
    5: {
      attributes: { dex: 4, con: 2, wis: 3, cha: 1 },
      abilities: { splashInt: true },
      feats: [
        {
          name: 'Découverte de champ : éclaboussure égale à l’Intelligence',
          source: 'alchimiste 5',
          coded: true,
        },
      ],
    },
    7: {
      ranks: { weapons: 'expert', will: 'expert' },
      skillRanks: { crafting: { attr: 'int', rank: 'master' } },
      speedBonus: 5,
      feats: [
        { name: 'Bombes expertes, Volonté experte', source: 'alchimiste 7', coded: true },
        FLEET,
      ],
    },
    8: {
      abilities: { stickyBomb: true },
      feats: [
        {
          name: 'Bombe collante (Sticky Bomb) : une fois par round, l’éclaboussure devient aussi persistante',
          source: 'don d’alchimiste 8',
          coded: true,
        },
      ],
    },
    9: {
      ranks: { classDc: 'expert', perception: 'expert' },
      feats: [{ name: 'Perception experte', source: 'alchimiste 9', coded: true }],
    },
    10: {
      attributes: { int: 5, con: 3, wis: 4 },
      abilities: { bombs: 11, expandedSplash: true },
      feats: [
        {
          name: 'Éclaboussure étendue (Expanded Splash) : plus forte, à 10 ft',
          source: 'don d’alchimiste 10',
          coded: true,
        },
      ],
    },
  },
};

export const LOT_A_SPECS: readonly PregenSpec[] = [ALDIS, AUBIN, ORME, ZELIE];
