/** Rogue Riders, lot 2 : le convoi se compose, se décroche, et s'arrête (27/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  BENCH_X,
  COCHER_GOLD,
  HEAL_GOLD,
  LAST_STAGE,
  PURSUITS,
  FEED_WORKS,
  ROAD_MAP,
  WAGONS,
  addWagon,
  applyIntent,
  arrange,
  guardsMax,
  chariotsOf,
  convoyLayout,
  couplingInReach,
  createRoadState,
  cutLoss,
  driveProblem,
  hurtVehicle,
  kitSpec,
  maxHpOf,
  moodOf,
  newCreature,
  orderForecast,
  orderQuality,
  RIG_WORKS,
  planNextAction,
  roadRound,
  seedState,
  slotName,
  solidity,
  upgrade,
  vehicleAt,
  wagonAct,
  wagonActProblem,
  wagonsOf,
  worldFor,
  templateOf,
  DRILL_GOLD,
} from '../src/index.ts';
import type {
  Creature,
  Ctx,
  GameState,
  HaltAct,
  RoadVehicle,
  WagonKind,
  World,
} from '../src/index.ts';
import { P, apply, arenaWorld, creature } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const ctxOf = (s: GameState, die = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die),
  events: [],
});
function crewed(stage = 0, seed = 5): GameState {
  let s = createRoadState(world, { seed, stage });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  return apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
}
const chase = (seed = 5): GameState => apply(crewed(0, seed), { type: 'roadDepart' }, world);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const wagon = (s: GameState, id: string): RoadVehicle => {
  const v = road(s).vehicles.find((x) => x.id === id);
  if (!v) throw new Error(`pas de ${id}`);
  return v;
};
function turnOf(s: GameState, id: string): GameState {
  if (!s.combat) throw new Error('pas de combat');
  Object.assign(s.combat, { activeId: id, actionsLeft: 3, attacksThisTurn: 0, turnFresh: true });
  return s;
}
/** Fin de poursuite : on est à la halte. */
function halted(): GameState {
  const s = chase();
  if (!s.combat) throw new Error();
  s.combat.round = PURSUITS[0]?.rounds ?? 7;
  for (const c of s.creatures) if (c.side === 'enemy') Object.assign(c, { hp: 0, dead: true });
  road(s).passed = true;
  turnOf(s, 'garde-2');
  return apply(s, { type: 'endTurn', creatureId: 'garde-2' }, world);
}
const deal = (s: GameState, act: HaltAct): GameState => apply(s, { type: 'roadHalt', act }, world);
const refused = (s: GameState, act: HaltAct): string => {
  const r = applyIntent(s, { type: 'roadHalt', act }, world);
  return r.ok ? '' : r.message;
};
const works = (s: GameState): number => s.survival?.works?.points ?? 0;
function rich(s: GameState): GameState {
  if (s.survival?.works) s.survival.works.points = 60;
  s.money = 50000;
  return s;
}

