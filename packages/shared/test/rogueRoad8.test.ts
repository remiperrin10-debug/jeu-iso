/** Rogue Riders, lot 8 : artillerie, tremplin, harpon, Guêpe, créatures, élites, degrés, départs. */
import { describe, expect, it } from 'vitest';
import {
  BATTERY,
  BEAST_LIST,
  BUGGY,
  DEGREES,
  ELITES,
  EXTORT_DC,
  LAST_RIDE,
  MAX_DEGREE,
  PURSUITS,
  RAMP_FEET,
  ROAD_EVENTS,
  DEFAULT_CONVOY,
  START_FUEL,
  START_WORKS,
  UNLOCKS,
  START_LEAD,
  ahead,
  arrivalsOf,
  beastFlag,
  berths,
  bestShot,
  bringIn,
  buggyOf,
  callProblem,
  captiveOf,
  chariotsOf,
  cleanRoadScore,
  compareRoad,
  createRoadState,
  createRoller,
  distanceFeet,
  drawTrip,
  fireGun,
  gunReady,
  haltProblem,
  haltProblem as problem,
  isZenith,
  kitSpec,
  launchTargets,
  lineTargets,
  mirrored,
  noDeal,
  ourGuns,
  planChariots,
  planGun,
  planNextAction,
  potCells,
  potZones,
  pursuitOf,
  pursuitWon,
  ridersOf,
  momentOf,
  roadEventById,
  roadScore,
  salvoChoice,
  salvoShot,
  steerProblem,
  theyAnswer,
  vehicleAt,
  wagonPrice,
  wagonsAround,
  wagonsOf,
  worldFor,
} from '../src/index.ts';
import type { Intent, Creature, Ctx, GameState, Stop, Trip, World } from '../src/index.ts';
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
const ctxOf = (s: GameState, die20 = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die20),
  events: [],
});
const depart = (
  setup: Partial<Omit<Extract<Intent, { type: 'roadSetup' }>, 'type'>> = {},
  calm = true,
): GameState => {
  let s = createRoadState(world, { seed: 5, ...(calm ? { calm: true } : {}) });
  if (setup.wagons || setup.degree || setup.locked)
    s = apply(s, { type: 'roadSetup', degree: 0, ...setup }, world);
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'].slice(0, berths(s)) }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
/** Devant cette poursuite. `calm` : sans salve. */
function facing(pursuit: string, s = depart(), more: Partial<Stop> = {}): GameState {
  const to = ahead(trip(s))[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit, ...more });
  delete to.foot;
  let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  while (road(g).step === 'event') {
    const list = momentOf(g)?.options ?? [];
    const free = list.find((o) => !o.cost && !o.needs);
    if (road(g).event?.note || list.length === 0) g = apply(g, { type: 'roadEvent' }, world);
    else g = apply(g, { type: 'roadEvent', option: free?.id ?? '' }, world);
  }
  if (road(g).step === 'offer') g = apply(g, { type: 'roadAnswer', answer: 'refuse' }, world);
  return structuredClone(g);
}
const heroOf = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.id === s.survival?.heroId);
  if (!c) throw new Error('pas de héros');
  return c;
};
/** Au héros de jouer, trois actions, posé là. */
function myTurn(s: GameState, at?: { x: number; y: number }): GameState {
  const g = structuredClone(s);
  const me = heroOf(g);
  if (at) {
    for (const c of g.creatures)
      if (c.id !== me.id && c.pos.x === at.x && c.pos.y === at.y) c.pos = { x: 7, y: 8, layer: 0 };
    me.pos = { ...at, layer: 0 };
  }
  if (!g.combat) throw new Error('pas de combat');
  g.combat.activeId = me.id;
  g.combat.actionsLeft = 3;
  me.prone = false;
  return g;
}

