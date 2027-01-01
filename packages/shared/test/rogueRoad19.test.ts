/** Demandes du 01/01/2027, lot 2 : l'expérience, commune et à 1000 par niveau. */
import { describe, expect, it } from 'vitest';
import {
  MAX_ROAD_LEVEL,
  PURSUITS,
  XP_PER_LEVEL,
  ahead,
  createRoadState,
  createRoller,
  gainXp,
  kitSpec,
  tryXp,
  winXp,
} from '../src/index.ts';
import type { GameEvent, GameState } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';

const world = arenaWorld(5, 5);
const started = (): GameState => {
  let s = createRoadState(world, { seed: 7 });
  s = apply(s, { type: 'configureHero', spec: kitSpec('garance'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['lucien', 'zelie'] }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};

describe('expérience', () => {
  it('mille points font un niveau, le reste se garde, et rien au-delà du niveau 6', () => {
    const s = started();
    const events: GameEvent[] = [];
    const ctx = { s, world, events, dice: createRoller(1) } as never;
    expect(gainXp(ctx, 400, 'essai')).toEqual(['+400 XP', true]);
    expect(s.survival?.pendingLevel).toBeFalsy();
    gainXp(ctx, 700, 'essai');
    expect(s.survival?.pendingLevel).toBe(4);
    expect(s.road?.xp).toBe(1100 - XP_PER_LEVEL);
    expect(events.filter((e) => e.type === 'xp')).toHaveLength(2);
    delete s.survival?.pendingLevel;
    if (s.survival) s.survival.level = MAX_ROAD_LEVEL;
    expect(gainXp(ctx, 400, 'essai')).toBeNull();
  });
  it('un combat rapporte bien plus qu’une aventure, un danger plus qu’un autre', () => {
    for (const p of Object.values(PURSUITS))
      expect(winXp(p.danger, false, false)).toBeGreaterThan(150);
    expect(winXp(3, false, false)).toBeGreaterThan(winXp(1, false, false));
    expect(winXp(2, false, true)).toBeGreaterThan(winXp(2, false, false));
    expect(tryXp(undefined, false)).toBe(0);
    expect(tryXp(undefined, true)).toBeGreaterThan(0);
  });
  it('la carte dit vrai : chaque lieu devant le convoi montre des signes sûrs', () => {
    const s = started();
    const trip = s.road?.trip;
    expect(trip).toBeTruthy();
    for (const x of trip ? ahead(trip) : []) {
      expect(x.signs?.length).toBeGreaterThan(0);
      if (x.pursuit) expect(x.signs?.map((n) => n.id)).toContain('combat');
    }
  });
});
