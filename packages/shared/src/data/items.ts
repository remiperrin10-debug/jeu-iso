/**
 * Équipement — valeurs du Player Core (Remaster), vérifiées sur Archives of Nethys.
 * https://2e.aonprd.com/Armor.aspx · https://2e.aonprd.com/Weapons.aspx · https://2e.aonprd.com/Rules.aspx?ID=2180
 * Lot 5 : catégorie (simple, de guerre, à mains nues) et mains nécessaires de chaque arme.
 */

export type DamageType = 'slashing' | 'piercing' | 'bludgeoning';

/** Types de dégâts des sorts du lot 2b. */
export type EnergyType =
  | 'fire'
  | 'electricity'
  | 'acid'
  | 'force'
  | 'spirit'
  | 'vitality'
  // Lot 7
  | 'poison'
  | 'cold'
  | 'void';

export interface WeaponDef {
  id: string;
  name: string;
  kind: 'melee' | 'ranged';
  die: 4 | 6 | 8 | 10 | 12;
  damageType: DamageType;
  agile: boolean;
  finesse: boolean;
  /** Taille du dé mortel (deadly), ajouté une fois sur un coup critique. */
  deadly?: 8 | 10 | 12;
  /** Balayage : +1 si une autre cible a déjà été attaquée ce tour avec cette arme. */
  sweep: boolean;
  /** Poignardeur : +1 dégât de précision contre une cible prise au dépourvu. */
  backstabber: boolean;
  /** Facteur de portée en pieds (armes à distance). */
  rangeIncrement?: number;
  /** Catégorie de maîtrise : simple, de guerre (martial) ou attaque à mains nues. */
  category: 'simple' | 'martial' | 'unarmed';
  /** Mains : 1, 2, ou « 1+ » (un arc se tient d'une main, il en faut deux pour tirer). */
  hands: 1 | 2 | '1+';
  /** Lot 7 : arme naturelle d'une créature (mâchoire, griffe…) : jamais dans un sac. */
  natural?: boolean;
  /** Lot 7 : allonge en pieds (5 par défaut ; 0 pour les crocs d'une vipère, traitée comme 5). */
  reach?: number;
  /** Lot 7 : rechargement (arbalète, fronde) : 1 action d'Interagir avant le tir suivant. */
  reload?: number;
  /** Lot 7 : non létale (matraque) : une créature mise à 0 PV est assommée, pas tuée. */
  nonlethal?: boolean;
  /** Lot 9 : groupe d'armes (Player Core p. 283) : fixe l'effet critique spécialisé. */
  group?: WeaponGroup;
  /** Lot 9 : traits de manœuvre : on peut Faire un croc-en-jambe, Pousser, etc. avec l'arme. */
  traits?: WeaponTrait[];
}

/** Lot 9 : groupes d'armes du Player Core. */
export type WeaponGroup =
  | 'axe'
  | 'bow'
  | 'brawling'
  | 'club'
  | 'crossbow'
  | 'dart'
  | 'flail'
  | 'hammer'
  | 'knife'
  | 'pick'
  | 'polearm'
  | 'shield'
  | 'sling'
  | 'spear'
  | 'sword';

/** Lot 9 : traits d'armes qui permettent une manœuvre (sans main libre, avec le bonus de l'arme). */
export type WeaponTrait = 'trip' | 'shove' | 'disarm' | 'grapple';

export const WEAPON_GROUP_LABELS: Readonly<Record<WeaponGroup, string>> = {
  axe: 'hache',
  bow: 'arc',
  brawling: 'pugilat',
  club: 'massue',
  crossbow: 'arbalète',
  dart: 'fléchette',
  flail: 'fléau',
  hammer: 'marteau',
  knife: 'couteau',
  pick: 'pic',
  polearm: 'arme d’hast',
  shield: 'bouclier',
  sling: 'fronde',
  spear: 'lance',
  sword: 'épée',
};

export interface ArmorDef {
  id: string;
  name: string;
  category: 'unarmored' | 'light' | 'medium' | 'heavy';
  acBonus: number;
  dexCap: number;
  /** Modificateur de Force à atteindre pour éviter les malus de test et de vitesse. */
  strength: number;
  speedPenalty: number;
}

export interface ShieldDef {
  id: string;
  name: string;
  acBonus: number;
  hardness: number;
  hp: number;
  brokenThreshold: number;
}

const weapon = (
  w: Omit<WeaponDef, 'agile' | 'finesse' | 'sweep' | 'backstabber' | 'category' | 'hands'> &
    Partial<WeaponDef>,
): WeaponDef => ({
  agile: false,
  finesse: false,
  sweep: false,
  backstabber: false,
  category: 'martial',
  hands: 1,
  ...w,
});