describe('La salve', () => {
  it('ouvre chaque poursuite quand on a une baliste, et chacune tire une fois', () => {
    const s = facing('meute', depart({}, false));
    expect(road(s).step).toBe('salvo');
    expect(s.combat).toBeNull();
    const shot = salvoChoice(s);
    if (!shot) throw new Error();
    const g = apply(s, { type: 'roadSalvo', shot }, world);
    expect(road(g).salvo?.left).toEqual([]);
    expect(road(g).salvo?.notes).toHaveLength(1);
    const h = apply(g, { type: 'roadSalvo' }, world);
    expect(road(h).step).toBe('chase');
    expect(road(h).salvo).toBeUndefined();
    expect(h.combat?.round).toBe(1);
  });

  it('sans artillerie, on se place quand même avant l’abordage : sur le convoi, pas ailleurs', () => {
    let s = facing('meute', depart({ wagons: ['plateau', 'serre', 'dortoir'] }, false));
    expect(ourGuns(s)).toHaveLength(0);
    expect(road(s).step).toBe('salvo');
    expect(road(s).salvo?.left).toEqual([]);
    const id = s.survival?.heroId ?? '';
    expect(s.selectedIds).toEqual([id]);
    const at = (x: GameState) =>
      x.creatures.find((c) => c.id === id)?.pos ?? { x: 0, y: 0, layer: 0 };
    const from = at(s);
    const free = [-1, 1]
      .map((d) => ({ ...from, x: from.x + d }))
      .find((p) => !s.creatures.some((c) => !c.dead && c.pos.x === p.x && c.pos.y === p.y));
    if (!free) throw new Error();
    s = apply(s, { type: 'move', characterId: id, path: [from, free] }, world);
    expect(at(s)).toEqual(free);
    s = apply(s, { type: 'roadSalvo' }, world);
    expect(road(s).step).toBe('chase');
    expect(s.combat?.round).toBe(1);
  });

  it('briser le mangonneau le fait taire ; sinon il répond là où il l’a annoncé', () => {
    const s = facing('casse', depart({}, false));
    const v = chariotsOf(s).find((x) => x.kind === 'batterie');
    if (!v) throw new Error();
    expect(gunReady(s, v)).toBe(true);
    const at = road(s).salvo?.threats[0]?.at;
    if (!at) throw new Error();
    expect(potZones(s)).toEqual(potCells(at));
    const quiet = structuredClone(s);
    salvoShot(ctxOf(quiet, 19), {
      gun: road(quiet).salvo?.left[0] ?? '',
      vehicleId: v.id,
      aim: 'gun',
    });
    expect(potZones(quiet)).toEqual([]);
    const under = vehicleAt(s, at)?.hp ?? 0;
    theyAnswer(ctxOf(s, 4));
    expect(vehicleAt(s, at)?.hp ?? 0).toBeLessThan(under);
    const calm = vehicleAt(quiet, at)?.hp;
    theyAnswer(ctxOf(quiet, 4));
    expect(vehicleAt(quiet, at)?.hp).toBe(calm);
  });

  it('un char brisé pendant la salve n’arrive jamais, avec son équipage', () => {
    const s = facing('meute', depart({}, false));
    const v = chariotsOf(s)[0];
    if (!v) throw new Error();
    v.hp = 1;
    const crew = ridersOf(s, v).map((c) => c.id);
    salvoShot(ctxOf(s, 19), { gun: 'baliste-tour', vehicleId: v.id, aim: 'hull' });
    expect(chariotsOf(s).some((x) => x.id === v.id)).toBe(false);
    expect(s.creatures.filter((c) => crew.includes(c.id)).every((c) => c.dead)).toBe(true);
  });
});

describe('Le mangonneau, en combat', () => {
  it('reste au large, annonce sa zone, tire un round sur deux ; sans servant, il aborde', () => {
    const s = facing('casse');
    const v = chariotsOf(s).find((x) => x.kind === 'batterie');
    if (!v || !s.combat) throw new Error();
    expect(v.plan?.kind).toBe('fire');
    expect(bestShot(s)).not.toBeNull();
    fireGun(ctxOf(s), v, { x: 8, y: 9 });
    expect(planGun(s, v)).toEqual({ kind: 'load' });
    s.combat.round += 1;
    expect(planGun(s, v)?.kind).toBe('fire');
    for (const c of ridersOf(s, v)) if (c.id !== v.driverId) c.dead = true;
    planChariots(ctxOf(s));
    expect(['close', 'slide', 'hold']).toContain(v.plan?.kind);
  });
});

