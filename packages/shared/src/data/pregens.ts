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
import { LOT_A_SPECS } from './pregensLotA.ts';
import { LOT_B_SPECS } from './pregensLotB.ts';
import { lucienFrom } from './pregensLucien.ts';
import { MOUNTED_SPECS } from './pregensMonte.ts';
import { RANGED_SPECS } from './pregensRanged.ts';

export type Rank = 'untrained' | 'trained' | 'expert' | 'master';

export function rankBonus(rank: Rank, level: number): number {
  if (rank === 'untrained') return 0;
  return level + (rank === 'trained' ? 2 : rank === 'expert' ? 4 : 6);
}

/** Lot 11 : compétence calculée au niveau (attribut + maîtrise). Non entraîné : l'attribut seul. */
export interface SkillRank {
  attr: keyof Attributes;
  rank: Rank;
}

/**
 * Lot 11 : ce qui change en atteignant un niveau (cumulatif) : maîtrises, attributs (primes du
 * niveau 5), capacités, compétences, dons, sorts.
 */
export interface LevelStep {
  ranks?: Partial<PregenSpec['ranks']>;
  attributes?: Partial<Attributes>;
  abilities?: Abilities;
  skillRanks?: Partial<Record<keyof Skills, SkillRank>>;
  feats?: FeatInfo[];
  /** Bonus de Vitesse ajouté (Pas furieux, Pied léger). */
  speedBonus?: number;
  toughness?: boolean;
  shieldId?: string;
  spellcasting?: Partial<Omit<SpellcastingProfile, 'attack' | 'dc'>>;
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
    /** Incantation et DD de classe (entraîné sans indication). */
    spells?: Rank;
    classDc?: Rank;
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
  /**
   * Lot 11 : compétences calculées au niveau (remplacent `skills`) : attribut et maîtrise.
   */
  skillRanks?: Partial<Record<keyof Skills, SkillRank>>;
  /** Lot 11 : progression par niveau (renforts du mode survie, niveaux 3 à 5). */
  levels?: Readonly<Record<number, LevelStep>>;
}

/** Lot 11 : la fiche avec tout ce qui a été gagné jusqu'au niveau `level` compris. */
export function specAtLevel(spec: PregenSpec, level: number): PregenSpec {
  let out: PregenSpec = spec;
  const steps = Object.keys(spec.levels ?? {})
    .map(Number)
    .filter((n) => n <= level)
    .sort((a, b) => a - b);
  for (const n of steps) {
    const st = spec.levels?.[n];
    if (!st) continue;
    out = {
      ...out,
      ranks: { ...out.ranks, ...st.ranks },
      attributes: { ...out.attributes, ...st.attributes },
      abilities: { ...out.abilities, ...st.abilities },
      ...(st.skillRanks ? { skillRanks: { ...out.skillRanks, ...st.skillRanks } } : {}),
      ...(st.feats ? { feats: [...(out.feats ?? []), ...st.feats] } : {}),
      ...(st.speedBonus ? { speedBonus: (out.speedBonus ?? 0) + st.speedBonus } : {}),
      ...(st.toughness ? { toughness: true } : {}),
      ...(st.shieldId ? { shieldId: st.shieldId } : {}),
      ...(st.spellcasting && out.spellcasting
        ? { spellcasting: { ...out.spellcasting, ...st.spellcasting } }
        : {}),
    };
  }
  return out;
}

function skillsAt(spec: PregenSpec, level: number): Skills | undefined {
  if (!spec.skillRanks) return spec.skills;
  const out: Skills = {};
  for (const [k, v] of Object.entries(spec.skillRanks) as [keyof Skills, SkillRank][])
    out[k] = spec.attributes[v.attr] + rankBonus(v.rank, level);
  return out;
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
  /** Enquêteur : l'Intelligence vaut la Dextérité (arme à distance, agile ou de finesse). */
  cunning = false,
): AttackProfile {
  const w = weaponById(weaponId);
  const dex = cunning ? Math.max(a.dex, a.int) : a.dex;
  const attackAttr =
    w.kind === 'ranged' ? dex : w.finesse || (cunning && w.agile) ? Math.max(a.str, dex) : a.str;
  // Lancer : toute la Force ; propulsion : la moitié (un malus compte en entier).
  const damageBonus =
    w.kind === 'ranged'
      ? w.thrown
        ? a.str
        : w.propulsive
          ? a.str < 0
            ? a.str
            : Math.floor(a.str / 2)
          : 0
      : thiefRacket && w.finesse
        ? a.dex
        : a.str;
  return { weaponId, bonus: attackAttr + proficiency[w.category], damageBonus };
}

/** Bombe au niveau de qui la prépare : modérée (3 ; fiole 4), puis supérieure (11 ; fiole 12). */
function bombProfile(attack: AttackProfile, level: number): AttackProfile {
  const kind = weaponById(attack.weaponId).bomb;
  if (!kind) return attack;
  const late = kind === 'vial' ? 1 : 0;
  const tier = level >= 11 + late ? 2 : level >= 3 + late ? 1 : 0;
  return tier === 0
    ? attack
    : { ...attack, bonus: attack.bonus + tier, potency: tier, striking: tier };
}