describe('composer le convoi', () => {
  it('six wagons se suivent sans trou, les chars ont une place à côté de chacun', () => {
    const { xs, slots } = convoyLayout(['plateau', 'dortoir', 'tour', 'forge', 'serre', 'cage']);
    expect(xs).toEqual([7, 13, 20, 27, 34, 41]);
    expect(slots).toEqual([2, 8, 15, 22, 29, 36, 43, 50]);
  });
  it('chaque wagon s’attelle, et l’on va à pied d’un bout à l’autre', () => {
    for (const kind of Object.keys(WAGONS) as WagonKind[]) {
      const s = crewed();
      const ctx = ctxOf(s);
      if (!wagonsOf(s).some((w) => w.kind === kind)) addWagon(ctx, kind);
      const w = wagon(s, kind);
      const index = worldFor(world, s).maps[ROAD_MAP];
      if (!index) throw new Error();
      const seen = new Set<string>([`${w.x},9`]);
      const queue = [{ x: w.x, y: 9 }];
      for (let c = queue.shift(); c; c = queue.shift())
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const n = index.cellAt(c.x + dx, c.y + dy, 0);
          const key = `${c.x + dx},${c.y + dy}`;
          if (!n?.walkable || seen.has(key) || vehicleAt(s, n)?.id !== kind) continue;
          seen.add(key);
          queue.push(n);
        }
      const decks = index.def.cells.filter((c) => c.walkable && vehicleAt(s, c)?.id === kind);
      expect(seen.size, kind).toBe(decks.length);
    }
  });
  it('ranger autrement déplace ceux et ce qu’ils portent', () => {
    const s = crewed();
    s.traps = [{ id: 'bati-1', kind: 'caltrops', mapId: ROAD_MAP, pos: P(8, 10) }];
    const servant = creature(s, 'garde-2').pos.x;
    arrange(ctxOf(s), ['tour', 'plateau', 'dortoir']);
    expect(wagonsOf(s).map((w) => [w.id, w.x])).toEqual([
      ['tour', 7],
      ['plateau', 14],
      ['dortoir', 20],
    ]);
    expect(creature(s, 'garde-2').pos.x).toBe(servant - 13);
    expect(creature(s, 'baliste-tour').pos.x).toBe(12);
    expect(s.traps?.[0]?.pos.x).toBe(15);
    expect(creature(s, 'garde-1').pos.x).toBe(BENCH_X);
    expect(slotName(s, 1)).toBe('de la Tour');
  });
  it('les améliorations comptent : fer, rivets, seconde baliste, couchettes', () => {
    const s = crewed();
    const ctx = ctxOf(s);
    upgrade(ctx, 'plateau', 'b');
    expect(wagon(s, 'plateau').hpMax).toBe(110);
    expect(solidity(s, wagon(s, 'plateau'))).toBe(10);
    addWagon(ctx, 'forge');
    upgrade(ctx, 'forge', 'b');
    expect(solidity(s, wagon(s, 'tour'))).toBe(8);
    upgrade(ctx, 'tour', 'a');
    expect(s.creatures.filter((c) => c.structure === 'ballista')).toHaveLength(2);
    expect(guardsMax(s)).toBe(3);
    upgrade(ctx, 'dortoir', 'a');
    expect(guardsMax(s)).toBe(4);
  });
  it('le feu fait double dégât au Dortoir', () => {
    const s = chase();
    hurtVehicle(ctxOf(s), wagon(s, 'dortoir'), 10, 'Le feu', true);
    expect(wagon(s, 'dortoir').hp).toBe(90 - 15);
    hurtVehicle(ctxOf(s), wagon(s, 'tour'), 10, 'Le feu', true);
    expect(wagon(s, 'tour').hp).toBe(70 - 5);
  });
});

