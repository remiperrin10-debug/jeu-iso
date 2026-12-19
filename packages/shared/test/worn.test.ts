/**
 * Lot 10, étape 4 : objets portés (GM Core) : bonus de compétence, bottes de bond, bracelets de
 * déviation des projectiles, activations une fois par combat.
 */
import { describe, expect, it } from 'vitest';
import type { GameState, Intent, World } from '../src/index.ts';
import { applyCombatIntent, athleticsOf, evaluateStrike, startCombat } from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world: World = arenaWorld(14, 14);

function scene(): GameState {
  return combatState(world, [
    { id: 'kael', templateId: 'kael', pos: P(2, 2) },
    { id: 'lyra', templateId: 'lyra', pos: P(3, 2) },
    { id: 'g', templateId: 'goblin-warrior', pos: P(9, 2) },
    { id: 'g2', templateId: 'goblin-warrior', pos: P(12, 12) },
  ]);
}

function give(s: GameState, id: string, itemId: string): void {
  creature(s, id).inventory.push({ itemId, qty: 1 });
}

const activate = (creatureId: string, itemId: string, targetId?: string): Intent => ({
  type: 'activateItem',
  creatureId,
  itemId,
  ...(targetId ? { targetId } : {}),
});

describe('bonus des objets portés', () => {
  it('ceinture de levage : +1 d’objet en Athlétisme', () => {
    const s = scene();
    const before = athleticsOf(world, creature(s, 'kael'));
    give(s, 'kael', 'ceinture-levage');
    expect(athleticsOf(world, creature(s, 'kael'))).toBe(before + 1);
  });

  it('bottes de bond : +5 ft de Vitesse pendant le combat', () => {
    const s = scene();
    s.combat = null;
    give(s, 'kael', 'bottes-bond');
    const base = creature(s, 'kael').speedFeet;
    const ctx = ctxOf(world, s, scripted(Array.from({ length: 10 }, () => 10)));
    startCombat(ctx, creature(ctx.s, 'g'));
    expect(creature(ctx.s, 'kael').speedFeet).toBe(base + 5);
  });
});

describe('bracelets de déviation des projectiles', () => {
  it('une flèche qui touche juste est déviée, une fois par combat', () => {
    const s = scene();
    give(s, 'kael', 'bracelets-deviation');
    s.combat!.activeId = 'g';
    const ev = evaluateStrike(s, world, creature(s, 'g'), creature(s, 'kael'), 'shortbow');
    // Le d20 qui touche tout juste (sans les bracelets).
    const natural = ev.dc - ev.modifier;
    expect(natural).toBeGreaterThan(1);
    expect(natural).toBeLessThan(20);
    const ctx = ctxOf(world, s, scripted([natural]));
    const hp = creature(ctx.s, 'kael').hp;
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'g',
      targetId: 'kael',
      weaponId: 'shortbow',
    });
    expect(creature(ctx.s, 'kael').hp).toBe(hp);
    expect(creature(ctx.s, 'kael').itemUses).toContain('bracelets-deviation');
    // Deuxième flèche (après un nouveau round de réaction) : plus de déviation.
    ctx.s.combat!.reactionAvailable.kael = true;
    const ev2 = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'g'),
      creature(ctx.s, 'kael'),
      'shortbow',
    );
    ctx.dice = scripted([ev2.dc - ev2.modifier, 4]);
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'g',
      targetId: 'kael',
      weaponId: 'shortbow',
    });
    expect(creature(ctx.s, 'kael').hp).toBeLessThan(hp);
  });
});

describe('activations', () => {
  it('bracelet de vitesse : +10 ft, une fois par combat', () => {
    const s = scene();
    give(s, 'kael', 'bracelet-vitesse');
    const base = creature(s, 'kael').speedFeet;
    const ctx = ctxOf(world, s, scripted([]));
    applyCombatIntent(ctx, activate('kael', 'bracelet-vitesse'));
    expect(creature(ctx.s, 'kael').speedFeet).toBe(base + 10);
    expect(() => applyCombatIntent(ctx, activate('kael', 'bracelet-vitesse'))).toThrow();
  });

  it('gants du guérisseur : 2d6+7 PV à un allié au contact, pas à soi', () => {
    const s = scene();
    give(s, 'kael', 'gants-guerisseur');
    creature(s, 'lyra').hp = 3;
    const ctx = ctxOf(world, s, scripted([2, 3]));
    expect(() => applyCombatIntent(ctx, activate('kael', 'gants-guerisseur', 'kael'))).toThrow();
    applyCombatIntent(ctx, activate('kael', 'gants-guerisseur', 'lyra'));
    expect(creature(ctx.s, 'lyra').hp).toBe(3 + 2 + 3 + 7);
  });

  it('masque de démon : Terreur DD 20 (échec : effrayé 2)', () => {
    const s = scene();
    give(s, 'kael', 'masque-demon');
    creature(s, 'g').pos = P(6, 2);
    // Volonté du gobelin : 8 + 3 = 11 contre 20 : échec.
    const ctx = ctxOf(world, s, scripted([8]));
    applyCombatIntent(ctx, activate('kael', 'masque-demon', 'g'));
    expect(creature(ctx.s, 'g').frightened).toBe(2);
    expect(ctx.s.combat?.actionsLeft).toBe(1);
  });
});
