/**
 * Lot 5 : armes en main. Un personnage ne frappe qu'avec une arme qu'il tient ; prendre une arme
 * en main est une action Interagir (Player Core). Deux mains en tout ; le bouclier sanglé de Kael
 * en occupe une. Un arc (« 1+ ») se tient d'une main mais il en faut deux libres pour tirer.
 * Les ennemis gardent toutes les attaques de leur profil (règle simplifiée, IA inchangée).
 */
import { WEAPONS, weaponById } from '../data/items.ts';
import { attackProfile } from '../data/pregens.ts';
import type { AttackProfile } from '../data/templates.ts';
import { profileOf } from '../data/wornOut.ts';
import type { Creature, World } from '../state/types.ts';

/** Mains nécessaires pour tenir l'objet (un arc se tient d'une main ; lot 8 : une lanterne aussi). */
export function handsToHold(itemId: string): number {
  if (!isWeaponId(itemId)) return 1;
  return weaponById(itemId).hands === 2 ? 2 : 1;
}

/** Lot 8 : l'objet tenu est-il une arme (et non une lanterne ou une torche) ? */
export function isWeaponId(itemId: string): boolean {
  return !!WEAPONS[itemId];
}

/** Ce personnage suit-il la règle des mains (personnages du groupe avec un équipement) ? */
export function usesHands(world: World, c: Creature): boolean {
  const t = world.templates[c.templateId];
  return c.side === 'party' && !!t?.weaponProficiency;
}

/** Mains occupées : armes tenues, plus le bouclier sanglé (lot 9 : une arme tenue d'une main). */
export function handsUsed(world: World, c: Creature, except?: string): number {
  const t = world.templates[c.templateId];
  let n = t?.shieldId ? 1 : 0;
  for (const id of c.held)
    if (id !== except) n += (c.oneHanded ?? []).includes(id) ? 1 : handsToHold(id);
  return n;
}

/** Ce que porte l'étagère à projectiles. */
export const SHELF_ARMS = [
  'etagere-fronde',
  'etagere-arbalete',
  'etagere-javelot',
  'etagere-feu',
] as const;

/** Une étagère à portée de main. */
export const nearShelf = (world: World, c: Creature): boolean =>
  usesHands(world, c) &&
  (world.shelves ?? []).some(
    (p) => p.mapId === c.mapId && Math.max(Math.abs(p.x - c.pos.x), Math.abs(p.y - c.pos.y)) <= 1,
  );

/** Raison pour laquelle on ne peut pas frapper avec cette arme maintenant, ou null. */
export function strikeBlocker(world: World, c: Creature, weaponId: string): string | null {
  if (!usesHands(world, c)) return null;
  const w = weaponById(weaponId);
  if (w.shelf)
    return nearShelf(world, c) ? null : 'Il faut être à côté d’une étagère à projectiles.';
  if (w.category === 'unarmed') {
    return handsUsed(world, c) >= 2
      ? `${c.name} n’a pas de main libre pour frapper du poing.`
      : null;
  }
  if (!c.held.includes(weaponId))
    return `${c.name} n’a pas ${w.name} en main (Interagir : 1 action pour la prendre).`;
  if (w.hands === 2 && (c.oneHanded ?? []).includes(weaponId))
    return `${c.name} ne tient ${w.name} que d’une main (Interagir : 1 action pour la reprendre à deux mains).`;
  if (w.hands === '1+' && handsUsed(world, c, weaponId) > 0)
    return `Il faut les deux mains libres pour tirer avec ${w.name}.`;
  return null;
}

/** Profil d'attaque de cette arme pour ce personnage (même calcul que les prétirés). */
export function attackFor(world: World, c: Creature, weaponId: string): AttackProfile | null {
  const t = profileOf(world, c);
  if (!t) return null;
  const known = t.attacks.find((a) => a.weaponId === weaponId);
  if (!usesHands(world, c)) return known ?? null;
  if (known) return known;
  const prof = t.weaponProficiency;
  if (!prof) return null;
  const out = attackProfile(
    t.attributes,
    prof,
    weaponId,
    t.thiefRacket,
    !!t.abilities.strategicStrikeDice,
  );
  return t.worn ? { ...out, bonus: out.bonus - t.worn } : out;
}

/**
 * Attaques possibles maintenant : armes tenues et utilisables ; le poing seulement s'il n'y a
 * aucune arme utilisable et une main libre. Ennemis : toutes les attaques du profil.
 */
export function attacksOf(world: World, c: Creature): AttackProfile[] {
  const t = profileOf(world, c);
  if (!t) return [];
  // Lot 9 : une arme qu'on lui a fait lâcher (Désarmer) ne sert plus.
  if (!usesHands(world, c))
    return t.attacks.filter((a) => !(c.dropped ?? []).some((d) => d.itemId === a.weaponId));
  const list: AttackProfile[] = [];
  for (const id of c.held) {
    if (!isWeaponId(id) || strikeBlocker(world, c, id)) continue;
    const a = attackFor(world, c, id);
    if (a && !list.some((x) => x.weaponId === id)) list.push(a);
  }
  // Alchimiste : ses bombes, une main libre ; la fiole instable reste quand les doses sont finies.
  if (t.abilities.bombs && handsUsed(world, c) < 2)
    for (const a of t.attacks) {
      const kind = weaponById(a.weaponId).bomb;
      if (kind && (kind === 'vial' || (c.doses ?? t.abilities.bombs) > 0)) list.push(a);
    }
  // Forme changeante (magicien) : deux griffes, mains prises ou non.
  if ((c.effects ?? []).some((e) => e.kind === 'claws')) {
    const claws = attackFor(world, c, 'shiftedClaws');
    if (claws) list.push(claws);
  }
  if (list.length === 0 && !strikeBlocker(world, c, 'fist')) {
    const fist = attackFor(world, c, 'fist');
    if (fist) list.push(fist);
  }
  // L'étagère à projectiles : on se sert, mains pleines ou non.
  if (nearShelf(world, c))
    for (const id of SHELF_ARMS) {
      const a = attackFor(world, c, id);
      if (a) list.push(a);
    }
  return list;
}

/**
 * Prendre une arme en main : les armes qu'il faut lâcher pour avoir assez de mains (ou pour
 * tirer à l'arc) sont rangées dans le même geste. Renvoie la nouvelle liste des armes tenues.
 */
export function heldAfterWield(world: World, c: Creature, weaponId: string): string[] {
  const hands = isWeaponId(weaponId) ? weaponById(weaponId).hands : 1;
  let held = c.held.filter((id) => id !== weaponId);
  const t = world.templates[c.templateId];
  const shield = t?.shieldId ? 1 : 0;
  if (hands === '1+' || hands === 2) held = [];
  while (held.length > 0 && shield + held.reduce((n, id) => n + handsToHold(id), 0) + 1 > 2)
    held = held.slice(1);
  return [...held, weaponId];
}

/** Peut-on tenir cette arme (deux mains et un bouclier sanglé, c'est impossible) ? */
export function wieldBlocker(world: World, c: Creature, weaponId: string): string | null {
  if (!isWeaponId(weaponId)) return null;
  const t = world.templates[c.templateId];
  const w = weaponById(weaponId);
  if (t?.shieldId && w.hands === 2)
    return `${w.name} se tient à deux mains : impossible avec un bouclier sanglé.`;
  return null;
}