export function buildPregen(base: PregenSpec, level = 1): CreatureTemplate {
  const spec = specAtLevel(base, level);
  const skills = skillsAt(spec, level);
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
    return bombProfile(
      attackProfile(
        a,
        weaponProficiency,
        weaponId,
        spec.thiefRacket,
        !!spec.abilities.strategicStrikeDice,
      ),
      level,
    );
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
    // Rempart (harnois, Player Core p. 273) : +3 au lieu de la Dextérité.
    reflex: (spec.armorId === 'fullPlate' ? Math.max(3, a.dex) : a.dex) + r(spec.ranks.reflex),
    will: a.wis + r(spec.ranks.will),
    intimidation: a.cha + r(spec.ranks.intimidation),
    // Lot 9, étape 3 : DD de classe : 10 + attribut clé + maîtrise (expert au niveau 9 pour certains).
    ...(spec.classKey
      ? { classDc: 10 + a[spec.classKey] + r(spec.ranks.classDc ?? 'trained') }
      : {}),
    ...(spec.ranks.athletics ? { athletics: a.str + r(spec.ranks.athletics) } : {}),
    attacks,
    armorId: spec.armorId,
    ...(spec.shieldId ? { shieldId: spec.shieldId } : {}),
    // Lot 9, étape 3 : effets critiques spécialisés au niveau 5.
    abilities:
      spec.critSpecAt5 && level >= 5
        ? { ...spec.abilities, critSpec: { ...spec.abilities.critSpec, ...spec.critSpecAt5 } }
        : spec.abilities,
    ...(spec.abilities.rage ? { rageTempHp: level + a.con } : {}),
    ...(skills ? { skills } : {}),
    ...(spec.feats ? { feats: spec.feats } : {}),
    ...(spec.defaultExploration ? { defaultExploration: spec.defaultExploration } : {}),
    ...(spec.spellcasting
      ? { spellcasting: spellProfile(spec.spellcasting, a, r(spec.ranks.spells ?? 'trained')) }
      : {}),
    weaponProficiency,
    ...(spec.thiefRacket ? { thiefRacket: true } : {}),
    kit: spec.kit,
  };
}

const potion = { itemId: 'potion-soins-mineure', qty: 1 };

