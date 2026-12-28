/** Rogue Riders, lot D : ce que l'on voit et ce que l'on touche (28/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  FOOT_IDS,
  FOOT_MAPS,
  FOOT_PLACES,
  ahead,
  applyIntent,
  buggyOf,
  chariotsOf,
  createRoadState,
  isFound,
  kitSpec,
  loseVehicle,
  momentOf,
  noticeSpots,
  pursuitWon,
  salvoChoice,
  spotAt,
  steerChoices,
  steerProblem,
  worldFor,
} from '../src/index.ts';
import type { Ctx, FootId, GameEvent, GameState, Intent, Stop, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const ctxOf = (s: GameState, die = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die),
  events: [],
});
const fresh = (seed = 5, calm = true): GameState => {
  let s = createRoadState(world, { seed, ...(calm ? { calm: true } : {}) });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
/** L'état et ce qui s'est passé. */
const play = (s: GameState, intent: Intent): { state: GameState; events: GameEvent[] } => {
  const r = applyIntent(s, intent, worldFor(world, s));
  if (!r.ok) throw new Error(r.message);
  return { state: r.state, events: r.events };
};
const kinds = (events: readonly GameEvent[]): string[] => events.map((e) => e.type);

/** Devant cette poursuite ; tout ce qui s'est passé au dernier pas. */
function facing(pursuit: string, s: GameState): { state: GameState; events: GameEvent[] } {
  const to = ahead(road(s).trip as NonNullable<ReturnType<typeof road>['trip']>)[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit });
  delete to.foot;
  let r = play(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } });
  while (road(r.state).step === 'event') {
    const list = momentOf(r.state)?.options ?? [];
    const free = list.find((o) => !o.cost && !o.needs);
    r = play(
      r.state,
      road(r.state).event?.note || list.length === 0
        ? { type: 'roadEvent' }
        : { type: 'roadEvent', option: free?.id ?? '' },
    );
  }
  if (road(r.state).step === 'offer') r = play(r.state, { type: 'roadAnswer', answer: 'refuse' });
  return { state: structuredClone(r.state), events: r.events };
}

describe('La salve se voit', () => {
  it('le trait part avant ses dégâts, et dit ce qu’il a fait', () => {
    const { state } = facing('meute', fresh(5, false));
    const shot = salvoChoice(state);
    if (!shot) throw new Error('rien à viser');
    const { events } = play(state, { type: 'roadSalvo', shot });
    const at = kinds(events).indexOf('salvoShot');
    expect(at).toBeGreaterThanOrEqual(0);
    const hurt = events.findIndex((e) => e.type === 'damage');
    if (hurt >= 0) expect(at).toBeLessThan(hurt);
    const e = events[at];
    expect(e?.type === 'salvoShot' && e.text.length).toBeGreaterThan(5);
  });
});

describe('Une carcasse', () => {
  it('un char détruit laisse une épave à montrer', () => {
    const { state } = facing('meute', fresh());
    const v = chariotsOf(state)[0];
    if (!v) throw new Error('pas de char');
    const ctx = ctxOf(state);
    loseVehicle(ctx, v, 'se disloque');
    const e = ctx.events.find((x) => x.type === 'vehicleLost');
    expect(e?.type === 'vehicleLost' && e.wreck).toBeTruthy();
  });
});

describe('« Passés ! »', () => {
  it('dit où, qui a tenu, et change à chaque combat', () => {
    const { state } = facing('meute', fresh());
    expect(road(state).won).toBeUndefined();
    if (state.survival?.tally)
      state.survival.tally.best = { name: 'Bram', amount: 31, target: 'Le Crieur' };
    pursuitWon(ctxOf(state));
    const won = road(state).won;
    expect(won?.held.map((h) => h.name)).toContain('Bram');
    expect(won?.held).toHaveLength(3);
    expect(won?.name.length).toBeGreaterThan(3);
    expect(won?.blow?.amount).toBe(31);
    expect(won?.boss).toBeUndefined();
  });
});

describe('Un chef parle avant de se battre', () => {
  it('le premier combat contre la Douane commence par sa phrase', () => {
    const { events } = facing('douane', fresh());
    const i = kinds(events).indexOf('speech');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(i).toBeLessThan(kinds(events).indexOf('combatStarted'));
  });
  it('une poursuite ordinaire commence sans discours', () => {
    expect(kinds(facing('meute', fresh()).events)).not.toContain('speech');
  });
});

describe('La Guêpe se joue sur la route', () => {
  it('chaque endroit proposé dit la même chose que la règle', () => {
    const { state } = facing('meute', fresh());
    road(state).buggy = { hp: 40, hpMax: 40 } as never;
    const hero = state.creatures.find((c) => c.id === state.survival?.heroId);
    if (!hero || !state.combat) throw new Error();
    state.combat.activeId = hero.id;
    state.combat.actionsLeft = 3;
    expect(buggyOf(state)).toBeUndefined();
    const list = steerChoices(state, hero);
    expect(list.every((x) => x.order === 'launch')).toBe(true);
    for (const x of list) expect(x.why).toBe(steerProblem(state, hero, x.order, x.to));
  });
});

describe('À pied', () => {
  const walk = (id: FootId, places: number[], found: number[]): GameState => {
    const s = fresh();
    road(s).walk = { id, done: [], places, found } as never;
    s.mapId = id;
    for (const c of s.creatures) if (c.companion || c.id === s.survival?.heroId) c.mapId = id;
    return s;
  };
  it('chaque place a deux endroits possibles, au même point de la carte', () => {
    for (const id of FOOT_IDS) {
      const { spots } = FOOT_MAPS[id];
      expect(spots).toHaveLength(2 * FOOT_PLACES);
      for (let i = 0; i < FOOT_PLACES; i++)
        expect(spotAt({ id, places: [i + 5, i + 5, i + 5, i + 5, i + 5] }, i)).toBe(spots[i + 5]);
    }
  });
  it('tous ont un nom à eux, et de quoi choisir', () => {
    for (const id of FOOT_IDS) {
      const { spots } = FOOT_MAPS[id];
      expect(new Set(spots.map((p) => p.name)).size, id).toBe(spots.length);
      for (const p of spots) expect(p.options.length, p.name).toBeGreaterThanOrEqual(2);
      // Quelqu'un à emmener : le tirage en garantit toujours un.
      expect(
        spots.some((p) => p.options.some((o) => o.ok.passenger)),
        id,
      ).toBe(true);
    }
  });
  it('ce qui est loin reste caché, et se découvre en passant à côté', () => {
    const id = FOOT_IDS[0] as FootId;
    const s = walk(id, [0, 1, 2, 3, 4], [0]);
    const spots = worldFor(world, s) && FOOT_MAPS[id].spots;
    expect(spots.length).toBe(10);
    const w = road(s).walk;
    if (!w) throw new Error();
    expect(isFound(w, 0)).toBe(true);
    expect(isFound(w, 4)).toBe(false);
    noticeSpots(ctxOf(s), []);
    const before = road(s).walk?.found?.length ?? 0;
    const ctx = ctxOf(s);
    // Un chemin qui traverse toute la carte.
    const all = Array.from({ length: 40 }, (_, y) =>
      Array.from({ length: 40 }, (_, x) => ({ x, y, layer: 0 as const })),
    ).flat();
    noticeSpots(ctx, all);
    expect(road(s).walk?.found?.length).toBe(FOOT_PLACES);
    expect(FOOT_PLACES).toBeGreaterThan(before);
  });
});
