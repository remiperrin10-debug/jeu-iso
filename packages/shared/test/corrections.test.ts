/** Corrections tirées du test joueur aux trois ponts (numéros du rapport du 22/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  SURVIVAL_MAPS,
  applyCombatIntent,
  applyDamage,
  checkOutcome,
  worldFor,
} from '../src/index.ts';
import type { Pos } from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';
import { constantRoller, survivalFight, survivalRun } from './helpers/survie.ts';

const world = arenaWorld(12, 12);

describe('n° 5 : pont coupé', () => {
  const cut = (at: Pos, die: number) => {
    let s = survivalFight(
      world,
      survivalRun(world, 'ponts'),
      [
        { id: 'chef', templateId: 'orc-warchief', pos: at },
        { id: 'loin', templateId: 'goblin-warrior', pos: P(30, 30) },
      ],
      'x',
    );
    const id = s.survival?.heroId ?? '';
    creature(s, id).pos = P(16, 13);
    s = { ...s, combat: { ...s.combat!, activeId: id, order: [id, 'chef', 'loin'] } };
    const ctx = ctxOf(worldFor(world, s), s, constantRoller(die));
    applyCombatIntent(ctx, { type: 'cutBridge', creatureId: id, bridgeId: 'nord' });
    return creature(ctx.s, 'chef');
  };

  it('qui se rattrape au bord revient du côté d’où il vient, jamais dans la cour', () => {
    // Collé à la porte (y = 11) comme au milieu du pont : il finit dehors, indemne.
    for (const y of [8, 9, 10, 11]) {
      const chef = cut(P(17, y, 1), 20);
      expect(SURVIVAL_MAPS.ponts.walls(chef.pos)).toBe(false);
      expect(chef.pos.layer).toBe(0);
      expect(chef.dead).toBe(false);
    }
  });

  it('qui tombe et survit remonte aussi de son côté', () => {
    const chef = cut(P(17, 11, 1), 1);
    expect(chef.dead).toBe(false);
    expect(chef.prone).toBe(true);
    expect(SURVIVAL_MAPS.ponts.walls(chef.pos)).toBe(false);
  });
});

describe('n° 8 : vague perdue', () => {
  it('les ennemis tombés pendant la vague perdue comptent, en nombre et en XP', () => {
    const s = survivalFight(
      world,
      survivalRun(world, 'ponts'),
      [
        { id: 'gob-1', templateId: 'goblin-warrior', pos: P(30, 30) },
        { id: 'gob-2', templateId: 'goblin-warrior', pos: P(31, 30) },
      ],
      'gob-1',
    );
    const before = { kills: s.survival!.kills, xp: s.survival!.xp };
    creature(s, 'gob-1').dead = true;
    creature(s, 'gob-1').hp = 0;
    const ctx = ctxOf(worldFor(world, s), s, constantRoller(10));
    applyDamage(ctx, creature(ctx.s, s.survival!.heartId), 500, false);
    checkOutcome(ctx);
    expect(ctx.s.survival!.phase).toBe('lost');
    expect(ctx.s.survival!.kills).toBe(before.kills + 1);
    expect(ctx.s.survival!.xp).toBeGreaterThan(before.xp);
  });
});

describe('n° 9 : morts-vivants à 0 PV', () => {
  const club = (templateId: string) => {
    const s = combatState(world, [
      { id: 'garde', templateId: 'garde-fortin', pos: P(2, 2) },
      { id: 'cible', templateId, pos: P(3, 2) },
    ]);
    creature(s, 'cible').side = 'enemy';
    const ctx = ctxOf(world, s, scripted([10]));
    applyDamage(ctx, creature(ctx.s, 'cible'), 500, false, 0, 'bludgeoning', true);
    return creature(ctx.s, 'cible');
  };

  it('un squelette frappé à la matraque est détruit ; un gobelin est assommé', () => {
    expect(club('skeleton-guard')).toMatchObject({ dead: true, hp: 0 });
    expect(club('goblin-warrior')).toMatchObject({ dead: false, unconscious: true, hp: 0 });
  });
});
