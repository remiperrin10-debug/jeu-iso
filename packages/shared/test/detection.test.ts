/**
 * Lot 8, étape 2 : détection (observé, masqué, caché, non détecté, inaperçu), tests nus,
 * Se cacher, Être furtif, Chercher, Éviter d'être remarqué, et l'IA qui en tient compte.
 */
import { describe, expect, it } from 'vitest';
import type { GameState, World } from '../src/index.ts';
import {
  applyCombatIntent,
  applyIntent,
  createDraft,
  createWorld,
  detectionOf,
  evaluateStrike,
  finalizeDraft,
  patchRect,
  perceptionDc,
  planNextAction,
} from '../src/index.ts';
import type { MapDraft } from '../src/maps/builder.ts';
import { P, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

function world(edit: (d: MapDraft) => void = () => {}): World {
  const d = createDraft('arene', 16, 16);
  edit(d);
  return createWorld([finalizeDraft(d)]);
}

function det(s: GameState, w: World, a: string, b: string): string {
  return detectionOf(s, w, creature(s, a), creature(s, b));
}

describe('détection', () => {
  it('ce qu’on ne voit pas est entendu (caché) jusqu’à 60 ft, non détecté au-delà', () => {
    const w = world((d) => patchRect(d, 5, 0, 5, 15, { z: 2, walkable: false }));
    const s = combatState(w, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'pres', templateId: 'goblin-warrior', pos: P(8, 2) },
      { id: 'loin', templateId: 'goblin-warrior', pos: P(15, 15) },
    ]);
    expect(det(s, w, 'kael', 'pres')).toBe('hidden');
    expect(det(s, w, 'kael', 'loin')).toBe('undetected');
    // Les alliés se savent toujours où ils sont.
    expect(det(s, w, 'pres', 'loin')).toBe('observed');
  });

  it('dans le noir, frapper une créature cachée demande un test nu DD 11 ; elle prend au dépourvu', () => {
    const w = world((d) => {
      d.ambient = 'dark';
    });
    const s = combatState(w, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(3, 2) },
    ]);
    expect(det(s, w, 'kael', 'gob')).toBe('hidden');
    // Le gobelin voit dans le noir : il observe le guerrier.
    expect(det(s, w, 'gob', 'kael')).toBe('observed');
    const ev = evaluateStrike(s, w, creature(s, 'kael'), creature(s, 'gob'), 'longsword');
    expect(ev.possible).toBe(true);
    expect(ev.flatDc).toBe(11);
    // Test nu raté (d20 = 5) : l'action est perdue, mais compte pour les attaques multiples.
    const ctx = ctxOf(w, s, scripted([5]));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'kael',
      targetId: 'gob',
      weaponId: 'longsword',
    });
    expect(ctx.s.log.some((l) => l.text.includes('Test nu') && l.text.includes('raté'))).toBe(true);
    expect(ctx.s.combat?.attacksThisTurn).toBe(1);
    expect(creature(ctx.s, 'gob').hp).toBe(creature(s, 'gob').hp);
    // Quand le gobelin frappe, le guerrier qui ne le voit pas est pris au dépourvu.
    const back = evaluateStrike(s, w, creature(s, 'gob'), creature(s, 'kael'), 'dogslicer');
    expect(back.offGuardReasons).toContain('attaquant caché');
  });

  it('en lumière faible, une cible est masquée (test nu DD 5) sauf vision nocturne', () => {
    const w = world((d) => {
      d.ambient = 'dim';
    });
    const s = combatState(w, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'lyra', templateId: 'lyra', pos: P(2, 3) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(3, 2) },
    ]);
    expect(det(s, w, 'kael', 'gob')).toBe('concealed');
    expect(det(s, w, 'lyra', 'gob')).toBe('observed');
    expect(evaluateStrike(s, w, creature(s, 'kael'), creature(s, 'gob'), 'longsword').flatDc).toBe(
      5,
    );
  });
});

