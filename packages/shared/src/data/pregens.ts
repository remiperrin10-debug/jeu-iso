/**
 * Les 6 personnages prêts à jouer, niveau 1, calculés avec les règles du Player Core :
 * attaque = modificateur + maîtrise ; CA = 10 + Dex plafonnée + maîtrise + armure ;
 * PV = ascendance + (classe + Constitution) par niveau. Maîtrise : entraîné = niveau + 2,
 * expert = niveau + 4.
 * Lot 7 : le niveau est un paramètre (magicien de niveau 3 à 5 du mode survie).
 */
import type {
  Abilities,
  AttackProfile,
  Attributes,
  CreatureTemplate,
  FeatInfo,
  Skills,
  SpellcastingProfile,
  StartingKit,
  WeaponProficiency,
} from './templates.ts';
import { ARMORS, SHIELDS, weaponById } from './items.ts';

export type Rank = 'untrained' | 'trained' | 'expert';

export function rankBonus(rank: Rank, level: number): number {
  if (rank === 'untrained') return 0;
  return level + (rank === 'trained' ? 2 : 4);
}

export interface PregenSpec {
  id: string;
  name: string;
  summary: string;
  /** Lot 8 : sens de l'ascendance (vision nocturne de l'elfe, vision dans le noir du nain). */
  ancestry: { hp: number; speed: number; senses?: CreatureTemplate['senses'] };
  /** Bonus de Vitesse d'un don (Elfe agile : +5 ft). */
  speedBonus?: number;
  classHp: number;
  attributes: Attributes;
  ranks: {
    perception: Rank;
    fortitude: Rank;
    reflex: Rank;
    will: Rank;
    weapons: Rank;
    armor: Rank;
    intimidation: Rank;
    /** Lot 9 : Athlétisme (manœuvres) ; absent : non entraîné. */
    athletics?: Rank;
  };
  armorId: string;
  shieldId?: string;
  weapons: string[];
  /** Catégories d'armes maîtrisées au rang `ranks.weapons` (les attaques à mains nues aussi). */
  weaponCategories: ('simple' | 'martial')[];
  thiefRacket?: boolean;
  kit: StartingKit;
  abilities: Abilities;
  skills?: Skills;
  feats?: FeatInfo[];
  /** Lot 7 : Robustesse (don général) : +1 PV par niveau. */
  toughness?: boolean;
  /** Lanceur de sorts : caractéristique clé, et le reste du profil sans attaque ni DD. */
  spellcasting?: { key: keyof Attributes } & Omit<SpellcastingProfile, 'attack' | 'dc'>;
  defaultExploration?: 'search' | 'avoidNotice';
  /** Lot 9, étape 3 : attribut clé de la classe (DD de classe). */
  classKey?: keyof Attributes;
  /** Lot 9, étape 3 : effets critiques spécialisés gagnés au niveau 5 (selon la classe). */
  critSpecAt5?: NonNullable<Abilities['critSpec']>;
}

/**
 * Attaque avec une arme : attribut (Dextérité à distance, la meilleure de Force et Dextérité avec
 * la finesse, sinon Force) + maîtrise de la catégorie ; dégâts : Force au contact (Dextérité avec
 * le racket du voleur et une arme de finesse), rien à distance.
 */
export function attackProfile(
  a: Attributes,
  proficiency: WeaponProficiency,
  weaponId: string,
  thiefRacket = false,
): AttackProfile {
  const w = weaponById(weaponId);
  const attackAttr = w.kind === 'ranged' ? a.dex : w.finesse ? Math.max(a.str, a.dex) : a.str;
  const damageBonus = w.kind === 'ranged' ? 0 : thiefRacket && w.finesse ? a.dex : a.str;
  return { weaponId, bonus: attackAttr + proficiency[w.category], damageBonus };
}

