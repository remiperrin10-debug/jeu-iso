/** Mode Challenger plus dur (24/12/2026) : paliers, ennemis rusés, action de boss entre les tours. */
import { describe, expect, it } from 'vitest';
import {
  CHALLENGER_TIERS,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  challengerTier,
  createRoller,
  createSurvivalState,
  createWorld,
  cursedDef,
  defaultHeroSpec,
  goldOf,
  interludesOf,
  maxCompanions,
  newCreature,
  planNextAction,
  planOuting,
  waveDef,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState } from '../src/index.ts';
import { P, apply, ctxOf } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());

function start(tier: number | null): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [],
      mapId: 'fortin',
      settings: {
        light: 'day',
        fog: false,
        ruined: false,
        ...(tier === null ? {} : { challenger: true, tier }),
      },
    },
    world,
  );
}
const live = (s: GameState, seed = 3): Ctx => ({
  ...ctxOf(worldFor(world, s), s, createRoller(seed)),
  s,
});

describe('paliers', () => {
  it('le palier est gardé, borné, et nul hors du mode', () => {
    expect(challengerTier(start(null))).toBe(0);
    expect(challengerTier(start(3))).toBe(3);
    expect(challengerTier(start(99))).toBe(CHALLENGER_TIERS.length);
    expect(challengerTier(start(-4))).toBe(1);
  });

  it('chaque palier garde les règles des précédents et en ajoute une', () => {
    const base = start(1);
    const def = waveDef(3);
    const budget = (s: GameState): number => cursedDef({ ...s }, 3, def).budget;
    expect(budget(start(2))).toBeGreaterThan(budget(base));
    expect(goldOf(start(3), 5)).toBeLessThan(goldOf(base, 5));
    const four = apply(start(4), { type: 'nextWave' }, world);
    expect(four.creatures.find((c) => c.side === 'enemy')?.edge?.attack).toBe(1);
    expect(base.survival!.pacts ?? []).toHaveLength(0);
    expect(start(5).survival!.pacts).toHaveLength(1);
    expect(maxCompanions(base)).toBe(2);
    expect(maxCompanions(start(6))).toBe(1);
    const seven = start(7);
    const mage = seven.creatures.find((c) => c.id === seven.survival!.heroId)!;
    mage.hp -= 5;
    seven.money = 10_000;
    const r = applyIntent(seven, { type: 'careFor', patientId: mage.id }, world);
    expect(r.ok ? '' : r.message).toMatch(/fermée/);
    expect(interludesOf(base)).toBe(1);
    expect(interludesOf(start(8))).toBe(2);
    expect(interludesOf(start(null))).toBe(0);
  });

  it('plus de danger faible au choix en Challenger', () => {
    const dangers = (tier: number | null): number[] =>
      Array.from({ length: 12 }, (_, i) => {
        const ctx = live(start(tier), i + 1);
        ctx.s.survival!.wave = 2;
        planOuting(ctx);
        return ctx.s.survival!.region!.places.flatMap((p) => (p.threat ? [p.threat.danger] : []));
      }).flat();
    expect(Math.min(...dangers(1))).toBe(2);
    expect(Math.min(...dangers(null))).toBe(1);
  });
});

describe('action de boss entre les tours', () => {
  function duel(tier: number | null): { s: GameState; boss: Creature; mage: Creature } {
    const s = apply(start(tier), { type: 'nextWave' }, world);
    const t = world.templates['boss-grotgar'] ?? world.templates['boss-karnoth']!;
    const mage = s.creatures.find((c) => c.id === s.survival!.heroId)!;
    const boss = newCreature(t, 'boss', t.name, s.mapId, P(0, 0), s.combat!.group);
    const index = world.maps[s.mapId]!;
    const spot = index.def.cells.find(
      (c) =>
        c.walkable &&
        c.layer === mage.pos.layer &&
        Math.max(Math.abs(c.x - mage.pos.x), Math.abs(c.y - mage.pos.y)) === 1 &&
        !s.creatures.some((x) => x.pos.x === c.x && x.pos.y === c.y),
    )!;
    boss.pos = P(spot.x, spot.y, mage.pos.layer);
    boss.side = 'enemy';
    mage.hp = 200;
    s.creatures.push(boss);
    const c = s.combat!;
    c.order = [mage.id, boss.id, ...c.order.filter((id) => id !== mage.id)];
    c.reactionAvailable[boss.id] = false;
    c.acted.push(boss.id);
    c.activeId = mage.id;
    c.round = 2;
    s.survival!.boss = { id: 'karnoth', creatureId: boss.id, enraged: true, omen: null };
    return { s, boss, mage };
  }
  const calls = (s: GameState): number =>
    s.log.filter((l) => /agit entre les tours/.test(l.text)).length;

  it('une fois par round, à la fin du tour d’un héros ; jamais hors du mode', () => {
    const { s, mage } = duel(1);
    const after = apply(s, { type: 'endTurn', creatureId: mage.id }, world);
    expect(calls(after)).toBe(1);
    // Le tour suivant est bien celui du boss, avec toutes ses actions.
    expect(after.combat).toMatchObject({ activeId: 'boss', actionsLeft: 3, attacksThisTurn: 0 });
    const plain = duel(null);
    expect(calls(apply(plain.s, { type: 'endTurn', creatureId: plain.mage.id }, world))).toBe(0);
  });
});

describe('ennemis rusés', () => {
  it('entre un garde un peu plus entamé et le magicien, il choisit le magicien', () => {
    const pick = (tier: number | null): string | undefined => {
      const s = apply(start(tier), { type: 'nextWave' }, world);
      const foe = s.creatures.find((c) => c.side === 'enemy')!;
      const guard = s.creatures.find((c) => c.npcAlly)!;
      const mage = s.creatures.find((c) => c.id === s.survival!.heroId)!;
      foe.pos = P(5, 5);
      Object.assign(guard, { pos: P(4, 5), hp: 8 });
      Object.assign(mage, { pos: P(6, 5), hp: 13 });
      s.combat!.activeId = foe.id;
      s.combat!.actionsLeft = 3;
      const plan = planNextAction(s, worldFor(world, s));
      return plan.type === 'strike' ? (plan.targetId === mage.id ? 'mage' : 'garde') : plan.type;
    };
    expect(pick(null)).toBe('garde');
    expect(pick(1)).toBe('mage');
  });
});