describe('décrocher', () => {
  it('à l’attelage, 1 action : tout ce qui suit reste derrière au round suivant', () => {
    const s = turnOf(chase(), 'bram');
    const bram = creature(s, 'bram');
    bram.pos = P(10, 9);
    expect(couplingInReach(s, bram)).toBeUndefined();
    bram.pos = P(12, 9);
    expect(couplingInReach(s, bram)?.id).toBe('dortoir');
    expect(cutLoss(s, wagon(s, 'dortoir')).ours).toContain('Servant');
    const cut = apply(s, { type: 'uncouple', creatureId: 'bram', vehicleId: 'dortoir' }, world);
    expect(cut.combat?.actionsLeft).toBe(2);
    expect(wagon(cut, 'tour').leaving).toBe(2);
    // Chacun a le reste du round pour passer devant.
    creature(cut, 'garde-2').pos = P(9, 10);
    if (cut.combat) cut.combat.round = 2;
    road(cut).order = { round: 1, by: 'garde-1', kind: 'steady' };
    roadRound(ctxOf(cut));
    expect(wagonsOf(cut).map((w) => w.id)).toEqual(['plateau']);
    expect(creature(cut, 'garde-2').dead).toBe(false);
    expect(road(cut).tally.wagons).toHaveLength(2);
  });
  it('un char accroché part avec le wagon', () => {
    const s = chase();
    const v = chariotsOf(s)[0];
    if (!v) throw new Error();
    Object.assign(v, {
      hooked: true,
      slot: 3,
      lane: 'near',
      x: 22,
      y: v.side === 'north' ? 5 : 13,
    });
    expect(cutLoss(s, wagon(s, 'tour')).hooked).toEqual([v.name]);
    Object.assign(wagon(s, 'tour'), { cut: true, leaving: 2 });
    if (s.combat) s.combat.round = 2;
    road(s).order = { round: 1, by: 'garde-1', kind: 'steady' };
    roadRound(ctxOf(s));
    expect(road(s).vehicles.some((x) => x.id === v.id)).toBe(false);
  });
  it('piégé : 1 action et de la ferraille en plus, et il explose au milieu des chars', () => {
    const s = turnOf(chase(), 'bram');
    creature(s, 'bram').pos = P(19, 9);
    creature(s, 'garde-2').pos = P(9, 10);
    const had = works(s);
    const cut = apply(
      s,
      { type: 'uncouple', creatureId: 'bram', vehicleId: 'tour', rig: true },
      world,
    );
    expect(cut.combat?.actionsLeft).toBe(1);
    expect(works(cut)).toBe(had - RIG_WORKS);
    if (cut.combat) cut.combat.round = 2;
    road(cut).order = { round: 1, by: 'garde-1', kind: 'steady' };
    const before = chariotsOf(cut).map((v) => ({ id: v.id, hp: v.hp }));
    roadRound(ctxOf(cut));
    for (const b of before) expect(wagon(cut, b.id).hp).toBeLessThan(b.hp);
    if (s.survival?.works) s.survival.works.points = 0;
    expect(
      applyIntent(s, { type: 'uncouple', creatureId: 'bram', vehicleId: 'tour', rig: true }, world)
        .ok,
    ).toBe(false);
  });
  it('plus aucun wagon : les chars s’en prennent à Grand-Mère, et la poursuite continue', () => {
    let s = turnOf(chase(), 'bram');
    creature(s, 'bram').pos = P(6, 10);
    creature(s, 'aldis').pos = P(4, 8);
    creature(s, s.survival?.heroId ?? '').pos = P(4, 11);
    s = apply(s, { type: 'uncouple', creatureId: 'bram', vehicleId: 'plateau' }, world);
    for (let n = 0; n < 1500 && road(s).step === 'chase'; n++) {
      const r = applyIntent(s, planNextAction(s, worldFor(world, s)), world);
      if (!r.ok) throw new Error(r.message);
      s = r.state;
    }
    expect(road(s).step).not.toBe('chase');
  });
});

