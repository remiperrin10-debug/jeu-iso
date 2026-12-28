/** Survie, étape D : bélier, échelles, catapulte et baliste. */
import { describe, expect, it } from 'vitest';
import {
  CATAPULT_DC,
  SIEGE_FROM,
  SURVIVAL_MAPS,
  abandonEngines,
  applyIntent,
  ballistaLoaded,
  reloadLeft,
  buildHeroTemplate,
  buildTestMaps,
  catapultRound,
  climbOptions,
  createRoller,
  createSurvivalState,
  createWorld,
  defaultHeroSpec,
  evaluateBallista,
  hasLadder,
  inOmen,
  newCreature,
  planNextAction,
  pushCreature,
  rollEngines,
  threatDef,
  wearWorks,
  workProblem,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, SurvivalMapId } from '../src/index.ts';
import { P, apply, creature, ctxOf, launchWave } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const prepared = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];

function start(mapId: SurvivalMapId = 'fortin'): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared,
      mapId,
      settings: { light: 'day', fog: false, ruined: false },
    },
    world,
  );
}

/** Vague lancée, avec seulement les ennemis donnés ; `first` agit, 3 actions. */
function siege(
  foes: { id: string; templateId: string; pos: ReturnType<typeof P> }[],
  first: string,
  s0 = start(),
): Ctx {
  const s = launchWave(s0, world);
  s.creatures = s.creatures.filter((c) => c.side !== 'enemy');
  for (const f of foes) {
    const c = newCreature(world.templates[f.templateId]!, f.id, f.id, s.mapId, f.pos, 'vague-1');
    c.side = 'enemy';
    s.creatures.push(c);
  }
  const order = [first, ...s.creatures.filter((c) => !c.structure).map((c) => c.id)];
  s.combat!.order = [...new Set(order)];
  s.combat!.activeId = first;
  s.combat!.actionsLeft = 3;
  s.combat!.attacksThisTurn = 0;
  return ctxOf(worldFor(world, s), s, createRoller(7));
}

/** Joue le tour de la créature active avec l'IA ; renvoie les types d'action. */
function turn(s0: GameState): { s: GameState; did: string[] } {
  let s = s0;
  const id = s.combat!.activeId;
  const did: string[] = [];
  while (s.combat?.activeId === id && did.length < 10) {
    const plan = planNextAction(s, worldFor(world, s));
    did.push(plan.type);
    s = apply(s, plan, world);
  }
  return { s, did };
}

const GOBLIN = { id: 'gob', templateId: 'goblin-warrior', pos: P(2, 2) };