describe('Se lancer', () => {
  it('du tremplin : 30 ft, jusqu’à la bande lointaine ; une chute si l’on rate tout', () => {
    const s = facing('meute');
    const w = wagonsOf(s)[0];
    const far = chariotsOf(s).find((v) => v.side === 'north');
    if (!w || !far) throw new Error();
    w.gear = 'ramp';
    far.x = w.x;
    const g = myTurn(s, { x: w.x + 1, y: 8 });
    const spots = launchTargets(g, worldFor(world, g), heroOf(g), 'ramp');
    expect(spots.length).toBeGreaterThan(0);
    expect(spots.every((p) => distanceFeet(heroOf(g).pos, p) <= RAMP_FEET)).toBe(true);
    expect(spots.every((p) => p.y < 6)).toBe(true);
    const to = spots[0];
    if (!to) throw new Error();
    const h = apply(g, { type: 'launch', creatureId: heroOf(g).id, how: 'ramp', to }, world);
    expect(h.combat?.actionsLeft ?? 0).toBe(1);
    // Sans tremplin, rien.
    delete wagonsOf(g)[0]?.gear;
    expect(launchTargets(g, worldFor(world, g), heroOf(g), 'ramp')).toEqual([]);
  });

  it('au harpon : le char ne manœuvre plus, et l’on glisse jusqu’à lui', () => {
    const s = facing('meute');
    const w = wagonsOf(s).at(-1);
    if (!w) throw new Error();
    w.gear = 'harpoon';
    let g = myTurn(s, { x: w.x + 2, y: 8 });
    const v = lineTargets(g, heroOf(g))[0];
    if (!v) throw new Error();
    for (let seed = 1; seed < 40 && !chariotsOf(g).some((x) => x.line); seed++)
      g = apply(
        { ...myTurn(s, { x: w.x + 2, y: 8 }), rng: seed * 7919 },
        {
          type: 'shootLine',
          creatureId: heroOf(g).id,
          vehicleId: v.id,
        },
        world,
      );
    const held = chariotsOf(g).find((x) => x.line);
    if (!held) throw new Error('jamais touché');
    planChariots(ctxOf(g));
    expect(chariotsOf(g).find((x) => x.line)?.plan).toEqual({ kind: 'hold' });
    const to = launchTargets(g, worldFor(world, g), heroOf(g), 'line')[0];
    if (!to) throw new Error();
    const h = apply(g, { type: 'launch', creatureId: heroOf(g).id, how: 'line', to }, world);
    expect(vehicleAt(h, heroOf(h).pos)?.id).toBe(held.id);
  });
});

describe('La Guêpe', () => {
  const launched = (): GameState => {
    const s = facing('meute');
    road(s).buggy = { hp: BUGGY.hp, hpMax: BUGGY.hp };
    const w = wagonsOf(s).at(-1);
    if (!w) throw new Error();
    const g = myTurn(s, { x: w.x + 1, y: 8 });
    const side = steerProblem(g, heroOf(g), 'launch', { side: 'north' }) ? 'south' : 'north';
    return apply(g, { type: 'steer', creatureId: heroOf(g).id, order: 'launch', side }, world);
  };

  it('se lance, file, prend le large, se hisse, et garde ses coups', () => {
    let s = launched();
    const own = buggyOf(s);
    expect(own?.driverId).toBe(heroOf(s).id);
    expect(vehicleAt(s, heroOf(s).pos)?.id).toBe('guepe');
    expect(chariotsOf(s).some((v) => v.own)).toBe(false);
    s = myTurn(s);
    const slot = own?.slot ?? 0;
    const free = [slot - 1, slot + 1, slot - 2, slot + 2].find(
      (i) => !steerProblem(s, heroOf(s), 'slide', { slot: i }),
    );
    if (free === undefined) throw new Error();
    s = apply(s, { type: 'steer', creatureId: heroOf(s).id, order: 'slide', slot: free }, world);
    expect(buggyOf(s)?.slot).toBe(free);
    expect(vehicleAt(s, heroOf(s).pos)?.id).toBe('guepe');
    const hurt = buggyOf(s);
    if (hurt) hurt.hp = 22;
    s = apply(s, { type: 'steer', creatureId: heroOf(s).id, order: 'dock' }, world);
    expect(buggyOf(s)).toBeUndefined();
    expect(road(s).buggy).toEqual({ hp: 22, hpMax: BUGGY.hp });
  });

  it('percute : le char perd sa manœuvre et des PV, elle aussi', () => {
    const s = launched();
    const own = buggyOf(s);
    const v = chariotsOf(s)[0];
    if (!own || !v) throw new Error();
    Object.assign(v, {
      side: own.side,
      lane: own.lane === 'near' ? 'far' : 'near',
      slot: own.slot,
    });
    const g = myTurn(s);
    const h = apply(
      g,
      { type: 'steer', creatureId: heroOf(g).id, order: 'ram', vehicleId: v.id },
      world,
    );
    const after = road(h).vehicles;
    expect(after.find((x) => x.id === 'guepe')?.hp ?? 0).toBeLessThanOrEqual(BUGGY.hp);
    expect(h.combat?.actionsLeft ?? 0).toBeLessThanOrEqual(1);
  });

  it('sans conducteur, elle s’en va ; à la halte, elle est de retour si elle a tenu', () => {
    const s = launched();
    pursuitWon(ctxOf(s));
    expect(road(s).buggy?.out).toBeUndefined();
    expect(road(s).vehicles.every((v) => !v.own)).toBe(true);
    expect(vehicleAt(s, heroOf(s).pos)?.kind).not.toBe('guepe');
  });
});

