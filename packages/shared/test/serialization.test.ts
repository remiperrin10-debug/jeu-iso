import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index.ts';
import { applyIntent, createInitialState, planGroupMove } from '../src/index.ts';
import { P, testWorld } from './helpers/fixtures.ts';

const world = testWorld();

describe('sérialisation du GameState', () => {
  it('GameState identique après JSON.stringify puis JSON.parse', () => {
    let state: GameState = createInitialState(world, 'exterieur', 'depart');
    const roundTrip = (s: GameState): GameState => JSON.parse(JSON.stringify(s)) as GameState;
    expect(roundTrip(state)).toEqual(state);

    const plan = planGroupMove(world, state, ['kael', 'lyra', 'bram', 'sora'], P(24, 10));
    for (const intent of plan?.intents ?? []) {
      const r = applyIntent(state, intent, world);
      if (r.ok) state = r.state;
    }
    const r = applyIntent(state, { type: 'select', characterIds: ['bram', 'sora'] }, world);
    if (r.ok) state = r.state;

    const copy = roundTrip(state);
    expect(copy).toEqual(state);
    expect(JSON.stringify(copy)).toBe(JSON.stringify(state));
  });

  it('l’état ne contient que des objets simples (pas de classes, pas de Map, pas d’undefined)', () => {
    const state = createInitialState(world, 'exterieur', 'depart');
    const check = (v: unknown): void => {
      if (Array.isArray(v)) {
        v.forEach(check);
      } else if (typeof v === 'object' && v !== null) {
        expect(Object.getPrototypeOf(v)).toBe(Object.prototype);
        Object.values(v).forEach(check);
      } else if (v !== null) {
        expect(['string', 'number', 'boolean']).toContain(typeof v);
      }
    };
    check(state);
  });

  it('un état relu reste utilisable par applyIntent', () => {
    const state = JSON.parse(
      JSON.stringify(createInitialState(world, 'exterieur', 'depart')),
    ) as GameState;
    const plan = planGroupMove(world, state, ['kael'], P(14, 4));
    expect(plan).not.toBeNull();
    for (const intent of plan?.intents ?? []) {
      expect(applyIntent(state, intent, world).ok).toBe(true);
    }
  });
});