/** Attaque des sorts = clé + maîtrise ; DD des sorts = 10 + ce même total. */
function spellProfile(
  sc: NonNullable<PregenSpec['spellcasting']>,
  a: Attributes,
  proficiency: number,
): SpellcastingProfile {
  const { key, ...rest } = sc;
  const attack = a[key] + proficiency;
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
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'untrained' },
      society: { attr: 'int', rank: 'trained' },
    },
    // Lot 11 : progression du guerrier (Player Core p. 138-141).
    levels: {
      3: {
        ranks: { will: 'expert', athletics: 'expert' },
        toughness: true,
        abilities: { toughness: true },
        feats: [
          {
            name: 'Bravoure (Bravery) : Volonté experte',
            source: 'guerrier 3',
            coded: true,
            note: 'la baisse d’effrayé en plus n’est pas codée',
          },
          { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true },
        ],
      },
      5: {
        ranks: { weapons: 'master', intimidation: 'expert' },
        attributes: { dex: 3, con: 3, wis: 2 },
        feats: [
          {
            name: 'Maîtrise martiale (Fighter Weapon Mastery) : maître',
            source: 'guerrier 5',
            coded: true,
            note: 'compté pour toutes ses armes (hypothèse ; épées dans les règles)',
          },
        ],
      },
      7: {
        ranks: { perception: 'master', athletics: 'master' },
        abilities: { incredibleInitiative: true, weaponSpecialization: 3 },
        speedBonus: 5,
        feats: [
          {
            name: 'Vétéran du champ de bataille (Battlefield Surveyor) : Perception maître, +2 à l’initiative',
            source: 'guerrier 7',
            coded: true,
          },
          {
            name: 'Spécialisation martiale (Weapon Specialization) : +3 dégâts',
            source: 'guerrier 7',
            coded: true,
          },
          { name: 'Pied léger (Fleet) : +5 ft de Vitesse', source: 'don général 7', coded: true },
        ],
      },
      8: {
        abilities: { quickShieldBlock: true },
        feats: [
          {
            name: 'Blocage rapide (Quick Shield Block) : une réaction de plus par tour pour bloquer au bouclier',
            source: 'don de guerrier 8',
            coded: true,
          },
        ],
      },
      9: {
        ranks: { fortitude: 'master', classDc: 'expert' },
        abilities: { saveUpgrades: ['fortitude'] },
        feats: [
          {
            name: 'Endurci au combat (Battle Hardened) : Vigueur maître, réussite critique',
            source: 'guerrier 9',
            coded: true,
          },
        ],
      },
      10: { attributes: { str: 5, dex: 4, con: 4, wis: 3 } },
    },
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
    weapons: ['compositeShortbow', 'shortsword'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'compositeShortbow', qty: 1 },
        { itemId: 'shortsword', qty: 1 },
        { itemId: 'leather', qty: 1 },
        potion,
      ],
      held: ['compositeShortbow'],
    },
    classKey: 'dex',
    critSpecAt5: { prey: true },
    abilities: { huntPrey: true, precisionEdge: true, huntedShot: true, battleMedicine: true },
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'untrained' },
      medicine: { attr: 'wis', rank: 'trained' },
      nature: { attr: 'wis', rank: 'trained' },
    },
    // Lot 11 : progression du rôdeur (Player Core p. 146-149).
    levels: {
      3: {
        ranks: { will: 'expert' },
        skillRanks: { medicine: { attr: 'wis', rank: 'expert' } },
        abilities: { incredibleInitiative: true },
        feats: [
          { name: 'Volonté experte (Will Expertise)', source: 'rôdeur 3', coded: true },
          {
            name: 'Initiative incroyable (Incredible Initiative)',
            source: 'don général 3',
            coded: true,
          },
        ],
      },
      5: {
        ranks: { weapons: 'expert' },
        attributes: { str: 2, con: 2, wis: 3 },
        feats: [{ name: 'Expertise martiale du rôdeur', source: 'rôdeur 5', coded: true }],
      },
      7: {
        ranks: { perception: 'master', reflex: 'master' },
        abilities: { saveUpgrades: ['reflex'], weaponSpecialization: 2, toughness: true },
        toughness: true,
        feats: [
          {
            name: 'Réflexes naturels (Natural Reflexes) : Réflexes maître, réussite critique',
            source: 'rôdeur 7',
            coded: true,
          },
          {
            name: 'Spécialisation martiale (Weapon Specialization) : +2 dégâts',
            source: 'rôdeur 7',
            coded: true,
          },
          { name: 'Robustesse (Toughness)', source: 'don général 7', coded: true },
        ],
      },
      8: {
        abilities: { blindFight: true },
        feats: [
          {
            name: 'Combat à l’aveugle (Blind-Fight) : pas de test nu contre une cible masquée, DD 5 contre une cible cachée',
            source: 'don de rôdeur 8',
            coded: true,
          },
        ],
      },
      9: {
        ranks: { classDc: 'expert' },
        abilities: { naturesEdge: true },
        feats: [
          {
            name: 'Avantage du terrain (Nature’s Edge) : un ennemi en terrain difficile est au dépourvu',
            source: 'rôdeur 9',
            coded: true,
          },
        ],
      },
      10: { attributes: { dex: 5, str: 3, con: 3, wis: 4 } },
    },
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
    weapons: ['greataxe', 'compositeShortbow'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'greataxe', qty: 1 },
        { itemId: 'compositeShortbow', qty: 1 },
        { itemId: 'hide', qty: 1 },
        potion,
      ],
      held: ['greataxe'],
    },
    classKey: 'str',
    critSpecAt5: { raging: true },
    // Lot 11 : progression du barbare (Player Core 2 p. 72-75).
    levels: {
      3: {
        speedBonus: 5,
        ranks: { athletics: 'expert' },
        toughness: true,
        abilities: { furiousFootfalls: true, toughness: true },
        feats: [
          {
            name: 'Pas furieux (Furious Footfalls) : +5 ft, +10 ft en rage',
            source: 'barbare 3',
            coded: true,
          },
          { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true },
        ],
      },
      5: {
        ranks: { weapons: 'expert' },
        attributes: { dex: 3, con: 3, wis: 2 },
        feats: [{ name: 'Brutalité (Brutality) : armes expert', source: 'barbare 5', coded: true }],
      },
      6: {
        abilities: { cleave: true },
        feats: [
          {
            name: 'Tranchant (Cleave), réaction : en rage, un ennemi abattu ouvre une Frappe contre son voisin',
            source: 'don de barbare 6',
            coded: true,
          },
        ],
      },
      7: {
        ranks: { fortitude: 'master', athletics: 'master' },
        abilities: { saveUpgrades: ['fortitude'], weaponSpecialization: 2, rageDamage: 7 },
        speedBonus: 5,
        feats: [
          {
            name: 'Colosse (Juggernaut) : Vigueur maître, réussite critique',
            source: 'barbare 7',
            coded: true,
          },
          {
            name: 'Spécialisation martiale : +2 dégâts, Rage +7',
            source: 'barbare 7',
            coded: true,
          },
          { name: 'Pied léger (Fleet) : +5 ft de Vitesse', source: 'don général 7', coded: true },
        ],
      },
      9: {
        ranks: { reflex: 'expert' },
        abilities: { ragingResistance: true },
        feats: [
          {
            name: 'Résistance furieuse (Raging Resistance) : en rage, 3 + Constitution contre les armes',
            source: 'barbare 9',
            coded: true,
          },
        ],
      },
      10: { attributes: { str: 5, dex: 4, con: 4, wis: 3 } },
    },
    abilities: {
      rage: true,
      quickTempered: true,
      rageDamage: 3,
      suddenCharge: true,
      dwarvenDoughtiness: true,
    },
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'untrained' },
      nature: { attr: 'wis', rank: 'trained' },
    },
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
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'trained' },
      stealth: { attr: 'dex', rank: 'trained' },
      diplomacy: { attr: 'cha', rank: 'trained' },
      deception: { attr: 'cha', rank: 'trained' },
      crafting: { attr: 'int', rank: 'trained' },
      society: { attr: 'int', rank: 'trained' },
    },
    // Lot 11 : progression du roublard (Player Core p. 158-161).
    levels: {
      3: {
        speedBonus: 5,
        skillRanks: { stealth: { attr: 'dex', rank: 'expert' } },
        feats: [
          { name: 'Pied léger (Fleet) : +5 ft de Vitesse', source: 'don général 3', coded: true },
        ],
      },
      5: {
        ranks: { weapons: 'expert' },
        attributes: { con: 2, wis: 2, cha: 3 },
        skillRanks: { acrobatics: { attr: 'dex', rank: 'expert' } },
        abilities: { sneakAttackDice: 2 },
        feats: [
          { name: 'Attaque sournoise 2d6', source: 'roublard 5', coded: true },
          {
            name: 'Astuces martiales (Weapon Tricks) : armes expert',
            source: 'roublard 5',
            coded: true,
          },
        ],
      },
      6: {
        abilities: { gangUp: true },
        feats: [
          {
            name: 'En bande (Gang Up) : tenaille dès qu’un allié a aussi la cible à portée',
            source: 'don de roublard 6',
            coded: true,
          },
        ],
      },
      7: {
        ranks: { perception: 'master', reflex: 'master' },
        skillRanks: { stealth: { attr: 'dex', rank: 'master' } },
        abilities: { saveUpgrades: ['reflex'], weaponSpecialization: 2, toughness: true },
        toughness: true,
        feats: [
          {
            name: 'Évasion (Evasive Reflexes) : Réflexes maître, réussite critique',
            source: 'roublard 7',
            coded: true,
          },
          {
            name: 'Spécialisation martiale (Weapon Specialization) : +2 dégâts',
            source: 'roublard 7',
            coded: true,
          },
          { name: 'Robustesse (Toughness)', source: 'don général 7', coded: true },
        ],
      },
      8: {
        abilities: { opportuneBackstab: true },
        feats: [
          {
            name: 'Coup de poignard opportun (Opportune Backstab), réaction : un allié touche au contact, elle frappe aussi',
            source: 'don de roublard 8',
            coded: true,
          },
        ],
      },
      9: {
        ranks: { fortitude: 'expert' },
        abilities: { saveUpgrades: ['reflex', 'fortitude'], debilitatingStrike: true },
        feats: [
          {
            name: 'Frappe débilitante (Debilitating Strike) : cible au dépourvu touchée, affaiblie 1',
            source: 'roublard 9',
            coded: true,
            note: 'toujours affaiblie ; ralentir de 10 ft n’est pas proposé',
          },
        ],
      },
      10: { attributes: { dex: 5, con: 3, wis: 3, cha: 4 } },
    },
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
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'untrained' },
      medicine: { attr: 'wis', rank: 'trained' },
      diplomacy: { attr: 'cha', rank: 'trained' },
      religion: { attr: 'wis', rank: 'trained' },
    },
    // Lot 11 : progression du prêtre cloîtré (Player Core p. 108-113) ; source divine au rang le
    // plus haut, 5 emplacements au niveau 5.
    levels: {
      3: {
        ranks: { fortitude: 'expert' },
        skillRanks: { medicine: { attr: 'wis', rank: 'expert' } },
        toughness: true,
        abilities: { toughness: true },
        spellcasting: {
          slotsByRank: [3, 2],
          defaultPrepared: ['bless', 'command', 'sanctuary', 'noiseBlast', 'resistEnergy'],
        },
        feats: [
          { name: 'Deuxième doctrine : Vigueur experte', source: 'prêtre cloîtré 3', coded: true },
          { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true },
        ],
      },
      4: {
        spellcasting: {
          slotsByRank: [3, 3],
          defaultPrepared: [
            'bless',
            'command',
            'sanctuary',
            'noiseBlast',
            'resistEnergy',
            'dispelMagic',
          ],
        },
      },
      5: {
        ranks: { perception: 'expert' },
        attributes: { dex: 3, con: 3, cha: 2 },
        spellcasting: {
          slotsByRank: [3, 3, 2],
          font: { count: 5, spellId: 'heal' },
          defaultPrepared: [
            'bless',
            'command',
            'sanctuary',
            'noiseBlast',
            'resistEnergy',
            'dispelMagic',
            'heroism',
            'blindness',
          ],
        },
        feats: [{ name: 'Perception experte', source: 'prêtre 5', coded: true }],
      },
      6: {
        feats: [
          {
            name: 'Guérison partagée (Communal Healing) : un autre blessé regagne le rang du sort',
            source: 'don de prêtre 2',
            coded: true,
            note: 'le plus atteint à portée est choisi',
          },
        ],
        abilities: { communalHealing: true },
        spellcasting: {
          slotsByRank: [3, 3, 3],
          defaultPrepared: [
            'bless',
            'command',
            'sanctuary',
            'noiseBlast',
            'resistEnergy',
            'dispelMagic',
            'heroism',
            'blindness',
            'heroism',
          ],
        },
      },
      7: {
        ranks: { spells: 'expert' },
        skillRanks: { medicine: { attr: 'wis', rank: 'master' } },
        speedBonus: 5,
        spellcasting: {
          slotsByRank: [3, 3, 3, 2],
          defaultPrepared: [
            'bless',
            'command',
            'sanctuary',
            'noiseBlast',
            'resistEnergy',
            'dispelMagic',
            'heroism',
            'blindness',
            'heroism',
            'heal',
            'noiseBlast',
          ],
        },
        feats: [
          {
            name: 'Troisième doctrine : incantation experte',
            source: 'prêtre cloîtré 7',
            coded: true,
          },
          { name: 'Pied léger (Fleet) : +5 ft de Vitesse', source: 'don général 7', coded: true },
        ],
      },
      8: {
        spellcasting: {
          slotsByRank: [3, 3, 3, 3],
          defaultPrepared: [
            'bless',
            'command',
            'sanctuary',
            'noiseBlast',
            'resistEnergy',
            'dispelMagic',
            'heroism',
            'blindness',
            'heroism',
            'heal',
            'noiseBlast',
            'blindness',
          ],
        },
      },
      9: {
        ranks: { will: 'master' },
        abilities: { saveUpgrades: ['will'] },
        spellcasting: {
          slotsByRank: [3, 3, 3, 3, 2],
          defaultPrepared: [
            'bless',
            'command',
            'sanctuary',
            'noiseBlast',
            'resistEnergy',
            'dispelMagic',
            'heroism',
            'blindness',
            'heroism',
            'heal',
            'noiseBlast',
            'blindness',
            'heal',
            'noiseBlast',
          ],
        },
        feats: [
          {
            name: 'Foi résolue (Resolute Faith) : Volonté maître, réussite critique',
            source: 'prêtre 9',
            coded: true,
          },
        ],
      },
      10: {
        attributes: { wis: 5, dex: 4, con: 4, cha: 3 },
        spellcasting: {
          slotsByRank: [3, 3, 3, 3, 3],
          defaultPrepared: [
            'bless',
            'command',
            'sanctuary',
            'noiseBlast',
            'resistEnergy',
            'dispelMagic',
            'heroism',
            'blindness',
            'heroism',
            'heal',
            'noiseBlast',
            'blindness',
            'heal',
            'noiseBlast',
            'heroism',
          ],
        },
      },
    },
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
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'untrained' },
      arcana: { attr: 'int', rank: 'trained' },
      crafting: { attr: 'int', rank: 'trained' },
      nature: { attr: 'wis', rank: 'trained' },
      occultism: { attr: 'int', rank: 'trained' },
      religion: { attr: 'wis', rank: 'trained' },
      society: { attr: 'int', rank: 'trained' },
    },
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

