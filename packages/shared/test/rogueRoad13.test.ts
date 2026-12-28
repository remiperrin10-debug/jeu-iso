/** Rogue Riders, retours du 28/12/2026 : engins, bonds, armes de base, pilote sur Grand-Mère. */
import { describe, expect, it } from 'vitest';
import {
  BASIC_ARMS,
  FLAMER_FEET,
  ahead,
  applyIntent,
  armUsers,
  awaitsOrder,
  createRoadState,
  evaluateFlamer,
  haltProblem,
  isRiding,
  kitSpec,
  leapTargets,
  maxHpOf,
  mountFlamer,
  pilotOf,
  reloadLeft,
  seatPilot,
  signsShown,
  wagonsOf,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, Pos, Stop, World } from '../src/index.ts';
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
const chase = (s = fresh()): GameState => {
  const trip = road(s).trip;
  if (!trip) throw new Error();
  const to = ahead(trip)[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit: 'meute' });
  delete to.foot;
  delete to.event;
  const g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  expect(road(g).step).toBe('chase');
  return structuredClone(g);
};
const one = (s: GameState, keep: (c: Creature) => boolean): Creature => {
  const c = s.creatures.find(keep);
  if (!c) throw new Error('introuvable');
  return c;
};
const beast = (s: GameState): Creature => one(s, (c) => c.id === s.survival?.heartId);
const at = (x: number, y: number): Pos => ({ x, y, layer: 0 });
/** À lui de jouer, là. */
const turn = (s: GameState, id: string, pos: Pos, left = 3): void => {
  if (!s.combat) throw new Error('pas de combat');
  const c = one(s, (x) => x.id === id);
  for (const o of s.creatures)
    if (o.id !== id && o.pos.x === pos.x && o.pos.y === pos.y && !o.structure) o.pos = at(8, 11);
  c.pos = pos;
  s.combat.activeId = id;
  s.combat.actionsLeft = left;
};

describe('Un tir par baliste et par round', () => {
  it('rechargée par un autre, elle attend le round suivant', () => {
    const s = chase();
    const gun = one(s, (c) => c.structure === 'ballista');
    const foe = one(s, (c) => c.side === 'enemy');
    turn(s, 'bram', at(gun.pos.x - 1, gun.pos.y));
    const shot = { type: 'fireBallista', ballistaId: gun.id, targetId: foe.id } as const;
    let g = structuredClone(apply(s, { ...shot, creatureId: 'bram' }, world));
    // Une action pour tirer ; trois pour recharger, à plusieurs.
    const reload = { type: 'reloadBallista', ballistaId: gun.id } as const;
    expect(g.combat?.actionsLeft).toBe(2);
    for (let i = 0; i < 2; i++)
      g = structuredClone(apply(g, { ...reload, creatureId: 'bram' }, world));
    expect(
      reloadLeft(
        g,
        one(g, (c) => c.id === gun.id),
      ),
    ).toBe(1);
    turn(g, 'aldis', at(gun.pos.x - 1, gun.pos.y + 1));
    g = structuredClone(apply(g, { ...reload, creatureId: 'aldis' }, world));
    expect(
      reloadLeft(
        g,
        one(g, (c) => c.id === gun.id),
      ),
    ).toBe(0);
    const again = applyIntent(g, { ...shot, creatureId: 'aldis' }, worldFor(world, g));
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.message).toContain('déjà tiré');
    if (g.combat) g.combat.round += 1;
    const next = g.creatures.find((c) => c.side === 'enemy' && !c.dead && c.hp > 0);
    expect(
      applyIntent(g, { ...shot, targetId: next?.id ?? '', creatureId: 'aldis' }, worldFor(world, g))
        .ok,
    ).toBe(true);
  });
});

describe('Le lance-flammes', () => {
  it('brûle tout le cône, les vôtres et la caisse du char compris, et se recharge', () => {
    const s = chase();
    const wagon = wagonsOf(s)[0];
    if (!wagon) throw new Error();
    mountFlamer(ctxOf(s), wagon);
    const engine = one(s, (c) => c.structure === 'flamer');
    const v = road(s).vehicles.find((x) => x.side === 'south');
    if (!v) throw new Error('pas de char');
    const riders = s.creatures.filter(
      (c) => c.side === 'enemy' && c.pos.x >= v.x && c.pos.x < v.x + 4 && c.pos.y >= v.y,
    );
    const [dx, dy] = [engine.pos.x - 1 - v.x, 13 - v.y];
    for (const c of riders) c.pos = at(c.pos.x + dx, c.pos.y + dy);
    v.x += dx;
    v.y += dy;
    const point = at(engine.pos.x, engine.pos.y + 3);
    const ev = evaluateFlamer(s, worldFor(world, s), engine, point);
    expect(ev.possible).toBe(true);
    expect(ev.hit.length).toBeGreaterThanOrEqual(2);
    expect(ev.chars).toContain(v);
    expect(Math.max(...ev.cells.map((k) => k.y)) - engine.pos.y).toBeLessThanOrEqual(
      FLAMER_FEET / 5,
    );
    turn(s, 'bram', at(engine.pos.x - 1, engine.pos.y - 1));
    const fire = { type: 'fireFlamer', creatureId: 'bram', engineId: engine.id, point } as const;
    const g = structuredClone(apply(s, fire, world));
    expect(g.creatures.filter((c) => c.side === 'enemy' && c.hp < 20).length).toBeGreaterThan(0);
    if (g.combat) g.combat.actionsLeft = 3;
    expect(applyIntent(g, fire, worldFor(world, g)).ok).toBe(false);
  });
});

