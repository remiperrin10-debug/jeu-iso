/**
 * Lot 10, étape 3 : runes (GM Core, Remaster, licence ORC, chapitre 5 « Treasure Trove »).
 *
 * Runes fondamentales (p. 226 et 236) : puissance d'arme (+1 : niveau 2, 35 po ; +2 : niveau 10,
 * 935 po), frappe (niveau 4, 65 po), puissance d'armure (+1 : niveau 5, 160 po ; +2 : niveau 11,
 * 1 060 po), résilience (niveau 8, 340 po). Une arme ou une armure porte autant de runes de
 * propriété que la valeur de sa rune de puissance (p. 224).
 *
 * Runes de propriété d'arme (p. 237-239) : enflammée, glaciale, électrique, tonnerre, corrosive
 * (niveau 8, 500 po), effroyable (niveau 5, 160 po), vitalisante (niveau 5, 150 po), sanglante
 * (niveau 7, 340 po). D'armure (p. 226-227) : ombre (niveau 5, 55 po), glissante (niveau 5,
 * 45 po), résistance aux énergies (niveau 8, 420 po).
 *
 * Runes supérieures (deuxième moitié de la survie) : frappe supérieure (niveau 12, 1 065 po, p. 236),
 * résilience supérieure (niveau 14, 3 440 po, p. 226).
 *
 * Prix du jeu (choix du lot 10) : le prix officiel jusqu'au niveau d'objet 4, le quart au-delà.
 */
import type { Creature } from '../state/types.ts';
import { WEAPONS } from './items.ts';

export type RuneSlot = 'weapon' | 'armor';
export type RuneKind = 'potency' | 'striking' | 'resilient' | 'property';

export interface RuneDef {
  id: string;
  name: string;
  slot: RuneSlot;
  kind: RuneKind;
  /** Valeur d'une rune de puissance (+1, +2). */
  value?: number;
  /** Niveau d'objet et prix officiel (po) du GM Core. */
  level: number;
  priceGp: number;
  summary: string;
  source: string;
  /** Rune de propriété d'arme : dé d'énergie ajouté à chaque Frappe réussie. */
  damage?: { sides: number; type: string };
  /** Seulement sur une arme de corps à corps perforante ou tranchante (sanglante). */
  piercingOrSlashing?: boolean;
  /** Seulement sur une arme de lancer (retour). */
  thrownOnly?: boolean;
  /** Rune de résistance aux énergies : il faut choisir l'énergie en la gravant. */
  energyChoice?: boolean;
}

/** Prix du jeu en cuivre : officiel jusqu'au niveau 4, le quart au-delà, le dixième dès le 13. */
export function gamePrice(level: number, priceGp: number): number {
  return Math.round((level <= 4 ? priceGp : priceGp / (level >= 13 ? 10 : 4)) * 100);
}

const R = (r: RuneDef): [string, RuneDef] => [r.id, r];