export function buildPregen(spec: PregenSpec, level = 1): CreatureTemplate {
  const a = spec.attributes;
  const r = (rank: Rank): number => rankBonus(rank, level);
  const armor = ARMORS[spec.armorId];
  if (!armor) throw new Error(`Armure inconnue : ${spec.armorId}`);
  if (spec.shieldId && !SHIELDS[spec.shieldId])
    throw new Error(`Bouclier inconnu : ${spec.shieldId}`);
  const speedPenalty =
    a.str >= armor.strength ? Math.max(0, armor.speedPenalty - 5) : armor.speedPenalty;
  const weaponProficiency: WeaponProficiency = {
    simple: spec.weaponCategories.includes('simple') ? r(spec.ranks.weapons) : 0,
    martial: spec.weaponCategories.includes('martial') ? r(spec.ranks.weapons) : 0,
    unarmed: r(spec.ranks.weapons),
  };
  const attacks = spec.weapons.map((weaponId) => {
    weaponById(weaponId);
    return attackProfile(a, weaponProficiency, weaponId, spec.thiefRacket);
  });
  return {
    id: spec.id,
    name: spec.name,
    level,
    side: 'party',
    summary: spec.summary,
    ...(spec.ancestry.senses ? { senses: spec.ancestry.senses } : {}),
    attributes: a,
    hpMax: spec.ancestry.hp + (spec.classHp + a.con) * level + (spec.toughness ? level : 0),
    ac: 10 + Math.min(a.dex, armor.dexCap) + r(spec.ranks.armor) + armor.acBonus,
    speedFeet: spec.ancestry.speed + (spec.speedBonus ?? 0) - speedPenalty,
    perception: a.wis + r(spec.ranks.perception),
    fortitude: a.con + r(spec.ranks.fortitude),
    reflex: a.dex + r(spec.ranks.reflex),
    will: a.wis + r(spec.ranks.will),
    intimidation: a.cha + r(spec.ranks.intimidation),
    // Lot 9, étape 3 : DD de classe : 10 + attribut clé + maîtrise (qualifié jusqu'au niveau 10).
    ...(spec.classKey ? { classDc: 10 + a[spec.classKey] + rankBonus('trained', level) } : {}),
    ...(spec.ranks.athletics ? { athletics: a.str + r(spec.ranks.athletics) } : {}),
    attacks,
    armorId: spec.armorId,
    ...(spec.shieldId ? { shieldId: spec.shieldId } : {}),
    // Lot 9, étape 3 : effets critiques spécialisés au niveau 5.
    abilities:
      spec.critSpecAt5 && level >= 5
        ? { ...spec.abilities, critSpec: spec.critSpecAt5 }
        : spec.abilities,
    ...(spec.abilities.rage ? { rageTempHp: level + a.con } : {}),
    ...(spec.skills ? { skills: spec.skills } : {}),
    ...(spec.feats ? { feats: spec.feats } : {}),
    ...(spec.defaultExploration ? { defaultExploration: spec.defaultExploration } : {}),
    ...(spec.spellcasting ? { spellcasting: spellProfile(spec.spellcasting, a, level) } : {}),
    weaponProficiency,
    ...(spec.thiefRacket ? { thiefRacket: true } : {}),
    kit: spec.kit,
  };
}

const potion = { itemId: 'potion-soins-mineure', qty: 1 };

/** Attaque des sorts = clé + maîtrise (entraîné) ; DD des sorts = 10 + ce même total. */
function spellProfile(
  sc: NonNullable<PregenSpec['spellcasting']>,
  a: Attributes,
  level: number,
): SpellcastingProfile {
  const { key, ...rest } = sc;
  const attack = a[key] + rankBonus('trained', level);
  return { ...rest, attack, dc: 10 + attack };
}

/**
 * Lot 9 : fiches des prétirés, gardées pour les reconstruire à un autre niveau (renforts du mode
 * survie, lot 11 ; effets critiques au niveau 5).
 */
