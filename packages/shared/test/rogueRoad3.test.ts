/** Rogue Riders, lot 3 : la carte de la Route, et la nuit (27/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  DAWN_LEAD,
  DROP_LEAD,
  LEGS,
  MAX_DIGS,
  PURSUITS,
  START_LEAD,
  ahead,
  applyIntent,
  climbers,
  convoyEnd,
  createRoadState,
  haltProblem,
  inNight,
  isNight,
  kitSpec,
  knownOf,
  legOf,
  maxHpOf,
  nightRound,
  planNextAction,
  pursuitOf,
  pursuitWon,
  stageOf,
  stopAt,
  travelCost,
  travelProblem,
  wagonsOf,
  worldFor,
} from '../src/index.ts';
import type { Ctx, GameState, HaltAct, Stop, StopKind, Trip, World } from '../src/index.ts';
import { apply, arenaWorld, takePrize } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const trip = (s: GameState): Trip => {
  const t = road(s).trip;
  if (!t) throw new Error('pas de carte');
  return t;
};
const fresh = (seed = 5): GameState => {
  let s = createRoadState(world, { seed, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram'] }, world);
  return apply(s, { type: 'roadDepart' }, world);
};
const act = (s: GameState, a: HaltAct): GameState => apply(s, { type: 'roadHalt', act: a }, world);
/** Fait du prochain lieu ce que l'on veut, et y va. */
function goTo(s: GameState, kind: StopKind, pursuit?: string): GameState {
  const t = trip(s);
  const to = ahead(t)[0];
  if (!to) throw new Error('au bout');
  to.kind = kind;
  if (pursuit) to.pursuit = pursuit;
  else delete to.pursuit;
  delete to.way;
  const here = stopAt(t, t.at);
  if (here) to.lane = here.lane;
  return act(s, { do: 'travel', to: to.id });
}
/** La poursuite est gagnée d'un coup. */
function won(s: GameState): GameState {
  const next = structuredClone(s);
  const ctx: Ctx = { s: next, world: worldFor(world, next), dice: constantRoller(10), events: [] };
  for (const c of next.creatures) if (c.side === 'enemy') c.dead = true;
  pursuitWon(ctx);
  next.combat = null;
  return takePrize(next, world);
}

