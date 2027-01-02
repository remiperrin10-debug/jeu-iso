/** Rogue Riders, lot 5 : à pied, et les passagers (27/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  BEASTBACK,
  FOOT_IDS,
  FOOT_MAPS,
  FOOT_PLACES,
  LEGS,
  PASSENGERS,
  PASSENGER_IDS,
  ROAD_MAP,
  ahead,
  applyIntent,
  board,
  choiceProblem,
  createRoadState,
  footProblem,
  fxLines,
  gripe,
  kitSpec,
  knownOf,
  passengersOf,
  planNextAction,
  restHp,
  sceneOf,
  seatProblem,
  seatsOf,
  shortestPathTree,
  sightOf,
  spotsOf,
  travelCost,
  walkersOf,
  whoIsNear,
  worldFor,
} from '../src/index.ts';
import type {
  Ctx,
  FootFx,
  FootId,
  FootOption,
  GameState,
  PassengerId,
  Stop,
  Trip,
  World,
} from '../src/index.ts';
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
const ctxOf = (s: GameState, die = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die),
  events: [],
});
const fresh = (seed = 5): GameState => {
  let s = createRoadState(world, { seed, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
  return apply(s, { type: 'roadDepart' }, world);
};
function arriveAt(id: FootId, s = fresh()): GameState {
  const to = ahead(trip(s))[0] as Stop;
  to.kind = 'pied';
  to.foot = id;
  delete to.pursuit;
  delete to.way;
  return apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
}
const down = (id: FootId): GameState =>
  apply(arriveAt(id), { type: 'roadWalk', act: { do: 'down' } }, world);
/** Toute l'équipe à côté de cet endroit. */
function near(s: GameState, i: number): GameState {
  const id = road(s).walk?.id;
  if (!id) throw new Error();
  const p = spotsOf(id)[i];
  const index = world.maps[id];
  if (!p || !index) throw new Error();
  const cells = index.def.cells.filter(
    (c) => c.walkable && Math.max(Math.abs(c.x - p.x), Math.abs(c.y - p.y)) <= 2,
  );
  walkersOf(s).forEach((c, k) => {
    const cell = cells[k];
    if (cell) c.pos = { x: cell.x, y: cell.y, layer: 0 };
  });
  return s;
}
const opt = (id: FootId, spot: number, option: string): FootOption => {
  const o = FOOT_MAPS[id].spots[spot]?.options.find((x) => x.id === option);
  if (!o) throw new Error(`${id} ${spot} ${option}`);
  return o;
};

describe('Les cartes à pied', () => {
  it('dix endroits par carte, tous accessibles depuis le départ', () => {
    for (const id of FOOT_IDS) {
      const index = world.maps[id];
      const start = index?.def.spawns['depart'];
      if (!index || !start) throw new Error(id);
      const spots = spotsOf(id);
      expect(spots, id).toHaveLength(FOOT_PLACES);
      expect(FOOT_MAPS[id].spots, id).toHaveLength(10);
      const tree = shortestPathTree(index, start, {});
      for (const p of spots)
        expect(
          [-1, 0, 1].some((dx) =>
            [-1, 0, 1].some((dy) =>
              index.cellsAt(p.x + dx, p.y + dy).some((c) => Number.isFinite(tree.costTo(c))),
            ),
          ),
          `${id} ${p.x},${p.y}`,
        ).toBe(true);
    }
  });

  it('chaque choix dit ses effets, et un jet raté a toujours une suite écrite', () => {
    const all = FOOT_IDS.flatMap((id) => FOOT_MAPS[id].spots.flatMap((x) => x.options));
    expect(all.length).toBeGreaterThanOrEqual(38);
    for (const o of all) {
      expect(fxLines(o.ok).length, o.name).toBeGreaterThan(0);
      if (o.check) expect(o.ko?.text, o.name).toBeTruthy();
      const each: (FootFx | undefined)[] = [o.ok, o.ko, o.crit];
      for (const fx of each)
        for (const f of fx?.fight ?? []) expect(world.templates[f], f).toBeDefined();
    }
  });

  it('chaque passager se trouve quelque part, sauf ceux que l’on sauve', () => {
    const found = new Set(
      FOOT_IDS.flatMap((id) =>
        FOOT_MAPS[id].spots.flatMap((x) => x.options.flatMap((o) => o.ok.passenger ?? [])),
      ),
    );
    expect(PASSENGER_IDS.filter((id) => !found.has(id)).sort()).toEqual(['medecin', 'nine']);
  });

  it('la Route en propose une ou deux par acte, différentes', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const t = trip(createRoadState(world, { seed }));
      const feet = t.stops.flatMap((x) => (x.way?.foot ? [x.way.foot] : []));
      expect(new Set(feet).size).toBe(feet.length);
      expect(feet.length).toBeGreaterThanOrEqual(1);
      expect(feet.length).toBeLessThanOrEqual(2);
      expect(t.stops.every((x) => (x.way?.kind === 'pied') === !!x.way?.foot)).toBe(true);
      expect(t.stops.filter((x) => x.leg === LEGS)).toHaveLength(1);
    }
  });
});

