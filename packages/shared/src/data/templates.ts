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
  /** Dégâts supplémentaires de la Rage (2, ou 3 avec l'instinct de la furie). */
  rageDamage?: number;
  huntPrey?: boolean;
  precisionEdge?: boolean;
  sneakAttackDice?: number;
  goblinScuttle?: boolean;
  // Lot 2b : dons et capacités de niveau 1
  suddenCharge?: boolean;
  reactiveShield?: boolean;
  huntedShot?: boolean;
  nimbleDodge?: boolean;
  halflingLuck?: boolean;
  dwarvenDoughtiness?: boolean;
  surpriseAttack?: boolean;
  battleMedicine?: boolean;
  /** Chute amortie (Cat Fall) : les chutes comptent pour autant de pieds en moins. */
  catFallFeet?: number;
  /** Mains guérisseuses : Guérison lance des d10 au lieu de d8. */
  healingHands?: boolean;
}

/** Compétences utiles au combat et aux dialogues (bonus total). */
export interface Skills {
  acrobatics?: number;
  stealth?: number;
  medicine?: number;
  /** Lot 5 : jets de dialogue. Absente : non entraîné (Charisme seul). */
  diplomacy?: number;
  deception?: number;
}

/** Lot 5 : bonus de maîtrise (niveau compris) par catégorie d'arme ; 0 si non entraîné. */
export interface WeaponProficiency {
  simple: number;
  martial: number;
  unarmed: number;
}

/** Lot 5 : équipement de départ d'un personnage. */
export interface StartingKit {
  items: { itemId: string; qty: number }[];
  /** Armes tenues en main au départ. */
  held: string[];
}

/** Don de niveau 1, pour la fiche : codé dans le jeu ou sans effet en combat. */
export interface FeatInfo {
  name: string;
  source: string;
  coded: boolean;
  note?: string;
}

export interface SpellcastingProfile {
  tradition: 'arcane' | 'divine';
  /** Modificateur d'attaque des sorts et DD des sorts. */
  attack: number;
  dc: number;
  cantrips: string[];
  /** Sorts de rang 1 que le personnage peut préparer (livre de sorts, liste retenue). */
  repertoire: string[];
  normalSlots: number;
  /** Emplacement du programme d'école (magicien), limité à certains sorts. */
  curriculum?: { count: number; spells: string[] };
  /** Source divine : emplacements supplémentaires réservés à Guérison. */
  font?: { count: number; spellId: string };
  focus?: { points: number; spells: string[] };
  /** Lien arcanique : relancer une fois un sort déjà lancé (Drainer l'objet lié). */
  bondedItem?: boolean;
  /** Préparation par défaut : emplacements normaux, puis emplacement du programme. */
  defaultPrepared: string[];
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
  skills?: Skills;
  /** La première attaque est l'attaque principale. */
  attacks: AttackProfile[];
  armorId?: string;
  shieldId?: string;
  abilities: Abilities;
  /** Gain de PV temporaires de la Rage (niveau + Constitution). */
  rageTempHp?: number;
  spellcasting?: SpellcastingProfile;
  feats?: FeatInfo[];
  /** Activité d'exploration par défaut (Éviter d'être remarqué : initiative en Discrétion). */
  defaultExploration?: 'search' | 'avoidNotice';
  /** Lot 5 (personnages) : de quoi calculer l'attaque avec n'importe quelle arme ramassée. */
  weaponProficiency?: WeaponProficiency;
  /** Racket du voleur : Dextérité aux dégâts avec une arme de finesse. */
  thiefRacket?: boolean;
  kit?: StartingKit;
}