describe('Les créatures captives', () => {
  it('une par acte, à la dernière étape avant le boss', () => {
    for (const act of [1, 2, 3] as const)
      for (let seed = 1; seed < 12; seed++) {
        const t = drawTrip(createRoller(seed), act);
        const list = t.stops.filter((x) => x.kind === 'captif');
        expect(list).toHaveLength(1);
        expect(list[0]?.leg).toBe(6);
      }
  });

  it('se libère de plusieurs façons, dont une sans jet ni dépense', () => {
    for (const b of BEAST_LIST) {
      const e = roadEventById(`captif-${b.act}`);
      expect(captiveOf(b.act).id).toBe(b.id);
      const ways = e?.options.filter((o) => o.ok.flag === beastFlag(b.id)) ?? [];
      expect(ways.length).toBeGreaterThanOrEqual(3);
      expect(ways.some((o) => !o.check && !o.cost)).toBe(true);
    }
  });

  it('un appel par combat, toutes confondues', () => {
    const s = facing('meute');
    road(s).flags = BEAST_LIST.map((b) => beastFlag(b.id));
    const g = myTurn(s);
    const v = chariotsOf(g)[0];
    if (!v) throw new Error();
    const hp = v.hp;
    const h = apply(
      g,
      { type: 'callBeast', creatureId: heroOf(g).id, beast: 'ver', targetId: v.id },
      world,
    );
    expect(chariotsOf(h).find((x) => x.id === v.id)?.hp ?? 0).toBeLessThan(hp);
    expect(callProblem(h, worldFor(world, h), heroOf(h), 'raie')).toMatch(/Une seule fois/);
    const r = apply(g, { type: 'callBeast', creatureId: heroOf(g).id, beast: 'raie' }, world);
    expect(
      r.creatures.filter((c) => c.side === 'enemy' && !c.dead).every((c) => c.frightened >= 2),
    ).toBe(true);
  });

  it('au bord de la Route, on choisit, puis la halte reprend', () => {
    let s = depart();
    const to = ahead(trip(s))[0] as Stop;
    to.kind = 'captif';
    delete to.pursuit;
    s = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
    expect(road(s).event?.id).toBe('captif-1');
    // L'arrivée, ligne par ligne, puis comment s'y prendre.
    while (road(s).event?.at !== 'coeur') {
      const o = momentOf(s)?.options.find((x) => !x.cost && !x.check);
      const act = !road(s).event?.note && road(s).event?.at === 'avant';
      if (act && !o) road(s).event = { id: 'captif-1', at: 'coeur' };
      else s = apply(s, { type: 'roadEvent', ...(act && o ? { option: o.id } : {}) }, world);
    }
    s = apply(s, { type: 'roadEvent', option: 'nuit' }, world);
    expect(road(s).flags).toContain('libre-ver');
    s = apply(s, { type: 'roadEvent' }, world);
    expect(road(s).step).toBe('halt');
    expect(road(s).site?.kind).toBe('captif');
  });
});