/**
 * Lot 11 : le barde et l'ensorceleur, renforts du mode survie seulement (niveaux 3 à 5). Fiches
 * du niveau 1 et progression (Player Core p. 94-101 ; Player Core 2 p. 144-151).
 */
export const COMPANION_ONLY_SPECS: readonly PregenSpec[] = [
  {
    id: 'elio',
    name: 'Elio',
    summary: 'Gnome, barde (maître de musique)',
    ancestry: { hp: 8, speed: 25, senses: { lowLightVision: true } },
    classHp: 8,
    attributes: { str: 0, dex: 2, con: 2, int: 0, wis: 1, cha: 4 },
    ranks: {
      perception: 'expert',
      fortitude: 'trained',
      reflex: 'trained',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
    },
    armorId: 'leather',
    weapons: ['rapier'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [{ itemId: 'rapier', qty: 1 }, { itemId: 'leather', qty: 1 }, potion],
      held: ['rapier'],
    },
    classKey: 'cha',
    abilities: { counterPerformance: true, lingeringComposition: true },
    skillRanks: {
      occultism: { attr: 'int', rank: 'trained' },
      society: { attr: 'int', rank: 'trained' },
      acrobatics: { attr: 'dex', rank: 'trained' },
      diplomacy: { attr: 'cha', rank: 'trained' },
      deception: { attr: 'cha', rank: 'trained' },
      performance: { attr: 'cha', rank: 'trained' },
    },
    spellcasting: {
      key: 'cha',
      tradition: 'occult',
      // Hymne de courage (composition du barde) et cinq tours de magie (Player Core p. 96).
      cantrips: [
        'courageousAnthem',
        'telekineticProjectile',
        'voidWarp',
        'daze',
        'guidance',
        'shield',
      ],
      // Deux sorts de rang 1, plus Apaisement (muse maître de musique).
      repertoire: ['soothe', 'fear', 'command'],
      slotsByRank: [2],
      // Contre-représentation et Composition persistante : 2 points de focalisation.
      focus: { points: 2, spells: [] },
      defaultPrepared: [],
      spontaneous: { signature: [] },
    },
    feats: [
      {
        name: 'Muse maître de musique : Composition persistante, Apaisement',
        source: 'barde',
        coded: true,
      },
      {
        name: 'Hymne de courage, Contre-représentation (compositions)',
        source: 'barde',
        coded: true,
      },
    ],
    levels: {
      2: {
        spellcasting: {
          slotsByRank: [3],
          repertoire: ['soothe', 'fear', 'command', 'dizzyingColors'],
        },
        abilities: { reachSpell: true },
        feats: [{ name: 'Allonge de sort (Reach Spell)', source: 'don de barde 2', coded: true }],
      },
      3: {
        ranks: { reflex: 'expert' },
        skillRanks: { performance: { attr: 'cha', rank: 'expert' } },
        toughness: true,
        abilities: { toughness: true },
        spellcasting: {
          slotsByRank: [3, 2],
          repertoire: ['soothe', 'fear', 'command', 'dizzyingColors', 'noiseBlast', 'invisibility'],
          spontaneous: { signature: ['soothe', 'noiseBlast'] },
        },
        feats: [
          { name: 'Réflexes experts, sorts emblématiques', source: 'barde 3', coded: true },
          { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true },
        ],
      },
      4: {
        spellcasting: {
          slotsByRank: [3, 3],
          repertoire: [
            'soothe',
            'fear',
            'command',
            'dizzyingColors',
            'noiseBlast',
            'invisibility',
            'blur',
          ],
        },
      },
      5: {
        attributes: { dex: 3, con: 3, wis: 2 },
        skillRanks: { diplomacy: { attr: 'cha', rank: 'expert' } },
        spellcasting: {
          slotsByRank: [3, 3, 2],
          repertoire: [
            'soothe',
            'fear',
            'command',
            'dizzyingColors',
            'noiseBlast',
            'invisibility',
            'blur',
            'haste',
            'slow',
          ],
        },
      },
      6: {
        feats: [{ name: 'Chant funeste (Dirge of Doom)', source: 'don de barde 6', coded: true }],
        spellcasting: {
          cantrips: [
            'courageousAnthem',
            'dirgeOfDoom',
            'telekineticProjectile',
            'voidWarp',
            'daze',
            'guidance',
            'shield',
          ],
          slotsByRank: [3, 3, 3],
          repertoire: [
            'soothe',
            'fear',
            'command',
            'dizzyingColors',
            'noiseBlast',
            'invisibility',
            'blur',
            'haste',
            'slow',
            'heroism',
            'paralyze',
          ],
          spontaneous: { signature: ['soothe', 'noiseBlast', 'slow'] },
        },
      },
      7: {
        ranks: { spells: 'expert' },
        skillRanks: { performance: { attr: 'cha', rank: 'master' } },
        speedBonus: 5,
        spellcasting: {
          slotsByRank: [3, 3, 3, 2],
          repertoire: [
            'soothe',
            'fear',
            'command',
            'dizzyingColors',
            'noiseBlast',
            'invisibility',
            'blur',
            'haste',
            'slow',
            'heroism',
            'paralyze',
            'confusion',
            'fly',
          ],
          spontaneous: { signature: ['soothe', 'noiseBlast', 'slow'] },
        },
        feats: [
          { name: 'Incantation experte (Expert Spellcaster)', source: 'barde 7', coded: true },
          { name: 'Pied léger (Fleet) : +5 ft de Vitesse', source: 'don général 7', coded: true },
        ],
      },
      8: {
        spellcasting: {
          slotsByRank: [3, 3, 3, 3],
          repertoire: [
            'soothe',
            'fear',
            'command',
            'dizzyingColors',
            'noiseBlast',
            'invisibility',
            'blur',
            'haste',
            'slow',
            'heroism',
            'paralyze',
            'confusion',
            'fly',
            'translocate',
          ],
          spontaneous: { signature: ['soothe', 'noiseBlast', 'slow'] },
        },
      },
      9: {
        ranks: { fortitude: 'expert', will: 'master' },
        abilities: { saveUpgrades: ['will'] },
        spellcasting: {
          slotsByRank: [3, 3, 3, 3, 2],
          repertoire: [
            'soothe',
            'fear',
            'command',
            'dizzyingColors',
            'noiseBlast',
            'invisibility',
            'blur',
            'haste',
            'slow',
            'heroism',
            'paralyze',
            'confusion',
            'fly',
            'translocate',
            'invokeSpirits',
          ],
          spontaneous: { signature: ['soothe', 'noiseBlast', 'slow'] },
        },
        feats: [
          {
            name: 'Vigueur experte ; Cœur d’artiste (Performer’s Heart) : Volonté maître, réussite critique',
            source: 'barde 9',
            coded: true,
          },
        ],
      },
      10: {
        feats: [
          {
            name: 'Incantation accélérée (Quickened Casting)',
            source: 'don de barde 10',
            coded: true,
          },
        ],
        abilities: { quickenedCasting: true },
        attributes: { cha: 5, dex: 4, con: 4, wis: 3 },
        spellcasting: {
          slotsByRank: [3, 3, 3, 3, 3],
          repertoire: [
            'soothe',
            'fear',
            'command',
            'dizzyingColors',
            'noiseBlast',
            'invisibility',
            'blur',
            'haste',
            'slow',
            'heroism',
            'paralyze',
            'confusion',
            'fly',
            'translocate',
            'invokeSpirits',
          ],
          spontaneous: { signature: ['soothe', 'noiseBlast', 'slow'] },
        },
      },
    },
  },
  {
    id: 'ysolde',
    name: 'Ysolde',
    summary: 'Humaine, ensorceleuse (lignage draconique)',
    ancestry: { hp: 8, speed: 25 },
    classHp: 6,
    attributes: { str: 0, dex: 2, con: 2, int: 1, wis: 1, cha: 4 },
    ranks: {
      perception: 'trained',
      fortitude: 'trained',
      reflex: 'trained',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
    },
    armorId: 'clothing',
    weapons: ['staff'],
    weaponCategories: ['simple'],
    kit: {
      items: [{ itemId: 'staff', qty: 1 }, { itemId: 'clothing', qty: 1 }, potion],
      held: ['staff'],
    },
    classKey: 'cha',
    abilities: {
      sorcerousPotency: true,
      bloodMagic: { spells: ['fear', 'invisibility', 'haste', 'flurryOfClaws'] },
      reachSpell: true,
    },
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'untrained' },
      arcana: { attr: 'int', rank: 'trained' },
    },
    spellcasting: {
      key: 'cha',
      tradition: 'arcane',
      // Quatre tours de magie, plus Bouclier (don du sang draconique).
      cantrips: ['shield', 'electricArc', 'ignition', 'telekineticProjectile', 'daze'],
      // Deux sorts de rang 1, plus Terreur (don du sang) ; et Convocation de mort-vivant, en plus de
      // son répertoire (demande de Rémi, 01/01/2027), sort emblématique dès le niveau 3.
      repertoire: ['fear', 'forceBarrage', 'sureStrike', 'summonUndead'],
      slotsByRank: [3],
      focus: { points: 1, spells: ['flurryOfClaws'] },
      defaultPrepared: [],
      spontaneous: { signature: [] },
    },
    feats: [
      {
        name: 'Lignage draconique (arcanique) : Volée de griffes, dons du sang (Bouclier, Terreur, Invisibilité, Rapidité)',
        source: 'ensorceleur',
        coded: true,
      },
      { name: 'Magie du sang : Peau écailleuse (+1 CA)', source: 'ensorceleur', coded: true },
      { name: 'Puissance ensorcelée (Sorcerous Potency)', source: 'ensorceleur', coded: true },
      {
        name: 'Ambition naturelle (Natural Ambition) → Allonge de sort (Reach Spell)',
        source: 'don d’humain 1',
        coded: true,
      },
    ],
    levels: {
      2: {
        spellcasting: {
          slotsByRank: [4],
          repertoire: ['fear', 'forceBarrage', 'sureStrike', 'summonUndead', 'command'],
        },
        abilities: { widenSpell: true },
        feats: [
          {
            name: 'Élargissement de sort (Widen Spell)',
            source: 'don d’ensorceleur 2',
            coded: true,
          },
        ],
      },
      3: {
        skillRanks: { acrobatics: { attr: 'dex', rank: 'trained' } },
        toughness: true,
        abilities: { toughness: true },
        spellcasting: {
          slotsByRank: [4, 3],
          repertoire: [
            'fear',
            'forceBarrage',
            'sureStrike',
            'summonUndead',
            'command',
            'invisibility',
            'blur',
            'noiseBlast',
          ],
          spontaneous: { signature: ['forceBarrage', 'summonUndead', 'noiseBlast'] },
        },
        feats: [
          { name: 'Sorts emblématiques', source: 'ensorceleur 3', coded: true },
          { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true },
        ],
      },
      4: {
        spellcasting: {
          slotsByRank: [4, 4],
          repertoire: [
            'fear',
            'forceBarrage',
            'sureStrike',
            'summonUndead',
            'command',
            'invisibility',
            'blur',
            'noiseBlast',
            'resistEnergy',
          ],
        },
      },
      5: {
        ranks: { fortitude: 'expert' },
        attributes: { dex: 3, con: 3, wis: 2 },
        spellcasting: {
          slotsByRank: [4, 4, 3],
          repertoire: [
            'fear',
            'forceBarrage',
            'sureStrike',
            'summonUndead',
            'command',
            'invisibility',
            'blur',
            'noiseBlast',
            'resistEnergy',
            'haste',
            'fireball',
            'lightningBolt',
          ],
        },
        feats: [
          { name: 'Robustesse magique (Magical Fortitude)', source: 'ensorceleur 5', coded: true },
        ],
      },
      6: {
        spellcasting: {
          slotsByRank: [4, 4, 4],
          repertoire: [
            'fear',
            'forceBarrage',
            'sureStrike',
            'summonUndead',
            'command',
            'invisibility',
            'blur',
            'noiseBlast',
            'resistEnergy',
            'haste',
            'fireball',
            'lightningBolt',
            'slow',
            'acidGrip',
            'paralyze',
          ],
          spontaneous: {
            signature: ['forceBarrage', 'summonUndead', 'noiseBlast', 'fireball', 'lightningBolt'],
          },
        },
      },
      7: {
        ranks: { spells: 'expert' },
        speedBonus: 5,
        spellcasting: {
          slotsByRank: [4, 4, 4, 3],
          repertoire: [
            'fear',
            'forceBarrage',
            'sureStrike',
            'summonUndead',
            'command',
            'invisibility',
            'blur',
            'noiseBlast',
            'resistEnergy',
            'haste',
            'fireball',
            'lightningBolt',
            'slow',
            'acidGrip',
            'paralyze',
            'wallOfFire',
            'confusion',
          ],
          spontaneous: {
            signature: ['forceBarrage', 'summonUndead', 'noiseBlast', 'fireball', 'lightningBolt'],
          },
        },
        feats: [
          {
            name: 'Incantation experte (Expert Spellcaster)',
            source: 'ensorceleur 7',
            coded: true,
          },
          { name: 'Pied léger (Fleet) : +5 ft de Vitesse', source: 'don général 7', coded: true },
        ],
      },
      8: {
        spellcasting: {
          slotsByRank: [4, 4, 4, 4],
          repertoire: [
            'fear',
            'forceBarrage',
            'sureStrike',
            'summonUndead',
            'command',
            'invisibility',
            'blur',
            'noiseBlast',
            'resistEnergy',
            'haste',
            'fireball',
            'lightningBolt',
            'slow',
            'acidGrip',
            'paralyze',
            'wallOfFire',
            'confusion',
            'fly',
          ],
          spontaneous: {
            signature: ['forceBarrage', 'summonUndead', 'noiseBlast', 'fireball', 'lightningBolt'],
          },
        },
      },
      9: {
        ranks: { reflex: 'expert' },
        spellcasting: {
          slotsByRank: [4, 4, 4, 4, 3],
          repertoire: [
            'fear',
            'forceBarrage',
            'sureStrike',
            'summonUndead',
            'command',
            'invisibility',
            'blur',
            'noiseBlast',
            'resistEnergy',
            'haste',
            'fireball',
            'lightningBolt',
            'slow',
            'acidGrip',
            'paralyze',
            'wallOfFire',
            'confusion',
            'fly',
            'howlingBlizzard',
            'toxicCloud',
          ],
          spontaneous: {
            signature: ['forceBarrage', 'summonUndead', 'noiseBlast', 'fireball', 'lightningBolt'],
          },
        },
        feats: [{ name: 'Réflexes experts', source: 'ensorceleur 9', coded: true }],
      },
      10: {
        feats: [
          {
            name: 'Incantation accélérée (Quickened Casting)',
            source: 'don d’ensorceleur 10',
            coded: true,
          },
        ],
        abilities: { quickenedCasting: true },
        attributes: { cha: 5, dex: 4, con: 4, wis: 3 },
        spellcasting: {
          slotsByRank: [4, 4, 4, 4, 4],
          repertoire: [
            'fear',
            'forceBarrage',
            'sureStrike',
            'summonUndead',
            'command',
            'invisibility',
            'blur',
            'noiseBlast',
            'resistEnergy',
            'haste',
            'fireball',
            'lightningBolt',
            'slow',
            'acidGrip',
            'paralyze',
            'wallOfFire',
            'confusion',
            'fly',
            'howlingBlizzard',
            'toxicCloud',
            'impalingSpike',
          ],
          spontaneous: {
            signature: ['forceBarrage', 'summonUndead', 'noiseBlast', 'fireball', 'lightningBolt'],
          },
        },
      },
    },
  },
];