describe('engins ennemis', () => {
  it('tirage : pas avant la vague 3, pas de catapulte sous terre, échelles s’il y a une palissade', () => {
    const kinds = (map: SurvivalMapId): Set<string> => {
      const out = new Set<string>();
      for (let seed = 1; seed < 80; seed++) {
        const s = start(map);
        const ctx = ctxOf(world, s, createRoller(seed));
        expect(rollEngines(ctx, SIEGE_FROM - 1, 3)).toEqual([]);
        for (const e of rollEngines(ctx, 6, 3)) out.add(e);
      }
      return out;
    };
    expect([...kinds('fortin')].sort()).toEqual(['catapult', 'ladders', 'ram']);
    expect([...kinds('village')].sort()).toEqual(['catapult', 'ram']);
    expect([...kinds('crypte')]).toEqual(['ram']);
  });

  it('les engins prennent la place d’une partie des ennemis, et arrivent avec la vague', () => {
    const threat = { themeId: 'orques', danger: 2 as const, bonus: null };
    const plain = threatDef(6, threat);
    const armed = threatDef(6, { ...threat, engines: ['ram', 'catapult', 'ladders'] });
    expect(armed.budget).toBeLessThan(plain.budget);
    expect(armed.budget).toBeGreaterThanOrEqual(plain.budget / 2);
    const s = start();
    s.survival!.wave = 5;
    s.survival!.threats = [{ ...threat, engines: ['ram', 'catapult', 'ladders'] }];
    s.survival!.nextThreat = 0;
    const t = apply(s, { type: 'nextWave' }, world);
    const ids = t.creatures.map((c) => c.templateId);
    expect(ids).toContain('belier');
    expect(ids).toContain('catapulte');
    expect(t.survival!.siege!.ladders).toBe(2);
  });

  it('bélier : une charge par tour contre un ouvrage, jamais un défenseur', () => {
    const s0 = start();
    const gate = s0.creatures.find((c) => c.structure === 'gate' && c.id !== 'poterne')!;
    const [dx, dy] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ].find(
      ([x, y]) =>
        !SURVIVAL_MAPS.fortin.walls({ x: gate.pos.x + x!, y: gate.pos.y + y! }) &&
        world.maps['fortin']!.cellsAt(gate.pos.x + x!, gate.pos.y + y!).some((c) => c.walkable),
    )!;
    const cell = world.maps['fortin']!.cellsAt(gate.pos.x + dx!, gate.pos.y + dy!).find(
      (c) => c.walkable,
    )!;
    const ctx = siege(
      [{ id: 'ram', templateId: 'belier', pos: P(cell.x, cell.y, cell.layer) }, GOBLIN],
      'ram',
      s0,
    );
    const { did } = turn(ctx.s);
    expect(did).toEqual(['strike', 'endTurn']);
  });

  it('bélier : loin, il avance vers un ouvrage', () => {
    for (const map of ['fortin', 'village', 'ponts', 'crypte', 'escalier'] as const) {
      const at = world.maps[map]!.def.spawns['vague-a']!;
      const ctx = siege([{ id: 'ram', templateId: 'belier', pos: at }, GOBLIN], 'ram', start(map));
      if (map === 'crypte' || map === 'escalier')
        for (const c of ctx.s.creatures) if (c.structure === 'door') c.doorOpen = false;
      const { did } = turn(ctx.s);
      expect(did[0], map).toBe('stride');
    }
  });

  it('catapulte : annonce au round pair, frappe au suivant ; double contre les ouvrages', () => {
    const ctx = siege([{ id: 'cat', templateId: 'catapulte', pos: P(3, 3) }, GOBLIN], 'gob');
    const s = ctx.s;
    s.combat!.round = 2;
    catapultRound(ctx);
    const shot = s.survival!.siege!.shots![0]!;
    expect(shot.cells.length).toBeGreaterThan(4);
    const at = shot.cells[0]!;
    expect(inOmen(s, at)).toBe(true);
    // Un garde et une barricade dans la zone, le cœur aussi : lui ne craint rien.
    const guard = s.creatures.find((c) => c.npcAlly)!;
    const heart = creature(s, s.survival!.heartId);
    const wall = s.creatures.find((c) => c.structure === 'palisade')!;
    for (const c of s.creatures) if (c !== guard && c !== wall && c !== heart) c.pos = P(1, 1);
    guard.pos = P(at.x, at.y);
    wall.pos = P(shot.cells[1]!.x, shot.cells[1]!.y);
    heart.pos = P(shot.cells[2]!.x, shot.cells[2]!.y);
    guard.hp = 20;
    ctx.dice = { state: 0, die: () => 2, dice: (n) => Array.from({ length: n }, () => 5) };
    s.combat!.round = 3;
    const [hpWall, hpHeart] = [wall.hp, heart.hp];
    catapultRound(ctx);
    expect(CATAPULT_DC).toBeGreaterThan(12);
    // 3d6 = 15 : le garde rate ; la palissade subit 30 − 10 de Solidité.
    expect(guard.hp).toBeLessThanOrEqual(5);
    expect(wall.hp).toBe(hpWall - 20);
    expect(heart.hp).toBe(hpHeart);
    expect(s.survival!.siege!.shots).toEqual([]);
  });

  it('après le 30e round, les ouvrages s’usent ; jamais le cœur', () => {
    const ctx = siege([GOBLIN], 'gob');
    const s = ctx.s;
    const wall = s.creatures.find((c) => c.structure === 'palisade')!;
    const heart = creature(s, s.survival!.heartId);
    const [hpWall, hpHeart] = [wall.hp, heart.hp];
    s.combat!.round = 30;
    wearWorks(ctx);
    expect(wall.hp).toBe(hpWall);
    for (let r = 31; r < 40; r++) {
      s.combat!.round = r;
      wearWorks(ctx);
    }
    expect(wall.dead).toBe(true);
    expect(heart.hp).toBe(hpHeart);
  });

  it('engins sans servants : abandonnés, la vague est repoussée', () => {
    const ctx = siege(
      [{ id: 'ram', templateId: 'belier', pos: P(3, 3) }, GOBLIN],
      start().survival!.heroId,
    );
    abandonEngines(ctx);
    expect(creature(ctx.s, 'ram').dead).toBe(false);
    creature(ctx.s, 'gob').dead = true;
    creature(ctx.s, 'gob').hp = 0;
    const r = apply(ctx.s, { type: 'endTurn', creatureId: ctx.s.combat!.activeId }, world);
    expect(r.combat).toBeNull();
    expect(r.survival!.phase).toBe('prep');
  });
});