export const PREGEN_SPECS: readonly PregenSpec[] = [
  {
    id: 'kael',
    name: 'Kael',
    summary: 'Humain, guerrier',
    ancestry: { hp: 8, speed: 25 },
    classHp: 10,
    attributes: { str: 4, dex: 2, con: 2, int: 0, wis: 1, cha: 0 },
    ranks: {
      perception: 'expert',
      fortitude: 'expert',
      reflex: 'expert',
      will: 'trained',
      weapons: 'expert',
      armor: 'trained',
      intimidation: 'trained',
      athletics: 'trained',
    },
    armorId: 'chainMail',
    shieldId: 'steelShield',
    weapons: ['longsword'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'longsword', qty: 1 },
        { itemId: 'steelShield', qty: 1 },
        { itemId: 'chainMail', qty: 1 },
        potion,
      ],
      held: ['longsword'],
    },
    classKey: 'str',
    critSpecAt5: { groups: ['sword'] },
    abilities: {
      reactiveStrike: true,
      shieldBlock: true,
      suddenCharge: true,
      reactiveShield: true,
    },
    skills: { acrobatics: 2 },
    feats: [
      { name: 'Frappe réactive (Reactive Strike)', source: 'guerrier', coded: true },
      { name: 'Blocage au bouclier (Shield Block)', source: 'guerrier', coded: true },
      { name: 'Charge soudaine (Sudden Charge)', source: 'don de guerrier 1', coded: true },
      {
        name: 'Ambition naturelle (Natural Ambition) → Bouclier réactif (Reactive Shield)',
        source: 'don d’humain 1',
        coded: true,
      },
      {
        name: 'Regard intimidant (Intimidating Glare)',
        source: 'don de compétence',
        coded: false,
        note: 'les langues ne sont pas modélisées',
      },
    ],
  },
  {
    id: 'lyra',
    name: 'Lyra',
    summary: 'Elfe, rôdeuse',
    ancestry: { hp: 6, speed: 30, senses: { lowLightVision: true } },
    speedBonus: 5,
    classHp: 10,
    attributes: { str: 1, dex: 4, con: 1, int: 1, wis: 2, cha: 0 },
    ranks: {
      perception: 'expert',
      fortitude: 'expert',
      reflex: 'expert',
      will: 'trained',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
    },
    armorId: 'leather',
    weapons: ['shortbow', 'shortsword'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'shortbow', qty: 1 },
        { itemId: 'shortsword', qty: 1 },
        { itemId: 'leather', qty: 1 },
        potion,
      ],
      held: ['shortbow'],
    },
    classKey: 'dex',
    critSpecAt5: { prey: true },
    abilities: { huntPrey: true, precisionEdge: true, huntedShot: true, battleMedicine: true },
    skills: { acrobatics: 4, medicine: 5 },
    feats: [
      { name: 'Chasser une proie, Précision (Hunter’s Edge)', source: 'rôdeur', coded: true },
      { name: 'Tir du chasseur (Hunted Shot)', source: 'don de rôdeur 1', coded: true },
      { name: 'Elfe agile (Nimble Elf) : +5 ft de Vitesse', source: 'don d’elfe 1', coded: true },
      { name: 'Médecine de guerre (Battle Medicine)', source: 'don de compétence', coded: true },
    ],
  },
  {
    id: 'bram',
    name: 'Bram',
    summary: 'Nain, barbare',
    ancestry: { hp: 10, speed: 20, senses: { darkvision: true } },
    classHp: 12,
    attributes: { str: 4, dex: 2, con: 2, int: 0, wis: 1, cha: 0 },
    ranks: {
      perception: 'expert',
      fortitude: 'expert',
      reflex: 'trained',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
      athletics: 'trained',
    },
    armorId: 'hide',
    weapons: ['greataxe'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [{ itemId: 'greataxe', qty: 1 }, { itemId: 'hide', qty: 1 }, potion],
      held: ['greataxe'],
    },
    classKey: 'str',
    critSpecAt5: { raging: true },
    abilities: {
      rage: true,
      quickTempered: true,
      rageDamage: 3,
      suddenCharge: true,
      dwarvenDoughtiness: true,
    },
    skills: { acrobatics: 2 },
    feats: [
      { name: 'Rage', source: 'barbare', coded: true },
      {
        name: 'Instinct de la furie (Fury Instinct) : Rage +3 dégâts, un don de barbare 1 de plus',
        source: 'barbare',
        coded: true,
      },
      {
        name: 'Quick-Tempered : rage gratuite à l’initiative',
        source: 'don de barbare 1',
        coded: true,
      },
      { name: 'Charge soudaine (Sudden Charge)', source: 'don de barbare 1 (furie)', coded: true },
      {
        name: 'Ténacité naine (Dwarven Doughtiness) : effrayé −2 en fin de tour',
        source: 'don de nain 1',
        coded: true,
      },
    ],
  },
  {
    id: 'sora',
    name: 'Sora',
    summary: 'Halfeline, roublarde (voleur)',
    ancestry: { hp: 6, speed: 25 },
    classHp: 8,
    attributes: { str: 0, dex: 4, con: 1, int: 1, wis: 1, cha: 2 },
    ranks: {
      perception: 'expert',
      fortitude: 'trained',
      reflex: 'expert',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
    },
    armorId: 'leather',
    weapons: ['rapier'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'rapier', qty: 1 },
        { itemId: 'dagger', qty: 1 },
        { itemId: 'leather', qty: 1 },
      ],
      held: ['rapier'],
    },
    thiefRacket: true,
    classKey: 'dex',
    critSpecAt5: { offGuardAgile: true },
    abilities: {
      sneakAttackDice: 1,
      surpriseAttack: true,
      nimbleDodge: true,
      halflingLuck: true,
      catFallFeet: 10,
    },
    skills: { acrobatics: 7, stealth: 7, diplomacy: 5, deception: 5 },
    defaultExploration: 'avoidNotice',
    feats: [
      { name: 'Attaque sournoise 1d6, racket du voleur', source: 'roublard', coded: true },
      {
        name: 'Attaque surprise (Surprise Attack) : si l’initiative est en Discrétion',
        source: 'roublard',
        coded: true,
      },
      { name: 'Esquive agile (Nimble Dodge)', source: 'don de roublard 1', coded: true },
      {
        name: 'Chance halfeline (Halfling Luck)',
        source: 'don de halfelin 1',
        coded: true,
        note: 'une fois par partie',
      },
      {
        name: 'Chute féline (Cat Fall) : chutes 10 ft plus courtes',
        source: 'don de compétence',
        coded: true,
      },
    ],
  },
  {
    id: 'isaure',
    name: 'Isaure',
    summary: 'Humaine, clerc cloîtrée',
    ancestry: { hp: 8, speed: 25 },
    classHp: 8,
    attributes: { str: 0, dex: 2, con: 2, int: 0, wis: 4, cha: 1 },
    ranks: {
      perception: 'trained',
      fortitude: 'trained',
      reflex: 'trained',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'untrained',
    },
    armorId: 'clothing',
    weapons: ['mace'],
    weaponCategories: ['simple'],
    kit: {
      items: [
        { itemId: 'mace', qty: 1 },
        { itemId: 'clothing', qty: 1 },
      ],
      held: ['mace'],
    },
    classKey: 'wis',
    abilities: { healingHands: true },
    skills: { acrobatics: 2, medicine: 7, diplomacy: 4 },
    spellcasting: {
      key: 'wis',
      tradition: 'divine',
      // Lot 10 : 5 tours de magie (Player Core p. 112) et toute la liste divine.
      cantrips: ['divineLance', 'shield', 'stabilize', 'vitalityLash', 'guidance'],
      repertoire: ['bless', 'heal'],
      wholeList: true,
      slotsByRank: [2],
      font: { count: 4, spellId: 'heal' },
      focus: { points: 1, spells: ['healersBlessing'] },
      defaultPrepared: ['bless', 'heal'],
    },
    feats: [
      { name: 'Source divine (Divine Font) : 4 Guérison de plus', source: 'clerc', coded: true },
      {
        name: 'Initiée du domaine de la guérison (Domain Initiate) → Bénédiction du guérisseur',
        source: 'clerc cloîtré',
        coded: true,
      },
      {
        name: 'Ambition naturelle (Natural Ambition) → Mains guérisseuses (Healing Hands)',
        source: 'don d’humain 1',
        coded: true,
      },
    ],
  },
  {
    id: 'fenn',
    name: 'Fenn',
    summary: 'Elfe, magicien (magie de bataille)',
    ancestry: { hp: 6, speed: 30, senses: { lowLightVision: true } },
    speedBonus: 5,
    classHp: 6,
    attributes: { str: 1, dex: 2, con: 0, int: 4, wis: 1, cha: 1 },
    ranks: {
      perception: 'trained',
      fortitude: 'trained',
      reflex: 'trained',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'untrained',
    },
    armorId: 'clothing',
    weapons: ['staff'],
    weaponCategories: ['simple'],
    kit: {
      items: [
        { itemId: 'staff', qty: 1 },
        { itemId: 'clothing', qty: 1 },
      ],
      held: ['staff'],
    },
    classKey: 'int',
    abilities: {},
    skills: { acrobatics: 2 },
    spellcasting: {
      key: 'int',
      tradition: 'arcane',
      cantrips: ['electricArc', 'causticBlast', 'telekineticProjectile', 'shield'],
      // Lot 10 : un 5e sort de rang 1 au grimoire (Player Core p. 200 : 5 sorts au niveau 1).
      repertoire: ['forceBarrage', 'breatheFire', 'sleep', 'grease', 'dizzyingColors'],
      slotsByRank: [2],
      curriculum: { spells: ['breatheFire', 'forceBarrage'] },
      focus: { points: 1, spells: ['forceBolt'] },
      bondedItem: true,
      defaultPrepared: ['sleep', 'forceBarrage', 'breatheFire'],
    },
    feats: [
      {
        name: 'École de magie de bataille : Trait de force, programme (Souffle de feu, Projectile magique)',
        source: 'magicien',
        coded: true,
      },
      { name: 'Lien arcanique (Drain Bonded Item)', source: 'magicien', coded: true },
      { name: 'Elfe agile (Nimble Elf) : +5 ft de Vitesse', source: 'don d’elfe 1', coded: true },
      {
        name: 'Thèse : Substitution de sort (Spell Substitution)',
        source: 'magicien',
        coded: false,
        note: 'demande 10 minutes, hors combat',
      },
    ],
  },
];

