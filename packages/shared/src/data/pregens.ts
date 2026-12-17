/**
 * Les 4 personnages prêts à jouer, niveau 1, calculés avec les règles du Player Core :
 * attaque = modificateur + maîtrise ; CA = 10 + Dex plafonnée + maîtrise + armure ;
 * PV = ascendance + classe + Constitution. Maîtrise : entraîné = niveau + 2, expert = niveau + 4.
 */
import type { Abilities, Attributes, CreatureTemplate } from './templates.ts';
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
    speedFeet: spec.ancestry.speed - speedPenalty,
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
  };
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
    abilities: { reactiveStrike: true, shieldBlock: true },
  }),
  buildPregen({
    id: 'lyra',
    name: 'Lyra',
    summary: 'Elfe, rôdeuse',
    ancestry: { hp: 6, speed: 30 },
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
    abilities: { huntPrey: true, precisionEdge: true },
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
    abilities: { rage: true, quickTempered: true },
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
    abilities: { sneakAttackDice: 1 },
  }),
];