describe('La carte', () => {
  it('trois fourches de deux pistes, puis le boss, sans cul-de-sac', () => {
    for (let seed = 1; seed <= 80; seed++) {
      const t = trip(createRoadState(world, { seed }));
      const col = t.stops.filter((x) => x.kind === 'col');
      expect(col).toHaveLength(1);
      for (let leg = 1; leg < LEGS; leg++) {
        const here = t.stops.filter((x) => x.leg === leg);
        expect(here).toHaveLength(2);
        expect(new Set(here.map((x) => x.lane)).size).toBe(here.length);
        for (const x of here) {
          expect(x.next.length).toBeGreaterThan(0);
          for (const id of x.next) expect(stopAt(t, id)?.leg).toBe(leg + 1);
          // On peut arriver partout depuis quelque part.
          if (leg > 1) expect(t.stops.some((y) => y.next.includes(x.id))).toBe(true);
          if (x.kind === 'chasse') expect(stageOf(x.pursuit ?? '')).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('montre des indices sur la prochaine étape, et seulement un paysage au-delà', () => {
    const t = trip(fresh());
    const far = t.stops.filter((x) => x.leg === 2);
    expect(ahead(t).every((x) => x.leg === 1 && knownOf(t, x) === 'known')).toBe(true);
    for (const x of far) {
      expect(knownOf(t, x)).toBe('rumor');
      expect(x.land).toBeTruthy();
      expect(x.signs).toBeUndefined();
    }
  });

  it('fait payer la piste, et le lieu en chemin, en crans seulement', () => {
    const s = fresh();
    const t = trip(s);
    const first = ahead(t)[0] as Stop;
    const short = { ...first };
    delete short.way;
    const long: Stop = { ...first, way: { kind: 'lieu', land: 'piste' } };
    expect(travelCost(s, short)).toEqual({ way: false, lead: 1 });
    expect(travelCost(s, long)).toEqual({ way: true, lead: 2 });
    // Un grand convoi ne coûte plus rien de plus.
    const extra = wagonsOf(s)[0];
    if (!extra) throw new Error();
    road(s).vehicles.push({ ...extra, id: 'w4' }, { ...extra, id: 'w5' });
    expect(travelCost(s, short)).toEqual({ way: false, lead: 1 });
  });

  it('refuse un lieu sans piste, et de partir avant la montée de niveau', () => {
    const s = fresh();
    const far = trip(s).stops.find((x) => x.leg === 3) as Stop;
    expect(travelProblem(s, far.id)).toMatch(/piste/);
    const near = ahead(trip(s))[0] as Stop;
    expect(travelProblem(s, near.id)).toBeNull();
    if (s.survival) s.survival.pendingLevel = 4;
    expect(travelProblem(s, near.id)).toMatch(/niveau 4/);
  });
});

describe('Les lieux', () => {
  it('ne vend rien loin de ses étals', () => {
    const s = goTo(fresh(), 'abri');
    expect(road(s).step).toBe('halt');
    expect(road(s).market).toBeUndefined();
    for (const [a, where] of [
      [{ do: 'train' }, /mercenaires/],
      [{ do: 'swap', give: 'scrap' }, /marchand/],
      [{ do: 'upgrade', wagon: 'w1', pick: 'a' }, /atelier/],
      [{ do: 'heal', id: 'bram' }, /soigneur/],
    ] as [HaltAct, RegExp][])
      expect(haltProblem(s, a)).toMatch(where);
    const shop = goTo(fresh(), 'marchand');
    expect(road(shop).market?.wagons).toHaveLength(3);
    expect(haltProblem(shop, { do: 'swap', give: 'scrap' })).toBeNull();
  });

  it('l’os du dieu rend le cran de l’étape ; l’épave se fouille deux fois, un cran chacune', () => {
    const bone = goTo(fresh(), 'gisement');
    expect(trip(bone).lead).toBe(START_LEAD);
    expect(haltProblem(bone, { do: 'linger', what: 'dig' })).toMatch(/Rien à fouiller/);
    let s = goTo(fresh(), 'epave');
    const lead = trip(s).lead;
    expect(lead).toBe(START_LEAD - 1);
    const had = s.survival?.works?.points ?? 0;
    for (let i = 0; i < MAX_DIGS; i++) s = act(s, { do: 'linger', what: 'dig' });
    expect(s.survival?.works?.points).toBe(had + 3 * MAX_DIGS);
    expect(trip(s).lead).toBe(lead - MAX_DIGS);
    expect(haltProblem(s, { do: 'linger', what: 'dig' })).toMatch(/reste rien/);
  });

  it('un abri rend deux fois plus en se reposant ; plus de repos quand la nuit est trop proche', () => {
    const rested = (kind: StopKind): number => {
      const s = goTo(fresh(), kind);
      const c = s.creatures.find((x) => x.companion === 'bram');
      if (!c) throw new Error();
      c.hp = 5;
      return (
        (act(s, { do: 'linger', what: 'rest' }).creatures.find((x) => x.id === c.id)?.hp ?? 0) - 5
      );
    };
    expect(rested('abri')).toBe(20);
    expect(rested('epave')).toBe(10);
    const s = goTo(fresh(), 'abri');
    trip(s).lead = 1;
    expect(haltProblem(s, { do: 'linger', what: 'rest' })).toMatch(/trop proche/);
  });

  it('un autel laisse prononcer un vœu, un seul, sans Chapelle', () => {
    let s = goTo(fresh(), 'autel');
    s = act(s, { do: 'vow', vow: 'chair' });
    expect(road(s).vows).toEqual(['chair']);
    expect(haltProblem(s, { do: 'vow', vow: 'braise' })).not.toBeNull();
  });
});

describe('Les combats et les niveaux', () => {
  it('un lieu de poursuite lance la sienne, puis ses deux étals ouvrent', () => {
    let s = goTo(fresh(), 'chasse', 'meute');
    expect(road(s).step).toBe('chase');
    expect(pursuitOf(s).id).toBe('meute');
    s = won(s);
    expect(road(s).step).toBe('halt');
    expect(road(s).site?.kind).toBe('victoire');
    const stalls = stopAt(trip(s), trip(s).at)?.stalls ?? [];
    expect(stalls).toHaveLength(2);
    for (const id of stalls) expect(road(s).market?.stalls).toContain(id);
    expect(trip(s).wins).toBe(1);
    expect(road(s).gains?.join()).toMatch(/ferraille/);
  });

  it('1000 XP par niveau, environ trois combats : le héros et ses recrues', () => {
    let s = won(goTo(fresh(), 'chasse', 'meute'));
    expect(s.survival?.pendingLevel ?? null).toBeNull();
    s = won(goTo(s, 'chasse', 'ornieres'));
    expect(s.survival?.pendingLevel ?? null).toBeNull();
    expect(road(s).xp).toBeGreaterThan(400);
    // Ce que trois combats et deux aventures rapportent, à peu près.
    s = structuredClone(s);
    road(s).xp = (road(s).xp ?? 0) + 200;
    s = won(goTo(s, 'chasse', 'salines'));
    expect(s.survival?.pendingLevel).toBe(4);
    expect(road(s).xp).toBeLessThan(400);
    const traits = s.survival?.levelTraits ?? [];
    expect(traits).toHaveLength(3);
    s = apply(
      s,
      { type: 'levelUp', choices: { prepared: [], ...(traits[0] ? { trait: traits[0] } : {}) } },
      world,
    );
    expect(s.survival?.level).toBe(4);
    expect(s.creatures.find((c) => c.companion === 'bram')?.templateId).toBe('renfort-bram-4');
  });

  it('le boss finit l’acte ; seulement passé, pas de trophée', () => {
    const s = fresh();
    const t = trip(s);
    t.at = t.stops.find((x) => x.leg === LEGS - 1)?.id ?? null;
    expect(ahead(t).map((x) => x.kind)).toEqual(['col']);
    const col = ahead(t)[0] as Stop;
    let g = act(s, { do: 'travel', to: col.id });
    expect(pursuitOf(g).id).toBe('douane');
    g = won(g);
    expect(road(g).step).toBe('halt');
    expect(road(g).site?.kind).toBe('entracte');
    expect(trip(g).act).toBe(2);
  });
});

describe('La nuit', () => {
  const caught = (): GameState => {
    const s = fresh();
    trip(s).lead = 1;
    return goTo(s, 'marchand');
  };

  it('rattrape le convoi à zéro cran ; un wagon l’arrête, et l’on arrive', () => {
    const s = caught();
    expect(road(s).step).toBe('night');
    const before = wagonsOf(s).length;
    const g = apply(s, { type: 'roadNight', answer: 'drop' }, world);
    expect(wagonsOf(g)).toHaveLength(before - 1);
    expect(trip(g).lead).toBe(DROP_LEAD);
    expect(road(g).step).toBe('halt');
    expect(road(g).market).toBeDefined();
    expect(g.creatures.filter((c) => c.side === 'party' && c.dead)).toHaveLength(0);
  });

  it('ne se donne pas le dernier wagon', () => {
    const s = caught();
    road(s).vehicles = road(s).vehicles.slice(0, 1);
    const r = applyIntent(s, { type: 'roadNight', answer: 'drop' }, world);
    expect(r.ok).toBe(false);
  });

  it('on l’affronte, puis on reprend la route où l’on allait', () => {
    let s = apply(caught(), { type: 'roadNight', answer: 'face' }, world);
    expect(isNight(s)).toBe(true);
    expect(s.creatures.some((c) => c.side === 'enemy' && c.templateId.startsWith('eteint'))).toBe(
      true,
    );
    expect(road(s).vehicles.every((v) => v.side === undefined)).toBe(true);
    s = won(s);
    expect(road(s).site?.kind).toBe('aube');
    expect(trip(s).lead).toBe(DAWN_LEAD);
    expect(s.zones.some((z) => z.kind === 'darkness')).toBe(false);
    s = act(s, { do: 'leave' });
    expect(road(s).market).toBeDefined();
    expect(legOf(trip(s))).toBe(1);
  });

  it('gagne du terrain à chaque round, et mord ceux qu’elle couvre', () => {
    const s = apply(caught(), { type: 'roadNight', answer: 'face' }, world);
    const from = road(s).dark ?? 0;
    const c = s.creatures.find((x) => x.companion === 'bram');
    if (!c || !s.combat) throw new Error();
    c.pos = { ...c.pos, x: convoyEnd(s) - 1 };
    c.hp = maxHpOf(worldFor(world, s), c);
    c.tempHp = 0;
    const hp = c.hp;
    s.creatures = s.creatures.filter((x) => x.side !== 'enemy');
    nightRound({ s, world: worldFor(world, s), dice: constantRoller(4), events: [] }, 2);
    expect(road(s).dark).toBeLessThan(from);
    expect(inNight(s, c.pos)).toBe(true);
    expect(c.hp).toBeLessThan(hp);
  });

  it('louvoyer en décroche deux', () => {
    const s = apply(caught(), { type: 'roadNight', answer: 'face' }, world);
    s.creatures = s.creatures.filter((x) => x.side !== 'enemy');
    const n = climbers(s, 5).length;
    road(s).weaving = 4;
    expect(climbers(s, 5)).toHaveLength(n - 2);
  });

  it('l’ordinateur la joue jusqu’au bout sans se bloquer', () => {
    let s = apply(caught(), { type: 'roadNight', answer: 'face' }, world);
    let n = 0;
    while (road(s).step === 'chase' && n++ < 4000) {
      const r = applyIntent(s, planNextAction(s, worldFor(world, s)), world);
      if (!r.ok) throw new Error(r.message);
      s = r.state;
    }
    expect(['halt', 'over']).toContain(road(s).step);
  });
});

it('chaque poursuite a son nom, son danger et son résumé', () => {
  expect(new Set(PURSUITS.map((p) => p.id)).size).toBe(PURSUITS.length);
  for (const p of PURSUITS) expect(p.summary.length).toBeGreaterThan(20);
});