describe('échelles', () => {
  /** Une palissade du fortin, la case dehors et la case dedans. */
  function wallSpot(s: GameState): { wall: Creature; out: ReturnType<typeof P> } {
    const index = world.maps['fortin']!;
    for (const wall of s.creatures) {
      if (wall.structure !== 'palisade') continue;
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const) {
        const out = index.cellAt(wall.pos.x + dx, wall.pos.y + dy, 0);
        const inn = index.cellAt(wall.pos.x - dx, wall.pos.y - dy, 0);
        if (out?.walkable && inn?.walkable && !SURVIVAL_MAPS.fortin.walls(out))
          return { wall, out: P(out.x, out.y) };
      }
    }
    throw new Error('aucune palissade accessible');
  }

  it('dressée puis montée sans jet ; renversée, le grimpeur tombe', () => {
    const { wall, out } = wallSpot(start());
    const ctx = siege([{ id: 'gob', templateId: 'goblin-warrior', pos: out }], 'gob');
    let s = ctx.s;
    s.survival!.siege = { ladders: 1 };
    s = apply(s, { type: 'raiseLadder', creatureId: 'gob', structureId: wall.id }, world);
    expect(hasLadder(s, wall.id)).toBe(true);
    expect(s.survival!.siege!.ladders).toBe(0);
    const up = climbOptions(s, world, creature(s, 'gob')).find((o) => o.kind === 'ladder')!;
    expect(up.dc).toBe(0);
    s = apply(s, { type: 'climb', creatureId: 'gob', to: up.to }, world);
    expect(creature(s, 'gob').climb!.progressFeet).toBe(10);
    // Un garde, dedans, la renverse.
    const guard = s.creatures.find((c) => c.npcAlly)!;
    guard.pos = { ...up.to };
    s.combat!.activeId = guard.id;
    s.combat!.actionsLeft = 3;
    const { did } = turn(s);
    expect(did[0]).toBe('dropLadder');
    s = apply(s, { type: 'dropLadder', creatureId: guard.id, structureId: wall.id }, world);
    const gob = creature(s, 'gob');
    expect(gob.climb).toBeUndefined();
    expect(gob.prone || gob.dead).toBe(true);
    expect(hasLadder(s, wall.id)).toBe(false);
  });

  it('l’ordinateur dresse une échelle quand il ne peut pas passer', () => {
    const { wall, out } = wallSpot(start());
    const ctx = siege([{ id: 'orc', templateId: 'orc-scrapper', pos: out }], 'orc');
    ctx.s.survival!.siege = { ladders: 2 };
    // Portes et barricades intactes : pas de chemin libre.
    const { did, s } = turn(ctx.s);
    expect(did).toContain('raiseLadder');
    expect(hasLadder(s, wall.id)).toBe(true);
  });
});