export const WEAPONS: Readonly<Record<string, WeaponDef>> = {
  longsword: weapon({
    id: 'longsword',
    group: 'sword',
    name: 'Épée longue',
    kind: 'melee',
    die: 8,
    damageType: 'slashing',
  }),
  shortsword: weapon({
    id: 'shortsword',
    group: 'sword',
    name: 'Épée courte',
    kind: 'melee',
    die: 6,
    damageType: 'piercing',
    agile: true,
    finesse: true,
  }),
  rapier: weapon({
    id: 'rapier',
    group: 'sword',
    traits: ['disarm'],
    name: 'Rapière',
    kind: 'melee',
    die: 6,
    damageType: 'piercing',
    finesse: true,
    deadly: 8,
  }),
  greataxe: weapon({
    id: 'greataxe',
    group: 'axe',
    name: 'Grande hache',
    kind: 'melee',
    die: 12,
    damageType: 'slashing',
    sweep: true,
    hands: 2,
  }),
  shortbow: weapon({
    id: 'shortbow',
    group: 'bow',
    name: 'Arc court',
    kind: 'ranged',
    die: 6,
    damageType: 'piercing',
    deadly: 10,
    rangeIncrement: 60,
    hands: '1+',
  }),
  mace: weapon({
    id: 'mace',
    group: 'club',
    traits: ['shove'],
    name: 'Masse d’armes',
    kind: 'melee',
    die: 6,
    damageType: 'bludgeoning',
    category: 'simple',
  }),
  staff: weapon({
    id: 'staff',
    group: 'club',
    name: 'Bâton',
    kind: 'melee',
    die: 4,
    damageType: 'bludgeoning',
    category: 'simple',
  }),
  dogslicer: weapon({
    id: 'dogslicer',
    group: 'sword',
    name: 'Coupe-chien',
    kind: 'melee',
    die: 6,
    damageType: 'slashing',
    agile: true,
    finesse: true,
    backstabber: true,
  }),
  // Lot 5
  dagger: weapon({
    id: 'dagger',
    group: 'knife',
    name: 'Dague',
    kind: 'melee',
    die: 4,
    damageType: 'piercing',
    agile: true,
    finesse: true,
    category: 'simple',
  }),
  /** Poing : attaque à mains nues de tout le monde (non létale dans les règles, pas modélisé). */
  fist: weapon({
    id: 'fist',
    group: 'brawling',
    name: 'Poing',
    kind: 'melee',
    die: 4,
    damageType: 'bludgeoning',
    agile: true,
    finesse: true,
    category: 'unarmed',
  }),
};

/**
 * Lot 7 : armes naturelles des créatures convoquées (Monster Core). Les dés viennent des fiches ;
 * le bonus d'attaque et les dégâts fixes sont dans le profil d'attaque de la créature.
 */
const natural = (
  w: Pick<WeaponDef, 'id' | 'name' | 'die' | 'damageType'> & Partial<WeaponDef>,
): WeaponDef => weapon({ kind: 'melee', category: 'unarmed', natural: true, ...w });

