/**
 * Survie, étape C : les boss des vagues 5 et 10 (trois possibles à chacune, tirés au hasard).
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
  wave: 5 | 10;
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
    hpMax: 65,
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
    budget: 80,
    guards: [],
    pool: ['giant-bat'],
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
];

export function bossById(id: string | null | undefined): BossDef | undefined {
  return BOSSES.find((b) => b.id === id);
}
