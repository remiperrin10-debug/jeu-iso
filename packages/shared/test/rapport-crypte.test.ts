/** Décisions du test à la crypte en Challenger (25/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  applyDamage,
  believedLines,
  buildHeroTemplate,
  buildTestMaps,
  castSpell,
  createRoller,
  createSurvivalState,
  createWorld,
  defaultHeroSpec,
  defensesKnown,
  enemyRoutes,
  gridToScreen,
  newCreature,
  pickGround,
  recallKnowledge,
  resolveSpell,
  throughLore,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, SurvivalMapId } from '../src/index.ts';
import { P, apply, arenaWorld, combatState, ctxOf, scripted } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());

export function start(mapId: SurvivalMapId = 'crypte', challenger = true, seed = 5): GameState {
  return apply(
    createSurvivalState(world, { seed, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [],
      mapId,
      settings: { light: 'day', fog: false, ruined: false, challenger },
    },
    world,
  );
}
const live = (s: GameState): Ctx => ({ ...ctxOf(worldFor(world, s), s, createRoller(3)), s });
const mage = (s: GameState): Creature => s.creatures.find((c) => c.id === s.survival!.heroId)!;

describe('bugs', () => {
  it('n° 1 : tous les trajets possibles, avec la part des arrivants qui prend chacun', () => {
    const s = start();
    const routes = enemyRoutes(s, world);
    expect(routes.length).toBeGreaterThan(1);
    const bySide = new Map<string, number>();
    for (const r of routes) bySide.set(r.side, (bySide.get(r.side) ?? 0) + r.share);
    for (const total of bySide.values()) expect(total).toBeCloseTo(1);
  });

  it('n° 2 : la souris sur un haut de mur donne le sol caché derrière', () => {
    const ix = world.maps['crypte']!;
    let seen = 0;
    for (const wall of ix.def.cells) {
      if (wall.walkable) continue;
      const at = gridToScreen(wall.x, wall.y, wall.z);
      const cell = pickGround(ix, at.x, at.y);
      if (cell?.walkable) seen += 1;
    }
    expect(seen).toBeGreaterThan(50);
  });

  it('n° 7 : un sort de dégâts allume le baril, pas les autres sorts', () => {
    const s = apply(start(), { type: 'nextWave' }, world);
    const me = mage(s);
    const cell = P(me.pos.x + 1, me.pos.y);
    s.creatures.push(
      newCreature(world.templates['baril']!, 'b1', 'Baril', s.mapId, cell, 'fortin'),
    );
    const w = worldFor(world, s);
    s.combat!.activeId = me.id;
    s.combat!.actionsLeft = 3;
    const at = (id: string): boolean => resolveSpell(s, w, me, id, 2, ['b1'], undefined, false).ok;
    expect(at('forceBarrage')).toBe(true);
    expect(at('fear')).toBe(false);
  });

  it('n° 8 : les PV temporaires absorbés se disent au moment du coup', () => {
    const s = start();
    const ctx = live(s);
    const me = ctx.s.creatures.find((c) => c.id === mage(s).id)!;
    me.tempHp = 10;
    const hp = me.hp;
    applyDamage(ctx, me, 12, false);
    expect(me.hp).toBe(hp - 2);
    expect(ctx.events.find((e) => e.type === 'damage')).toMatchObject({ amount: 12, absorbed: 10 });
  });
});

describe('viser et comprendre', () => {
  it('n° 13 : chaque projectile magique a sa cible, la même plusieurs fois si on veut', () => {
    const w = arenaWorld();
    const s = combatState(w, [
      { id: 'mage', templateId: 'fenn', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 1) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(4, 3) },
    ]);
    const cast = (targetIds: string[]): GameState => {
      const ctx = ctxOf(w, s, scripted([1, 2, 3]));
      castSpell(ctx, {
        type: 'castSpell',
        creatureId: 'mage',
        spellId: 'forceBarrage',
        actions: 3,
        targetIds,
      });
      return ctx.s;
    };
    const lost = (t: GameState, id: string): number =>
      s.creatures.find((c) => c.id === id)!.hp - t.creatures.find((c) => c.id === id)!.hp;
    const split = cast(['g1', 'g1', 'g2']);
    expect([lost(split, 'g1'), lost(split, 'g2')]).toEqual([5, 4]);
    // L'ordinateur donne une seule cible : elle prend tout.
    const all = cast(['g2']);
    expect([lost(all, 'g1'), lost(all, 'g2')]).toEqual([0, 6]);
    expect(resolveSpell(s, w, s.creatures[0]!, 'forceBarrage', 1, ['g1', 'g2']).ok).toBe(false);
  });

  it('n° 16 : Se souvenir en Challenger : jet secret, et un échec critique ment', () => {
    const fight = (challenger: boolean): GameState => {
      const s = apply(start('crypte', challenger), { type: 'nextWave' }, world);
      const me = mage(s);
      const foe = s.creatures.find((c) => c.side === 'enemy')!;
      foe.pos = P(me.pos.x + 1, me.pos.y);
      s.combat!.activeId = me.id;
      s.combat!.actionsLeft = 3;
      s.pendingReaction = null;
      s.askReactions = false;
      return s;
    };
    const recall = (s: GameState, dice: number[]): GameState => {
      const target = s.creatures.find((c) => c.side === 'enemy')!;
      const ctx = ctxOf(worldFor(world, s), s, scripted(dice));
      recallKnowledge(ctx, { type: 'recall', creatureId: mage(s).id, targetId: target.id });
      return ctx.s;
    };
    const lied = recall(fight(true), [1, 1]);
    const foe = lied.creatures.find((c) => c.side === 'enemy')!;
    expect(defensesKnown(lied, foe)).toBe(true);
    expect(believedLines(lied, world, foe)[0]).toContain('Faiblesses');
    const secret = lied.log.slice(-2).map((l) => l.text);
    expect(secret.join(' ')).toContain('jet secret');
    expect(secret.join(' ')).not.toContain('d20');
    const type = Object.values(lied.lore!.wrong!)[0]!.type;
    expect(throughLore(lied, world, foe, { [type]: 10 }).total).toBeGreaterThan(10);
    // Mode normal : l'échec critique ne dit rien.
    const plain = recall(fight(false), [1]);
    expect(plain.lore?.wrong).toBeUndefined();
    expect(defensesKnown(plain, foe)).toBe(false);
  });
});
