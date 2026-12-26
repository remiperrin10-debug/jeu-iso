/** Survie, étape E : mode sans fin et défi du jour. */
import { describe, expect, it } from 'vitest';
import {
  BOSSES,
  MAX_RELICS,
  SECOND_HALF,
  SURVIVAL_MAPS,
  SURVIVAL_MAP_IDS,
  WAVE_COUNT,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  dailyChallenge,
  dailyDate,
  defaultHeroSpec,
  maxRelics,
  pressureAt,
  runWaveDef,
  survivalLost,
  threatDef,
  waveLabel,
  waveRepelled,
  worldFor,
  destinations,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { apply, ctxOf, launchWave } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const prepared = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];

function start(seed = 5, daily?: string): GameState {
  return apply(
    createSurvivalState(world, { seed, setup: true, ...(daily ? { daily } : {}) }),
    { type: 'configureHero', spec: defaultHeroSpec(), prepared },
    world,
  );
}

/** La vague en cours (ou `wave`) est repoussée. */
function repel(s: GameState, wave = s.survival!.wave, seed = 3): GameState {
  const t = structuredClone(s);
  t.combat = null;
  t.survival!.wave = wave;
  const ctx = ctxOf(worldFor(world, t), t, createRoller(seed));
  waveRepelled(ctx, `vague-${wave}`);
  return ctx.s;
}

const ready = (s: GameState): GameState => {
  let t = s;
  t = { ...t, survival: { ...t.survival!, pendingLevel: null } };
  if (t.survival!.curseOffer?.length) t = apply(t, { type: 'chooseCurse', index: 0 }, world);
  if (t.survival!.offer?.length) t = apply(t, { type: 'chooseReward', index: 0 }, world);
  return t;
};

describe('mode sans fin', () => {
  it('se propose après la victoire seulement, et la victoire reste acquise', () => {
    expect(applyIntent(start(), { type: 'continueRun' }, world).ok).toBe(false);
    const won = repel(start(), WAVE_COUNT);
    expect(won.survival!.phase).toBe('won');
    let s = apply(won, { type: 'continueRun' }, world);
    expect(s.survival).toMatchObject({ phase: 'prep', endless: true, victory: true });
    expect(destinations(s.survival!.region!).length).toBeGreaterThan(2);
    // Le bandeau s'affiche avant même que la menace soit choisie.
    expect(runWaveDef(s.survival!).name).not.toBe('');
    s = launchWave(ready(s), world);
    expect(s.survival!.wave).toBe(11);
    // 3 PV temporaires au moins à la 11e.
    for (const c of s.creatures.filter(
      (x) => x.side === 'enemy' && !world.templates[x.templateId]?.engine,
    ))
      expect(c.tempHp).toBeGreaterThanOrEqual(3);
    const next = repel(s);
    expect(next.survival!.phase).toBe('prep');
    const ctx = ctxOf(worldFor(world, next), next, createRoller(1));
    survivalLost(ctx, 'Le cœur est détruit.');
    expect(ctx.s.survival).toMatchObject({ phase: 'lost', victory: true, wave: 11 });
  });

  it(
    'vagues 11 à 30 : jouables, de plus en plus grosses, un boss toutes les cinq',
    { timeout: 60_000 },
    () => {
      let s = apply(repel(start(), WAVE_COUNT), { type: 'continueRun' }, world);
      const bosses: number[] = [];
      for (let w = 11; w <= 30; w++) {
        s = launchWave(ready(s), world);
        if (s.survival!.boss) bosses.push(w);
        expect(s.survival!.wave).toBe(w);
        expect(s.creatures.filter((c) => c.side === 'enemy').length).toBeGreaterThan(0);
        s = repel(s, w, w);
        // La vague 20 est une seconde victoire : on continue encore.
        expect(s.survival!.phase).toBe(w === SECOND_HALF ? 'won' : 'prep');
        if (w === SECOND_HALF) {
          expect(s.survival!.triumph).toBe(true);
          s = apply(s, { type: 'continueRun' }, world);
        }
      }
      // Une par vague de la 11e à la 29e ; celle de la 30e attend.
      expect(s.survival!.curses).toHaveLength(19);
      expect(bosses).toEqual([15, 20, 25, 30]);
      const t = { themeId: 'orques', danger: 2 as const, bonus: null };
      expect(threatDef(20, t).budget).toBeGreaterThan(threatDef(12, t).budget);
      expect(threatDef(20, null, BOSSES[0]!.id).budget).toBeGreaterThan(BOSSES[0]!.budget);
      expect(maxRelics(s)).toBeGreaterThan(MAX_RELICS);
      expect(waveLabel(10)).toBe('Vague 10/10');
      expect(waveLabel(12)).toBe('Vague 12/20');
      expect(waveLabel(23)).toBe('Vague 23 (sans fin)');
    },
  );
});

describe('pression des cartes', () => {
  it('nulle à la 1re vague, entière à partir de la 7e', () => {
    for (const id of SURVIVAL_MAP_IDS) {
      const s = start();
      s.survival!.mapId = id;
      const full = SURVIVAL_MAPS[id].pressure;
      expect(pressureAt(s, 1)).toBe(1);
      expect(pressureAt(s, 4)).toBeCloseTo((1 + full) / 2);
      expect(pressureAt(s, 7)).toBeCloseTo(full);
      expect(pressureAt(s, 15)).toBeCloseTo(full);
    }
  });
});

describe('défi du jour', () => {
  it('date de Paris, et même défi pour la même date', () => {
    expect(dailyDate(new Date('2026-12-22T22:59:00Z'))).toBe('2026-12-22');
    expect(dailyDate(new Date('2026-12-22T23:01:00Z'))).toBe('2026-12-23');
    expect(dailyChallenge('2026-12-22')).toEqual(dailyChallenge('2026-12-22'));
    const maps = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      const c = dailyChallenge(`2027-02-${String(d).padStart(2, '0')}`);
      maps.add(c.mapId);
      if (c.mapId === 'crypte') expect(c.settings).toMatchObject({ light: 'night', fog: false });
      if (c.pactId === 'nuit') expect(c.settings.light).toBe('night');
    }
    expect([...maps].sort()).toEqual([...SURVIVAL_MAP_IDS].sort());
  });

  it('carte, réglages et pacte imposés', () => {
    const date = '2026-12-24';
    const c = dailyChallenge(date);
    const s = apply(
      createSurvivalState(world, { seed: 9, setup: true, daily: date }),
      {
        type: 'configureHero',
        spec: defaultHeroSpec(),
        prepared,
        mapId: c.mapId === 'crypte' ? 'ponts' : 'crypte',
        settings: { light: 'night', fog: false, ruined: false },
      },
      world,
    );
    expect(s.survival!.mapId).toBe(c.mapId);
    expect(s.survival!.settings!.ruined).toBe(c.settings.ruined);
    expect(s.survival!.pacts).toEqual([c.pactId]);
  });

  it('deux joueurs, deux graines : mêmes choix, mêmes ennemis', () => {
    const date = '2026-12-25';
    const play = (seed: number) => {
      const out: unknown[] = [];
      let s = start(seed, date);
      for (let w = 1; w <= 9; w++) {
        s = launchWave(ready(s), world);
        out.push(
          s.creatures
            .filter((c) => c.side === 'enemy')
            .map((c) => `${c.templateId} ${c.pos.x},${c.pos.y}`),
        );
        s = repel(s, w, seed + w);
        const r = s.survival!;
        out.push(r.threats, r.nextBoss, r.region, r.offer);
      }
      return out;
    };
    expect(play(1)).toEqual(play(777));
  });
});