describe('Descendre et remonter', () => {
  it('toute l’équipe, sans les gardes ni le pilote ; une seule fois', () => {
    let s = arriveAt('pied-convoi');
    const before = new Map(walkersOf(s).map((c) => [c.id, c.pos]));
    s = apply(s, { type: 'roadWalk', act: { do: 'down' } }, world);
    expect(s.mapId).toBe('pied-convoi');
    expect(walkersOf(s).every((c) => c.mapId === 'pied-convoi')).toBe(true);
    // Les gardes restent à bord, le pilote sur le dos de Grand-Mère.
    expect(
      s.creatures.filter((c) => c.npcAlly).every((c) => [ROAD_MAP, BEASTBACK].includes(c.mapId)),
    ).toBe(true);
    s = apply(s, { type: 'roadWalk', act: { do: 'up' } }, world);
    expect(s.mapId).toBe(ROAD_MAP);
    expect(road(s).step).toBe('halt');
    for (const c of walkersOf(s)) expect(c.pos).toEqual(before.get(c.id));
    expect(applyIntent(s, { type: 'roadWalk', act: { do: 'down' } }, world).ok).toBe(false);
  });

  it('il faut être tout près, et un endroit ne se tente qu’une fois', () => {
    let s = down('pied-convoi');
    const o = opt('pied-convoi', 4, 'bruler');
    expect(footProblem(s, 0, opt('pied-convoi', 0, 'pinces'))).toMatch(/loin/);
    s = near(s, 4);
    expect(whoIsNear(s, 4)).toHaveLength(3);
    s = apply(s, { type: 'roadWalk', act: { do: 'try', spot: 4, option: 'bruler' } }, world);
    expect(footProblem(s, 4, o)).toMatch(/fait/);
    expect(road(s).walk?.gains.join()).toMatch(/Grand-Mère/);
  });

  it('les endroits longs prennent un cran, et se refusent quand la nuit est trop proche', () => {
    const s = near(down('pied-puits'), 3);
    const lead = trip(s).lead;
    const o = opt('pied-puits', 3, 'demander');
    const g = apply(
      s,
      { type: 'roadWalk', act: { do: 'try', spot: 3, option: 'demander' } },
      world,
    );
    expect(trip(g).lead).toBe(lead - 1);
    trip(s).lead = 1;
    expect(footProblem(s, 3, o)).toMatch(/nuit/);
  });

  it('un combat se joue sur place, puis on ramasse ; la partie continue', () => {
    let s = near(down('pied-cote'), 3);
    s = apply(s, { type: 'roadWalk', act: { do: 'try', spot: 3, option: 'chasser' } }, world);
    expect(s.combat).not.toBeNull();
    const had = trip(s).lead;
    for (const c of s.creatures) if (c.side === 'enemy') c.hp = 1;
    let n = 0;
    while (s.combat && road(s).step === 'walk' && n++ < 2000) {
      const r = applyIntent(s, planNextAction(s, worldFor(world, s)), world);
      if (!r.ok) throw new Error(r.message);
      s = r.state;
    }
    expect(s.combat).toBeNull();
    expect(road(s).step).toBe('walk');
    expect(s.survival?.phase).toBe('prep');
    // Ce qui valait 2 braise vaut 1 cran d'avance.
    expect(trip(s).lead).toBe(had + 1);
    // Les sacs de ceux qui sont venus voir : un objet, ou une arme.
    expect(road(s).walk?.note?.lines.some(([t]) => /sac de|po$/.test(t))).toBe(true);
    expect(trip(s).wins).toBe(0);
    s = takePrize(s, world);
    s = apply(s, { type: 'roadWalk', act: { do: 'up' } }, world);
    expect(road(s).gains?.join()).toMatch(/1 cran/);
  });

  it('le héros mort à pied, la partie est perdue', () => {
    let s = near(down('pied-cote'), 3);
    s = apply(s, { type: 'roadWalk', act: { do: 'try', spot: 3, option: 'chasser' } }, world);
    const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
    if (!hero || !s.combat) throw new Error();
    hero.dead = true;
    hero.hp = 0;
    const bram = walkersOf(s).find((c) => c.companion === 'bram');
    if (!bram) throw new Error();
    Object.assign(s.combat, { activeId: bram.id, actionsLeft: 3 });
    s = apply(s, { type: 'dropProne', creatureId: bram.id }, world);
    expect(road(s).step).toBe('over');
    expect(road(s).report?.result).toBe('lost');
  });
});