/** Lot 11 : renforts du mode survie (achetables ou en récompense), dans cet ordre. */
export const COMPANION_IDS = [
  'kael',
  'lyra',
  'bram',
  'sora',
  'isaure',
  'elio',
  'ysolde',
  'maelys',
  'torvald',
  'aldis',
  'aubin',
  'orme',
  'zelie',
  'valere',
  'garance',
  'lucien',
] as const;
export type CompanionId = (typeof COMPANION_IDS)[number];
export const COMPANION_LEVELS = [3, 4, 5, 6, 7, 8, 9, 10] as const;

export function companionSpec(id: string): PregenSpec {
  const spec = [
    ...PREGEN_SPECS,
    ...COMPANION_ONLY_SPECS,
    ...RANGED_SPECS,
    ...LOT_A_SPECS,
    ...LOT_B_SPECS,
    ...MOUNTED_SPECS,
    ...(id === 'lucien' ? [lucienFrom(PREGEN_SPECS)] : []),
  ].find((x) => x.id === id);
  if (!spec || !(COMPANION_IDS as readonly string[]).includes(id))
    throw new Error(`Renfort inconnu : ${id}`);
  return spec;
}

export function companionTemplateId(id: string, level: number): string {
  return `renfort-${id}-${level}`;
}

/** Lot 11 : profils des renforts, niveaux 3 à 10 (réservés au mode survie). */
export const COMPANION_TEMPLATES: readonly CreatureTemplate[] = COMPANION_IDS.flatMap((id) =>
  COMPANION_LEVELS.map((level) => {
    const t = buildPregen(companionSpec(id), level);
    return {
      ...t,
      id: companionTemplateId(id, level),
      summary: `${t.summary}, niveau ${level}`,
      survivalOnly: true,
    };
  }),
);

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
      skills: {
        acrobatics: 2,
        arcana: 11,
        crafting: 9,
        nature: 6,
        occultism: 9,
        religion: 6,
        society: 9,
      },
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
