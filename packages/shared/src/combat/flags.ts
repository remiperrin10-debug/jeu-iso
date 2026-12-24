/**
 * Lot 9, étape 4 : tests d'états sans dépendance (utilisés aussi par la vision).
 */
import type { Creature, GameState, TimedEffect, Zone } from '../state/types.ts';

export function hasEffect(c: Creature, kind: TimedEffect['kind']): boolean {
  return (c.effects ?? []).some((e) => e.kind === kind);
}

export const isBlinded = (c: Creature): boolean => hasEffect(c, 'blinded');
/** Aveuglé l'emporte sur ébloui. */
export const isDazzled = (c: Creature): boolean => hasEffect(c, 'dazzled') && !isBlinded(c);
export const isDeafened = (c: Creature): boolean => hasEffect(c, 'deafened');
export const isConfused = (c: Creature): boolean => hasEffect(c, 'confused');
export const isFascinated = (c: Creature): boolean => hasEffect(c, 'fascinated');

/** Première zone de sort de ce genre sur la case. */
export function zoneAt(
  s: GameState,
  mapId: string,
  p: { x: number; y: number },
  kinds: readonly Zone['kind'][],
): Zone | undefined {
  return s.zones.find(
    (z) =>
      kinds.includes(z.kind) &&
      z.mapId === mapId &&
      z.cells.some((c) => c.x === p.x && c.y === p.y),
  );
}

/** Dans la brume (ou le nuage toxique) : tout y est masqué, dans les deux sens. */
export function inMist(s: GameState, c: Creature): boolean {
  return (s.zones?.length ?? 0) > 0 && !!zoneAt(s, c.mapId, c.pos, ['mist', 'cloud']);
}