describe('la Forge, la Citerne, la Cage', () => {
  function aboard(kind: WagonKind, who = 'bram'): GameState {
    const s = crewed();
    addWagon(ctxOf(s), kind);
    const run = turnOf(apply(s, { type: 'roadDepart' }, world), who);
    creature(run, who).pos = P(wagon(run, kind).x, 9);
    return run;
  }
  it('la Forge rend 15 PV à un wagon, une fois par round, et rattrape celui qui se décrochait', () => {
    const s = aboard('forge');
    expect(wagonActProblem(s, creature(s, 'bram'), 'forge')).toMatch(/abîmé/);
    Object.assign(wagon(s, 'tour'), { hp: 0 });
    const act = { type: 'wagonAct', creatureId: 'bram', wagon: 'forge', targetId: 'tour' } as const;
    const x = apply(s, act, world);
    expect(wagon(x, 'tour').hp).toBe(15);
    expect(x.combat?.actionsLeft).toBe(1);
    expect(wagonActProblem(x, creature(x, 'bram'), 'forge')).toMatch(/déjà servi/);
    Object.assign(wagon(s, 'forge'), { up: 'a' });
    expect(apply(s, act, world).combat?.actionsLeft).toBe(2);
  });
  it('la Citerne éteint une Mèche allumée', () => {
    const s = aboard('citerne');
    const t = world.templates['zenith-meche'];
    if (!t) throw new Error();
    const torch = newCreature(t, 'meche', 'Mèche', ROAD_MAP, P(26, 9), 'poursuite');
    torch.side = 'enemy';
    s.creatures.push(torch);
    road(s).fuses = [{ creatureId: 'meche', at: { x: 27, y: 9 } }];
    const x = apply(
      s,
      { type: 'wagonAct', creatureId: 'bram', wagon: 'citerne', targetId: 'meche' },
      world,
    );
    expect(road(x).fuses).toEqual([]);
  });
  it('la Cage : la bête mord le plus proche, ami compris ; muselée, seulement l’ennemi', () => {
    const s = aboard('cage');
    wagonAct(ctxOf(s), creature(s, 'bram'), 'cage');
    const beast = creature(s, 'bete-cage');
    expect(s.combat?.order).toContain('bete-cage');
    expect(wagonActProblem(s, creature(s, 'bram'), 'cage')).toMatch(/lâchée/);
    turnOf(s, 'bete-cage');
    const plan = planNextAction(s, worldFor(world, s));
    expect(plan).toMatchObject({ type: 'strike', targetId: 'bram' });
    const bitten = applyIntent(s, plan, world);
    expect(bitten.ok).toBe(true);
    wagon(s, 'cage').up = 'a';
    const tame = planNextAction(s, worldFor(world, s));
    expect(tame.type === 'strike' ? tame.targetId : '').not.toBe('bram');
    expect(beast.npcAlly).toBe(true);
  });
});

describe('l’humeur de Grand-Mère', () => {
  const pilot = (s: GameState): Creature => creature(s, 'garde-1');
  it('un ordre réussit toujours, et le répéter l’affaiblit', () => {
    let s = turnOf(chase(), 'garde-1');
    expect(orderQuality(s, pilot(s), 'weave').grade).toBe('normal');
    for (let n = 1; n < 40; n++) {
      const x = apply(
        { ...s, rng: seedState(n) },
        { type: 'drive', creatureId: 'garde-1', order: 'weave' },
        world,
      );
      expect(road(x).order).toMatchObject({ kind: 'weave', grade: 'normal' });
      expect(road(x).order?.failed).toBeUndefined();
      expect(road(x).pace).not.toBe('bolt');
    }
    s = apply(s, { type: 'drive', creatureId: 'garde-1', order: 'weave' }, world);
    if (s.combat) s.combat.round = 2;
    turnOf(s, 'garde-1');
    expect(orderQuality(s, pilot(s), 'weave').grade).toBe('weak');
    expect(driveProblem(s, pilot(s), 'weave')).toBeNull();
    expect(orderQuality(s, pilot(s), 'brake').grade).toBe('normal');
  });
  it('blessée : nerveuse, les ordres lui viennent moins bien mais les écarts sont doublés', () => {
    const s = chase();
    const beast = creature(s, s.survival?.heartId ?? '');
    road(s).beastHp = beast.hp;
    beast.hp -= 12;
    if (s.combat) s.combat.round = 2;
    road(s).order = { round: 1, by: 'garde-1', kind: 'steady' };
    roadRound(ctxOf(s));
    expect(moodOf(s)).toBe('nervous');
    expect(orderQuality(s, pilot(s), 'brake')).toMatchObject({
      grade: 'normal',
      why: ['− Grand-Mère nerveuse'],
    });
    turnOf(s, 'garde-1');
    const wide = orderForecast(s, pilot(s), 'brake').moves;
    const v = chariotsOf(s).find((x) => x.id === wide[0]?.id);
    expect((v?.x ?? 0) - (wide[0]?.x ?? 0)).toBeGreaterThan(8);
  });
  it('tendre, elle améliore un ordre d’un degré, une fois', () => {
    const s = turnOf(chase(), 'garde-1');
    expect(moodOf(s)).toBe('calm');
    road(s).tender = true;
    expect(moodOf(s)).toBe('tender');
    expect(orderQuality(s, pilot(s), 'weave')).toMatchObject({ grade: 'strong', tender: true });
    const x = apply(s, { type: 'drive', creatureId: 'garde-1', order: 'weave' }, world);
    expect(road(x).order?.grade).toBe('strong');
    expect(road(x).tender).toBeUndefined();
  });
});