export const RUNES: Readonly<Record<string, RuneDef>> = Object.fromEntries([
  R({
    id: 'rune-puissance-arme-1',
    name: 'Rune de puissance d’arme +1',
    slot: 'weapon',
    kind: 'potency',
    value: 1,
    level: 2,
    priceGp: 35,
    summary: '+1 d’objet aux jets d’attaque avec l’arme ; une rune de propriété possible.',
    source: 'GM Core p. 236',
  }),
  R({
    id: 'rune-puissance-arme-2',
    name: 'Rune de puissance d’arme +2',
    slot: 'weapon',
    kind: 'potency',
    value: 2,
    level: 10,
    priceGp: 935,
    summary: '+2 d’objet aux jets d’attaque avec l’arme ; deux runes de propriété possibles.',
    source: 'GM Core p. 236',
  }),
  R({
    id: 'rune-frappe',
    name: 'Rune de frappe',
    slot: 'weapon',
    kind: 'striking',
    value: 1,
    level: 4,
    priceGp: 65,
    summary: 'Un dé de dégâts d’arme de plus.',
    source: 'GM Core p. 236',
  }),
  R({
    id: 'rune-frappe-superieure',
    name: 'Rune de frappe supérieure',
    slot: 'weapon',
    kind: 'striking',
    value: 2,
    level: 12,
    priceGp: 1065,
    summary: 'Deux dés de dégâts d’arme de plus, au lieu d’un.',
    source: 'GM Core p. 236',
  }),
  R({
    id: 'rune-puissance-armure-1',
    name: 'Rune de puissance d’armure +1',
    slot: 'armor',
    kind: 'potency',
    value: 1,
    level: 5,
    priceGp: 160,
    summary: '+1 au bonus d’objet de l’armure à la CA ; une rune de propriété possible.',
    source: 'GM Core p. 226',
  }),
  R({
    id: 'rune-puissance-armure-2',
    name: 'Rune de puissance d’armure +2',
    slot: 'armor',
    kind: 'potency',
    value: 2,
    level: 11,
    priceGp: 1060,
    summary: '+2 au bonus d’objet de l’armure à la CA ; deux runes de propriété possibles.',
    source: 'GM Core p. 226',
  }),
  R({
    id: 'rune-resilience',
    name: 'Rune de résilience',
    slot: 'armor',
    kind: 'resilient',
    value: 1,
    level: 8,
    priceGp: 340,
    summary: '+1 d’objet aux jets de sauvegarde.',
    source: 'GM Core p. 226',
  }),
  R({
    id: 'rune-resilience-superieure',
    name: 'Rune de résilience supérieure',
    slot: 'armor',
    kind: 'resilient',
    value: 2,
    level: 14,
    priceGp: 3440,
    summary: '+2 d’objet aux jets de sauvegarde, au lieu de +1.',
    source: 'GM Core p. 226',
  }),
  // Propriété d'arme
  R({
    id: 'rune-enflammee',
    name: 'Rune enflammée',
    slot: 'weapon',
    kind: 'property',
    level: 8,
    priceGp: 500,
    damage: { sides: 6, type: 'fire' },
    summary: '+1d6 feu à chaque Frappe réussie ; sur un critique, 1d10 feu persistant.',
    source: 'GM Core p. 237',
  }),
  R({
    id: 'rune-glaciale',
    name: 'Rune glaciale',
    slot: 'weapon',
    kind: 'property',
    level: 8,
    priceGp: 500,
    damage: { sides: 6, type: 'cold' },
    summary:
      '+1d6 froid ; sur un critique, la cible est ralentie 1 jusqu’à la fin de votre prochain tour, sauf Vigueur DD 24.',
    source: 'GM Core p. 237',
  }),
  R({
    id: 'rune-electrique',
    name: 'Rune électrique',
    slot: 'weapon',
    kind: 'property',
    level: 8,
    priceGp: 500,
    damage: { sides: 6, type: 'electricity' },
    summary:
      '+1d6 électricité ; sur un critique, autant de dégâts d’électricité à deux autres créatures à 10 ft de la cible.',
    source: 'GM Core p. 237-239',
  }),
  R({
    id: 'rune-tonnerre',
    name: 'Rune de tonnerre',
    slot: 'weapon',
    kind: 'property',
    level: 8,
    priceGp: 500,
    damage: { sides: 6, type: 'sonic' },
    summary:
      '+1d6 son ; sur un critique, la cible est assourdie 1 minute sauf Vigueur DD 24 (jusqu’à la fin du combat sur un échec critique).',
    source: 'GM Core p. 237-239',
  }),
  R({
    id: 'rune-corrosive',
    name: 'Rune corrosive',
    slot: 'weapon',
    kind: 'property',
    level: 8,
    priceGp: 500,
    damage: { sides: 6, type: 'acid' },
    summary: '+1d6 acide à chaque Frappe réussie.',
    source: 'GM Core p. 237',
  }),
  R({
    id: 'rune-effroyable',
    name: 'Rune effroyable',
    slot: 'weapon',
    kind: 'property',
    level: 5,
    priceGp: 160,
    summary: 'Sur un critique, la cible est effrayée 1.',
    source: 'GM Core p. 237',
  }),
  R({
    id: 'rune-vitalisante',
    name: 'Rune vitalisante',
    slot: 'weapon',
    kind: 'property',
    level: 5,
    priceGp: 150,
    summary:
      'Contre un mort-vivant : 1d6 vitalité persistante ; sur un critique, il est affaibli 1 jusqu’à la fin de votre prochain tour.',
    source: 'GM Core p. 239',
  }),
  R({
    id: 'rune-sanglante',
    name: 'Rune sanglante',
    slot: 'weapon',
    kind: 'property',
    level: 7,
    priceGp: 340,
    piercingOrSlashing: true,
    summary:
      'Arme de corps à corps perforante ou tranchante : 1d6 saignement persistant à chaque coup.',
    source: 'GM Core p. 237-239',
  }),
  R({
    id: 'rune-retour',
    name: 'Rune de retour',
    slot: 'weapon',
    kind: 'property',
    level: 3,
    priceGp: 55,
    thrownOnly: true,
    summary: 'Arme de lancer : elle revient dans la main après chaque lancer.',
    source: 'GM Core p. 238',
  }),
  // Propriété d'armure
  R({
    id: 'rune-ombre',
    name: 'Rune d’ombre',
    slot: 'armor',
    kind: 'property',
    level: 5,
    priceGp: 55,
    summary: '+1 d’objet en Discrétion.',
    source: 'GM Core p. 227',
  }),
  R({
    id: 'rune-glissante',
    name: 'Rune glissante',
    slot: 'armor',
    kind: 'property',
    level: 5,
    priceGp: 45,
    summary: '+1 d’objet en Acrobaties pour S’échapper.',
    source: 'GM Core p. 227',
  }),
  R({
    id: 'rune-resistance-energie',
    name: 'Rune de résistance aux énergies',
    slot: 'armor',
    kind: 'property',
    level: 8,
    priceGp: 420,
    energyChoice: true,
    summary:
      'Résistance 5 à une énergie choisie en la gravant (acide, froid, électricité, feu ou son).',
    source: 'GM Core p. 226',
  }),
]);

