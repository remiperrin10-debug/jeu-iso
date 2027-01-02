/**
 * Demandes du 02/01/2027, lots 3 et 4 : la fourche et ses étals, les soins en réserve, les Riders un
 * par un, le bonus de départ, et un Rider que l'on envoie promener.
 */
import { describe, expect, it } from 'vitest';
import {
  BRUSH_OFF,
  CURES,
  DRILLS,
  LEGS,
  MEND_GOLD,
  RIDERS_ABOARD,
  RIDER_STARTS,
  START_LEAD,
  STALLS,
  TRADES,
  actOf,
  ahead,
  cureHp,
  createRoadState,
  createRoller,
  drawTrip,
  drawThing,
  drillsLeft,
  fxLines,
  haltProblem,
  itemById,
  kitSpec,
  maxHpOf,
  nightWants,
  openStalls,
  poolCures,
  pursuitWon,
  riderGender,
  riderOptions,
  ridersAboard,
  stallOpen,
  stallPrice,
  startGift,
  stopAt,
  unmixed,
  wagonsOf,
  worldFor,
} from '../src/index.ts';
import type { Ctx, GameState, HaltAct, StallId, Stop, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const trip = (s: GameState) => {
  const t = road(s).trip;
  if (!t) throw new Error('pas de carte');
  return t;
};
const ctxOf = (s: GameState, die = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die),
  events: [],
});
const act = (s: GameState, a: HaltAct): GameState => apply(s, { type: 'roadHalt', act: a }, world);
const captained = (seed = 5): GameState =>
  apply(
    createRoadState(world, { seed }),
    { type: 'configureHero', spec: kitSpec('tropiqueur'), prepared: [] },
    world,
  );
