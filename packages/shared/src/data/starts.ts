/**
 * Rogue Riders : le départ. On choisit ses trois premiers wagons parmi les communs (Rémi,
 * 28/12/2026) ; les autres se trouvent en route, et certains seulement après une victoire.
 */
import type { WagonKind } from '../road/types.ts';
import { WAGONS } from './wagons.ts';

export const FIRST_WAGONS = 3;
/** Pièces et braise au départ. */
export const START_WORKS = 8;
export const START_FUEL = 4;

export const DEFAULT_CONVOY: readonly WagonKind[] = ['plateau', 'dortoir', 'tour'];
export const COMMON_WAGONS: readonly WagonKind[] = (Object.keys(WAGONS) as WagonKind[]).filter(
  (k) => WAGONS[k].rarity === 1,
);

/** Ce qu'une victoire ouvre : un wagon chez les marchands, ou la Guêpe dès le départ. */
export type UnlockId = 'cage' | 'chapelle' | 'guepe';
export interface UnlockDef {
  id: UnlockId;
  name: string;
  text: string;
  /** Ce qui l'ouvre, et comment on le dit. */
  opens: string;
}
export const UNLOCKS: readonly UnlockDef[] = [
  {
    id: 'cage',
    name: 'La Cage',
    text: 'Chez les marchands, ou en chemin.',
    opens: 'Battez la Douane roulante.',
  },
  {
    id: 'chapelle',
    name: 'La Chapelle noire',
    text: 'Chez les marchands, ou en chemin.',
    opens: 'Battez Monseigneur Midi au Miroir.',
  },
  {
    id: 'guepe',
    name: 'La Guêpe',
    text: 'À acheter avant même de partir.',
    opens: 'Menez une Route à son terme.',
  },
];

/** Trois wagons communs différents, ou le convoi de toujours. */
export const firstConvoy = (wanted: readonly WagonKind[] | undefined): readonly WagonKind[] => {
  const list = [...new Set(wanted ?? [])].filter((k) => COMMON_WAGONS.includes(k));
  return list.length === FIRST_WAGONS ? list : DEFAULT_CONVOY;
};