describe('Les élites', () => {
  it('au moins une par acte, jamais sur Midi, et toujours évitable', () => {
    for (const act of [1, 2, 3] as const)
      for (let seed = 1; seed < 30; seed++) {
        const t = drawTrip(createRoller(seed), act);
        const list = t.stops.filter((x) => x.elite);
        expect(list.length).toBeGreaterThanOrEqual(1);
        for (const x of list) {
          expect(x.pursuit).not.toBe('midi');
          expect(t.stops.some((o) => o.leg === x.leg && !o.elite)).toBe(true);
        }
      }
  });

  it('un capitaine nommé, une règle, et une prise au bout', () => {
    const s = facing('meute', depart(), { elite: 'horloger' });
    expect(s.creatures.some((c) => c.name === ELITES.horloger.name)).toBe(true);
    expect(chariotsOf(s).some((v) => v.id === BATTERY.id)).toBe(true);
    // Encore debout, elle repart avec sa prise.
    const spared = structuredClone(s);
    pursuitWon(ctxOf(spared));
    expect(road(spared).event).toBeUndefined();
    expect(road(spared).gains?.at(-1)).toContain(ELITES.horloger.bye);
    const captain = s.creatures.find((c) => c.name === ELITES.horloger.name);
    if (captain) Object.assign(captain, { dead: true, hp: 0 });
    pursuitWon(ctxOf(s));
    expect(road(s).event?.id).toBe('prise-horloger');
    let g = takePrize(s, world);
    g = apply(g, { type: 'roadEvent', option: 'braise' }, world);
    g = apply(g, { type: 'roadEvent' }, world);
    expect(road(g).step).toBe('halt');
    expect(road(g).elite).toBeUndefined();
    const c = facing('meute', depart(), { elite: 'cadence' });
    expect(c.creatures.filter((x) => x.side === 'enemy').every((x) => x.tempHp >= 8)).toBe(true);
    for (const id of Object.keys(ELITES))
      expect(
        ROAD_EVENTS.find((e) => e.id === `prise-${id}`)?.options.filter((o) => o.ok.find),
      ).toHaveLength(2);
  });
});

describe('Racketter un marchand', () => {
  it('sa caisse contre tout le reste, et les suivants le savent', () => {
    let s = depart();
    const to = ahead(trip(s))[0] as Stop;
    to.kind = 'marchand';
    delete to.pursuit;
    s = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
    expect(problem(s, { do: 'extort' })).toBeNull();
    const before = wagonPrice(s, 'forge');
    let g = apply(s, { type: 'roadHalt', act: { do: 'extort' } }, world);
    // Raté avec un point d'héroïsme en poche : on s'y tient.
    if (road(g).fate) g = apply(g, { type: 'roadFate', reroll: false }, world);
    expect(road(g).market).toBeUndefined();
    expect(road(g).rep?.compagnie).toBe(-1);
    expect(road(g).robbed).toBe(1);
    // Un cran pour la Compagnie fâchée, un pour la réputation de bandit.
    expect(wagonPrice(g, 'forge')).toBe(before + 2);
    expect(haltProblem(g, { do: 'extort' })).not.toBeNull();
    expect(EXTORT_DC).toBe(20);
  });
});

describe('Les trois premiers wagons', () => {
  it('trois communs, dans l’ordre choisi, et chacun à bord', () => {
    for (const wagons of [
      ['plateau', 'dortoir', 'tour'],
      ['serre', 'tour', 'citerne'],
      ['citerne', 'plateau', 'serre'],
    ] as const) {
      const s = depart({ wagons });
      expect(wagonsOf(s).map((w) => w.kind)).toEqual(wagons);
      expect(s.survival?.works?.points).toBe(START_WORKS);
      expect(road(s).fuel).toBe(START_FUEL);
      expect(ourGuns(s)).toHaveLength((wagons as readonly string[]).includes('tour') ? 1 : 0);
      const index = worldFor(world, s).maps['route'];
      for (const c of s.creatures)
        if (c.id !== s.survival?.heartId)
          expect(index?.cellAtPos(c.pos)?.walkable, `${wagons.join()} ${c.id}`).toBe(true);
    }
  });

  it('ni peu commun, ni rare, ni deux fois le même : le convoi de toujours', () => {
    for (const wagons of [
      ['forge', 'plateau', 'tour'],
      ['plateau', 'plateau', 'tour'],
      ['plateau'],
    ] as const)
      expect(wagonsOf(depart({ wagons })).map((w) => w.kind)).toEqual(DEFAULT_CONVOY);
  });

  it('ce qu’une victoire ouvre ne se trouve pas avant', () => {
    const locked = UNLOCKS.map((u) => u.id);
    expect(wagonsAround(depart({ locked }))).not.toContain('cage');
    expect(wagonsAround(depart({ locked }))).toContain('catapulte');
    expect(wagonsAround(depart())).toContain('cage');
  });
});

