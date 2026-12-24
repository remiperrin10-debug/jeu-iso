/**
 * Survie, étape C : les boss des vagues 5 et 10 (trois possibles à chacune, tirés au hasard), puis
 * des vagues 15, 20 et 25 du mode sans fin.
 *
 * Profils dérivés des créatures du Monster Core, renforcés à la main sur l'échelle des créatures de
 * niveau 4 à 6 (GM Core, « Building Creatures ») : ce sont des créations du jeu, pas des règles. Le
 * chef de guerre orque garde son profil d'origine.
 *
 * Chaque boss a une phase à la moitié de ses PV, et un pouvoir annoncé un round à l'avance (zone au
 * sol) ou, pour le Fossoyeur, le don de relever les morts.
 */
import { BESTIARY } from './bestiary.ts';
import type { CreatureTemplate } from './templates.ts';

export interface BossZone {
  name: string;
  /** Annonce au moment où la zone apparaît. */
  warning: string;
  dice: { count: number; sides: number };
  type: string;
  save: 'reflex' | 'fortitude' | 'will';
  dc: number;
}

export interface BossDef {
  id: string;
  templateId: string;
  wave: number;
  name: string;
  /** Ce que le joueur sait avant la vague. */
  summary: string;
  budget: number;
  guards: readonly string[];
  pool: readonly string[];
  sides: number;
  /** Engins de siège (étape D). */
  engines?: readonly ('ram' | 'ladders' | 'catapult')[];
  zone?: BossZone;
  /** Relève un ennemi tombé, un round sur deux. */
  raises?: boolean;
  phase: {
    name: string;
    text: string;
    /** Créatures qui surgissent près du boss. */
    calls?: readonly string[];
    /** PV temporaires et Vitesse en plus, pour le boss (ou tous les siens). */
    tempHp?: number;
    speed?: number;
    everyone?: boolean;
    /** Éteint les feux de la carte jusqu'à la fin de la vague. */
    douse?: boolean;
  };
}

function boss(baseId: string, over: Partial<CreatureTemplate> & { id: string }): CreatureTemplate {
  const t = BESTIARY.find((x) => x.id === baseId);
  if (!t) throw new Error(`Profil inconnu : ${baseId}`);
  const { summon: _summon, ...rest } = t;
  void _summon;
  return { ...rest, ...over, side: 'enemy' };
}