describe('Se cacher, Être furtif, Chercher', () => {
  // Muret de 5 ft en x = 5 : abri standard, mais on voit par-dessus.
  const w = world((d) => patchRect(d, 5, 0, 5, 15, { z: 1, walkable: false }));
  const base = (): GameState => {
    const s = combatState(w, [
      { id: 'gob', templateId: 'goblin-warrior', pos: P(6, 2) },
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
    ]);
    return s;
  };

  it('se cacher derrière un abri ; tirer de là prend au dépourvu, puis révèle le tireur', () => {
    const s = base();
    expect(det(s, w, 'kael', 'gob')).toBe('observed');
    const ctx = ctxOf(w, s, scripted([20]));
    applyCombatIntent(ctx, { type: 'hide', creatureId: 'gob' });
    expect(creature(ctx.s, 'gob').stealth).toEqual({ kael: 'hidden' });
    expect(det(ctx.s, w, 'kael', 'gob')).toBe('hidden');
    const ev = evaluateStrike(
      ctx.s,
      w,
      creature(ctx.s, 'gob'),
      creature(ctx.s, 'kael'),
      'shortbow',
    );
    expect(ev.offGuardReasons).toContain('attaquant caché');
    const ctx2 = ctxOf(w, ctx.s, scripted([15, 3]));
    applyCombatIntent(ctx2, {
      type: 'strike',
      creatureId: 'gob',
      targetId: 'kael',
      weaponId: 'shortbow',
    });
    expect(creature(ctx2.s, 'gob').stealth).toBeUndefined();
    expect(det(ctx2.s, w, 'kael', 'gob')).toBe('observed');
  });

  it('sans abri ni pénombre, impossible de se cacher', () => {
    const open = world();
    const s = combatState(open, [
      { id: 'gob', templateId: 'goblin-warrior', pos: P(6, 2) },
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
    ]);
    const r = applyIntent(s, { type: 'hide', creatureId: 'gob' }, open);
    expect(r.ok).toBe(false);
  });

  it('être furtif derrière le muret : non détecté ; on ne peut plus le viser ; Chercher le retrouve', () => {
    const s = base();
    const ctx = ctxOf(w, s, scripted([20, 15]));
    applyCombatIntent(ctx, { type: 'hide', creatureId: 'gob' });
    applyCombatIntent(ctx, { type: 'sneak', creatureId: 'gob', path: [P(6, 2), P(6, 3), P(6, 4)] });
    expect(creature(ctx.s, 'gob').pos).toMatchObject({ x: 6, y: 4 });
    expect(det(ctx.s, w, 'kael', 'gob')).toBe('undetected');
    // Plus loin que la moitié de sa Vitesse (25 ft → 10 ft) : refusé.
    const far = applyIntent(
      ctx.s,
      { type: 'sneak', creatureId: 'gob', path: [P(6, 4), P(6, 5), P(6, 6), P(6, 7)] },
      w,
    );
    expect(far.ok).toBe(false);
    // Tour du guerrier : il ne peut pas viser le gobelin, mais il peut Chercher.
    const turn: GameState = {
      ...ctx.s,
      combat: ctx.s.combat ? { ...ctx.s.combat, activeId: 'kael', actionsLeft: 3 } : null,
    };
    const ev = evaluateStrike(turn, w, creature(turn, 'kael'), creature(turn, 'gob'), 'longsword');
    expect(ev.possible).toBe(false);
    const seek = ctxOf(w, turn, scripted([20]));
    applyCombatIntent(seek, { type: 'seek', creatureId: 'kael', point: P(6, 4) });
    expect(det(seek.s, w, 'kael', 'gob')).toBe('observed');
  });

  it('frapper au hasard la case d’une créature non détectée (test nu DD 11, jets secrets)', () => {
    const dark = world((d) => {
      d.ambient = 'dark';
    });
    const s = combatState(dark, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(3, 2) },
    ]);
    const g = creature(s, 'gob');
    g.stealth = { kael: 'undetected' };
    expect(det(s, dark, 'kael', 'gob')).toBe('undetected');
    expect(
      applyIntent(
        s,
        { type: 'strike', creatureId: 'kael', targetId: 'gob', weaponId: 'longsword' },
        dark,
      ).ok,
    ).toBe(false);
    const ctx = ctxOf(dark, s, scripted([15, 19, 6]));
    applyCombatIntent(ctx, {
      type: 'strikeCell',
      creatureId: 'kael',
      weaponId: 'longsword',
      cell: P(3, 2),
    });
    expect(creature(ctx.s, 'gob').hp).toBeLessThan(g.hp);
    expect(det(ctx.s, dark, 'kael', 'gob')).toBe('hidden');
  });

  it('Éviter d’être remarqué : on commence le combat inaperçu des ennemis dont on bat le DD', () => {
    const walled = world((d) => patchRect(d, 5, 0, 5, 15, { z: 2, walkable: false }));
    const s = combatState(walled, [
      { id: 'sora', templateId: 'sora', pos: P(2, 2) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(8, 2) },
    ]);
    const calm: GameState = {
      ...s,
      combat: null,
      creatures: s.creatures.map((c) =>
        c.id === 'sora' ? { ...c, exploration: 'avoidNotice' } : c,
      ),
    };
    const ctx = ctxOf(walled, calm, scripted([18, 2]));
    applyCombatIntent(ctx, { type: 'engage', targetId: 'gob' });
    expect(creature(ctx.s, 'sora').stealth).toEqual({ gob: 'unnoticed' });
    expect(det(ctx.s, walled, 'gob', 'sora')).toBe('unnoticed');
    expect(perceptionDc(walled, creature(ctx.s, 'gob'))).toBe(12);
  });
});

describe('IA et détection', () => {
  it('l’IA ne vise que ce qu’elle détecte ; sans personne à portée d’oreille, elle Cherche', () => {
    const w = world((d) => patchRect(d, 5, 0, 5, 15, { z: 3, walkable: false }));
    const s = combatState(w, [
      { id: 'gob', templateId: 'goblin-warrior', pos: P(0, 0) },
      { id: 'kael', templateId: 'kael', pos: P(15, 15) },
    ]);
    expect(det(s, w, 'gob', 'kael')).toBe('undetected');
    const plan = planNextAction(s, w);
    expect(plan.type).toBe('seek');
  });
});

describe('se heurter à une créature non détectée', () => {
  it('le déplacement s’arrête juste avant sa case, et on sait désormais où elle est', () => {
    const dark = world((d) => {
      d.ambient = 'dark';
    });
    const s = combatState(dark, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(5, 2) },
    ]);
    creature(s, 'gob').stealth = { kael: 'undetected' };
    const r = applyIntent(
      s,
      { type: 'stride', creatureId: 'kael', path: [P(2, 2), P(3, 2), P(4, 2), P(5, 2), P(6, 2)] },
      dark,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(creature(r.state, 'kael').pos).toMatchObject({ x: 4, y: 2 });
    expect(det(r.state, dark, 'kael', 'gob')).toBe('hidden');
    expect(r.state.combat?.actionsLeft).toBe(2);
  });
});