export const NATURAL_WEAPONS: Readonly<Record<string, WeaponDef>> = {
  'rat-jaws': natural({
    id: 'rat-jaws',
    name: 'Mâchoire',
    die: 6,
    damageType: 'piercing',
    agile: true,
    finesse: true,
  }),
  'viper-fangs': natural({
    id: 'viper-fangs',
    name: 'Crocs',
    die: 8,
    damageType: 'piercing',
    agile: true,
    finesse: true,
    reach: 0,
  }),
  'wolf-jaws': natural({ id: 'wolf-jaws', name: 'Mâchoire', die: 6, damageType: 'piercing' }),
  'spider-fangs': natural({
    id: 'spider-fangs',
    name: 'Crocs',
    die: 6,
    damageType: 'piercing',
    finesse: true,
  }),
  'spider-web': natural({
    id: 'spider-web',
    name: 'Toile',
    kind: 'ranged',
    die: 4,
    damageType: 'bludgeoning',
    rangeIncrement: 30,
  }),
  'skeleton-scimitar': natural({
    id: 'skeleton-scimitar',
    group: 'sword',
    name: 'Cimeterre',
    die: 6,
    damageType: 'slashing',
    sweep: true,
    category: 'martial',
  }),
  'skeleton-claw': natural({
    id: 'skeleton-claw',
    name: 'Griffe',
    die: 4,
    damageType: 'slashing',
    agile: true,
    finesse: true,
  }),
  'skeleton-shortbow': natural({
    id: 'skeleton-shortbow',
    group: 'bow',
    name: 'Arc court',
    kind: 'ranged',
    die: 6,
    damageType: 'piercing',
    deadly: 10,
    rangeIncrement: 60,
    category: 'martial',
  }),
  'zombie-fist': natural({ id: 'zombie-fist', name: 'Poing', die: 6, damageType: 'bludgeoning' }),
  'zombie-bite': natural({ id: 'zombie-bite', name: 'Morsure', die: 8, damageType: 'piercing' }),
  'plague-fist': natural({ id: 'plague-fist', name: 'Poing', die: 8, damageType: 'bludgeoning' }),
  'plague-bite': natural({ id: 'plague-bite', name: 'Morsure', die: 12, damageType: 'piercing' }),
  'wolfskel-jaws': natural({
    id: 'wolfskel-jaws',
    name: 'Mâchoire',
    die: 4,
    damageType: 'piercing',
  }),
  'scamp-jaws': natural({
    id: 'scamp-jaws',
    name: 'Mâchoire',
    die: 6,
    damageType: 'piercing',
    finesse: true,
  }),
  'scamp-body': natural({ id: 'scamp-body', name: 'Corps', die: 6, damageType: 'bludgeoning' }),
  // Lot 7, étape 2 : armes des ennemis des vagues et des gardes (Monster Core, NPC Core).
  'kobold-spear': natural({
    id: 'kobold-spear',
    group: 'spear',
    name: 'Lance',
    die: 6,
    damageType: 'piercing',
  }),
  sling: natural({
    id: 'sling',
    group: 'sling',
    name: 'Fronde',
    kind: 'ranged',
    die: 4,
    damageType: 'bludgeoning',
    rangeIncrement: 50,
    reload: 1,
  }),
  crossbow: natural({
    id: 'crossbow',
    group: 'crossbow',
    name: 'Arbalète',
    kind: 'ranged',
    die: 8,
    damageType: 'piercing',
    rangeIncrement: 120,
    reload: 1,
  }),
  sap: natural({
    id: 'sap',
    group: 'club',
    name: 'Matraque',
    die: 6,
    damageType: 'bludgeoning',
    agile: true,
    nonlethal: true,
  }),
  javelin: natural({
    id: 'javelin',
    group: 'dart',
    name: 'Javeline',
    kind: 'ranged',
    die: 6,
    damageType: 'piercing',
    rangeIncrement: 30,
  }),
  'knuckle-dagger': natural({
    id: 'knuckle-dagger',
    group: 'knife',
    traits: ['disarm'],
    name: 'Dague à poing orque',
    die: 6,
    damageType: 'piercing',
    agile: true,
  }),
  necksplitter: natural({
    id: 'necksplitter',
    group: 'axe',
    name: 'Tranche-cou orque',
    die: 8,
    damageType: 'slashing',
    sweep: true,
  }),
  'orc-shortsword': natural({
    id: 'orc-shortsword',
    group: 'sword',
    name: 'Épée courte',
    die: 6,
    damageType: 'slashing',
    agile: true,
  }),
  greatclub: natural({
    id: 'greatclub',
    group: 'club',
    traits: ['shove'],
    name: 'Massue',
    die: 10,
    damageType: 'bludgeoning',
  }),
  'scout-shortsword': natural({
    id: 'scout-shortsword',
    group: 'sword',
    name: 'Épée courte',
    die: 6,
    damageType: 'piercing',
    agile: true,
    finesse: true,
  }),
};

export const ARMORS: Readonly<Record<string, ArmorDef>> = {
  clothing: {
    id: 'clothing',
    name: 'Vêtements d’explorateur',
    category: 'unarmored',
    acBonus: 0,
    dexCap: 5,
    strength: 0,
    speedPenalty: 0,
  },
  leather: {
    id: 'leather',
    name: 'Armure de cuir',
    category: 'light',
    acBonus: 1,
    dexCap: 4,
    strength: 0,
    speedPenalty: 0,
  },
  hide: {
    id: 'hide',
    name: 'Armure de peau',
    category: 'medium',
    acBonus: 3,
    dexCap: 2,
    strength: 2,
    speedPenalty: 5,
  },
  chainMail: {
    id: 'chainMail',
    name: 'Cotte de mailles',
    category: 'medium',
    acBonus: 4,
    dexCap: 1,
    strength: 3,
    speedPenalty: 5,
  },
};

export const SHIELDS: Readonly<Record<string, ShieldDef>> = {
  steelShield: {
    id: 'steelShield',
    name: 'Bouclier en acier',
    acBonus: 2,
    hardness: 5,
    hp: 20,
    brokenThreshold: 10,
  },
};

export function weaponById(id: string): WeaponDef {
  const w = WEAPONS[id] ?? NATURAL_WEAPONS[id];
  if (!w) throw new Error(`Arme inconnue : ${id}`);
  return w;
}
