/**
 * Icônes des objets du sac et de la boutique (public/images/objets), peintes avec Gemini puis
 * détourées par tools/assets/decoupe.py. Parchemins et baguettes portent en plus l'icône de leur sort.
 */
import { itemById } from '@jeu-iso/shared';

/** Objets qui empruntent l'icône d'un autre. */
const SAME: Readonly<Record<string, string>> = {
  fullPlate: 'images/objets/chainMail.webp',
  'habits-explorateur-1': 'images/objets/clothing.webp',
  'rune-arme-1': 'images/objets/rune-puissance-arme-1.webp',
  // Pièces de maître (26/12/2026), en attendant leur peinture.
  'potion-soins-superieure': 'images/objets/potion-soins-moderee.webp',
  'rune-frappe-superieure': 'images/objets/rune-frappe.webp',
  'rune-resilience-superieure': 'images/objets/rune-resilience.webp',
  'bottes-bond-superieures': 'images/objets/bottes-bond.webp',
  'sandales-ailees': 'images/objets/bottes-bond.webp',
  // Rayon « Armes » (26/12/2026), en attendant leur peinture.
  compositeShortbow: 'images/objets/shortbow.webp',
  compositeLongbow: 'images/objets/longbow.webp',
  arbalete: 'images/icones/recharger.webp',
  arbaletePoing: 'images/icones/recharger.webp',
  fronde: 'images/icones/lancer.webp',
  javelin: 'images/objets/spear.webp',
  lance: 'images/objets/spear.webp',
  hatchet: 'images/objets/battleAxe.webp',
  'rune-retour': 'images/objets/rune-puissance-arme-1.webp',
  blessedShield: 'images/objets/steelShield.webp',
  blessedShield7: 'images/objets/steelShield.webp',
  blessedShield10: 'images/objets/steelShield.webp',
  bandelettes: 'images/objets/gants-guerisseur.webp',
  'bandouliere-lanceur': 'images/objets/ceinture-levage.webp',
};

export function itemIconUrl(itemId: string): string {
  if (SAME[itemId]) return SAME[itemId];
  if (itemId.startsWith('parchemin-')) return 'images/objets/parchemin.webp';
  if (itemId.startsWith('baguette-')) return 'images/objets/baguette.webp';
  return `images/objets/${itemId}.webp`;
}

/** Icône du sort d'un parchemin ou d'une baguette, ou null. */
export function itemSpellUrl(itemId: string): string | null {
  if (!/^(parchemin|baguette)-/.test(itemId)) return null;
  const item = itemById(itemId);
  const spell = item.scroll?.spellId ?? item.wand?.spellId;
  return spell ? `images/icones/${spell}.webp` : null;
}

/** Pastille d'une rune de propriété sur l'icône de son arme ou de son armure. */
export const RUNE_COLORS: Readonly<Record<string, string>> = {
  'rune-retour': '#d9b25a',
  'rune-enflammee': '#ff5c28',
  'rune-glaciale': '#78e2ff',
  'rune-electrique': '#ffec60',
  'rune-tonnerre': '#bc84ff',
  'rune-corrosive': '#96e63e',
  'rune-effroyable': '#d65ce2',
  'rune-vitalisante': '#fff6c8',
  'rune-sanglante': '#e82430',
  'rune-ombre': '#a096c4',
  'rune-glissante': '#4ce2c4',
  'rune-resistance-energie': '#e8f0ff',
};
