/** Rogue Riders, lot D : où se trouve, sur la carte, ce que l'on vise ou ce que l'on clique. */
import { CONVOY_BOTTOM, DECK, gridToScreen, vehicleSize, wagonsOf } from '@jeu-iso/shared';
import type { GameState, RoadVehicle } from '@jeu-iso/shared';

type XY = { x: number; y: number };

/** Le milieu d'un véhicule, à hauteur de pont. */
export function middleOf(v: RoadVehicle, z = DECK): XY {
  const { w, h } = vehicleSize(v.kind);
  return gridToScreen(v.x + (w - 1) / 2, v.y + (h - 1) / 2, z);
}

/** Le milieu d'un véhicule de la taille de la Guêpe, dont on connaît le coin. */
export function cornerPoint(at: XY, kind: 'guepe' | 'cheval' = 'guepe'): XY {
  const { w, h } = vehicleSize(kind);
  return gridToScreen(at.x + (w - 1) / 2, at.y + (h - 1) / 2, DECK);
}

/** Où la Guêpe est arrimée : au flanc sud de l'avant-dernier wagon. */
export function waspCell(s: GameState): XY {
  const list = wagonsOf(s);
  const w = list.at(-2) ?? list.at(-1);
  return { x: (w?.x ?? 6) + 0.2, y: CONVOY_BOTTOM + 0.8 };
}
export function waspRest(s: GameState): XY {
  const at = waspCell(s);
  return gridToScreen(at.x + 1.3, at.y + 0.6, 0.8);
}
