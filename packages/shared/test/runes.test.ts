/**
 * Lot 10, étape 3 : runes (GM Core), potions et élixirs. Dés scriptés dans l'ordre du moteur.
 */
import { describe, expect, it } from 'vitest';
import type { GameState, Intent, World } from '../src/index.ts';
import {
  adjustDamage,
  applyCombatIntent,
  applyIntent,
  defenseParts,
  evaluateStrike,
  gamePrice,
  itemById,
  poisonSaveParts,
  saveParts,
} from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world: World = arenaWorld(12, 12);

/** Kael et un orc ; hors combat si `peace`. */
function duel(peace = false): GameState {
  const s = combatState(world, [
    { id: 'kael', templateId: 'kael', pos: P(2, 2) },
    { id: 'o', templateId: 'orc-warchief', pos: P(3, 2) },
    { id: 'g', templateId: 'goblin-warrior', pos: P(10, 10) },
  ]);
  if (peace) s.combat = null;
  return s;
}

function give(s: GameState, id: string, itemId: string, qty = 1): void {
  creature(s, id).inventory.push({ itemId, qty });
}

const etch = (
  itemId: string,
  extra: Partial<Extract<Intent, { type: 'etchRune' }>> = {},
): Intent => ({
  type: 'etchRune',
  creatureId: 'kael',
  itemId,
  ...extra,
});

describe('prix et gravure', () => {
  it('prix du jeu : officiel jusqu’au niveau 4, le quart au-delà', () => {
    expect(gamePrice(2, 35)).toBe(3500);
    expect(gamePrice(4, 65)).toBe(6500);
    expect(gamePrice(8, 500)).toBe(12500);
    expect(itemById('rune-puissance-armure-1').price).toBe(4000);
  });

  it('puissance +1, puis une rune de propriété ; pas de seconde sans puissance +2', () => {
    let s = duel(true);
    give(s, 'kael', 'rune-enflammee');
    give(s, 'kael', 'rune-puissance-arme-1');
    give(s, 'kael', 'rune-glaciale');
    // Pas de propriété sans rune de puissance.
    expect(applyIntent(s, etch('rune-enflammee', { weaponId: 'longsword' }), world)).toMatchObject({
      ok: false,
    });
    s = apply(s, etch('rune-puissance-arme-1', { weaponId: 'longsword' }), world);
    s = apply(s, etch('rune-enflammee', { weaponId: 'longsword' }), world);
    expect(creature(s, 'kael').runes?.weapons?.longsword).toEqual({
      potency: 1,
      striking: 0,
      property: ['rune-enflammee'],
    });
    expect(creature(s, 'kael').inventory.some((i) => i.itemId === 'rune-enflammee')).toBe(false);
    expect(applyIntent(s, etch('rune-glaciale', { weaponId: 'longsword' }), world)).toMatchObject({
      ok: false,
    });
  });

  it('pas de gravure en combat', () => {
    const s = duel();
    give(s, 'kael', 'rune-frappe');
    expect(applyIntent(s, etch('rune-frappe', { weaponId: 'longsword' }), world)).toMatchObject({
      ok: false,
      reason: 'in_combat',
    });
  });
});

describe('runes en combat', () => {
  it('+1 de frappe enflammée : +1 à l’attaque, 2d8 + 1d6 feu ; critique : 1d10 feu persistant', () => {
    const s = duel();
    creature(s, 'kael').runes = {
      weapons: { longsword: { potency: 1, striking: 1, property: ['rune-enflammee'] } },
    };
    const plain = duel();
    const ev = evaluateStrike(s, world, creature(s, 'kael'), creature(s, 'o'), 'longsword');
    const ev0 = evaluateStrike(
      plain,
      world,
      creature(plain, 'kael'),
      creature(plain, 'o'),
      'longsword',
    );
    expect(ev.modifier).toBe(ev0.modifier + 1);
    expect(ev.modifierParts).toContainEqual({ label: 'rune de puissance', value: 1 });
    // 20 naturel : critique ; 2d8 = 4 + 4, 1d6 feu = 3 ; tout doublé.
    const ctx = ctxOf(world, s, scripted([20, 4, 4, 3]));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'kael',
      targetId: 'o',
      weaponId: 'longsword',
    });
    const o = creature(ctx.s, 'o');
    expect(creature(s, 'o').hp - o.hp).toBeGreaterThanOrEqual(2 * (8 + 3));
    expect(o.persistent).toContainEqual({ amount: 0, type: 'fire', dice: { count: 1, sides: 10 } });
  });

  it('armure +1 de résilience, résistance au feu : CA, sauvegardes, dégâts', () => {
    const s = duel();
    const kael = creature(s, 'kael');
    const ac0 = defenseParts(world, kael, 'none', []).reduce((t, p) => t + p.value, 0);
    const fort0 = saveParts(world, kael, 'fortitude').reduce((t, p) => t + p.value, 0);
    kael.runes = {
      armor: { potency: 1, resilient: 1, property: ['rune-resistance-energie:fire'] },
    };
    expect(defenseParts(world, kael, 'none', []).reduce((t, p) => t + p.value, 0)).toBe(ac0 + 1);
    expect(saveParts(world, kael, 'fortitude').reduce((t, p) => t + p.value, 0)).toBe(fort0 + 1);
    const ctx = ctxOf(world, s, scripted([]));
    expect(adjustDamage(ctx, creature(ctx.s, 'kael'), 7, 'fire')).toBe(2);
    expect(adjustDamage(ctx, creature(ctx.s, 'kael'), 7, 'cold')).toBe(7);
  });
});

describe('potions et élixirs', () => {
  it('potion d’invisibilité : en combat seulement ; l’ennemi qui le voyait le sait caché', () => {
    const peace = duel(true);
    give(peace, 'kael', 'potion-invisibilite');
    expect(
      applyIntent(
        peace,
        { type: 'useItem', creatureId: 'kael', itemId: 'potion-invisibilite', targetId: 'kael' },
        world,
      ),
    ).toMatchObject({ ok: false });
    const s = duel();
    creature(s, 'o').pos = P(5, 2);
    give(s, 'kael', 'potion-invisibilite');
    const after = apply(
      s,
      { type: 'useItem', creatureId: 'kael', itemId: 'potion-invisibilite', targetId: 'kael' },
      world,
    );
    const kael = creature(after, 'kael');
    expect(kael.effects).toContainEqual(expect.objectContaining({ kind: 'invisible' }));
    expect(kael.stealth?.o).toBe('hidden');
    expect(after.combat?.actionsLeft).toBe(1);
  });

  it('élixir de vie mineur : 1d6 PV et +1 contre les poisons', () => {
    const s = duel();
    creature(s, 'o').pos = P(5, 2);
    const kael = creature(s, 'kael');
    kael.hp -= 8;
    give(s, 'kael', 'elixir-vie-mineur');
    const after = apply(
      s,
      { type: 'useItem', creatureId: 'kael', itemId: 'elixir-vie-mineur', targetId: 'kael' },
      world,
    );
    const k = creature(after, 'kael');
    expect(k.hp - kael.hp).toBeGreaterThanOrEqual(1);
    expect(k.hp - kael.hp).toBeLessThanOrEqual(6);
    expect(poisonSaveParts(world, k)).toContainEqual({ label: 'contre les poisons', value: 1 });
  });
});