describe('Bondir en biais', () => {
  it('une case de vide, et une de côté : 10 ft, cela passe', () => {
    const s = chase();
    const v = road(s).vehicles.find((x) => x.side === 'south');
    if (!v) throw new Error();
    v.y = 13;
    v.x = 9;
    for (const c of s.creatures) if (c.side === 'enemy') c.pos = at(50, 1);
    turn(s, 'bram', at(10, 11));
    const spots = leapTargets(
      s,
      worldFor(world, s),
      one(s, (c) => c.id === 'bram'),
    ).map((c) => `${c.x},${c.y}`);
    expect(spots).toContain('10,13');
    expect(spots).toContain('9,13');
    expect(spots).toContain('11,13');
  });
});

describe('Le pilote chevauche Grand-Mère', () => {
  it('il tient les rênes, joue en premier, et rien ne le vise', () => {
    const s = chase();
    const pilot = pilotOf(s);
    expect(pilot && isRiding(pilot)).toBe(true);
    expect(s.combat?.order[0]).toBe(pilot?.id);
    expect(awaitsOrder(s)?.id).toBe(pilot?.id);
    const foe = one(s, (c) => c.side === 'enemy');
    turn(s, foe.id, at(6, 10));
    const r = applyIntent(
      s,
      { type: 'strike', creatureId: foe.id, targetId: pilot?.id ?? '', weaponId: 'scimitar' },
      worldFor(world, s),
    );
    expect(r.ok).toBe(false);
  });
  it('un pilote fragile la rend plus fragile, un solide plus solide', () => {
    const s = fresh();
    const w = worldFor(world, s);
    const whole = maxHpOf(w, beast(s));
    seatPilot(ctxOf(s), 'cocher-murmure');
    expect(maxHpOf(w, beast(s))).toBe(whole - 15);
    seatPilot(ctxOf(s), 'cocher-aguerri');
    expect(maxHpOf(w, beast(s))).toBe(whole + 15);
    seatPilot(ctxOf(s), 'cocher');
    expect(maxHpOf(w, beast(s))).toBe(whole);
  });
});

describe('Les armes de base', () => {
  it('se fabriquent à toute halte ; les arcs composites demandent une Forge', () => {
    let s = fresh();
    const w = worldFor(world, s);
    const before = s.survival?.works?.points ?? 0;
    expect(haltProblem(s, { do: 'craft', item: 'compositeShortbow' }, w)).toContain('Forge');
    expect(haltProblem(s, { do: 'good', item: 'shortbow' }, w)).toBeTruthy();
    s = apply(
      s,
      { type: 'roadHalt', act: { do: 'craft', item: 'javelin', forId: 'aldis' } },
      world,
    );
    expect(s.survival?.works?.points).toBe(before - 2);
    expect(one(s, (c) => c.id === 'aldis').inventory.map((i) => i.itemId)).toContain('javelin');
  });
  it('chacune sert à quelqu’un, et un bouclier interdit l’arc', () => {
    const s = fresh();
    const w = worldFor(world, s);
    for (const id of BASIC_ARMS) expect(armUsers(s, w, id).length, id).toBeGreaterThan(0);
    expect(armUsers(s, w, 'shortbow').map((c) => c.name)).toEqual(['Bram']);
    expect(armUsers(s, w, 'fronde')).toHaveLength(3);
  });
});

describe('Les indices', () => {
  it('un faux une fois sur trois environ', () => {
    let lies = 0;
    let all = 0;
    for (let seed = 1; seed <= 90; seed++)
      for (const x of road(fresh(seed, false)).trip?.stops ?? []) {
        if (!x.signs?.length || x.clear) continue;
        all += 1;
        if (x.signs.some((k) => k.lie)) lies += 1;
        expect(signsShown(x).length).toBeGreaterThan(0);
      }
    expect(lies / all).toBeGreaterThan(0.25);
    expect(lies / all).toBeLessThan(0.42);
  });
});
