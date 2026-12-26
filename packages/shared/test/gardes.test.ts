/** Gardes spécialisés : porte-bouclier, hallebardier, archer (26/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  GUARD_SPECS,
  GUARD_SPEC_IDS,
  aliveGuards,
  applyIntent,
  createRoller,
  createSurvivalState,
  drillPrice,
  drillProblem,
  evaluateStrike,
  expertReward,
  grantReward,
  isPlainGuard,
  maxGuards,
  maxHpOf,
  planNextAction,
  reactiveStrikers,
  specOf,
  specOfReward,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature, ctxOf } from './helpers/combat.ts';

const world = arenaWorld(24, 12);

function prep(wave = 2, gold = 200): GameState {
  const s = createSurvivalState(world, { seed: 4 });
  s.survival!.phase = 'prep';
  s.survival!.wave = wave;
  s.money = gold * 100;
  return s;
}
const plain = (s: GameState): string => s.creatures.find(isPlainGuard)!.id;

describe('formation', () => {
  it('après la vague 2 seulement, 30 po puis 10 de plus, une fois par garde', () => {
    expect(drillProblem(prep(1), plain(prep(1)))).toMatch(/vague 2/);
    let s = prep();
    const id = plain(s);
    expect(drillPrice(s)).toBe(3000);
    s = apply(s, { type: 'drillGuard', guardId: id, spec: 'bouclier' }, world);
    expect(s.money).toBe(17000);
    expect(drillPrice(s)).toBe(4000);
    expect(specOf(creature(s, id))).toBe('bouclier');
    expect(creature(s, id).name).toMatch(/^Porte-bouclier \d+$/);
    expect(applyIntent(s, { type: 'drillGuard', guardId: id, spec: 'archer' }, world).ok).toBe(
      false,
    );
    expect(drillProblem(prep(2, 10), plain(prep()))).toMatch(/or/);
  });

  it('un garde blessé garde ses blessures ; il gagne seulement les PV du métier', () => {
    const s = prep();
    const id = plain(s);
    creature(s, id).hp = 7;
    const t = creature(apply(s, { type: 'drillGuard', guardId: id, spec: 'bouclier' }, world), id);
    expect(t.hp).toBe(22);
    expect(maxHpOf(world, t)).toBe(35);
  });

  it('recrue formée : elle rejoint ; garnison pleine, un garde se forme ; sinon, de l’or', () => {
    let s = prep();
    const r = expertReward(s, 'archer');
    expect(specOfReward(r.id)).toBe('archer');
    const give = (x: GameState): GameState => {
      const ctx = ctxOf(world, x, createRoller(1));
      grantReward(ctx, r, 'essai');
      return ctx.s;
    };
    const before = aliveGuards(s);
    s = give(s);
    expect(aliveGuards(s)).toBe(before + 1);
    while (aliveGuards(s) < maxGuards(s)) s = give(s);
    const crowd = aliveGuards(s);
    const left = s.creatures.filter(isPlainGuard).length;
    s = give(s);
    expect(aliveGuards(s)).toBe(crowd);
    expect(s.creatures.filter(isPlainGuard)).toHaveLength(left - 1);
    while (s.creatures.some(isPlainGuard)) s = give(s);
    const gold = s.money;
    expect(give(s).money).toBeGreaterThan(gold);
  });
});

describe('en combat', () => {
  const T = GUARD_SPECS;
  it('hallebarde : à 10 ft, diagonales comprises, et Frappe réactive de là', () => {
    const at = (x: number, y: number): GameState =>
      combatState(world, [
        { id: 'h', templateId: T.hallebarde.templateId, pos: P(5, 5) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(x, y) },
      ]);
    const can = (s: GameState): boolean =>
      evaluateStrike(s, world, creature(s, 'h'), creature(s, 'g'), 'guard-halberd').possible;
    expect(can(at(7, 5))).toBe(true);
    expect(can(at(7, 7))).toBe(true);
    expect(can(at(8, 5))).toBe(false);
    const s = at(7, 5);
    s.combat!.reactionAvailable = { h: true, g: true };
    expect(reactiveStrikers(s, world, creature(s, 'g')).map((c) => c.id)).toEqual(['h']);
    const far = at(8, 5);
    far.combat!.reactionAvailable = { h: true, g: true };
    expect(reactiveStrikers(far, world, creature(far, 'g'))).toHaveLength(0);
  });

  it('hallebardier mené par l’ordinateur : il s’arrête à 10 ft et frappe', () => {
    let s = combatState(world, [
      { id: 'h', templateId: T.hallebarde.templateId, pos: P(2, 5) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(8, 5) },
    ]);
    const step = planNextAction(s, world);
    expect(step.type).toBe('stride');
    s = apply(s, step, world);
    expect(Math.abs(creature(s, 'h').pos.x - 8)).toBe(2);
    expect(planNextAction(s, world)).toMatchObject({ type: 'strike', weaponId: 'guard-halberd' });
  });

  it('porte-bouclier : +2 à la CA d’un voisin quand cela change tout, une fois par round', () => {
    const run = (seed: number, near: boolean): GameState => {
      const s = combatState(world, [
        { id: 'g', templateId: 'goblin-warrior', pos: P(5, 5) },
        { id: 'moi', templateId: 'kael', pos: P(6, 5) },
        { id: 'b', templateId: T.bouclier.templateId, pos: near ? P(7, 5) : P(9, 5) },
      ]);
      s.rng = createRoller(seed).state;
      s.combat!.reactionAvailable = { g: true, moi: false, b: true };
      return apply(
        s,
        { type: 'strike', creatureId: 'g', targetId: 'moi', weaponId: 'dogslicer' },
        world,
      );
    };
    const seeds = Array.from({ length: 150 }, (_, i) => i + 1);
    const parried = seeds.map((x) => run(x, true)).filter((s) => !s.combat!.reactionAvailable.b);
    expect(parried.length).toBeGreaterThan(0);
    expect(parried.every((s) => s.log.some((l) => /pare pour/.test(l.text)))).toBe(true);
    expect(seeds.every((x) => run(x, false).combat!.reactionAvailable.b)).toBe(true);
  });

  it('archer : pas de rechargement, et il s’écarte de qui le serre', () => {
    const s = combatState(world, [
      { id: 'a', templateId: T.archer.templateId, pos: P(5, 5) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(6, 5) },
      { id: 'kael', templateId: 'kael', pos: P(1, 1) },
    ]);
    expect(planNextAction(s, world).type).toBe('step');
    creature(s, 'g').pos = P(15, 5);
    creature(s, 'g').hp = 200;
    let t = s;
    for (let i = 0; i < 2; i++) {
      const p = planNextAction(t, world);
      expect(p).toMatchObject({ type: 'strike', weaponId: 'longbow' });
      t = apply(t, p, world);
    }
    expect(creature(t, 'a').unloaded ?? []).toHaveLength(0);
  });

  it('trois métiers décrits, chacun avec son profil', () => {
    for (const id of GUARD_SPEC_IDS) {
      const t = world.templates[GUARD_SPECS[id].templateId]!;
      expect(t.npcAlly && t.survivalOnly).toBe(true);
      expect(GUARD_SPECS[id].text.length).toBeGreaterThan(20);
    }
  });
});
