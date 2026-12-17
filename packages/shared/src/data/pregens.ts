/**
 * Les 6 personnages prêts à jouer, niveau 1, calculés avec les règles du Player Core :
 * attaque = modificateur + maîtrise ; CA = 10 + Dex plafonnée + maîtrise + armure ;
 * PV = ascendance + classe + Constitution. Maîtrise : entraîné = niveau + 2, expert = niveau + 4.
 */
import type {
  Abilities,
  Attributes,
  CreatureTemplate,
  FeatInfo,
  Skills,
  SpellcastingProfile,
} from './templates.ts';
import { ARMORS, SHIELDS, weaponById } from './items.ts';

export type Rank = 'untrained' | 'trained' | 'expert';

export function rankBonus(rank: Rank, level: number): number {
  if (rank === 'untrained') return 0;
  return level + (rank === 'trained' ? 2 : 4);
}

interface PregenSpec {
  id: string;
  name: string;
  summary: string;
  ancestry: { hp: number; speed: number };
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
  };
  armorId: string;
  shieldId?: string;
  weapons: string[];
  thiefRacket?: boolean;
  abilities: Abilities;
  skills?: Skills;
  feats?: FeatInfo[];
  /** Lanceur de sorts : caractéristique clé, et le reste du profil sans attaque ni DD. */
  spellcasting?: { key: keyof Attributes } & Omit<SpellcastingProfile, 'attack' | 'dc'>;
  defaultExploration?: 'search' | 'avoidNotice';
}

const LEVEL = 1;

export function buildPregen(spec: PregenSpec): CreatureTemplate {
  const a = spec.attributes;
  const r = (rank: Rank): number => rankBonus(rank, LEVEL);
  const armor = ARMORS[spec.armorId];
  if (!armor) throw new Error(`Armure inconnue : ${spec.armorId}`);
  if (spec.shieldId && !SHIELDS[spec.shieldId])
    throw new Error(`Bouclier inconnu : ${spec.shieldId}`);
  const speedPenalty =
    a.str >= armor.strength ? Math.max(0, armor.speedPenalty - 5) : armor.speedPenalty;
  const attacks = spec.weapons.map((weaponId) => {
    const w = weaponById(weaponId);
    const attackAttr = w.kind === 'ranged' ? a.dex : w.finesse ? Math.max(a.str, a.dex) : a.str;
    const damageBonus = w.kind === 'ranged' ? 0 : spec.thiefRacket && w.finesse ? a.dex : a.str;
    return { weaponId, bonus: attackAttr + r(spec.ranks.weapons), damageBonus };
  });
  return {
    id: spec.id,
    name: spec.name,
    level: LEVEL,
    side: 'party',
    summary: spec.summary,
    attributes: a,
    hpMax: spec.ancestry.hp + spec.classHp + a.con,
    ac: 10 + Math.min(a.dex, armor.dexCap) + r(spec.ranks.armor) + armor.acBonus,
    speedFeet: spec.ancestry.speed + (spec.speedBonus ?? 0) - speedPenalty,
    perception: a.wis + r(spec.ranks.perception),
    fortitude: a.con + r(spec.ranks.fortitude),
    reflex: a.dex + r(spec.ranks.reflex),
    will: a.wis + r(spec.ranks.will),
    intimidation: a.cha + r(spec.ranks.intimidation),
    attacks,
    armorId: spec.armorId,
    ...(spec.shieldId ? { shieldId: spec.shieldId } : {}),
    abilities: spec.abilities,
    ...(spec.abilities.rage ? { rageTempHp: LEVEL + a.con } : {}),
    ...(spec.skills ? { skills: spec.skills } : {}),
    ...(spec.feats ? { feats: spec.feats } : {}),
    ...(spec.defaultExploration ? { defaultExploration: spec.defaultExploration } : {}),
    ...(spec.spellcasting ? { spellcasting: spellProfile(spec.spellcasting, a) } : {}),
  };
}

/** Attaque des sorts = clé + maîtrise (entraîné) ; DD des sorts = 10 + ce même total. */
function spellProfile(
  sc: NonNullable<PregenSpec['spellcasting']>,
  a: Attributes,
): SpellcastingProfile {
  const { key, ...rest } = sc;
  const attack = a[key] + rankBonus('trained', LEVEL);
  return { ...rest, attack, dc: 10 + attack };
}

export const PREGENS: readonly CreatureTemplate[] = [
  buildPregen({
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
    },
    armorId: 'chainMail',
    shieldId: 'steelShield',
    weapons: ['longsword'],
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
  }),
  buildPregen({
    id: 'lyra',
    name: 'Lyra',
    summary: 'Elfe, rôdeuse',
    ancestry: { hp: 6, speed: 30 },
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
    abilities: { huntPrey: true, precisionEdge: true, huntedShot: true, battleMedicine: true },
    skills: { acrobatics: 4, medicine: 5 },
    feats: [
      { name: 'Chasser une proie, Précision (Hunter’s Edge)', source: 'rôdeur', coded: true },
      { name: 'Tir du chasseur (Hunted Shot)', source: 'don de rôdeur 1', coded: true },
      { name: 'Elfe agile (Nimble Elf) : +5 ft de Vitesse', source: 'don d’elfe 1', coded: true },
      { name: 'Médecine de guerre (Battle Medicine)', source: 'don de compétence', coded: true },
    ],
  }),
  buildPregen({
    id: 'bram',
    name: 'Bram',
    summary: 'Nain, barbare',
    ancestry: { hp: 10, speed: 20 },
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
    },
    armorId: 'hide',
    weapons: ['greataxe'],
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
  }),
  buildPregen({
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
    thiefRacket: true,
    abilities: {
      sneakAttackDice: 1,
      surpriseAttack: true,
      nimbleDodge: true,
      halflingLuck: true,
      catFallFeet: 10,
    },
    skills: { acrobatics: 7, stealth: 7 },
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
  }),
  buildPregen({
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
    abilities: { healingHands: true },
    skills: { acrobatics: 2, medicine: 7 },
    spellcasting: {
      key: 'wis',
      tradition: 'divine',
      cantrips: ['divineLance', 'shield', 'stabilize'],
      repertoire: ['bless', 'heal'],
      normalSlots: 2,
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
  }),
  buildPregen({
    id: 'fenn',
    name: 'Fenn',
    summary: 'Elfe, magicien (magie de bataille)',
    ancestry: { hp: 6, speed: 30 },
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
    abilities: {},
    skills: { acrobatics: 2 },
    spellcasting: {
      key: 'int',
      tradition: 'arcane',
      cantrips: ['electricArc', 'causticBlast', 'telekineticProjectile', 'shield'],
      repertoire: ['forceBarrage', 'breatheFire', 'sleep', 'grease'],
      normalSlots: 2,
      curriculum: { count: 1, spells: ['breatheFire', 'forceBarrage'] },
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
  }),
];
