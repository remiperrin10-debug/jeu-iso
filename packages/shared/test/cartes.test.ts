/** Cartes de survie : village, ponts, crypte ; réglages, construction, ponts coupés, chutes. */
import { describe, expect, it } from 'vitest';
import {
  SURVIVAL_MAPS,
  SURVIVAL_MAP_IDS,
  WORK_POINTS_PER_WAVE,
  WORK_POINTS_START,
  applyCombatIntent,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createSurvivalState,
  createWorld,
  defaultHeroSpec,
  heartReachable,
  isValidFlyStep,
  lightAt,
  newCreature,
  planNextAction,
  pushCreature,
  sees,
  waveRepelled,
  workProblem,
  worldFor,
} from '../src/index.ts';
import type { Creature, GameState, Roller, SurvivalMapId, SurvivalSettings } from '../src/index.ts';
import { P, apply, creature, ctxOf } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());

const PREPARED = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];

const NIGHT: SurvivalSettings = { light: 'night', fog: false, ruined: false };

function run(mapId: SurvivalMapId, settings: Partial<SurvivalSettings> = {}): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: PREPARED,
      mapId,
      settings: { ...NIGHT, ...settings },
    },
    world,
  );
}

function constant(v: number): Roller {
  return {
    get state() {
      return 0;
    },
    die: (sides) => Math.min(v, sides),
    dice: (count, sides) => Array.from({ length: count }, () => Math.min(v, sides)),
  };
}

/** Combat où `first` agit, avec des ennemis en plus. */
function fight(
  s: GameState,
  extra: { id: string; templateId: string; pos: ReturnType<typeof P> }[],
  first: string,
): GameState {
  const added: Creature[] = extra.map((e) => {
    const t = world.templates[e.templateId];
    if (!t) throw new Error(e.templateId);
    const c = newCreature(t, e.id, e.id, s.mapId, e.pos, 'vague-1');
    c.side = 'enemy';
    return c;
  });
  const order = [first, ...added.map((c) => c.id).filter((id) => id !== first)];
  return {
    ...s,
    creatures: [...s.creatures, ...added],
    combat: {
      group: 'vague-1',
      round: 1,
      order,
      initiative: Object.fromEntries(order.map((id, i) => [id, 30 - i])),
      activeId: first,
      actionsLeft: 3,
      attacksThisTurn: 0,
      targetsAttackedThisTurn: [],
      diagonalParity: 0,
      reactionAvailable: {},
      precisionUsedThisRound: {},
      demoralizeImmune: {},
      outcome: null,
      flourishUsed: false,
      acted: [first],
      minion: null,
      lastStrike: null,
      initiativeSkill: {},
    },
  };
}

const mapOfId = (id: SurvivalMapId) => {
  const m = world.maps[id];
  if (!m) throw new Error(id);
  return m;
};

describe('cartes de survie', () => {
  for (const id of SURVIVAL_MAP_IDS) {
    it(`${id} : tout est posé sur du praticable, et chaque arrivée rejoint le cœur`, () => {
      const s = run(id);
      const index = mapOfId(id);
      expect(s.mapId).toBe(id);
      expect(s.survival?.mapId).toBe(id);
      for (const name of ['depart', 'vague-a', 'vague-b', 'vague-c', 'vague-d'])
        expect(index.cellAtPos(index.def.spawns[name] ?? P(-1, -1))?.walkable, name).toBe(true);
      const seen = new Set<string>();
      for (const c of s.creatures) {
        const key = `${c.pos.x},${c.pos.y},${c.pos.layer}`;
        expect(seen.has(key), `${c.id} partage la case ${key}`).toBe(false);
        seen.add(key);
        expect(index.cellAtPos(c.pos)?.walkable, `${c.id} en ${key}`).toBe(true);
      }
      for (const [x, y] of SURVIVAL_MAPS[id].caltrops)
        expect(index.cellAt(x, y, 0)?.walkable, `piège ${x},${y}`).toBe(true);
      for (const [x, y] of SURVIVAL_MAPS[id].guards)
        expect(index.cellAt(x, y, 0)?.walkable, `garde ${x},${y}`).toBe(true);
      expect(heartReachable(s, index)).toBe(true);
    });
  }

  it('la carte se choisit avant la run, pas après', () => {
    const r = applyIntent(
      run('village'),
      {
        type: 'configureHero',
        spec: defaultHeroSpec(),
        prepared: PREPARED,
        mapId: 'crypte',
        settings: NIGHT,
      },
      world,
    );
    expect(r.ok).toBe(false);
  });

  it('crypte : une créature volante ne passe pas par-dessus la roche', () => {
    const crypt = mapOfId('crypte');
    const at = crypt.cellAt(10, 5, 0);
    const rock = crypt.cellAt(10, 4, 0);
    if (!at || !rock) throw new Error('cases');
    expect(isValidFlyStep(at, rock, crypt)).toBe(false);
    const bridges = mapOfId('ponts');
    const bank = bridges.cellAt(7, 18, 0);
    const hole = bridges.cellAt(8, 18, 0);
    if (!bank || !hole) throw new Error('cases');
    expect(isValidFlyStep(bank, hole, bridges)).toBe(true);
  });
});

