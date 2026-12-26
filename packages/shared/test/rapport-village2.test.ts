/** Test joueur 2 (village, 26/12/2026) : corrections et réglages demandés par Rémi. */
import { describe, expect, it } from 'vitest';
import {
  MAX_GUARDS,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  companionTemplateId,
  createSurvivalState,
  createWorld,
  defaultHeroSpec,
  grantReward,
  guardRoom,
  guardWarning,
  guardsIn,
  maxHpOf,
  planNextAction,
  survivalMapOf,
  worldFor,
} from '../src/index.ts';
import type { Ctx, GameState, Reward } from '../src/index.ts';
import { P, apply, ctxOf } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world = createWorld(buildTestMaps());

function start(challenger = false): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [],
      mapId: 'fortin',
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
const live = (s: GameState): Ctx => ({ ...ctxOf(worldFor(world, s), s, constantRoller(10)), s });
const guards = (s: GameState): number => s.creatures.filter((c) => c.npcAlly && !c.dead).length;
const recruits = (qty: number): Reward => ({
  kind: 'reinforcement',
  id: 'garde',
  qty,
  label: `${qty} recrues`,
  description: '',
});

describe('garnison pleine', () => {
  it('prévient avant, puis loge qui peut l’être et paie le reste', () => {
    const s = start();
    const room = MAX_GUARDS - guards(s);
    expect(guardWarning(s, room)).toBeNull();
    expect(guardWarning(s, room + 1)).toMatch(/10 po/);
    expect(guardRoom(s, room + 1)).toEqual({ join: room, over: 1 });
    const money = s.money;
    grantReward(live(s), recruits(room + 1), 'Essai');
    expect(guards(s)).toBe(MAX_GUARDS);
    expect(s.money - money).toBe(1000);
    expect(guardWarning(s, 2)).toMatch(/pleine/);
    grantReward(live(s), recruits(2), 'Essai');
    expect(guards(s)).toBe(MAX_GUARDS);
    expect(s.money - money).toBe(3000);
  });

  it('compte les gardes d’un lot', () => {
    expect(guardsIn({ ...recruits(2), more: [{ id: 'pieces', qty: 5 }] })).toBe(2);
    expect(guardsIn(null)).toBe(0);
  });
});

describe('les gardes contournent nos pièges', () => {
  it('ne marchent sur aucune chausse-trappe, même sur le chemin le plus court', () => {
    const s = start();
    const fight = applyIntent(s, { type: 'nextWave' }, world);
    if (!fight.ok) throw new Error(fight.message);
    const st = fight.state;
    const guard = st.creatures.find((c) => c.npcAlly)!;
    const foe = st.creatures.find((c) => c.side === 'enemy')!;
    st.creatures = st.creatures.filter(
      (c) => c.structure || c.id === guard.id || c.id === foe.id || c.id === st.survival!.heroId,
    );
    // Un garde sans arbalète : il doit marcher pour frapper.
    guard.templateId = companionTemplateId('bram', 3);
    // Une bande dégagée de la cour : cinq cases de long, trois de haut.
    const index = world.maps[guard.mapId]!;
    const free = (x: number, y: number): boolean => {
      const c = index.cellAt(x, y, 0);
      return (
        !!c?.walkable &&
        survivalMapOf(st).walls(c) &&
        !st.creatures.some((k) => !k.dead && k.pos.x === x && k.pos.y === y)
      );
    };
    let at: { x: number; y: number } | null = null;
    for (let y = 5; y < 30 && !at; y++)
      for (let x = 5; x < 30 && !at; x++)
        if ([0, 1, 2, 3, 4].every((dx) => [-1, 0, 1].every((dy) => free(x + dx, y + dy))))
          at = { x, y };
    if (!at) throw new Error('Cour trop encombrée.');
    const { x, y } = at;
    guard.pos = P(x, y);
    foe.pos = P(x + 4, y);
    // Un piège juste sur la ligne droite.
    st.traps = [1, 2].map((dx) => ({
      id: `t${dx}`,
      kind: 'caltrops' as const,
      mapId: guard.mapId,
      pos: P(x + dx, y),
    }));
    st.combat = { ...st.combat!, activeId: guard.id, actionsLeft: 3, round: 5 };
    let walked = 0;
    let now = st;
    for (let i = 0; i < 3; i++) {
      const plan = planNextAction(now, worldFor(world, now));
      if (plan.type === 'stride') {
        walked++;
        for (const p of plan.path)
          expect(st.traps.some((t) => t.pos.x === p.x && t.pos.y === p.y)).toBe(false);
      }
      const r = applyIntent(now, plan, world);
      if (!r.ok || r.state.combat?.activeId !== guard.id) break;
      now = r.state;
    }
    expect(walked).toBeGreaterThan(0);
  });
});

describe('le cœur', () => {
  it('renforcé : +20 au maximum, 3 PV rendus', () => {
    const s = start();
    s.survival!.works!.points = 10;
    const heart = (x: GameState) => x.creatures.find((c) => c.id === x.survival!.heartId)!;
    heart(s).hp = 50;
    const max = maxHpOf(world, heart(s));
    const t = apply(s, { type: 'reinforceHeart' }, world);
    expect(maxHpOf(world, heart(t))).toBe(max + 20);
    expect(heart(t).hp).toBe(53);
  });
});