export function runeById(id: string): RuneDef | undefined {
  return RUNES[id];
}

/** Runes gravées sur une arme. */
export interface WeaponRunes {
  potency: number;
  striking: number;
  /** Identifiants des runes de propriété. */
  property: string[];
}

/** Runes gravées sur l'armure portée (ou les habits). */
export interface ArmorRunes {
  potency: number;
  resilient: number;
  /** Runes de propriété ; résistance aux énergies : « rune-resistance-energie:fire ». */
  property: string[];
}

const NO_WEAPON: WeaponRunes = { potency: 0, striking: 0, property: [] };
const NO_ARMOR: ArmorRunes = { potency: 0, resilient: 0, property: [] };

/** Les runes gravées sur l'arme elle-même. */
export function ownWeaponRunes(c: Creature, weaponId: string): WeaponRunes {
  return c.runes?.weapons?.[weaponId] ?? NO_WEAPON;
}

export const BANDOLIER = 'bandouliere-lanceur';

/**
 * Runes qui comptent pour cette arme. La bandoulière du lanceur (Treasure Vault p. 146) porte une
 * rune de puissance +1 et passe ses runes aux armes de lancer à une main qu'on en tire. Hypothèse du
 * jeu : ses runes sont celles de la meilleure arme de lancer du porteur.
 */
export function weaponRunesOf(c: Creature, weaponId: string): WeaponRunes {
  const own = ownWeaponRunes(c, weaponId);
  const throwable = (id: string): boolean => !!WEAPONS[id]?.thrown && WEAPONS[id]?.hands === 1;
  if (!throwable(weaponId) || !(c.inventory ?? []).some((i) => i.itemId === BANDOLIER)) return own;
  const worth = (r: WeaponRunes): number =>
    100 * r.potency + 10 * r.property.length + 30 * r.striking;
  const best = Object.entries(c.runes?.weapons ?? {})
    .filter(([id]) => throwable(id))
    .reduce((a, [, r]) => (worth(r) > worth(a) ? r : a), own);
  return { ...best, potency: Math.max(1, best.potency) };
}

