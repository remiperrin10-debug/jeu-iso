/**
 * Équipement — valeurs du Player Core (Remaster), vérifiées sur Archives of Nethys.
 * https://2e.aonprd.com/Armor.aspx · https://2e.aonprd.com/Weapons.aspx · https://2e.aonprd.com/Rules.aspx?ID=2180
 * Lot 5 : catégorie (simple, de guerre, à mains nues) et mains nécessaires de chaque arme.
 */

/** Dégâts d'une arme : physiques, ou de feu (boule de flammes du géant de feu). */
export type DamageType =
  'slashing' | 'piercing' | 'bludgeoning' | 'fire' | 'electricity' | 'acid' | 'cold';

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
  | 'void'
  // Lot 10
  | 'mental'
  | 'sonic';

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
  // --- Lot 9, étape 3 : autres traits d'armes (Player Core p. 282-283) ---
  /** Polyvalent : un autre type de dégâts possible (le meilleur contre la cible est choisi). */
  versatile?: DamageType;
  /** Autres types possibles (fiole instable de la bombardière). */
  versatileAll?: readonly DamageType[];
  /** Bombe d'alchimiste (combat/bombs.ts) : son effet, ou la fiole instable, sans dose. */
  bomb?: 'fire' | 'electricity' | 'cold' | 'vial';
  /** Prise sur l'étagère à projectiles : ni main libre, ni rechargement, ni munition. */
  shelf?: boolean;
  /** À deux mains dX : tenue à deux mains, le dé de dégâts devient celui-ci. */
  twoHand?: 4 | 6 | 8 | 10 | 12;
  /** Lancer X : se lance (Frappe à distance, facteur de portée X ft, + Force aux dégâts). */
  thrown?: number;
  /** Propulsion : la moitié de la Force s'ajoute aux dégâts (un malus compte en entier). */
  propulsive?: boolean;
  /** Puissante : 2e attaque du tour avec elle : +1 dégât par dé ; 3e et suivantes : +2 par dé. */
  forceful?: boolean;
  /** Revers : +1 de circonstance après avoir raté avec elle ce tour-ci. */
  backswing?: boolean;
  /** Fatal dX : sur un critique, le dé devient dX et un dé dX de plus s'ajoute. */
  fatal?: 8 | 10 | 12;
  /** Salve X : −2 aux attaques contre une cible à X ft ou moins. */
  volley?: number;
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

