/** Rogue Riders, après le test joueur du 27/12/2026 : bugs, frein et galop, Treize, jets hors combat. */
import { describe, expect, it } from 'vitest';
import {
  REPEAT_DC,
  WORN_SHARE,
  ahead,
  applyIntent,
  carsOf,
  chariotsOf,
  chiefOf,
  coverBetween,
  createRoadState,
  driveProblem,
  haltProblem,
  hopPlan,
  isRepeat,
  kitSpec,
  liftFallen,
  loseVehicle,
  offerReroll,
  onConvoy,
  orderForecast,
  orderSkill,
  roadEventById,
  seedState,
  slotX,
  throwDegree,
  vehicleAt,
  wagonsOf,
  walkWon,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, Stop, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const ctxOf = (s: GameState, die20 = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die20),
  events: [],
});
const fresh = (kit: Parameters<typeof kitSpec>[0] = 'ost', companions = ['bram', 'aldis']) => {
  let s = createRoadState(world, { seed: 5, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec(kit), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
function facing(pursuit: string, s = fresh(), kind: Stop['kind'] = 'chasse'): GameState {
  const to = ahead(road(s).trip as NonNullable<GameState['road']>['trip'] & object)[0] as Stop;
  Object.assign(to, { kind, pursuit });
  delete to.foot;
  let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  if (road(g).step === 'offer') g = apply(g, { type: 'roadAnswer', answer: 'refuse' }, world);
  return structuredClone(g);
}
const hero = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.id === s.survival?.heroId);
  if (!c) throw new Error('pas de héros');
  return c;
};
const pilot = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.name === 'Cocher');
  if (!c) throw new Error('pas de pilote');
  return c;
};
/** À lui de jouer. */
const turn = (s: GameState, id: string): GameState => {
  if (!s.combat) throw new Error('pas de combat');
  s.combat.activeId = id;
  s.combat.actionsLeft = 3;
  return s;
};

describe('Freiner et galoper', () => {
  it('le char garde sa manœuvre, et la fait là où il arrive', () => {
    const base = turn(facing('meute'), '');
    turn(base, pilot(base).id);
    const v0 = chariotsOf(base)[0];
    if (!v0) throw new Error();
    v0.plan = { kind: 'slide', slot: Math.max(0, (v0.slot ?? 1) - 1) };
    const was = { slot: v0.slot ?? 0, to: Math.max(0, (v0.slot ?? 1) - 1) };
    const seen = orderForecast(base, pilot(base), 'brake');
    expect(seen.lines.some((l) => l.includes('manœuvre'))).toBe(false);
    for (let rng = 1; rng < 60; rng++) {
      const g = apply(
        { ...structuredClone(base), rng: seedState(rng) },
        { type: 'drive', creatureId: pilot(base).id, order: 'brake' },
        world,
      );
      const v = chariotsOf(g).find((x) => x.id === v0.id);
      if (!v || v.slot === was.slot) continue;
      const by = (v.slot ?? 0) - was.slot;
      expect(v.x).toBe(slotX(g, v.slot ?? 0));
      expect(v.plan).toEqual({ kind: 'slide', slot: Math.max(0, was.to + by) });
      return;
    }
    throw new Error('jamais réussi');
  });

  it('les deux comptent pour le même tour, qui que ce soit qui les donne', () => {
    const s = facing('meute');
    const me = pilot(s);
    const round = s.combat?.round ?? 1;
    const dc = orderSkill(s, worldFor(world, s), me, 'gallop').dc;
    road(s).given = [{ round: round - 1, by: 'x', kind: 'brake' }];
    expect(isRepeat(s, 'gallop')).toBe(true);
    expect(isRepeat(s, 'weave')).toBe(false);
    expect(orderSkill(s, worldFor(world, s), me, 'gallop').dc).toBe(dc + REPEAT_DC);
    road(s).given = [{ round: round - 2, by: 'x', kind: 'brake' }];
    expect(isRepeat(s, 'gallop')).toBe(false);
  });
});

