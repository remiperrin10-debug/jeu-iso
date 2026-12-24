/**
 * Paliers du mode Challenger (demande de Rémi, 24/12/2026 ; invention du jeu). Le palier 1 est le
 * mode lui-même ; chaque victoire à un palier ouvre le suivant, qui garde les règles des précédents
 * et en ajoute une.
 */
import type { GameState } from '../state/types.ts';
import { isChallenger } from './relics.ts';

export interface ChallengerTier {
  name: string;
  /** La règle que ce palier ajoute. */
  rule: string;
}

export const CHALLENGER_TIERS: readonly ChallengerTier[] = [
  { name: 'Challenger', rule: 'Les règles du mode, sans rien de plus.' },
  { name: 'En nombre', rule: 'Chaque vague compte 15 % d’ennemis en plus.' },
  { name: 'Coffres vides', rule: 'L’or gagné à chaque vague baisse d’un quart.' },
  { name: 'Acharnés', rule: 'Les ennemis ont +1 à leurs jets d’attaque.' },
  {
    name: 'Pacte imposé',
    rule: 'La run commence avec un pacte tiré au hasard, sans rien en échange.',
  },
  { name: 'Seuls au monde', rule: 'Un seul renfort à la fois, au lieu de deux.' },
  {
    name: 'Plus d’infirmerie',
    rule: 'L’infirmerie est fermée : il ne reste que potions et élixirs.',
  },
  { name: 'Boss déchaînés', rule: 'Un boss agit deux fois de plus par round, au lieu d’une.' },
];

export const TIER = {
  crowd: 2,
  poor: 3,
  fierce: 4,
  pact: 5,
  alone: 6,
  noCare: 7,
  bosses: 8,
} as const;

/** Palier de la run : 0 hors du mode Challenger, 1 au moins dedans. */
export function challengerTier(s: GameState): number {
  return isChallenger(s) ? cleanTier(s.survival?.settings?.tier) : 0;
}

export function hasTier(s: GameState, tier: number): boolean {
  return challengerTier(s) >= tier;
}

/** Un palier valide, quoi qu'on reçoive. */
export function cleanTier(tier: unknown): number {
  return typeof tier === 'number' && Number.isInteger(tier)
    ? Math.max(1, Math.min(CHALLENGER_TIERS.length, tier))
    : 1;
}
