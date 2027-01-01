/**
 * Quels jets font rouler le dé à l'écran : ceux du Capitaine et de ses Riders (Rémi, 01/01/2027). Les
 * règles ont déjà tout décidé quand le dé part : tant qu'il roule, aucune barre ne doit le trahir.
 */
import type { GameEvent, GameState } from '@jeu-iso/shared';
import { settings } from '../settings.ts';

/** Durée du roulement (ms). */
export const DICE_MS = { normal: 1200, fast: 450, off: 0 } as const;

export type RollEvent = Extract<GameEvent, { type: 'roll' }>;
export function rollsDie(s: GameState, e: GameEvent): e is RollEvent {
  if (e.type !== 'roll' || !s.road || settings().dice === 'off') return false;
  if (e.detail.label === 'Initiative') return false;
  const c = s.creatures.find((x) => x.id === e.creatureId);
  return !!c && c.side === 'party' && !c.npcAlly && !c.structure && !c.helper;
}

let held = false;
/** Un dé va rouler ou roule : les panneaux gardent ce qu'ils montraient. */
export const diceHeld = (): boolean => held;
export const holdDice = (on: boolean): void => void (held = on);