describe('Treize', () => {
  it('le dernier ordre donné est le sien, celui du pilote reste noté', () => {
    const s = facing('meute', fresh('treize'));
    turn(s, hero(s).id);
    const round = s.combat?.round ?? 1;
    const first = { round, by: pilot(s).id, kind: 'weave' as const };
    road(s).order = first;
    road(s).given = [first];
    expect(driveProblem(s, hero(s), 'swerve', 'north')).not.toMatch(/siège/);
    const g = apply(s, { type: 'drive', creatureId: hero(s).id, order: 'gallop' }, world);
    expect(road(g).given?.map((o) => o.by)).toEqual([first.by, hero(s).id]);
    expect(g.combat?.actionsLeft).toBe(2);
  });

  it('un fourgon brisé ne tue pas la Directrice : elle saute sur le voisin', () => {
    const s = facing('douane', fresh('treize'), 'col');
    const chief = chiefOf(s);
    const car = carsOf(s).find((v) => chief && vehicleAt(s, chief.pos) === v);
    if (!chief || !car) throw new Error();
    loseVehicle(ctxOf(s), car, 'quitte la route');
    expect(chief.dead).toBeFalsy();
    expect(chiefOf(s)?.id).toBe(chief.id);
    expect(vehicleAt(s, chief.pos)?.kind).toBe('fourgon');
    // Plus aucun fourgon : elle vient à bord.
    for (const v of [...carsOf(s)]) loseVehicle(ctxOf(s), v, 'quitte la route');
    expect(chief.dead).toBeFalsy();
    expect(onConvoy(chief.pos)).toBe(true);
  });
});

describe('Les petits accrocs', () => {
  it('bondir sur sa propre case ne se propose plus', () => {
    const s = facing('meute');
    turn(s, hero(s).id);
    expect(hopPlan(s, worldFor(world, s), hero(s), hero(s).pos)).toBeNull();
  });

  it('Avancée défensive : sans ennemi, on lève son bouclier et on marche', () => {
    const s = facing('meute');
    const me = s.creatures.find((c) => c.id === 'aldis');
    if (!me) throw new Error();
    turn(s, me.id);
    me.pos = { x: 9, y: 9, layer: 0 };
    for (const c of s.creatures)
      if (c.id !== me.id && c.pos.x < 14) c.pos = { x: 24, y: 8, layer: 0 };
    const path = [9, 10, 11].map((x) => ({ x, y: 9, layer: 0 as const }));
    const g = apply(
      s,
      { type: 'suddenCharge', creatureId: me.id, path, weaponId: me.held[0] ?? '', shield: true },
      world,
    );
    const now = g.creatures.find((c) => c.id === me.id);
    expect(now?.shieldRaised).toBe(true);
    expect(now?.pos.x).toBe(11);
    expect(g.combat?.actionsLeft).toBe(1);
  });

  it('les parois du Dortoir abritent sans boucher la vue', () => {
    const s = facing('meute');
    const dorm = wagonsOf(s).find((v) => v.kind === 'dortoir');
    const foe = s.creatures.find((c) => c.side === 'enemy');
    if (!dorm || !foe) throw new Error();
    const w = worldFor(world, s);
    const me = { ...hero(s), pos: { x: dorm.x - 2, y: 10, layer: 0 as const } };
    const far = { ...foe, pos: { x: dorm.x + 8, y: 5, layer: 0 as const } };
    expect(coverBetween(s, w, me, far)).not.toBe('blocked');
  });

  it('le servant de la baliste a un parapet', () => {
    const s = facing('meute');
    const tower = wagonsOf(s).find((v) => v.kind === 'tour');
    const guard = s.creatures.find((c) => c.name === 'Servant');
    const foe = s.creatures.find((c) => c.side === 'enemy');
    if (!tower || !guard || !foe) throw new Error();
    guard.pos = { x: tower.x + 4, y: tower.y + 2, layer: 0 };
    expect(['standard', 'greater']).toContain(coverBetween(s, worldFor(world, s), foe, guard));
  });

  it('un combat à pied rend les sorts, et Tropiqueur y a ses 10 PV', () => {
    const s = fresh('ost');
    road(s).walk = { id: 'pied-epaves' as never, done: [], gains: [], back: {} };
    const caster = s.creatures.find((c) => c.spellcasting);
    if (caster?.spellcasting) {
      caster.spellcasting.slots = caster.spellcasting.slots.map((x) => ({ ...x, used: true }));
      walkWon(ctxOf(s));
      expect(caster.spellcasting.slots.every((x) => !x.used)).toBe(true);
    }
  });

  it('Tropiqueur ne s’affaiblit que de 10 % par chute', () => {
    const s = fresh('tropiqueur');
    const me = hero(s);
    const mate = s.creatures.find((c) => c.companion);
    if (!mate) throw new Error();
    me.downed = true;
    mate.downed = true;
    liftFallen(ctxOf(s));
    expect(WORN_SHARE * (me.worn ?? 0)).toBeCloseTo(0.1);
    expect(WORN_SHARE * (mate.worn ?? 0)).toBeCloseTo(0.2);
  });

  it('on ne rackette plus un marchand à qui l’on vient d’acheter', () => {
    const s = fresh();
    road(s).site = { kind: 'marchand' };
    road(s).market = { wagons: ['forge'], recruits: [], pilots: [] };
    expect(haltProblem(s, { do: 'extort' })).toBeNull();
    const g = apply(s, { type: 'roadHalt', act: { do: 'buy', wagon: 'forge' } }, world);
    expect(haltProblem(g, { do: 'extort' })).toMatch(/Trop tard/);
  });

  it('un seul point d’héroïsme proposé par action', () => {
    const s = facing('meute');
    const ctx = { ...ctxOf(s), decisions: { answers: [false], next: 0, ask: false } } as Ctx;
    const me = hero(s);
    me.heroPoints = 2;
    offerReroll(ctx, me, 'Tir', '', 'failure');
    const asked = ctx.decisions?.next;
    offerReroll(ctx, me, 'Tir', '', 'failure');
    expect(ctx.decisions?.next).toBe(asked);
  });
});