/** Lot 9, étape 3 : traits d'une arme, en clair (fiche, boutique, infobulles). */
export function weaponTraitsText(w: WeaponDef): string[] {
  const label: Record<string, string> = {
    slashing: 'T',
    piercing: 'P',
    bludgeoning: 'C',
  };
  const out: string[] = [];
  if (w.agile) out.push('agile');
  if (w.finesse) out.push('finesse');
  if (w.backstabber) out.push('poignardeur');
  if (w.backswing) out.push('revers');
  if (w.deadly) out.push(`mortel d${w.deadly}`);
  if (w.fatal) out.push(`fatal d${w.fatal}`);
  if (w.forceful) out.push('puissante');
  if (w.nonlethal) out.push('non létale');
  if (w.propulsive) out.push('propulsion');
  if (w.reload) out.push(`rechargement ${w.reload}`);
  if (w.sweep) out.push('balayage');
  if (w.thrown) out.push(`lancer ${w.thrown} ft`);
  if (w.twoHand) out.push(`deux mains d${w.twoHand}`);
  if (w.versatile) out.push(`polyvalente ${label[w.versatile] ?? w.versatile}`);
  if (w.volley) out.push(`salve ${w.volley} ft`);
  const maneuver: Record<WeaponTrait, string> = {
    trip: 'croc-en-jambe',
    shove: 'pousser',
    disarm: 'désarmer',
    grapple: 'saisir',
  };
  for (const t of w.traits ?? []) out.push(maneuver[t]);
  return out;
}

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
    versatile: 'piercing',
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
    versatile: 'slashing',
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
  greatsword: weapon({
    id: 'greatsword',
    group: 'sword',
    name: 'Épée à deux mains',
    kind: 'melee',
    die: 12,
    damageType: 'slashing',
    versatile: 'piercing',
    hands: 2,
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
    twoHand: 8,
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
    thrown: 10,
    versatile: 'slashing',
  }),
  // --- Lot 9, étape 3 : armes du Player Core vendues par les marchands ---
  club: weapon({
    id: 'club',
    group: 'club',
    name: 'Gourdin',
    kind: 'melee',
    die: 6,
    damageType: 'bludgeoning',
    category: 'simple',
    thrown: 10,
  }),
  spear: weapon({
    id: 'spear',
    group: 'spear',
    name: 'Lance',
    kind: 'melee',
    die: 6,
    damageType: 'piercing',
    category: 'simple',
    thrown: 20,
  }),
  /** Lance de cavalerie (Player Core) : jouter et sa prise à une main viennent de road/steed.ts. */
  lance: weapon({
    id: 'lance',
    group: 'spear',
    name: 'Lance de cavalerie',
    kind: 'melee',
    die: 8,
    damageType: 'piercing',
    deadly: 8,
    reach: 10,
    hands: 2,
  }),
  battleAxe: weapon({
    id: 'battleAxe',
    group: 'axe',
    name: 'Hache d’armes',
    kind: 'melee',
    die: 8,
    damageType: 'slashing',
    sweep: true,
  }),
  scimitar: weapon({
    id: 'scimitar',
    group: 'sword',
    name: 'Cimeterre',
    kind: 'melee',
    die: 6,
    damageType: 'slashing',
    sweep: true,
    forceful: true,
  }),
  flail: weapon({
    id: 'flail',
    group: 'flail',
    traits: ['disarm', 'trip'],
    name: 'Fléau d’armes',
    kind: 'melee',
    die: 6,
    damageType: 'bludgeoning',
    sweep: true,
  }),
  warhammer: weapon({
    id: 'warhammer',
    group: 'hammer',
    traits: ['shove'],
    name: 'Marteau de guerre',
    kind: 'melee',
    die: 8,
    damageType: 'bludgeoning',
  }),
  pick: weapon({
    id: 'pick',
    group: 'pick',
    name: 'Pic de guerre',
    kind: 'melee',
    die: 6,
    damageType: 'piercing',
    fatal: 10,
  }),
  longbow: weapon({
    id: 'longbow',
    group: 'bow',
    name: 'Arc long',
    kind: 'ranged',
    die: 8,
    damageType: 'piercing',
    deadly: 10,
    rangeIncrement: 100,
    volley: 30,
    hands: '1+',
  }),
  // --- 26/12/2026 : armes de jet et de trait du rayon « Armes » (Player Core p. 277-281).
  compositeShortbow: weapon({
    id: 'compositeShortbow',
    group: 'bow',
    name: 'Arc court composite',
    kind: 'ranged',
    die: 6,
    damageType: 'piercing',
    deadly: 10,
    propulsive: true,
    rangeIncrement: 60,
    hands: '1+',
  }),
  compositeLongbow: weapon({
    id: 'compositeLongbow',
    group: 'bow',
    name: 'Arc long composite',
    kind: 'ranged',
    die: 8,
    damageType: 'piercing',
    deadly: 10,
    propulsive: true,
    rangeIncrement: 100,
    volley: 30,
    hands: '1+',
  }),
  /** Celle qu'on achète ; « crossbow » est l'arme naturelle des gardes. */
  arbalete: weapon({
    id: 'arbalete',
    group: 'crossbow',
    name: 'Arbalète',
    kind: 'ranged',
    die: 8,
    damageType: 'piercing',
    category: 'simple',
    rangeIncrement: 120,
    reload: 1,
    hands: 2,
  }),
  /** Achetée ou fabriquée ; « sling » est l'arme naturelle des frondeurs. */
  fronde: weapon({
    id: 'fronde',
    group: 'sling',
    name: 'Fronde',
    kind: 'ranged',
    die: 6,
    damageType: 'bludgeoning',
    category: 'simple',
    propulsive: true,
    rangeIncrement: 50,
    reload: 1,
  }),
  arbaletePoing: weapon({
    id: 'arbaletePoing',
    group: 'crossbow',
    name: 'Arbalète de poing',
    kind: 'ranged',
    die: 6,
    damageType: 'piercing',
    category: 'simple',
    rangeIncrement: 60,
    reload: 1,
  }),
  javelin: weapon({
    id: 'javelin',
    group: 'dart',
    name: 'Javelot',
    kind: 'ranged',
    die: 6,
    damageType: 'piercing',
    category: 'simple',
    thrown: 30,
    rangeIncrement: 30,
  }),
  // Étagère à projectiles (survival/works.ts) : à côté d'elle, prêtes à servir, jamais dans un sac.
  'etagere-fronde': weapon({
    id: 'etagere-fronde',
    group: 'sling',
    name: 'Fronde (étagère)',
    kind: 'ranged',
    die: 6,
    damageType: 'bludgeoning',
    category: 'simple',
    propulsive: true,
    rangeIncrement: 50,
    natural: true,
    shelf: true,
  }),
  'etagere-arbalete': weapon({
    id: 'etagere-arbalete',
    group: 'crossbow',
    name: 'Arbalète chargée (étagère)',
    kind: 'ranged',
    die: 8,
    damageType: 'piercing',
    category: 'simple',
    rangeIncrement: 120,
    hands: 2,
    natural: true,
    shelf: true,
  }),
  'etagere-javelot': weapon({
    id: 'etagere-javelot',
    group: 'dart',
    name: 'Javelot (étagère)',
    kind: 'ranged',
    die: 6,
    damageType: 'piercing',
    category: 'simple',
    thrown: 30,
    rangeIncrement: 30,
    natural: true,
    shelf: true,
  }),
  'etagere-feu': weapon({
    id: 'etagere-feu',
    name: 'Feu grégeois (étagère)',
    kind: 'ranged',
    die: 8,
    damageType: 'fire',
    category: 'simple',
    rangeIncrement: 20,
    bomb: 'fire',
    natural: true,
    shelf: true,
  }),
  hatchet: weapon({
    id: 'hatchet',
    group: 'axe',
    name: 'Hachette',
    kind: 'melee',
    die: 6,
    damageType: 'slashing',
    agile: true,
    sweep: true,
    thrown: 10,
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
  /** Mains nues du moine : 1d8 tranchant dans la Posture du tigre, 1d6 contondant sinon. */
  bandelettes: weapon({
    id: 'bandelettes',
    group: 'brawling',
    name: 'Mains bandées',
    kind: 'melee',
    die: 8,
    damageType: 'slashing',
    agile: true,
    finesse: true,
    category: 'unarmed',
  }),
  /** Griffes de la Forme changeante (magicien, Player Core p. 388). */
  shiftedClaws: weapon({
    id: 'shiftedClaws',
    group: 'brawling',
    name: 'Griffes',
    kind: 'melee',
    die: 8,
    damageType: 'slashing',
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

/** Bombe d'alchimiste : se lance à 20 ft, sans Force aux dégâts. */
const bomb = (
  id: string,
  name: string,
  die: WeaponDef['die'],
  damageType: DamageType,
  kind: NonNullable<WeaponDef['bomb']>,
  more: Partial<WeaponDef> = {},
): WeaponDef =>
  natural({
    id,
    name,
    kind: 'ranged',
    die,
    damageType,
    rangeIncrement: 20,
    bomb: kind,
    agile: false,
    ...more,
  });

export const NATURAL_WEAPONS: Readonly<Record<string, WeaponDef>> = {
  'bombe-feu': bomb('bombe-feu', 'Feu grégeois', 8, 'fire', 'fire'),
  'bombe-foudre': bomb('bombe-foudre', 'Flacon de foudre', 6, 'electricity', 'electricity'),
  'bombe-givre': bomb('bombe-givre', 'Fiole de givre', 6, 'cold', 'cold'),
  'fiole-instable': bomb('fiole-instable', 'Fiole instable', 6, 'acid', 'vial', {
    versatileAll: ['cold', 'electricity', 'fire'],
  }),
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
    forceful: true,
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
  // Rogue Riders, les lieux marqués par les Riders (data/questFoes.ts).
  ramure: natural({
    id: 'ramure',
    name: 'Ramure',
    die: 10,
    damageType: 'bludgeoning',
    reach: 10,
  }),
  racine: natural({ id: 'racine', name: 'Racine', die: 6, damageType: 'piercing' }),
  gelee: natural({ id: 'gelee', name: 'Étreinte tiède', die: 8, damageType: 'bludgeoning' }),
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
  /** Hallebardier (garde spécialisé) : allonge 10 ft (Player Core p. 278). */
  'guard-halberd': natural({
    id: 'guard-halberd',
    group: 'polearm',
    name: 'Hallebarde',
    die: 10,
    damageType: 'piercing',
    versatile: 'slashing',
    reach: 10,
  }),
  /** Lance de cavalier : allonge 10 ft ; au galop, un dé de plus (road/riders.ts). */
  'lance-cavalier': natural({
    id: 'lance-cavalier',
    group: 'spear',
    name: 'Lance de cavalier',
    die: 8,
    damageType: 'piercing',
    reach: 10,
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
    forceful: true,
  }),
  'orc-shortsword': natural({
    id: 'orc-shortsword',
    group: 'sword',
    name: 'Épée courte',
    die: 6,
    damageType: 'slashing',
    agile: true,
  }),
  // Survie, étape D : tête de bélier.
  belier: natural({
    id: 'belier',
    name: 'Tête de bélier',
    die: 10,
    damageType: 'bludgeoning',
  }),
  greatclub: natural({
    id: 'greatclub',
    group: 'club',
    traits: ['shove'],
    name: 'Massue',
    die: 10,
    damageType: 'bludgeoning',
    backswing: true,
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
  // Lot 12 : nouveaux monstres (Monster Core, Monster Core 2, Book of the Dead).
  'bat-fangs': natural({ id: 'bat-fangs', name: 'Crocs', die: 10, damageType: 'piercing' }),
  'bat-wing': natural({
    id: 'bat-wing',
    name: 'Aile',
    die: 6,
    damageType: 'slashing',
    agile: true,
  }),
  'gargoyle-jaws': natural({
    id: 'gargoyle-jaws',
    name: 'Mâchoire',
    die: 8,
    damageType: 'piercing',
  }),
  'gargoyle-claw': natural({
    id: 'gargoyle-claw',
    name: 'Griffe',
    die: 6,
    damageType: 'slashing',
    agile: true,
  }),
  'harpy-jaws': natural({
    id: 'harpy-jaws',
    name: 'Mâchoire',
    die: 8,
    damageType: 'piercing',
    finesse: true,
  }),
  'harpy-talon': natural({
    id: 'harpy-talon',
    name: 'Serre',
    die: 6,
    damageType: 'slashing',
    agile: true,
    finesse: true,
  }),
  'goblin-torch': natural({
    id: 'goblin-torch',
    group: 'club',
    name: 'Torche',
    die: 4,
    damageType: 'bludgeoning',
    category: 'simple',
  }),
  // Allonge 10 ft non gérée (le jeu ne connaît que le contact) : traitée comme 5 ft (hypothèse).
  horsechopper: natural({
    id: 'horsechopper',
    group: 'polearm',
    traits: ['trip'],
    name: 'Hache-cheval',
    die: 8,
    damageType: 'slashing',
    versatile: 'piercing',
    category: 'martial',
  }),
  'ogre-spider-fangs': natural({
    id: 'ogre-spider-fangs',
    name: 'Crocs',
    die: 8,
    damageType: 'piercing',
  }),
  'ogre-spider-web': natural({
    id: 'ogre-spider-web',
    name: 'Toile',
    kind: 'ranged',
    die: 4,
    damageType: 'bludgeoning',
    rangeIncrement: 30,
  }),
  // Créatures convoquées des rangs 3 à 5.
  'brute-fist': natural({ id: 'brute-fist', name: 'Poing', die: 12, damageType: 'bludgeoning' }),
  'giant-glaive': natural({
    id: 'giant-glaive',
    name: 'Coutille',
    die: 8,
    damageType: 'slashing',
    deadly: 8,
    forceful: true,
  }),
  'bear-jaws': natural({ id: 'bear-jaws', name: 'Mâchoire', die: 8, damageType: 'piercing' }),
  'bear-claw': natural({
    id: 'bear-claw',
    name: 'Griffe',
    die: 10,
    damageType: 'slashing',
    agile: true,
  }),
  'tiger-jaws': natural({ id: 'tiger-jaws', name: 'Mâchoire', die: 10, damageType: 'piercing' }),
  'tiger-claw': natural({
    id: 'tiger-claw',
    name: 'Griffe',
    die: 8,
    damageType: 'slashing',
    agile: true,
  }),
  'boulder-jaws': natural({
    id: 'boulder-jaws',
    name: 'Mâchoire de roche',
    die: 8,
    damageType: 'piercing',
  }),
  'cinder-jaws': natural({
    id: 'cinder-jaws',
    name: 'Mâchoire de braise',
    die: 8,
    damageType: 'fire',
    finesse: true,
  }),
  'wildfire-tendril': natural({
    id: 'wildfire-tendril',
    name: 'Vrille de feu',
    die: 6,
    damageType: 'fire',
    agile: true,
    finesse: true,
  }),
  'fire-mote': natural({
    id: 'fire-mote',
    name: 'Flammèche',
    die: 6,
    damageType: 'fire',
    kind: 'ranged',
    rangeIncrement: 60,
  }),
  'whirlwind-gust': natural({
    id: 'whirlwind-gust',
    name: 'Rafale',
    die: 6,
    damageType: 'bludgeoning',
    finesse: true,
  }),
  // Vagues hautes du mode sans fin (data/giants.ts).
  'ogre-hook': natural({
    id: 'ogre-hook',
    group: 'pick',
    traits: ['trip'],
    name: 'Crochet d’ogre',
    die: 10,
    damageType: 'piercing',
    deadly: 10,
  }),
  'troll-jaws': natural({ id: 'troll-jaws', name: 'Mâchoire', die: 10, damageType: 'piercing' }),
  'troll-claw': natural({
    id: 'troll-claw',
    name: 'Griffe',
    die: 8,
    damageType: 'slashing',
    agile: true,
  }),
  'wyvern-fangs': natural({ id: 'wyvern-fangs', name: 'Crocs', die: 12, damageType: 'piercing' }),
  'wyvern-claw': natural({ id: 'wyvern-claw', name: 'Serres', die: 8, damageType: 'slashing' }),
  'wyvern-stinger': natural({
    id: 'wyvern-stinger',
    name: 'Dard',
    die: 6,
    damageType: 'piercing',
    agile: true,
  }),
  'giant-rock': natural({
    id: 'giant-rock',
    kind: 'ranged',
    name: 'Rocher',
    die: 8,
    damageType: 'bludgeoning',
    rangeIncrement: 120,
  }),
  'stone-rock': natural({
    id: 'stone-rock',
    kind: 'ranged',
    name: 'Rocher',
    die: 6,
    damageType: 'bludgeoning',
    rangeIncrement: 120,
  }),
  'giant-icicle': natural({
    id: 'giant-icicle',
    kind: 'ranged',
    name: 'Éclat de glace',
    die: 8,
    damageType: 'piercing',
    rangeIncrement: 120,
  }),
  'giant-greatsword': natural({
    id: 'giant-greatsword',
    group: 'sword',
    name: 'Épée de géant',
    die: 12,
    damageType: 'slashing',
  }),
  'giant-flame': natural({
    id: 'giant-flame',
    kind: 'ranged',
    name: 'Boule de flammes',
    die: 6,
    damageType: 'fire',
    rangeIncrement: 120,
  }),
  'skeletal-claw': natural({
    id: 'skeletal-claw',
    name: 'Griffe',
    die: 8,
    damageType: 'slashing',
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
  // Player Core p. 273 (héros « Ost »); Rempart (Bulwark) : voir hero.ts.
  fullPlate: {
    id: 'fullPlate',
    name: 'Harnois',
    category: 'heavy',
    acBonus: 6,
    dexCap: 0,
    strength: 4,
    speedPenalty: 10,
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
  // Bouclier béni (champion 3) : rune de renforcement mineure, inférieure au niveau 7, modérée au 10
  // (GM Core p. 232), sur un bouclier en acier.
  blessedShield: {
    id: 'blessedShield',
    name: 'Bouclier béni',
    acBonus: 2,
    hardness: 8,
    hp: 64,
    brokenThreshold: 32,
  },
  blessedShield7: {
    id: 'blessedShield7',
    name: 'Bouclier béni',
    acBonus: 2,
    hardness: 8,
    hp: 72,
    brokenThreshold: 36,
  },
  blessedShield10: {
    id: 'blessedShield10',
    name: 'Bouclier béni',
    acBonus: 2,
    hardness: 8,
    hp: 84,
    brokenThreshold: 42,
  },
};

export function weaponById(id: string): WeaponDef {
  const w = WEAPONS[id] ?? NATURAL_WEAPONS[id];
  if (!w) throw new Error(`Arme inconnue : ${id}`);
  return w;
}