describe('la halte', () => {
  it('on y arrive avec ses blessures et de la ferraille', () => {
    const s = halted();
    expect(road(s)).toMatchObject({ step: 'halt', stage: 1 });
    expect(s.combat).toBeNull();
    expect(s.survival?.phase).toBe('prep');
    expect(works(s)).toBeGreaterThanOrEqual(6 + (PURSUITS[0]?.loot.works ?? 0));
    expect(road(s).market?.wagons).toHaveLength(3);
    const index = worldFor(world, s).maps[ROAD_MAP];
    for (const c of s.creatures)
      if (!c.dead && !c.structure) expect(index?.cellAtPos(c.pos)?.walkable).toBe(true);
  });
  it('acheter, améliorer, réparer, soigner, ranger : chaque chose a son prix', () => {
    let s = rich(halted());
    const kind = road(s).market?.wagons[0];
    if (!kind) throw new Error();
    s = deal(s, { do: 'buy', wagon: kind });
    expect(works(s)).toBe(60 - WAGONS[kind].cost);
    expect(wagonsOf(s)).toHaveLength(4);
    s = deal(s, { do: 'upgrade', wagon: 'tour', pick: 'b' });
    expect(refused(s, { do: 'upgrade', wagon: 'tour', pick: 'a' })).toMatch(/amélioré/);
    expect(refused(s, { do: 'repair', id: 'tour' })).toMatch(/Rien/);
    wagon(s, 'tour').hp = 5;
    s = deal(s, { do: 'repair', id: 'tour' });
    expect(wagon(s, 'tour').hp).toBeGreaterThanOrEqual(15);
    creature(s, 'bram').hp = 10;
    const [scrap, cash] = [works(s), s.money];
    s = deal(s, { do: 'heal', id: 'bram' });
    expect(creature(s, 'bram').hp).toBe(20);
    expect([works(s), s.money]).toEqual([scrap, cash - 100 * HEAL_GOLD]);
    const ids = wagonsOf(s).map((w) => w.id);
    s = deal(s, { do: 'order', ids: [...ids].reverse() });
    expect(wagonsOf(s).map((w) => w.id)).toEqual([...ids].reverse());
    s.money = 0;
    expect(refused(s, { do: 'heal', id: 'bram' })).toMatch(/po/);
  });
  it('l’or paie les gens, la ferraille nourrit Grand-Mère', () => {
    let s = rich(halted());
    const market = road(s).market;
    if (!market) throw new Error();
    market.offers = [
      { kind: 'man', id: 'garde-archer' },
      { kind: 'drill', rider: 'bram', drill: 'garde' },
      { kind: 'pilot', id: 'cocher-aguerri' },
    ];
    const ac = templateOf(worldFor(world, s), creature(s, 'bram')).ac;
    const cash = s.money;
    s = deal(s, { do: 'hire', index: 1 });
    expect(works(s)).toBe(60);
    expect(s.money).toBe(cash - 100 * DRILL_GOLD);
    expect(templateOf(worldFor(world, s), creature(s, 'bram')).ac).toBe(ac + 1);
    s = deal(s, { do: 'hire', index: 1 });
    expect(creature(s, 'garde-1').templateId).toBe('cocher-aguerri');
    s = deal(s, { do: 'hire', index: 0 });
    expect(s.creatures.filter((c) => c.templateId === 'garde-archer')).toHaveLength(1);
    s = deal(s, { do: 'train' });
    const c = creature(s, 'garde-1');
    expect(c.hp).toBe(maxHpOf(worldFor(world, s), c));
    expect(refused(s, { do: 'train' })).toMatch(/formé/);
    s = deal(s, { do: 'feed' });
    expect(moodOf(s)).toBe('tender');
    expect(works(s)).toBe(60 - FEED_WORKS);
    const rich2 = s.money;
    s = deal(s, { do: 'swap', give: 'gold' });
    expect([s.money, works(s)]).toEqual([rich2 - 800, 61 - FEED_WORKS]);
  });
  it('pilote mort : un cocher se trouve toujours, pour quelques pièces d’or', () => {
    let s = rich(halted());
    const cash = s.money;
    Object.assign(creature(s, 'garde-1'), { dead: true, hp: 0 });
    if (road(s).market) road(s).market!.offers = [{ kind: 'pilot', id: 'cocher' }];
    s = deal(s, { do: 'hire', index: 0 });
    expect(s.money).toBe(cash - 100 * COCHER_GOLD);
    expect(creature(s, 'garde-1').pos.x).toBe(BENCH_X);
  });
  it('les vœux de la Chapelle se paient à la poursuite suivante', () => {
    let s = rich(halted());
    expect(refused(s, { do: 'vow', vow: 'effroi' })).toMatch(/Chapelle/);
    addWagon(ctxOf(s), 'chapelle');
    s = deal(s, { do: 'vow', vow: 'effroi' });
    expect(refused(s, { do: 'vow', vow: 'chair' })).toMatch(/Plus de vœu/);
    s = deal(s, { do: 'leave' });
    expect(road(s).step).toBe('offer');
    s = apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
    expect(s.creatures.filter((c) => c.side === 'enemy').every((c) => c.frightened > 0)).toBe(true);
    expect(creature(s, 'bram').heroPoints).toBe(0);
  });
  it('payer Monseigneur mène à la halte suivante, mais il revient demander plus', () => {
    let s = deal(halted(), { do: 'leave' });
    s = apply(s, { type: 'roadAnswer', answer: 'accept' }, world);
    expect(road(s)).toMatchObject({ step: 'halt', stage: LAST_STAGE, paid: true });
    expect(wagonsOf(s)).toHaveLength(2);
    s = deal(s, { do: 'leave' });
    expect(road(s).step).toBe('offer');
    expect(road(s).parley.count).toBe(2);
    const paid = apply(s, { type: 'roadAnswer', answer: 'accept' }, world);
    expect(road(paid).report?.result).toBe('paid');
    expect(wagonsOf(paid)).toHaveLength(0);
  });
});