export const BOSS_TEMPLATES: readonly CreatureTemplate[] = [
  boss('goblin-commando', {
    id: 'boss-grotgar',
    name: 'Grotgar, roi gobelin',
    level: 3,
    summary: 'Boss, créature 3 (gobelin) : hache-cheval, arc court, bombes',
    hpMax: 50,
    ac: 19,
    perception: 11,
    fortitude: 10,
    reflex: 10,
    will: 8,
    intimidation: 11,
    skills: { acrobatics: 11, stealth: 10 },
    athletics: 12,
    attacks: [
      { weaponId: 'horsechopper', bonus: 12, damageBonus: 5 },
      { weaponId: 'shortbow', bonus: 11, damageBonus: 2 },
    ],
  }),
  boss('ogre-spider', {
    id: 'boss-matriarche',
    name: 'La Mère des toiles',
    level: 4,
    summary: 'Boss, créature 4 (araignée ogre) : venin, toile, éclosions',
    hpMax: 45,
    ac: 18,
    perception: 11,
    fortitude: 12,
    reflex: 11,
    will: 8,
    attacks: [
      {
        weaponId: 'ogre-spider-fangs',
        bonus: 11,
        damageBonus: 2,
        striking: 1,
        afflictionId: 'ogre-spider-venom-weak',
      },
      {
        weaponId: 'ogre-spider-web',
        bonus: 10,
        damageBonus: 0,
        effects: ['webTrap'],
        noDamage: true,
        webDc: 17,
      },
    ],
  }),
  boss('plague-zombie', {
    id: 'boss-fossoyeur',
    name: 'Le Fossoyeur',
    level: 3,
    summary: 'Boss, créature 3 (mort-vivant) : relève les morts',
    hpMax: 70,
    ac: 17,
    perception: 9,
    fortitude: 12,
    reflex: 7,
    will: 11,
    intimidation: 10,
    athletics: 13,
    attacks: [{ weaponId: 'plague-fist', bonus: 11, damageBonus: 6, effects: ['grab'] }],
    // Lui n'est pas lent : sa garde l'est.
    abilities: {},
    weaknesses: { slashing: 5, vitality: 10 },
  }),
  boss('gargoyle', {
    id: 'boss-karnoth',
    name: 'Karnoth, gargouille ancienne',
    level: 5,
    summary: 'Boss, créature 5 (bête, terre) : vole, résiste aux coups, fait pleuvoir la pierre',
    hpMax: 100,
    ac: 21,
    perception: 14,
    fortitude: 15,
    reflex: 13,
    will: 14,
    intimidation: 8,
    skills: { acrobatics: 13, stealth: 14 },
    athletics: 15,
    // Moins que les gargouilles ordinaires (5), qui n'ont que 40 PV.
    resistances: { bludgeoning: 3, piercing: 3, slashing: 3 },
    attacks: [
      { weaponId: 'gargoyle-jaws', bonus: 13, damageBonus: 3, striking: 1 },
      { weaponId: 'gargoyle-claw', bonus: 13, damageBonus: 3, striking: 1 },
    ],
  }),
  boss('skeletal-mage', {
    id: 'boss-vashara',
    name: 'Vashara, l’archimage d’os',
    level: 6,
    summary: 'Boss, créature 6 (mort-vivant) : sorts arcaniques, tempête d’os',
    hpMax: 90,
    ac: 23,
    perception: 14,
    fortitude: 12,
    reflex: 14,
    will: 17,
    intimidation: 10,
    spellcasting: {
      tradition: 'arcane',
      attack: 16,
      dc: 24,
      cantrips: ['ignition', 'frostbite'],
      repertoire: ['breatheFire', 'grease', 'lightningBolt', 'forceBarrage'],
      slotsByRank: [4, 0, 3],
      defaultPrepared: [
        'breatheFire',
        'breatheFire',
        'grease',
        'forceBarrage',
        'lightningBolt',
        'lightningBolt',
        'forceBarrage',
      ],
    },
  }),
  // Mode sans fin : profils du Monster Core, renforcés à la main.
  boss('ogre-boss', {
    id: 'boss-morgash',
    name: 'Morgash le Crochet',
    summary: 'Boss, créature 7 (chef ogre) : crochet énorme, appelle sa famille',
    hpMax: 150,
  }),
  boss('wyvern', {
    id: 'boss-skarn',
    name: 'Skarn, wyverne borgne',
    level: 7,
    summary: 'Boss, créature 7 (dragon) : vole, crache son venin, dard mortel',
    hpMax: 120,
    ac: 25,
    perception: 15,
    fortitude: 17,
    reflex: 14,
    will: 14,
    attacks: [
      { weaponId: 'wyvern-fangs', bonus: 18, damageBonus: 6, striking: 1 },
      {
        weaponId: 'wyvern-stinger',
        bonus: 16,
        damageBonus: 6,
        striking: 1,
        afflictionId: 'wyvern-venom',
      },
      { weaponId: 'wyvern-claw', bonus: 18, damageBonus: 6, striking: 1, effects: ['grab'] },
    ],
  }),
  boss('troll', {
    id: 'boss-vorgul',
    name: 'Vorgul, seigneur troll',
    level: 10,
    summary: 'Boss, créature 10 (troll) : hache, rugissement primordial, régénération 20',
    attributes: { str: 7, dex: 2, con: 6, int: 0, wis: 0, cha: 5 },
    hpMax: 240,
    ac: 29,
    perception: 19,
    fortitude: 23,
    reflex: 17,
    will: 15,
    intimidation: 22,
    athletics: 22,
    attacks: [
      { weaponId: 'battleAxe', bonus: 24, damageBonus: 13, striking: 1 },
      { weaponId: 'troll-claw', bonus: 23, damageBonus: 13, striking: 1 },
    ],
  }),
  boss('frost-giant', {
    id: 'boss-hrimgar',
    name: 'Hrimgar, jarl du givre',
    level: 10,
    summary: 'Boss, créature 10 (géant du givre) : hache, souffle glacial, grêle',
    hpMax: 200,
    ac: 31,
    perception: 19,
    fortitude: 25,
    reflex: 18,
    will: 18,
    attacks: [
      { weaponId: 'greataxe', bonus: 23, damageBonus: 14, striking: 1 },
      {
        weaponId: 'giant-icicle',
        bonus: 21,
        damageBonus: 2,
        striking: 1,
        extraDamage: { count: 3, sides: 6, type: 'cold' },
      },
    ],
    abilities: {
      reactiveStrike: true,
      breath: {
        name: 'Souffle glacial',
        range: 30,
        dc: 30,
        damage: { count: 6, sides: 6, type: 'cold' },
      },
    },
  }),
  boss('fire-giant', {
    id: 'boss-surtha',
    name: 'Surtha, reine de la forge',
    level: 11,
    summary: 'Boss, créature 11 (géante de feu) : épée ardente, pluie de braises',
    hpMax: 240,
    ac: 33,
    perception: 20,
    fortitude: 25,
    reflex: 18,
    will: 20,
    attacks: [
      {
        weaponId: 'giant-greatsword',
        bonus: 26,
        damageBonus: 15,
        striking: 1,
        extraDamage: { count: 1, sides: 6, type: 'fire' },
      },
      {
        weaponId: 'giant-flame',
        bonus: 23,
        damageBonus: 2,
        striking: 3,
        persistent: { count: 2, sides: 6, type: 'fire' },
      },
    ],
  }),
];