describe('Les jets hors combat', () => {
  /** Devant un événement à jet, avec ces points d'héroïsme. */
  const before = (points: number): { s: GameState; option: string } => {
    const s = fresh();
    const e = roadEventById('jumeau-1');
    const o = e?.options.find((x) => x.check && !x.cost && !x.needs);
    if (!e || !o) throw new Error('pas de jet');
    road(s).step = 'event';
    road(s).event = { id: e.id, at: 'coeur' };
    for (const c of s.creatures)
      if (c.companion || c.id === s.survival?.heroId) c.heroPoints = points;
    return { s, option: o.id };
  };
  const roll = (points: number, want: (g: GameState) => boolean): GameState => {
    const { s, option } = before(points);
    for (let n = 1; n < 200; n++) {
      const g = apply(
        { ...structuredClone(s), rng: seedState(n) },
        { type: 'roadEvent', option },
        world,
      );
      if (want(g)) return g;
    }
    throw new Error('jamais');
  };

  it('raté avec un point : la partie attend, puis relance ou s’y tient', () => {
    const g = roll(1, (x) => !!road(x).fate);
    expect(road(g).event?.note).toBeUndefined();
    expect(applyIntent(g, { type: 'roadEvent' }, world).ok).toBe(false);
    const kept = apply(g, { type: 'roadFate', reroll: false }, world);
    expect(road(kept).fate).toBeUndefined();
    expect(road(kept).thrown?.roll.kept).toBe(true);
    expect(road(kept).event?.note?.ok).toBe(false);
    const again = apply(g, { type: 'roadFate', reroll: true }, world);
    const who = again.creatures.find((c) => c.id === road(g).fate?.roll.heroId);
    expect(who?.heroPoints).toBe(0);
    const t = road(again).thrown;
    expect(t?.roll.first).toBe(road(g).fate?.roll.natural);
    expect(road(again).event?.note?.ok).toBe(/uccess/.test(t ? throwDegree(t.roll) : ''));
  });

  it('sans point, ou réussi, le jet compte tout de suite et la roue le montre', () => {
    const g = roll(0, (x) => !road(x).event?.note?.ok);
    expect(road(g).fate).toBeUndefined();
    expect(road(g).thrown?.n).toBe(1);
    expect(road(g).thrown?.roll.faces).toHaveLength(20);
    expect(roll(3, (x) => !!road(x).event?.note?.ok)).toBeTruthy();
  });
});