describe('une partie entière', () => {
  it('trois poursuites se jouent sans action refusée jusqu’au bilan', () => {
    const steps = new Set<string>();
    for (const [seed, stage] of [
      [1, 0],
      [2, 0],
      [3, 2],
    ] as const) {
      let s = apply(crewed(stage, seed), { type: 'roadDepart' }, world);
      for (let n = 0; n < 6000 && road(s).step !== 'over'; n++) {
        steps.add(`${road(s).stage}${road(s).step}`);
        if (road(s).step === 'offer') {
          s = apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
          continue;
        }
        if (road(s).step === 'halt') {
          s = rich(s);
          for (const c of s.creatures) if (c.side === 'party' && !c.dead) c.hp += 200;
          for (const k of (road(s).market?.wagons ?? []).slice(0, 2))
            if (wagonsOf(s).length < 6) s = deal(s, { do: 'buy', wagon: k });
          s = deal(s, { do: 'leave' });
          continue;
        }
        const plan = planNextAction(s, worldFor(world, s));
        const r = applyIntent(s, plan, world);
        if (!r.ok) throw new Error(`${plan.type} : ${r.message}`);
        s = r.state;
      }
      expect(road(s).step).toBe('over');
    }
    expect(steps.has('2chase')).toBe(true);
    expect(steps.has('1halt')).toBe(true);
  }, 60000);
});