export const BOSSES: readonly BossDef[] = [
  {
    id: 'grotgar',
    templateId: 'boss-grotgar',
    wave: 5,
    name: 'Grotgar, roi gobelin',
    summary: 'Il lance des bombes et appelle les siens quand il faiblit.',
    budget: 90,
    guards: ['goblin-pyro'],
    pool: ['goblin-warrior', 'goblin-commando'],
    sides: 2,
    zone: {
      name: 'Bombe du roi',
      warning: 'Grotgar allume une mèche énorme…',
      dice: { count: 2, sides: 6 },
      type: 'fire',
      save: 'reflex',
      dc: 18,
    },
    phase: {
      name: 'À moi, mes braves !',
      text: 'Le roi souffle dans sa corne : deux guerriers surgissent.',
      calls: ['goblin-warrior', 'goblin-warrior'],
      tempHp: 10,
    },
  },
  {
    id: 'matriarche',
    templateId: 'boss-matriarche',
    wave: 5,
    name: 'La Mère des toiles',
    summary: 'Une araignée énorme. Blessée, elle laisse éclore sa portée.',
    budget: 60,
    guards: [],
    pool: ['hunting-spider'],
    sides: 2,
    zone: {
      name: 'Pluie de venin',
      warning: 'L’abdomen de la Mère se gonfle…',
      dice: { count: 2, sides: 6 },
      type: 'poison',
      save: 'reflex',
      dc: 18,
    },
    phase: {
      name: 'Éclosion',
      text: 'Ses œufs se déchirent : deux araignées chasseuses en sortent.',
      calls: ['hunting-spider', 'hunting-spider'],
    },
  },
  {
    id: 'fossoyeur',
    templateId: 'boss-fossoyeur',
    wave: 5,
    name: 'Le Fossoyeur',
    summary: 'Un round sur deux, il relève un de ses morts (une fois chacun). Abattez-le d’abord.',
    budget: 80,
    guards: ['zombie-shambler', 'skeleton-guard'],
    pool: ['zombie-shambler', 'skeleton-guard', 'wolf-skeleton'],
    sides: 2,
    raises: true,
    phase: {
      name: 'La terre s’ouvre',
      text: 'Deux squelettes s’extirpent du sol autour de lui.',
      calls: ['skeleton-guard', 'skeleton-guard'],
    },
  },
  {
    id: 'warchief',
    templateId: 'orc-warchief',
    wave: 10,
    name: 'Le chef de guerre',
    summary: 'Il galvanise ses orques. Blessé, il rend toute la horde furieuse.',
    budget: 140,
    guards: ['orc-veteran', 'orc-veteran'],
    pool: ['orc-scrapper', 'orc-scrapper-elite', 'orc-veteran', 'wolf-elite', 'gargoyle'],
    engines: ['ram'],
    sides: 2,
    zone: {
      name: 'Volée de javelots',
      warning: 'Le chef lève le bras : la horde vise le ciel…',
      dice: { count: 4, sides: 6 },
      type: 'piercing',
      save: 'reflex',
      dc: 21,
    },
    phase: {
      name: 'Sang du clan',
      text: 'Son sang coule, et la horde hurle avec lui.',
      tempHp: 8,
      speed: 10,
      everyone: true,
    },
  },
  {
    id: 'karnoth',
    templateId: 'boss-karnoth',
    wave: 10,
    name: 'Karnoth, gargouille ancienne',
    summary:
      'Elle vole par-dessus vos murs et fait pleuvoir la pierre. Blessée, elle appelle une nuée.',
    budget: 140,
    guards: ['gargoyle'],
    pool: ['giant-bat', 'gargoyle'],
    sides: 2,
    zone: {
      name: 'Pluie de pierres',
      warning: 'Karnoth monte et lâche un pan de mur…',
      dice: { count: 3, sides: 6 },
      type: 'bludgeoning',
      save: 'reflex',
      dc: 20,
    },
    phase: {
      name: 'Cri de pierre',
      text: 'Son aile se brise ; ses cris attirent deux chauves-souris géantes.',
      calls: ['giant-bat', 'giant-bat'],
    },
  },
  {
    id: 'vashara',
    templateId: 'boss-vashara',
    wave: 10,
    name: 'Vashara, l’archimage d’os',
    summary: 'Des sorts, une tempête d’os, et la nuit complète quand elle est blessée.',
    budget: 170,
    guards: ['skeleton-guard'],
    pool: ['skeleton-guard', 'wolf-skeleton', 'plague-zombie'],
    sides: 2,
    zone: {
      name: 'Tempête d’os',
      warning: 'Les os épars se mettent à tourner…',
      dice: { count: 4, sides: 6 },
      type: 'slashing',
      save: 'reflex',
      dc: 24,
    },
    phase: {
      name: 'Nuit éternelle',
      text: 'Tous les feux s’éteignent d’un coup. Deux squelettes répondent à l’appel.',
      calls: ['skeleton-guard', 'skeleton-guard'],
      douse: true,
    },
  },
  // --- Mode sans fin ---
  {
    id: 'morgash',
    templateId: 'boss-morgash',
    wave: 15,
    name: 'Morgash le Crochet',
    summary: 'Un chef ogre et sa famille. Blessé, il hurle : deux ogres accourent.',
    budget: 150,
    guards: ['ogre'],
    pool: ['ogre', 'ogre-elite'],
    engines: ['ram'],
    sides: 2,
    zone: {
      name: 'Quartier de roc',
      warning: 'Morgash arrache un rocher du sol…',
      dice: { count: 5, sides: 6 },
      type: 'bludgeoning',
      save: 'reflex',
      dc: 23,
    },
    phase: {
      name: 'À table !',
      text: 'Morgash hurle le nom des siens : deux ogres accourent.',
      calls: ['ogre', 'ogre'],
      tempHp: 20,
    },
  },
  {
    id: 'skarn',
    templateId: 'boss-skarn',
    wave: 15,
    name: 'Skarn, wyverne borgne',
    summary: 'Elle vole par-dessus vos murs et crache son venin. Blessée, elle devient folle.',
    budget: 110,
    guards: [],
    pool: ['wyvern-weak', 'giant-bat-elite'],
    sides: 2,
    zone: {
      name: 'Crachat de venin',
      warning: 'La gorge de Skarn se gonfle…',
      dice: { count: 5, sides: 6 },
      type: 'poison',
      save: 'fortitude',
      dc: 23,
    },
    phase: {
      name: 'Fureur borgne',
      text: 'Skarn hurle et se jette sur tout ce qui bouge.',
      tempHp: 30,
      speed: 20,
    },
  },
  {
    id: 'vorgul',
    templateId: 'boss-vorgul',
    wave: 20,
    name: 'Vorgul, seigneur troll',
    summary: 'Il se régénère : du feu ou de la foudre, sinon rien. Blessé, il relance ses trolls.',
    budget: 330,
    guards: [],
    pool: ['troll-weak', 'troll'],
    sides: 2,
    zone: {
      name: 'Rugissement primordial',
      warning: 'Vorgul emplit ses poumons…',
      dice: { count: 8, sides: 6 },
      type: 'sonic',
      save: 'fortitude',
      dc: 27,
    },
    phase: {
      name: 'Sang noir',
      text: 'Son sang fume et la meute redouble : chaque troll se redresse.',
      tempHp: 20,
      everyone: true,
    },
  },
  {
    id: 'hrimgar',
    templateId: 'boss-hrimgar',
    wave: 20,
    name: 'Hrimgar, jarl du givre',
    summary: 'Hache et souffle glacial. Blessé, il éteint tous les feux de la place.',
    budget: 290,
    guards: ['wolf-elite', 'wolf-elite'],
    pool: ['wolf-elite', 'ogre-elite'],
    sides: 2,
    zone: {
      name: 'Grêle de lames',
      warning: 'L’air se fige autour de Hrimgar…',
      dice: { count: 8, sides: 6 },
      type: 'cold',
      save: 'reflex',
      dc: 28,
    },
    phase: {
      name: 'Long hiver',
      text: 'Un vent noir souffle tous les feux. Hrimgar rit.',
      tempHp: 40,
      douse: true,
    },
  },
  {
    id: 'surtha',
    templateId: 'boss-surtha',
    wave: 25,
    name: 'Surtha, reine de la forge',
    summary: 'Géante de feu : épée ardente et pluie de braises. Blessée, elle appelle ses trolls.',
    budget: 480,
    guards: ['troll'],
    pool: ['troll', 'troll-elite', 'fire-giant-weak'],
    engines: ['ram', 'catapult'],
    sides: 2,
    zone: {
      name: 'Pluie de braises',
      warning: 'Surtha lève son épée : le ciel rougit…',
      dice: { count: 10, sides: 6 },
      type: 'fire',
      save: 'reflex',
      dc: 30,
    },
    phase: {
      name: 'La forge s’ouvre',
      text: 'La terre se fend de rouge : deux trolls en sortent.',
      calls: ['troll', 'troll'],
      tempHp: 40,
    },
  },
];

export function bossById(id: string | null | undefined): BossDef | undefined {
  return BOSSES.find((b) => b.id === id);
}
