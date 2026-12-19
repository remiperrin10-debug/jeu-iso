/**
 * Lot 5 : personnages non joueurs. Leur position est dans les cartes (calque « pnj ») ; leurs
 * répliques dans packages/shared/ink (un nœud ink par personnage, du même nom que `knot`).
 */
import type { ItemStack } from '../state/types.ts';

export interface NpcDef {
  id: string;
  name: string;
  /** Une ligne, affichée au survol et en tête du dialogue. */
  summary: string;
  /** Nœud ink où commence la conversation. */
  knot: string;
  /** Couleur du pion (0xRRGGBB). */
  color: number;
  /** Marchand : stock de départ. */
  shop?: { stock: ItemStack[] };
}

export const NPC_DEFS: Readonly<Record<string, NpcDef>> = {
  aldric: {
    id: 'aldric',
    name: 'Aldric',
    summary: 'Fermier, propriétaire de la maison',
    knot: 'aldric',
    color: 0x9c7a4f,
  },
  mira: {
    id: 'mira',
    name: 'Mira',
    summary: 'Fille d’Aldric',
    knot: 'mira',
    color: 0xd98cb3,
  },
  brunehilde: {
    id: 'brunehilde',
    name: 'Brunehilde',
    summary: 'Marchande ambulante',
    knot: 'brunehilde',
    color: 0x5f9e8f,
    shop: {
      stock: [
        { itemId: 'potion-soins-mineure', qty: 6 },
        { itemId: 'potion-soins-inferieure', qty: 1 },
        { itemId: 'dagger', qty: 3 },
        { itemId: 'shortsword', qty: 2 },
        { itemId: 'rapier', qty: 1 },
        { itemId: 'longsword', qty: 1 },
        { itemId: 'mace', qty: 1 },
        { itemId: 'shortbow', qty: 1 },
        // Lot 9, étape 3 : armes du Player Core.
        { itemId: 'spear', qty: 2 },
        { itemId: 'battleAxe', qty: 1 },
        { itemId: 'scimitar', qty: 1 },
        { itemId: 'flail', qty: 1 },
        { itemId: 'warhammer', qty: 1 },
        { itemId: 'pick', qty: 1 },
        { itemId: 'longbow', qty: 1 },
      ],
    },
  },
};

export function npcDef(id: string): NpcDef {
  const d = NPC_DEFS[id];
  if (!d) throw new Error(`Personnage non joueur inconnu : ${id}`);
  return d;
}