/** Parti avec son premier Rider et son premier bonus. */
const off = (seed = 5): GameState => {
  let s = captained(seed);
  s = apply(s, { type: 'roadFirst', companion: road(s).hire?.[0] ?? '' }, world);
  s = apply(s, { type: 'roadStart', index: 0 }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
/** La première piste, sans rien en chemin, et son combat gagné. */
const halted = (s = off(), stalls: StallId[] = ['marchand', 'soigneur']): GameState => {
  const to = ahead(trip(s))[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit: 'meute', stalls });
  delete to.way;
  delete to.elite;
  const g = structuredClone(act(s, { do: 'travel', to: to.id }));
  pursuitWon(ctxOf(g));
  g.combat = null;
  return g;
};
/** À cet étal, avec de quoi payer. */
const at = (...stalls: StallId[]): GameState => {
  const s = halted(off(), []);
  delete road(s).hire;
  openStalls(ctxOf(s), stalls);
  s.money = 100_000;
  if (s.survival?.works) s.survival.works = { ...s.survival.works, points: 60 };
  return s;
};

describe('La fourche', () => {
  it('deux pistes, deux étals chacune, tous différents, et un soigneur presque toujours', () => {
    let gifts = 0;
    let healers = 0;
    let forks = 0;
    for (const a of [1, 2, 3] as const)
      for (let seed = 1; seed <= 40; seed++) {
        const t = drawTrip(createRoller(seed), a);
        for (let leg = 1; leg < LEGS; leg++) {
          const pair = t.stops.filter((x) => x.leg === leg);
          expect(pair).toHaveLength(2);
          const all = pair.flatMap((x) => x.stalls ?? []);
          expect(all).toHaveLength(4);
          const trades = all.filter((x) => x !== 'cadeau');
          expect(new Set(trades).size).toBe(trades.length);
          expect(all.filter((x) => x === 'cadeau').length).toBeLessThanOrEqual(1);
          // Un lieu en chemin d'un côté au moins.
          expect(pair.some((x) => x.way)).toBe(true);
          forks++;
          gifts += all.includes('cadeau') ? 1 : 0;
          healers += all.includes('soigneur') ? 1 : 0;
        }
        expect(t.stops.at(-1)?.stalls).toContain('soigneur');
      }
    expect(gifts / forks).toBeGreaterThan(0.2);
    expect(gifts / forks).toBeLessThan(0.45);
    expect(healers / forks).toBeGreaterThan(0.7);
  });

  it('un acte se boucle en crans, sans tout s’offrir', () => {
    // Quatre étapes, et un cran de plus par lieu en chemin.
    expect(START_LEAD).toBeGreaterThan(LEGS);
    expect(START_LEAD).toBeLessThan(2 * LEGS);
  });

  it('au bout : le cadeau, et les deux étals promis, rien d’autre', () => {
    const s = halted();
    expect(road(s).market?.stalls).toEqual(['cadeau', 'marchand', 'soigneur']);
    expect(stallOpen(s, 'atelier')).toBe(false);
    expect(haltProblem(s, { do: 'upgrade', wagon: 'tour', pick: 'a' })).toMatch(/atelier/);
    for (const id of TRADES) expect(STALLS[id].coin).not.toBeNull();
  });

  it('on ne part pas sans avoir choisi son Rider, puis son cadeau', () => {
    let s = halted();
    const to = ahead(trip(s))[0] as Stop;
    expect(haltProblem(s, { do: 'travel', to: to.id })).toMatch(/Rider/);
    s = act(s, { do: 'welcome', companion: road(s).hire?.[0] ?? '' });
    expect(haltProblem(s, { do: 'travel', to: to.id })).toMatch(/cadeau/);
    s = act(s, { do: 'gift', gift: 0, index: 0 });
    while (road(s).rider) s = apply(s, { type: 'roadRider', option: BRUSH_OFF.id }, world);
    expect(haltProblem(s, { do: 'travel', to: to.id })).toBeNull();
  });
});

describe('Les étals', () => {
  it('renouvellent leurs offres dans leur monnaie, de plus en plus cher, jamais en crans', () => {
    let s = at('atelier', 'entraineur');
    const lead = trip(s).lead;
    const [works, gold] = [s.survival?.works?.points ?? 0, s.money];
    expect(stallPrice(s, 'atelier')).toEqual({ gold: 0, works: 1 });
    s = act(s, { do: 'reroll', stall: 'atelier' });
    expect(s.survival?.works?.points).toBe(works - 1);
    expect(s.money).toBe(gold);
    expect(stallPrice(s, 'atelier').works).toBe(2);
    const { gold: price } = stallPrice(s, 'entraineur');
    s = act(s, { do: 'reroll', stall: 'entraineur' });
    expect(s.money).toBe(gold - 100 * price);
    expect(trip(s).lead).toBe(lead);
    expect(haltProblem(s, { do: 'reroll', stall: 'soigneur' })).toMatch(/pas ici/);
    expect(haltProblem(s, { do: 'reroll', stall: 'cadeau' })).not.toBeNull();
  });

  it('les mercenaires améliorent un Rider, une fois par leçon', () => {
    const s = at('mercenaires');
    const offers = road(s).market?.offers ?? [];
    expect(offers).toHaveLength(3);
    expect(offers.some((x) => x.kind === 'man')).toBe(true);
    expect(offers.some((x) => x.kind === 'drill')).toBe(true);
    const c = ridersAboard(s)[0];
    if (!c || !road(s).market) throw new Error();
    road(s).market!.offers = [{ kind: 'drill', rider: c.companion ?? '', drill: 'cuir' }];
    const before = maxHpOf(worldFor(world, s), c);
    const g = act(s, { do: 'hire', index: 0 });
    const after = ridersAboard(g)[0]!;
    expect(maxHpOf(worldFor(world, g), after)).toBe(before + (DRILLS.cuir.hp ?? 0));
    expect(drillsLeft({ s: g, world }, after)).not.toContain('cuir');
  });
});

describe('Les soins en bouteille', () => {
  it('rendent toujours la moyenne de leurs dés', () => {
    for (const x of CURES) {
      if (x.id === 'decoction') continue;
      const d = itemById(x.id).heal;
      if (!d) throw new Error(x.id);
      expect(x.hp).toBe(Math.round((d.dice * (d.die + 1)) / 2 + d.bonus));
    }
  });

  it('vont dans la réserve commune, et se boivent un clic à la fois, à la halte', () => {
    let s = at('soigneur');
    const c = ridersAboard(s)[0]!;
    c.inventory.push({ itemId: 'potion-soins-inferieure', qty: 2 });
    const had = road(s).cures?.['potion-soins-inferieure'] ?? 0;
    poolCures(ctxOf(s));
    expect(c.inventory.some((x) => x.itemId === 'potion-soins-inferieure')).toBe(false);
    expect(road(s).cures?.['potion-soins-inferieure']).toBe(had + 2);
    c.hp = 5;
    s = act(s, { do: 'cure', cure: 'potion-soins-inferieure', id: c.id });
    expect(ridersAboard(s)[0]?.hp).toBe(5 + 14);
    expect(road(s).cures?.['potion-soins-inferieure']).toBe(had + 1);
    // L'Infirmerie les rend plus forts.
    const bed = { ...wagonsOf(s)[0]!, id: 'dortoir', kind: 'dortoir' as const, up: 'b' as const };
    road(s).vehicles = [...road(s).vehicles.filter((v) => v.kind !== 'dortoir'), bed];
    expect(cureHp(s, 'potion-soins-inferieure')).toBe(19);
    expect(haltProblem(s, { do: 'cure', cure: 'potion-soins-superieure', id: c.id })).toMatch(
      /reste plus/,
    );
  });

  it('une chute ne s’efface que chez un soigneur, et se paie', () => {
    const s = at('soigneur');
    const c = ridersAboard(s)[0]!;
    Object.assign(c, { worn: 2, falls: 2 });
    const cash = s.money;
    const g = act(s, { do: 'mend', id: c.id });
    expect(ridersAboard(g)[0]).toMatchObject({ worn: 1, falls: 1 });
    expect(g.money).toBe(cash - 100 * MEND_GOLD);
    const far = at('atelier');
    Object.assign(ridersAboard(far)[0]!, { worn: 1, falls: 1 });
    expect(haltProblem(far, { do: 'mend', id: ridersAboard(far)[0]!.id })).toMatch(/soigneur/);
  });

  it('un cadeau de potions va aussi dans la réserve', () => {
    const s = at('soigneur');
    for (let k = 1; k < 6; k++) drawThing(ctxOf(s, k));
    poolCures(ctxOf(s));
    for (const c of ridersAboard(s))
      expect(c.inventory.some((x) => /^potion-soins/.test(x.itemId))).toBe(false);
  });
});

describe('Les Riders, un par un', () => {
  it('trois au départ, des deux genres, puis trois à chacune des deux haltes suivantes', () => {
    for (let seed = 1; seed < 20; seed++) {
      const first = road(captained(seed)).hire ?? [];
      expect(new Set(first).size).toBe(3);
      expect(new Set(first.map(riderGender)).size).toBe(2);
    }
    let s = halted();
    for (const n of [2, 3]) {
      const list = road(s).hire ?? [];
      expect(list.length).toBeGreaterThan(0);
      for (const id of list)
        expect(unmixed('tropiqueur', [...ridersAboard(s).map((c) => c.companion ?? ''), id])).toBe(
          false,
        );
      s = structuredClone(act(s, { do: 'welcome', companion: list[0]! }));
      expect(ridersAboard(s)).toHaveLength(n);
      expect(road(s).hire).toBeUndefined();
      delete road(s).market?.gifts;
      delete road(s).rider;
      road(s).flags = [...(road(s).flags ?? []), 'bouler-1'];
      if (s.survival) s.survival.pendingLevel = null;
      s = halted(s);
    }
    expect(ridersAboard(s)).toHaveLength(RIDERS_ABOARD);
    expect(road(s).hire).toBeUndefined();
  });

  it('chaque Rider a trois bons bonus, tous décrits ; on en garde un', () => {
    for (const [id, x] of Object.entries(RIDER_STARTS)) {
      expect(x.gifts, id).toHaveLength(3);
      for (const g of x.gifts) {
        expect(fxLines(g.fx).length, `${id} ${g.name}`).toBeGreaterThan(0);
        expect(fxLines(g.fx).every(([, good]) => good)).toBe(true);
      }
    }
    let s = captained();
    const id = road(s).hire?.[1] ?? '';
    s = apply(s, { type: 'roadFirst', companion: id }, world);
    expect(startGift(s)?.id).toBe(id);
    expect(() => apply(s, { type: 'roadDepart' }, world)).toThrow();
    s = apply(s, { type: 'roadStart', index: 2 }, world);
    expect(startGift(s)).toBeNull();
    expect(road(s).gains?.length).toBeGreaterThan(0);
    expect(road(apply(s, { type: 'roadDepart' }, world)).step).toBe('halt');
  });

  it('en une réplique, on l’envoie promener jusqu’à l’acte suivant', () => {
    const s = halted();
    delete road(s).hire;
    delete road(s).market?.gifts;
    road(s).rider = { id: 'valere', scene: 'rideau', node: 'debut' };
    expect(riderOptions(s).at(-1)).toEqual(BRUSH_OFF);
    const g = apply(s, { type: 'roadRider', option: BRUSH_OFF.id }, world);
    expect(road(g).rider).toBeUndefined();
    expect(road(g).flags).toContain(`valere-tard-${actOf(trip(g))}`);
  });
});

describe('La nuit', () => {
  it('réclame le wagon le plus solide, pas le dernier attelé', () => {
    const s = off();
    const list = wagonsOf(s);
    list.forEach((w, i) => (w.hp = i === 0 ? w.hpMax : 5));
    expect(nightWants(s)?.id).toBe(list[0]?.id);
    trip(s).lead = 1;
    const to = ahead(trip(s))[0] as Stop;
    delete to.way;
    let g = act(s, { do: 'travel', to: to.id });
    expect(road(g).step).toBe('night');
    g = apply(g, { type: 'roadNight', answer: 'drop' }, world);
    expect(wagonsOf(g).some((w) => w.id === list[0]?.id)).toBe(false);
    expect(stopAt(trip(g), trip(g).at)?.id).toBe(to.id);
  });
});
