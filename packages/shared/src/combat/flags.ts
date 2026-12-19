/**
 * Lot 9, étape 4 : tests d'états sans dépendance (utilisés aussi par la vision).
 */
import type { Creature, TimedEffect } from '../state/types.ts';

export function hasEffect(c: Creature, kind: TimedEffect['kind']): boolean {
  return (c.effects ?? []).some((e) => e.kind === kind);
}

export const isBlinded = (c: Creature): boolean => hasEffect(c, 'blinded');
/** Aveuglé l'emporte sur ébloui. */
export const isDazzled = (c: Creature): boolean => hasEffect(c, 'dazzled') && !isBlinded(c);
export const isDeafened = (c: Creature): boolean => hasEffect(c, 'deafened');
export const isConfused = (c: Creature): boolean => hasEffect(c, 'confused');
export const isFascinated = (c: Creature): boolean => hasEffect(c, 'fascinated');