export const PREGENS: readonly CreatureTemplate[] = PREGEN_SPECS.map((spec) => buildPregen(spec));

/** Lot 9 : un prétiré reconstruit à un autre niveau (même identifiant de profil). */
export function pregenAtLevel(id: string, level: number): CreatureTemplate {
  const spec = PREGEN_SPECS.find((x) => x.id === id);
  if (!spec) throw new Error(`Prétiré inconnu : ${id}`);
  return buildPregen(spec, level);
}

/**
 * Lot 7 : Fenn au niveau 3 (mode survie, essai des convocations). Progression du magicien
 * (Player Core p. 192-197) : emplacements 3 au rang 1 et 2 au rang 2, plus un emplacement du
 * programme par rang ; tours de magie intensifiés au rang 2 ; don de magicien 2 et don général 3.
 * PV : 6 (elfe) + (6 + Con 0) × 3 + Robustesse 3 = 27. Attaque des sorts +9, DD 19.
 */
export const FENN_LEVEL3: CreatureTemplate = {
  ...fennLevel3(),
  heroId: 'fenn',
  survivalOnly: true,
};

function fennLevel3(): CreatureTemplate {
  return buildPregen(
    {
      id: 'fenn-3',
      name: 'Fenn',
      summary: 'Elfe, magicien niveau 3 (magie de bataille)',
      ancestry: { hp: 6, speed: 30, senses: { lowLightVision: true } },
      speedBonus: 5,
      classHp: 6,
      toughness: true,
      attributes: { str: 1, dex: 2, con: 0, int: 4, wis: 1, cha: 1 },
      ranks: {
        perception: 'trained',
        fortitude: 'trained',
        reflex: 'trained',
        will: 'expert',
        weapons: 'trained',
        armor: 'trained',
        intimidation: 'untrained',
      },
      armorId: 'clothing',
      weapons: ['staff'],
      weaponCategories: ['simple'],
      kit: {
        items: [
          { itemId: 'staff', qty: 1 },
          { itemId: 'clothing', qty: 1 },
          { itemId: 'potion-soins-mineure', qty: 1 },
        ],
        held: ['staff'],
      },
      abilities: { toughness: true },
      skills: { acrobatics: 2 },
      spellcasting: {
        key: 'int',
        tradition: 'arcane',
        cantrips: ['electricArc', 'causticBlast', 'telekineticProjectile', 'shield'],
        repertoire: [
          'forceBarrage',
          'breatheFire',
          'sleep',
          'grease',
          'summonAnimal',
          'summonUndead',
          'summonElemental',
        ],
        slotsByRank: [3, 2],
        curriculum: { spells: ['breatheFire', 'forceBarrage'] },
        focus: { points: 1, spells: ['forceBolt'] },
        bondedItem: true,
        // Rang 1 : 3 normaux puis le programme ; rang 2 : 2 normaux puis le programme.
        defaultPrepared: [
          'summonAnimal',
          'summonUndead',
          'sleep',
          'forceBarrage',
          'summonElemental',
          'summonAnimal',
          'breatheFire',
        ],
      },
      feats: [
        {
          name: 'École de magie de bataille : Trait de force, programme (Souffle de feu, Projectile magique)',
          source: 'magicien',
          coded: true,
        },
        { name: 'Lien arcanique (Drain Bonded Item)', source: 'magicien', coded: true },
        { name: 'Elfe agile (Nimble Elf) : +5 ft de Vitesse', source: 'don d’elfe 1', coded: true },
        { name: 'Robustesse (Toughness) : +3 PV', source: 'don général 3', coded: true },
        {
          name: 'Extension de tours de magie (Cantrip Expansion)',
          source: 'don de magicien 2',
          coded: false,
          note: 'deux tours de magie de plus dans le livre : sans effet ici',
        },
      ],
    },
    3,
  );
}
