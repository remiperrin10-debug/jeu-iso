/** Rogue Riders, demandes du 28/12/2026 (10 h 55), étape 3 : cavaliers, sidecars, championne montée. */
import { describe, expect, it } from 'vitest';
import {
  PURSUITS,
  STEED,
  ahead,
  bringIn,
  carryCharge,
  chariotsOf,
  createRoadState,
  evaluateStrike,
  foesOnRoad,
  horseOf,
  hurtVehicle,
  isRidden,
  kitSpec,
  offered,
  onConvoy,
  planChariot,
  planNextAction,
  railRows,
  roadRecruits,
  roadWatch,
  steedOf,
  steerProblem,
  vehicleAt,
  worldFor,
} from '../src/index.ts';
import type {
  Creature,
  Ctx,
  GameState,
  KitId,
  Pos,
  RoadVehicle,
  Stop,
  World,
} from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const at = (x: number, y: number): Pos => ({ x, y, layer: 0 });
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
const depart = (companions = ['bram', 'aldis'], kit: KitId = 'ost'): GameState => {
  let s = createRoadState(world, { seed: 5, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec(kit), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
const chase = (pursuit: string, s = depart()): GameState => {
  const trip = road(s).trip;
  if (!trip) throw new Error();
  const to = ahead(trip)[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit });
  delete to.foot;
  delete to.way;
  delete to.event;
  let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  if (road(g).step === 'offer') g = apply(g, { type: 'roadAnswer', answer: 'refuse' }, world);
  if (road(g).step === 'salvo') g = apply(g, { type: 'roadSalvo' }, world);
  expect(road(g).step).toBe('chase');
  return structuredClone(g);
};
const one = (s: GameState, id: string | undefined): Creature => {
  const c = s.creatures.find((x) => x.id === id);
  if (!c) throw new Error(`introuvable : ${id ?? '?'}`);
  return c;
};
const ride = (s: GameState, id = 'monte-1'): RoadVehicle => {
  const v = road(s).vehicles.find((x) => x.id === id);
  if (!v) throw new Error('pas de cavalier');
  return v;
};

describe('Garance et Tocsin', () => {
  const HERO = depart().survival?.heroId ?? '';
  const mounted = (): GameState => {
    const s = chase('meute', depart(['bram', 'aldis'], 'garance'));
    if (!s.combat) throw new Error();
    const g = one(s, HERO);
    g.pos = at(9, 11);
    s.combat.activeId = g.id;
    s.combat.actionsLeft = 3;
    return structuredClone(
      apply(s, { type: 'steer', creatureId: g.id, order: 'launch', side: 'south' }, world),
    );
  };

  it('Capitaine, et plus jamais recrue', () => {
    expect(roadRecruits(depart())).not.toContain('garance');
    const castle = depart();
    delete castle.road;
    expect(offered(castle, 'renfort-garance')).toBe(false);
    expect(offered(castle, 'renfort-aldis')).toBe(true);
  });

  it('en selle pour une action ; Tocsin n’a pas de tour et compte comme cible', () => {
    const s = mounted();
    const v = steedOf(s);
    if (!v) throw new Error('pas de cheval');
    const horse = one(s, STEED.id);
    expect(s.combat?.actionsLeft).toBe(2);
    expect(horse).toMatchObject({ side: 'party', mount: true });
    expect(s.combat?.order).not.toContain(horse.id);
    expect(vehicleAt(s, one(s, HERO).pos)).toBe(v);
    expect(chariotsOf(s)).not.toContain(v);
    expect(steerProblem(s, one(s, 'aldis'), 'slide', { slot: 2 })).not.toBeNull();
  });

  it('au galop, le prochain coup de lance du tour a +1 et un dé de plus, une fois', () => {
    let s = mounted();
    const foe = one(s, foesOnRoad(s)[0]?.id);
    s = structuredClone(
      apply(s, { type: 'steer', creatureId: HERO, order: 'slide', slot: 2 }, world),
    );
    const near = one(s, foe.id);
    near.pos = at((steedOf(s)?.x ?? 0) + 1, 11);
    near.hp = 200;
    const look = (g: GameState) =>
      evaluateStrike(g, worldFor(world, g), one(g, HERO), one(g, foe.id), 'lance');
    expect(look(s).modifierParts).toContainEqual({ label: 'au galop', value: 1 });
    const strong = look(s).expectedDamage;
    s = structuredClone(
      apply(s, { type: 'strike', creatureId: HERO, targetId: foe.id, weaponId: 'lance' }, world),
    );
    if (s.combat) s.combat.attacksThisTurn = 0;
    expect(look(s).modifierParts.some((p) => p.label === 'au galop')).toBe(false);
    expect(look(s).expectedDamage).toBeLessThan(strong);
  });

  it('elle remonte à bord ; évanouie, Tocsin la ramène ; abattu, il manque le combat', () => {
    const back = apply(mounted(), { type: 'steer', creatureId: HERO, order: 'dock' }, world);
    expect(steedOf(back)).toBeUndefined();
    expect(back.creatures.some((c) => c.id === STEED.id)).toBe(false);
    expect(onConvoy(one(back, HERO).pos)).toBe(true);

    const faint = mounted();
    Object.assign(one(faint, HERO), { hp: 0, unconscious: true });
    roadWatch(ctxOf(faint));
    expect(steedOf(faint)).toBeUndefined();
    expect(onConvoy(one(faint, HERO).pos)).toBe(true);

    const down = mounted();
    Object.assign(one(down, STEED.id), { hp: 0, dead: true });
    roadWatch(ctxOf(down, 19));
    expect(road(down).steedDown).toBe(true);
    expect(onConvoy(one(down, HERO).pos)).toBe(true);
    expect(steerProblem(down, one(down, HERO), 'launch', { side: 'south' })).toMatch(/halte/);
  });
});

describe('Cavaliers du Zénith', () => {
  it('le cheval est une cible, sans tour à lui, et ne retient pas le combat', () => {
    const s = chase('faucheurs');
    const v = ride(s);
    const horse = horseOf(s, v);
    expect(horse?.mount).toBe(true);
    expect(v.hp).toBe(horse?.hp);
    expect(s.combat?.order).toContain(v.driverId);
    expect(s.combat?.order).not.toContain(horse?.id);
    expect(foesOnRoad(s).some((c) => c.mount)).toBe(false);
    expect(chariotsOf(s).filter(isRidden)).toHaveLength(2);
  });

  it('la charge annoncée longe le convoi, et frappe au bord en passant', () => {
    const s = chase('faucheurs');
    const v = ride(s);
    expect(v.lane).toBe('near');
    const start = v.x;
    const hero = one(s, s.survival?.heroId);
    hero.pos = at(v.x - 5, railRows(v.side)[1]);
    for (const c of s.creatures)
      if (c.side === 'party' && c !== hero && !c.structure && onConvoy(c.pos)) c.pos = at(8, 9);
    const plan = planChariot(s, v);
    expect(plan?.kind).toBe('charge');
    if (plan?.kind !== 'charge') return;
    const hp = hero.hp + hero.tempHp;
    carryCharge(ctxOf(s, 19), v, plan.slot);
    expect(v.x).not.toBe(start);
    expect(v.passes).toBe(1);
    expect(hero.hp + hero.tempHp).toBeLessThan(hp);
    expect(vehicleAt(s, one(s, v.driverId).pos)).toBe(v);
  });

  it('le cheval abattu, son cavalier saute à bord, ou la route le prend', () => {
    for (const [die, saved] of [
      [19, true],
      [2, false],
    ] as const) {
      const s = chase('faucheurs');
      const v = ride(s);
      const rider = one(s, v.driverId);
      hurtVehicle(ctxOf(s, die), v, 99, 'Le choc');
      expect(horseOf(s, v)?.dead).toBe(true);
      roadWatch(ctxOf(s, die));
      expect(road(s).vehicles).not.toContain(v);
      expect(rider.dead).toBe(!saved);
      if (saved) expect(onConvoy(rider.pos)).toBe(true);
    }
  });

  it('après sa charge, il saute à l’abordage, et le cheval s’en va', () => {
    const s = chase('faucheurs');
    const v = ride(s);
    v.passes = 1;
    const rider = one(s, v.driverId);
    if (!s.combat) throw new Error();
    s.combat.activeId = rider.id;
    s.combat.actionsLeft = 3;
    const plan = planNextAction(s, worldFor(world, s));
    expect(['leap', 'stride']).toContain(plan.type);
    let g: GameState = s;
    for (let i = 0; i < 4 && g.combat?.activeId === rider.id; i++) {
      g = structuredClone(apply(g, planNextAction(g, worldFor(world, g)), world));
      if (onConvoy(one(g, rider.id).pos)) break;
    }
    expect(onConvoy(one(g, rider.id).pos)).toBe(true);
    expect(ride(g).leaving).toBeDefined();
  });

  it('le passager du sidecar tire à l’arc, et reprend le guidon', () => {
    const s = chase('salines');
    road(s).arrived = road(s).arrived.filter((id) => id !== 'moto-1');
    if (!s.combat) throw new Error();
    s.combat.round = 6;
    const arrival = PURSUITS.find((p) => p.id === 'salines')?.arrivals.find(
      (a) => a.id === 'moto-1',
    );
    if (!arrival) throw new Error('pas de moto');
    bringIn(ctxOf(s), arrival);
    const v = ride(s, 'moto-1');
    const archer = one(s, 'moto-1-2');
    expect(archer.templateId).toBe('zenith-archer');
    s.combat.activeId = archer.id;
    s.combat.actionsLeft = 3;
    expect(planNextAction(s, worldFor(world, s))).toMatchObject({
      type: 'strike',
      weaponId: 'shortbow',
    });
    Object.assign(one(s, v.driverId), { dead: true, hp: 0 });
    roadWatch(ctxOf(s));
    expect(v.driverId).toBe(archer.id);
    expect(v.leaving).toBeUndefined();
  });
});