describe('baliste', () => {
  function withBallista(): { ctx: Ctx; guard: Creature; id: string } {
    let s = start('ponts');
    const g = s.creatures.find((c) => c.npcAlly)!;
    const spot = [P(g.pos.x + 1, g.pos.y), P(g.pos.x, g.pos.y - 1), P(g.pos.x - 1, g.pos.y)].find(
      (p) => !workProblem(s, world, 'ballista', p),
    )!;
    s = apply(s, { type: 'buildWork', kind: 'ballista', pos: spot }, world);
    expect(s.survival!.works!.points).toBe(7);
    const ctx = siege(
      [{ id: 'gob', templateId: 'orc-veteran', pos: P(spot.x, spot.y - 4) }],
      g.id,
      s,
    );
    return { ctx, guard: creature(ctx.s, g.id), id: 'bati-1' };
  }

  it('un garde la sert : il tire puis recharge', () => {
    const { ctx, guard, id } = withBallista();
    // Cible en vue, à découvert.
    const index = world.maps['ponts']!;
    const foe = creature(ctx.s, 'gob');
    const b = creature(ctx.s, id);
    const cell = index.def.cells.find(
      (c) =>
        c.walkable &&
        !ctx.s.creatures.some((x) => x.pos.x === c.x && x.pos.y === c.y) &&
        evaluateBallista(
          {
            ...ctx.s,
            creatures: ctx.s.creatures.map((x) =>
              x.id === 'gob' ? { ...x, pos: P(c.x, c.y, c.layer) } : x,
            ),
          },
          ctx.world,
          guard,
          b,
          { ...foe, pos: P(c.x, c.y, c.layer) },
        ).possible,
    )!;
    foe.pos = P(cell.x, cell.y, cell.layer);
    const { s, did } = turn(ctx.s);
    // Un tir, puis deux des trois actions de recharge.
    expect(did.slice(0, 3)).toEqual(['fireBallista', 'reloadBallista', 'reloadBallista']);
    expect(ballistaLoaded(creature(s, id))).toBe(false);
    expect(reloadLeft(s, creature(s, id))).toBe(1);
  });

  it('refus : déchargée, trop loin, ou plus de deux', () => {
    const { ctx, guard, id } = withBallista();
    creature(ctx.s, id).unloaded = ['baliste'];
    const shoot = (s: GameState) =>
      applyIntent(
        s,
        { type: 'fireBallista', creatureId: guard.id, ballistaId: id, targetId: 'gob' },
        world,
      );
    expect(shoot(ctx.s).ok).toBe(false);
    creature(ctx.s, id).unloaded = [];
    guard.pos = P(13, 13);
    expect(shoot(ctx.s).ok).toBe(false);
    const s = start('village');
    s.survival!.works = { points: 40, placed: [] };
    let t = apply(s, { type: 'buildWork', kind: 'ballista', pos: P(12, 14) }, world);
    t = apply(t, { type: 'buildWork', kind: 'ballista', pos: P(23, 14) }, world);
    expect(workProblem(t, world, 'ballista', P(16, 20))).toMatch(/2 balistes/);
  });

  it('un bélier repoussé dans le ravin est détruit', () => {
    const ctx = siege(
      [{ id: 'ram', templateId: 'belier', pos: P(7, 19) }, GOBLIN],
      'gob',
      start('ponts'),
    );
    const hero = creature(ctx.s, ctx.s.survival!.heroId);
    hero.pos = P(6, 19);
    pushCreature(ctx, hero, creature(ctx.s, 'ram'), 5);
    expect(creature(ctx.s, 'ram').dead).toBe(true);
  });
});