describe('Les degrés', () => {
  it('cinq, chacun une règle et un chapitre', () => {
    expect(Object.keys(DEGREES)).toHaveLength(MAX_DEGREE);
    for (let n = 1; n <= MAX_DEGREE; n++) {
      const s = depart({ degree: n });
      expect(road(s).degree).toBe(n);
    }
  });

  it('1 : un char de plus ; 2 : un mangonneau aux actes II et III ; 3 : plus d’offre', () => {
    expect(road(facing('meute', depart({ degree: 1 }))).extra).toBe(true);
    const two = depart({ degree: 2 });
    expect(arrivalsOf(facing('meute', two)).some((a) => a.id === BATTERY.id)).toBe(false);
    trip(two).act = 2;
    expect(arrivalsOf(facing('meute', two)).some((a) => a.id === BATTERY.id)).toBe(true);
    const three = depart({ degree: 3 });
    expect(trip(three).lead).toBe(START_LEAD - 1);
    expect(noDeal(road(three))).toBe(true);
    expect(isZenith(PURSUITS.find((p) => p.id === 'gabelous') as (typeof PURSUITS)[number])).toBe(
      false,
    );
  });

  it('4 : un miroir sur chaque char vaut un témoin ; 5 : Midi conduit le dernier convoi', () => {
    expect(mirrored(facing('meute', depart({ degree: 3 })))).toBe(false);
    expect(mirrored(facing('meute', depart({ degree: 4 })))).toBe(true);
    const s = depart({ degree: 5 });
    trip(s).act = 3;
    const f = facing('avant', s, { kind: 'col' });
    expect(arrivalsOf(f).some((a) => a.id === LAST_RIDE.id)).toBe(true);
    if (f.combat) f.combat.round = 4;
    const crew = bringIn(ctxOf(f), LAST_RIDE);
    expect(crew.some((c) => c.templateId === 'zenith-midi')).toBe(true);
    const child = roadEventById('fin')?.options.find((o) => o.id === 'enfant');
    expect(child?.needs?.degree).toBe(5);
  });
});

describe('Le classement', () => {
  const base = {
    seed: 1,
    won: false,
    degree: 0,
    act: 1 as const,
    leg: 3,
    fights: 2,
    chariots: 4,
    hero: 'Ost',
    kit: 'ost',
    start: 'postale',
    ending: null,
  };
  it('une Route finie passe devant, puis le degré ; perdue, on compare le chemin fait', () => {
    const won = { ...base, won: true, act: 3 as const, leg: 7, ending: 'La nuit d’en face' };
    const list = [
      { ...base, degree: 5 },
      { ...base, act: 2 as const },
      won,
      { ...won, degree: 1 },
    ].sort(compareRoad);
    expect(list.map((x) => [x.won, x.degree, x.act])).toEqual([
      [true, 1, 3],
      [true, 0, 3],
      [false, 0, 2],
      [false, 5, 1],
    ]);
  });

  it('refuse l’impossible, et lit une partie finie', () => {
    expect(cleanRoadScore(base)).toMatchObject({ leg: 3 });
    expect(cleanRoadScore({ ...base, won: true })).toBeNull();
    expect(cleanRoadScore({ ...base, degree: 9 })).toBeNull();
    expect(cleanRoadScore(null)).toBeNull();
    const s = depart({ degree: 2, wagons: ['tour', 'citerne', 'serre'] });
    expect(roadScore(s)).toBeNull();
    road(s).step = 'over';
    road(s).report = { result: 'lost', text: '', midi: '' };
    expect(cleanRoadScore(roadScore(s))).toMatchObject({
      degree: 2,
      start: 'tour+citerne+serre',
      won: false,
    });
  });
});

describe('L’ordinateur joue jusqu’au bout', () => {
  for (const [id, elite] of [
    ['casse', 'horloger'],
    ['faucheurs', 'brandon'],
    ['meute', 'plein-sud'],
  ] as const)
    it(`${id}, ${elite}, degré 5`, () => {
      let s = depart({ degree: 5 }, false);
      trip(s).act = 2;
      s = facing(id, s, { elite });
      if (road(s).step === 'salvo') s = apply(s, { type: 'roadSalvo' }, world);
      let n = 0;
      while (road(s).step === 'chase' && n++ < 4000)
        s = apply(s, planNextAction(s, worldFor(world, s)), world);
      expect(road(s).step).not.toBe('chase');
      expect(pursuitOf(s)).toBeDefined();
    }, 60000);
});
