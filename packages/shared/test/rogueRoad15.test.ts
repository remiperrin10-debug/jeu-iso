/** Rogue Riders, demandes du 28/12/2026 (10 h 55), étape 2 : wagons, catapulte, étagère, barbelés. */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONVOY,
  firstConvoy,
  MAX_SHELLS,
  SHELF_ARMS,
  SPIKES,
  addWagon,
  ahead,
  applyIntent,
  attacksOf,
  createRoadState,
  evaluateCatapult,
  haltProblem,
  kitSpec,
  leapTargets,
  onConvoy,
  orderCost,
  orderForecast,
  orderQuality,
  pilotOf,
  shellsLeft,
  spikedLeap,
  strikeBlocker,
  upgrade,
  vehicleAt,
  workProblem,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, Pos, Stop, World } from '../src/index.ts';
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
const crewed = (): GameState => {
  let s = createRoadState(world, { seed: 5, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  return structuredClone(apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world));
};
const fresh = (s = crewed()): GameState => structuredClone(apply(s, { type: 'roadDepart' }, world));
const chase = (s = fresh()): GameState => {
  const trip = road(s).trip;
  if (!trip) throw new Error();
  const to = ahead(trip)[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit: 'meute' });
  delete to.foot;
  delete to.event;
  let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  if (road(g).step === 'salvo') g = apply(g, { type: 'roadSalvo' }, world);
  expect(road(g).step).toBe('chase');
  return structuredClone(g);
};
const one = (s: GameState, keep: (c: Creature) => boolean): Creature => {
  const c = s.creatures.find(keep);
  if (!c) throw new Error('introuvable');
  return c;
};
const turn = (s: GameState, id: string, pos: Pos, left = 3): void => {
  if (!s.combat) throw new Error('pas de combat');
  const c = one(s, (x) => x.id === id);
  for (const o of s.creatures)
    if (o.id !== id && o.pos.x === pos.x && o.pos.y === pos.y && !o.structure) o.pos = at(8, 11);
  c.pos = pos;
  s.combat.activeId = id;
  s.combat.actionsLeft = left;
};

describe('Avant de partir', () => {
  it('on équipe et on améliore ses wagons ', () => {
    let s = crewed();
    expect(road(s).step).toBe('crew');
    s = apply(s, { type: 'roadHalt', act: { do: 'spikes', wagon: 'plateau' } }, world);
    expect(road(s).vehicles.find((v) => v.id === 'plateau')?.spikes).toBe(true);
    expect(s.survival?.works?.points).toBe(8 - SPIKES.cost);
    expect(haltProblem(s, { do: 'spikes', wagon: 'plateau' })).toMatch(/Déjà/);
    // Des parois pleines n'en ont pas besoin.
    expect(haltProblem(s, { do: 'spikes', wagon: 'dortoir' })).toMatch(/parois/);
    s = apply(s, { type: 'roadHalt', act: { do: 'upgrade', wagon: 'tour', pick: 'a' } }, world);
    expect(s.creatures.filter((c) => c.structure === 'ballista')).toHaveLength(2);
    expect(haltProblem(s, { do: 'buy', wagon: 'forge' })).not.toBeNull();
    // Le Bélier part avec vous après une Route finie.
    expect(firstConvoy(['belier', 'tour', 'serre'], ['belier'])).toEqual(DEFAULT_CONVOY);
    expect(firstConvoy(['belier', 'tour', 'serre'], [])).toContain('belier');
  });
});

describe('La Catapulte', () => {
  it('un tir par combat, une munition payée, et tout brûle dessous', () => {
    const s0 = fresh();
    addWagon(ctxOf(s0), 'catapulte');
    expect(shellsLeft(s0)).toBe(1);
    road(s0).market = { wagons: [], recruits: [], pilots: [] };
    s0.money = 100_000;
    let h = s0;
    for (let i = 1; i < MAX_SHELLS; i++)
      h = apply(h, { type: 'roadHalt', act: { do: 'shell' } }, world);
    expect(shellsLeft(h)).toBe(MAX_SHELLS);
    expect(h.money).toBe(100_000 - 3 * 1000);
    expect(haltProblem(h, { do: 'shell' })).toMatch(/au plus/);
    delete road(h).market;
    const s = chase(structuredClone(h));
    const engine = one(s, (c) => c.structure === 'mangonel');
    const v = road(s).vehicles.find((x) => x.kind === 'char');
    if (!v) throw new Error('pas de char');
    const point = at(v.x + 1, v.y);
    turn(s, 'bram', at(engine.pos.x - 1, engine.pos.y));
    const ev = evaluateCatapult(s, worldFor(world, s), engine, point);
    expect(ev.possible).toBe(true);
    expect(ev.chars).toContain(v);
    const hp = v.hp;
    const fire = { type: 'fireCatapult', creatureId: 'bram', engineId: engine.id, point } as const;
    const g = structuredClone(apply(s, fire, world));
    expect(g.combat?.actionsLeft).toBe(1);
    expect(shellsLeft(g)).toBe(MAX_SHELLS - 1);
    expect(road(g).vehicles.find((x) => x.id === v.id)?.hp ?? 0).toBeLessThan(hp);
    if (g.combat) g.combat.actionsLeft = 3;
    const again = applyIntent(g, fire, worldFor(world, g));
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.message).toContain('déjà tiré');
    // Au combat suivant, elle est prête.
    expect(chase(structuredClone(h)).creatures.find((c) => c.id === engine.id)?.unloaded).toEqual(
      [],
    );
  });
});