describe('réglages', () => {
  it('jour : tout est éclairé dehors, jamais dans la crypte', () => {
    const at = (s: GameState, x: number, y: number) => lightAt(s, world, s.mapId, P(x, y));
    expect(at(run('village'), 12, 31)).toBe(0);
    expect(at(run('village', { light: 'day' }), 12, 31)).toBe(2);
    expect(run('crypte', { light: 'day', fog: true }).survival?.settings).toEqual(NIGHT);
  });

  it('brume : à plus de 30 ft, on est masqué', () => {
    const near = [{ id: 'g', templateId: 'goblin-warrior', pos: P(18, 23) }];
    const far = [{ id: 'g', templateId: 'goblin-warrior', pos: P(18, 30) }];
    const look = (fog: boolean, e: typeof near) => {
      const s = fight(run('village', { light: 'day', fog }), e, 'g');
      const hero = creature(s, s.survival?.heroId ?? '');
      return sees(s, worldFor(world, s), hero, creature(s, 'g'));
    };
    expect(look(true, near)).toBe(look(false, near));
    expect(look(true, far)).toBeLessThan(look(false, far));
  });

  it('en ruine : il manque des ouvrages, jamais le cœur', () => {
    const count = (s: GameState) =>
      s.creatures.filter((c) => c.structure && c.structure !== 'heart').length;
    for (const id of SURVIVAL_MAP_IDS) {
      const s = run(id, { ruined: true });
      expect(count(s)).toBeLessThan(count(run(id)));
      expect(s.creatures.some((c) => c.id === s.survival?.heartId)).toBe(true);
    }
  });
});

describe('construction', () => {
  it('poser puis reprendre : les pièces partent et reviennent', () => {
    let s = run('village');
    expect(s.survival?.works?.points).toBe(WORK_POINTS_START);
    s = apply(s, { type: 'buildWork', kind: 'palisade', pos: P(12, 13) }, world);
    s = apply(s, { type: 'buildWork', kind: 'caltrops', pos: P(23, 13) }, world);
    expect(s.survival?.works?.points).toBe(WORK_POINTS_START - 3);
    expect(applyIntent(s, { type: 'buildWork', kind: 'barricade', pos: P(12, 13) }, world).ok).toBe(
      false,
    );
    s = apply(s, { type: 'removeWork', pos: P(12, 13) }, world);
    s = apply(s, { type: 'removeWork', pos: P(23, 13) }, world);
    expect(s.survival?.works).toEqual({ points: WORK_POINTS_START, placed: [] });
    // Les ouvrages de la carte ne se reprennent pas.
    expect(applyIntent(s, { type: 'removeWork', pos: P(17, 8) }, world).ok).toBe(false);
  });

  it('un brasero construit éclaire', () => {
    let s = run('crypte');
    expect(lightAt(s, world, 'crypte', P(13, 13))).toBeLessThan(2);
    s = apply(s, { type: 'buildWork', kind: 'brazier', pos: P(12, 14) }, world);
    expect(lightAt(s, world, 'crypte', P(13, 13))).toBe(2);
  });

  it('refus : près d’une arrivée, en combat, ou si plus aucun chemin ne reste', () => {
    let s = run('crypte');
    expect(workProblem(s, world, 'barricade', P(5, 9))).toMatch(/arrivée/);
    expect(workProblem(s, world, 'barricade', P(0, 0))).toMatch(/sol/);
    // Tous les couloirs fermés par des braseros : le dernier est refusé, pas en barricade.
    s = { ...s, survival: { ...s.survival!, works: { points: 40, placed: [] } } };
    const [last, ...rest] = [P(14, 10), P(20, 10), P(21, 10), P(14, 25), P(15, 25), P(20, 25)];
    for (const p of [...rest, P(21, 25), P(10, 17), P(10, 18), P(25, 17), P(25, 18), P(15, 10)])
      s = apply(s, { type: 'buildWork', kind: 'brazier', pos: p }, world);
    expect(workProblem(s, world, 'brazier', last!)).toMatch(/chemin/);
    expect(workProblem(s, world, 'barricade', last!)).toBeNull();
    const busy = fight(run('village'), [], 'fenn');
    expect(workProblem(busy, world, 'barricade', P(12, 13))).toMatch(/entre les vagues/);
  });

  it('après une vague : quatre pièces de plus, et l’ouvrage détruit est réparé', () => {
    let s = run('village');
    s = apply(s, { type: 'buildWork', kind: 'barricade', pos: P(12, 13) }, world);
    s.survival!.wave = 1;
    const ctx = ctxOf(worldFor(world, s), s, constant(10));
    creature(ctx.s, 'bati-1').dead = true;
    waveRepelled(ctx, 'vague-1');
    expect(creature(ctx.s, 'bati-1').dead).toBe(false);
    expect(ctx.s.survival?.works?.points).toBe(WORK_POINTS_START - 1 + WORK_POINTS_PER_WAVE);
  });
});

