/** L'Escalier des Rois : mécanismes une fois par vague, passage muré qui cède à la vague 6. */
import { describe, expect, it } from 'vitest';
import {
  EVENTS,
  SURVIVAL_MAPS,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  damagedWorks,
  defaultHeroSpec,
  drawSides,
  enemyRoutes,
  eventFits,
  heartReachable,
  leverHits,
  leverReady,
  newCreature,
  passageNote,
  planNextAction,
  sideName,
  waveRepelled,
  worldFor,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { P, apply, creature, ctxOf } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const map = SURVIVAL_MAPS.escalier;
const index = world.maps['escalier']!;

function start(challenger = true, seed = 5): GameState {
  return apply(
    createSurvivalState(world, { seed, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [],
      mapId: 'escalier',
      settings: {
        light: 'night',
        fog: false,
        ruined: false,
        ...(challenger ? { challenger } : {}),
      },
    },
    world,
  );
}

/** Vague en cours : des guerriers gobelins sur ces cases, `first` agit. */
function fight(cells: [number, number][], first: string): GameState {
  const s = apply(start(), { type: 'nextWave' }, world);
  s.creatures = s.creatures.filter((c) => c.side !== 'enemy');
  const foes = cells.map(([x, y], i) => {
    const c = newCreature(
      world.templates['orc-warrior'] ?? world.templates['goblin-warrior']!,
      `e${i}`,
      `E${i}`,
      'escalier',
      P(x, y),
      'vague-1',
    );
    c.side = 'enemy';
    return c;
  });
  s.creatures.push(...foes);
  const order = [first, ...foes.map((c) => c.id)];
  Object.assign(s.combat!, { order, activeId: first, actionsLeft: 3, turnFresh: true });
  s.combat!.initiative = Object.fromEntries(order.map((id, i) => [id, 30 - i]));
  return s;
}

const repel = (s: GameState, wave: number): GameState => {
  const ctx = ctxOf(worldFor(world, s), s, createRoller(3));
  ctx.s.survival!.wave = wave;
  ctx.s.survival!.phase = 'fight';
  waveRepelled(ctx, `vague-${wave}`);
  return ctx.s;
};

describe('l’escalier', () => {
  it('les marches sont en terrain difficile et se resserrent, du bas vers le trône', () => {
    const width = (y: number): number =>
      index.def.cells.filter((c) => c.y === y && c.stairs && c.walkable && c.x >= 9 && c.x <= 26)
        .length;
    expect([25, 17, 11].map(width)).toEqual([14, 8, 4]);
    for (const c of index.def.cells)
      if (c.stairs && c.y > 9) expect(c.terrain, `${c.x},${c.y}`).toBe('difficult');
  });

  it('la boule : 2 actions, une fois par vague, amis compris ; remontée après la vague', () => {
    const s = fight(
      [
        [16, 17],
        [18, 20],
        [3, 30],
      ],
      'fenn',
    );
    const hero = s.survival!.heroId;
    s.combat!.activeId = hero;
    s.combat!.order[0] = hero;
    creature(s, hero).pos = P(17, 13);
    const guard = s.creatures.find((c) => c.npcAlly)!;
    guard.pos = P(17, 22);
    expect(
      leverHits(s, map.levers![0]!)
        .map((c) => c.id)
        .sort(),
    ).toEqual(['e0', 'e1', guard.id].sort());
    const t = apply(s, { type: 'pullLever', creatureId: hero, leverId: 'boule' }, world);
    expect(t.combat!.actionsLeft).toBe(1);
    expect(leverReady(creature(t, 'boule'))).toBe(false);
    expect(creature(t, 'e2').hp).toBe(creature(s, 'e2').hp);
    expect(['e0', 'e1'].some((id) => creature(t, id).hp < creature(s, id).hp)).toBe(true);
    t.combat!.actionsLeft = 3;
    const again = applyIntent(t, { type: 'pullLever', creatureId: hero, leverId: 'boule' }, world);
    expect(again.ok).toBe(false);
    expect(leverReady(creature(repel(t, 1), 'boule'))).toBe(true);
  });

  it('trop loin : refusé ; un mécanisme ne se frappe pas et ne s’abîme pas', () => {
    const s = fight([[16, 17]], 'e0');
    const hero = s.survival!.heroId;
    s.combat!.activeId = hero;
    s.combat!.order.push(hero);
    creature(s, hero).pos = P(12, 13);
    expect(
      applyIntent(s, { type: 'pullLever', creatureId: hero, leverId: 'boule' }, world).ok,
    ).toBe(false);
    expect(damagedWorks(s, world)).toEqual([]);
    s.combat!.activeId = 'e0';
    const plan = planNextAction(s, worldFor(world, s));
    expect('targetId' in plan ? plan.targetId : null).not.toBe('boule');
  });

  it('un garde posté à côté la pousse tout seul, mais jamais sur un allié', () => {
    const s = fight(
      [
        [16, 17],
        [18, 20],
      ],
      'x',
    );
    const guard = s.creatures.find((c) => c.npcAlly && c.pos.x === 18 && c.pos.y === 13)!;
    s.combat!.activeId = guard.id;
    s.combat!.order[0] = guard.id;
    expect(planNextAction(s, worldFor(world, s))).toMatchObject({
      type: 'pullLever',
      leverId: 'boule',
    });
    creature(s, s.survival!.heroId).pos = P(17, 21);
    expect(planNextAction(s, worldFor(world, structuredClone(s))).type).not.toBe('pullLever');
  });
});

describe('le passage muré', () => {
  it('fermé jusqu’à la vague 5 : ni arrivée ni trajet par l’ouest', () => {
    const s = start();
    expect(s.creatures.filter((c) => c.structure === 'seal')).toHaveLength(2);
    expect(heartReachable(s, index)).toBe(true);
    for (let seed = 1; seed < 20; seed++)
      for (const wave of [1, 5])
        expect(drawSides(ctxOf(world, s, createRoller(seed)), wave)).not.toContain('vague-d');
  });

  it('annoncé deux vagues avant, il cède après la vague 5 et sert dès la 6e, jamais seul', () => {
    expect(passageNote(start())).toBeNull();
    expect(passageNote(repel(start(), 3))).toMatch(/fissure/);
    const s = repel(start(), 5);
    expect(passageNote(s)).toMatch(/effondré/);
    expect(s.creatures.some((c) => c.structure === 'seal')).toBe(false);
    expect(sideName(s, world, 'vague-d')).toBe('ouest');
    for (let seed = 1; seed < 20; seed++)
      expect(drawSides(ctxOf(world, s, createRoller(seed)), 6)[1]).toBe('vague-d');
    s.survival!.threats = null;
    s.survival!.nextSides = ['vague-d'];
    const [route] = enemyRoutes(s, world);
    expect(route?.path.some((p) => p.x === 8 && (p.y === 12 || p.y === 13))).toBe(true);
  });

  it('trois événements propres à l’escalier', () => {
    const own = (id: 'escalier'): string[] =>
      EVENTS.filter((e) => e.mapId === id && eventFits(start(), e, 1)).map((e) => e.id);
    expect(own('escalier').sort()).toEqual(['forge-froide', 'marche-gravee', 'trone-vide']);
  });
});