describe('Le Bélier', () => {
  it('l’embardée cogne plus fort, le galop lui vient moins bien', () => {
    const plain = chase();
    const s0 = fresh();
    addWagon(ctxOf(s0), 'belier');
    const s = chase(s0);
    const why = (g: GameState, order: 'swerve' | 'gallop'): string[] => {
      const c = pilotOf(g);
      if (!c) throw new Error('pas de pilote');
      return orderQuality(g, c, order).why;
    };
    expect(why(plain, 'swerve')).toEqual([]);
    expect(why(s, 'swerve')).toEqual(['+ le Bélier']);
    expect(why(s, 'gallop')).toEqual(['− le Bélier']);
    const pilot = pilotOf(s);
    if (!pilot) throw new Error();
    const v = road(s).vehicles.find((x) => x.side);
    if (!v) throw new Error();
    v.lane = 'near';
    const lines = (): string => orderForecast(s, pilot, 'swerve', v.side).lines.join(' ');
    expect(lines()).toContain('6d8');
    expect(orderCost(s, pilot, 'swerve')).toBe(2);
    upgrade(ctxOf(s), 'belier', 'b');
    expect(orderCost(s, pilot, 'swerve')).toBe(1);
  });
});

describe('Les barbelés', () => {
  it('blessent qui saute, dans les deux sens, et pas sur un wagon qui n’en a pas', () => {
    const s = chase();
    const v = road(s).vehicles.find((x) => x.side === 'south');
    const plateau = road(s).vehicles.find((x) => x.id === 'plateau');
    if (!v || !plateau) throw new Error();
    v.y = 13;
    v.x = 7;
    for (const c of s.creatures)
      if (c.side === 'enemy') c.pos = c.id === v.driverId ? at(v.x + 3, v.y + 1) : at(50, 1);
    turn(s, 'bram', at(8, 11));
    const to = leapTargets(
      s,
      worldFor(world, s),
      one(s, (c) => c.id === 'bram'),
    ).find((p) => !onConvoy(p) && vehicleAt(s, p) === v);
    if (!to) throw new Error('nulle part où sauter');
    const leap = { type: 'leap', creatureId: 'bram', to: at(to.x, to.y) } as const;
    expect(spikedLeap(s, at(8, 11), to)).toBeUndefined();
    plateau.spikes = true;
    expect(spikedLeap(s, at(8, 11), to)).toBe(plateau);
    const bram = one(s, (c) => c.id === 'bram');
    bram.tempHp = 0;
    const lost = (g: GameState): boolean =>
      g.log.slice(s.log.length).some((l) => l.text.includes('barbelés'));
    const out = structuredClone(apply(s, leap, world));
    expect(lost(out)).toBe(true);
    // Et pour revenir.
    if (out.combat) out.combat.actionsLeft = 3;
    const back = leapTargets(
      out,
      worldFor(world, out),
      one(out, (c) => c.id === 'bram'),
    ).find((p) => vehicleAt(out, p)?.id === 'plateau');
    if (!back) throw new Error('pas de retour');
    expect(spikedLeap(out, to, back)?.id).toBe('plateau');
  });
});

describe('L’étagère à projectiles', () => {
  it('à côté d’elle, on tire sans rien prendre en main, les mains pleines', () => {
    let s = crewed();
    const spot = at(9, 9);
    for (const c of s.creatures)
      if (c.pos.x === spot.x && c.pos.y === spot.y && !c.structure) c.pos = at(8, 11);
    expect(workProblem(s, worldFor(world, s), 'shelf', spot)).toBeNull();
    s = apply(s, { type: 'buildWork', kind: 'shelf', pos: spot }, world);
    expect(s.survival?.works?.points).toBe(4);
    const g = chase(fresh(structuredClone(s)));
    const foe = one(g, (c) => c.side === 'enemy');
    turn(g, 'bram', at(9, 10));
    const w = worldFor(world, g);
    const bram = one(g, (c) => c.id === 'bram');
    const held = [...bram.held];
    const ids = attacksOf(w, bram).map((a) => a.weaponId);
    for (const id of SHELF_ARMS) expect(ids).toContain(id);
    expect(ids.some((id) => held.includes(id))).toBe(true);
    foe.pos = at(12, 11);
    let n = g;
    for (const weaponId of ['etagere-arbalete', 'etagere-feu', 'etagere-javelot']) {
      n = structuredClone(
        apply(n, { type: 'strike', creatureId: 'bram', targetId: foe.id, weaponId }, world),
      );
      const f = one(n, (c) => c.id === foe.id);
      f.hp = 20;
      f.dead = false;
      if (n.combat) n.combat.outcome = null;
    }
    const after = one(n, (c) => c.id === 'bram');
    expect(after.held).toEqual(held);
    expect(after.unloaded ?? []).toEqual([]);
    expect(n.combat?.actionsLeft).toBe(0);
    // Plus loin, plus rien.
    after.pos = at(12, 9);
    expect(strikeBlocker(worldFor(world, n), after, 'etagere-feu')).toMatch(/étagère/);
    expect(attacksOf(worldFor(world, n), after).map((a) => a.weaponId)).not.toContain(
      'etagere-feu',
    );
    // Détruite, elle ne sert plus.
    after.pos = at(9, 10);
    one(n, (c) => c.structure === 'shelf').dead = true;
    expect(attacksOf(worldFor(world, n), after).map((a) => a.weaponId)).not.toContain(
      'etagere-feu',
    );
  });
});
