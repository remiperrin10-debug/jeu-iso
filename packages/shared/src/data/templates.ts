/** Profils fixes des créatures (personnages et monstres). Ils ne font pas partie du GameState. */

export type Side = 'party' | 'enemy';

export interface Attributes {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export interface AttackProfile {
  weaponId: string;
  /** Bonus total au jet d'attaque (hors pénalités de situation). */
  bonus: number;
  /** Bonus fixe aux dégâts (Force, ou Dextérité pour le voleur avec une arme de finesse). */
  damageBonus: number;
}

export interface Abilities {
  reactiveStrike?: boolean;
  shieldBlock?: boolean;
  rage?: boolean;
  quickTempered?: boolean;
  huntPrey?: boolean;
  precisionEdge?: boolean;
  sneakAttackDice?: number;
  goblinScuttle?: boolean;
}

export interface CreatureTemplate {
  id: string;
  name: string;
  level: number;
  side: Side;
  /** Description courte, par exemple « Humain, guerrier ». */
  summary: string;
  attributes: Attributes;
  hpMax: number;
  ac: number;
  speedFeet: number;
  perception: number;
  fortitude: number;
  reflex: number;
  will: number;
  intimidation: number;
  /** La première attaque est l'attaque principale. */
  attacks: AttackProfile[];
  armorId?: string;
  shieldId?: string;
  abilities: Abilities;
  /** Gain de PV temporaires de la Rage (niveau + Constitution). */
  rageTempHp?: number;
}