describe('ravin et ponts', () => {
  const hero = (s: GameState) => creature(s, s.survival?.heroId ?? '');

  it('repoussé dans le vide : Réflexes pour se rattraper, sinon 30 dégâts', () => {
    const s = fight(
      run('ponts'),
      [
        { id: 'ogre', templateId: 'orc-warchief', pos: P(7, 19) },
        { id: 'gob', templateId: 'goblin-warrior', pos: P(7, 20) },
      ],
      'ogre',
    );
    hero(s).pos = P(6, 19);
    const fall = ctxOf(worldFor(world, s), s, constant(1));
    pushCreature(fall, hero(fall.s), creature(fall.s, 'ogre'), 5);
    const ogre = creature(fall.s, 'ogre');
    expect(ogre.hp).toBe(Math.max(0, creature(s, 'ogre').hp - 30));
    expect(ogre.prone).toBe(true);
    expect(mapOfId('ponts').cellAtPos(ogre.pos)?.walkable).toBe(true);
    const grab = ctxOf(worldFor(world, s), s, constant(20));
    pushCreature(grab, hero(grab.s), creature(grab.s, 'ogre'), 5);
    expect(creature(grab.s, 'ogre').hp).toBe(creature(s, 'ogre').hp);
    expect(creature(grab.s, 'ogre').pos).toEqual(P(7, 19));
  });

  it('couper un pont : qui est dessus tombe, le pont est barré puis retendu', () => {
    let s = fight(
      run('ponts'),
      [
        { id: 'gob', templateId: 'goblin-warrior', pos: P(17, 9, 1) },
        { id: 'loin', templateId: 'goblin-warrior', pos: P(30, 30) },
      ],
      'x',
    );
    const id = s.survival?.heroId ?? '';
    hero(s).pos = P(16, 13);
    s.combat!.activeId = id;
    s.combat!.order = [id, 'gob', 'loin'];
    s.combat!.actionsLeft = 3;
    const ctx = ctxOf(worldFor(world, s), s, constant(1));
    expect(() =>
      applyCombatIntent(ctx, { type: 'cutBridge', creatureId: id, bridgeId: 'est' }),
    ).toThrow();
    applyCombatIntent(ctx, { type: 'cutBridge', creatureId: id, bridgeId: 'nord' });
    s = ctx.s;
    expect(creature(s, 'gob').dead).toBe(true);
    expect(s.creatures.filter((c) => c.structure === 'gap')).toHaveLength(4);
    // Les trois autres arrivées gardent un chemin (les berges se rejoignent).
    expect(heartReachable(s, mapOfId('ponts'))).toBe(true);
  });
});

describe('vague qui s’éternise', () => {
  it('après 20 rounds, un garde enfermé ouvre la porte et sort', () => {
    const wolf = [{ id: 'loup', templateId: 'wolf', pos: P(21, 20) }];
    const s = fight(run('ponts'), wolf, 'garde-1');
    s.combat!.order = ['garde-1', 'loup'];
    creature(s, 'garde-1').pos = P(17, 18);
    creature(s, 'porte-donjon').doorOpen = false;
    const plays = (round: number): string[] => {
      let t: GameState = { ...s, combat: { ...s.combat!, round } };
      const out: string[] = [];
      while (t.combat?.activeId === 'garde-1' && out.length < 8) {
        const plan = planNextAction(t, worldFor(world, t));
        out.push(plan.type);
        if (plan.type === 'endTurn') break;
        t = apply(t, plan, world);
      }
      return out;
    };
    expect(plays(5)).not.toContain('door');
    expect(plays(21)).toContain('door');
  });
});