export function armorRunesOf(c: Creature): ArmorRunes {
  return c.runes?.armor ?? NO_ARMOR;
}

/** Une rune de propriété est-elle gravée (sur cette arme, ou sur l'armure) ? */
export function hasArmorProperty(c: Creature, id: string): boolean {
  return armorRunesOf(c).property.some((p) => p === id || p.startsWith(`${id}:`));
}

/** Énergies auxquelles l'armure résiste (5 chacune). */
export function armorEnergyResistances(c: Creature): string[] {
  return armorRunesOf(c)
    .property.filter((p) => p.startsWith('rune-resistance-energie:'))
    .map((p) => p.split(':')[1] ?? '');
}

/** Libellé court des runes d'une arme (« +1 de frappe enflammée »). */
export function weaponRunesLabel(r: WeaponRunes): string {
  const parts: string[] = [];
  if (r.potency) parts.push(`+${r.potency}`);
  if (r.striking) parts.push(r.striking > 1 ? 'de frappe supérieure' : 'de frappe');
  for (const p of r.property) parts.push(RUNES[p]?.name.replace(/^Rune (de |d’)?/, '') ?? p);
  return parts.join(' ');
}

/** Libellé court des runes de l'armure. */
export function armorRunesLabel(r: ArmorRunes): string {
  const parts: string[] = [];
  if (r.potency) parts.push(`+${r.potency}`);
  if (r.resilient) parts.push(r.resilient > 1 ? 'de résilience supérieure' : 'de résilience');
  for (const p of r.property) {
    const [id, energy] = p.split(':');
    const name = RUNES[id ?? '']?.name.replace(/^Rune (de |d’)?/, '') ?? p;
    parts.push(energy ? `${name} (${energy})` : name);
  }
  return parts.join(' ');
}

/**
 * Pourquoi cette rune ne peut pas être gravée (arme ou armure), ou null. Pour une arme,
 * `weaponId` est l'arme visée.
 */
export function etchProblem(c: Creature, rune: RuneDef, weaponId?: string): string | null {
  if (rune.slot === 'weapon') {
    if (!weaponId) return 'Choisissez l’arme.';
    const w = WEAPONS[weaponId];
    // Les bandelettes du moine portent les runes de ses mains (Handwraps of Mighty Blows).
    if (!w || w.natural || (w.category === 'unarmed' && w.id !== 'bandelettes'))
      return 'Ce n’est pas une arme à graver.';
    const cur = weaponRunesOf(c, weaponId);
    if (rune.kind === 'potency' && cur.potency >= (rune.value ?? 1))
      return `${w.name} a déjà une rune de puissance +${cur.potency}.`;
    if (rune.kind === 'striking' && cur.striking >= (rune.value ?? 1))
      return `${w.name} a déjà une rune de frappe.`;
    if (rune.kind === 'property') {
      if (cur.property.includes(rune.id)) return `${w.name} porte déjà cette rune.`;
      if (cur.property.length >= cur.potency)
        return `${w.name} : il faut une rune de puissance +${cur.property.length + 1} d’abord.`;
      if (rune.thrownOnly && !w.thrown) return 'Seulement sur une arme de lancer.';
      if (
        rune.piercingOrSlashing &&
        !(w.kind === 'melee' && (w.damageType === 'piercing' || w.damageType === 'slashing'))
      )
        return 'Seulement sur une arme de corps à corps perforante ou tranchante.';
    }
    return null;
  }
  const cur = armorRunesOf(c);
  if (rune.kind === 'potency' && cur.potency >= (rune.value ?? 1))
    return `L’armure a déjà une rune de puissance +${cur.potency}.`;
  if (rune.kind === 'resilient' && cur.resilient >= (rune.value ?? 1))
    return 'L’armure a déjà une rune de résilience.';
  if (rune.kind === 'property') {
    if (!rune.energyChoice && cur.property.includes(rune.id))
      return 'L’armure porte déjà cette rune.';
    if (cur.property.length >= cur.potency)
      return `Il faut d’abord une rune de puissance d’armure +${cur.property.length + 1}.`;
  }
  return null;
}
