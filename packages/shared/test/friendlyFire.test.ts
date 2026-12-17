/** Lot 3 : rien n'empêche d'attaquer un allié ou une case vide (seul soi-même est exclu). */
import { describe, expect, it } from 'vitest';
import type { GameState, Intent } from '../src/index.ts';
import { applyCombatIntent, evaluateStrike, resolveSpell } from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world = arenaWorld();

function run(s: GameState, dice: number[], intent: Intent): GameState {
  const ctx = ctxOf(world, s, scripted(dice));
  applyCombatIntent(ctx, intent);
  return ctx.s;
}

function arena(): GameState {
  return combatState(world, [
    { id: 'kael', templateId: 'kael', pos: P(4, 4) },
    { id: 'lyra', templateId: 'lyra', pos: P(5, 4) },
    { id: 'fenn', templateId: 'fenn', pos: P(1, 1) },
    { id: 'g1', templateId: 'goblin-warrior', pos: P(9, 9) },
  ]);
}

describe('attaquer un allié ou une case vide', () => {
  it('Kael peut frapper Lyra ; pas lui-même', () => {
    const s = arena();
    const ev = evaluateStrike(s, world, creature(s, 'kael'), creature(s, 'lyra'), 'longsword');
    expect(ev.possible).toBe(true);
    const after = run(s, [15, 4], {
      type: 'strike',
      creatureId: 'kael',
      targetId: 'lyra',
      weaponId: 'longsword',
    });
    expect(creature(after, 'lyra').hp).toBe(17 - 8);
    expect(
      evaluateStrike(s, world, creature(s, 'kael'), creature(s, 'kael'), 'longsword').possible,
    ).toBe(false);
  });

  it('frapper une case vide : 1 action, compte pour les attaques multiples, aucun jet', () => {
    const s = arena();
    const after = run(s, [], {
      type: 'strikeCell',
      creatureId: 'kael',
      weaponId: 'longsword',
      cell: P(3, 4),
    });
    expect(after.combat?.actionsLeft).toBe(2);
    expect(after.combat?.attacksThisTurn).toBe(1);
    expect(after.log.at(-1)?.text).toContain('dans le vide');
    // Case occupée : il faut frapper la créature ; case trop loin : refusée.
    expect(() =>
      run(s, [], { type: 'strikeCell', creatureId: 'kael', weaponId: 'longsword', cell: P(5, 4) }),
    ).toThrow(/occupée/);
    expect(() =>
      run(s, [], { type: 'strikeCell', creatureId: 'kael', weaponId: 'longsword', cell: P(7, 4) }),
    ).toThrow(/allonge/);
  });

  it('un sort offensif peut viser un allié, pas son lanceur', () => {
    const s = arena();
    if (s.combat) s.combat.activeId = 'fenn';
    expect(resolveSpell(s, world, creature(s, 'fenn'), 'forceBarrage', 1, ['kael']).ok).toBe(true);
    expect(resolveSpell(s, world, creature(s, 'fenn'), 'forceBarrage', 1, ['fenn']).ok).toBe(false);
  });
});