describe('Les passagers', () => {
  const withRider = (id: PassengerId, s = fresh()): GameState => {
    board(ctxOf(s), id);
    return s;
  };

  it('une place, deux avec le Dortoir ; qui descend ne remonte pas', () => {
    const s = withRider('nine');
    expect(seatsOf(s)).toBe(2);
    expect(seatProblem(s, 'nine')).toMatch(/déjà/);
    board(ctxOf(s), 'medecin');
    expect(seatProblem(s, 'veuve')).toMatch(/place/);
    road(s).vehicles = road(s).vehicles.filter((v) => v.kind !== 'dortoir');
    expect(seatsOf(s)).toBe(1);
  });

  it('chacun a sa condition, et descend quand on la rompt', () => {
    for (const id of PASSENGER_IDS) {
      const s = withRider(id);
      gripe(ctxOf(s), PASSENGERS[id].quits);
      expect(passengersOf(s), id).toEqual([]);
      expect(road(s).departed).toEqual([id]);
      expect(seatProblem(s, id)).toMatch(/remontera pas/);
    }
  });

  it('Nine évite le prix des lieux en chemin ; la nuit la fait descendre', () => {
    const s = fresh();
    const t = trip(s);
    const first = ahead(t)[0] as Stop;
    const other: Stop = { ...first, way: { kind: 'lieu', land: 'piste' } };
    expect(travelCost(s, other).lead).toBe(2);
    withRider('nine', s);
    expect(travelCost(s, other).lead).toBe(1);
    t.lead = 1;
    const g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: first.id } }, world);
    expect(road(g).step).toBe('night');
    expect(passengersOf(g)).toEqual([]);
  });

  it('la cartographe montre deux étapes ; le médecin soigne mieux', () => {
    const s = withRider('cartographe');
    const t = trip(s);
    const far = t.stops.find((x) => x.leg === 2) as Stop;
    expect(knownOf(t, far)).toBe('rumor');
    expect(knownOf(t, far, sightOf(s))).toBe('known');
    const base = restHp(s);
    board(ctxOf(s), 'medecin');
    expect(restHp(s)).toBe(base + 10);
  });

  it('la veuve se paie à chaque étape, et s’en va si l’on ne peut plus', () => {
    const go = (po: number): GameState => {
      const s = withRider('veuve');
      s.money = po * 100;
      return arriveAt('pied-cote', s);
    };
    const paid = go(10);
    expect(paid.money).toBe(600);
    expect(passengersOf(paid)).toEqual(['veuve']);
    expect(passengersOf(go(0))).toEqual([]);
  });

  it('le percepteur ouvre les barrages, et ne pardonne pas qu’on les force', () => {
    const s = withRider('percepteur');
    const to = ahead(trip(s))[0] as Stop;
    to.kind = 'arret';
    to.pursuit = 'barrage';
    delete to.way;
    const g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
    const friend = sceneOf(g)?.choices.find((c) => c.friend);
    if (!friend) throw new Error();
    expect(choiceProblem(g, friend)).toBeNull();
    expect(passengersOf(apply(g, { type: 'roadApproach', choice: 'forcer' }, world))).toEqual([]);
    expect(passengersOf(apply(g, { type: 'roadApproach', choice: 'ami' }, world))).toEqual([
      'percepteur',
    ]);
  });

  it('la charronne répare après un combat ; elle part si l’on cède un wagon', () => {
    const s = withRider('charronne');
    trip(s).lead = 1;
    const to = ahead(trip(s))[0] as Stop;
    const g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
    const dropped = apply(g, { type: 'roadNight', answer: 'drop' }, world);
    expect(passengersOf(dropped)).toEqual([]);
  });
});
