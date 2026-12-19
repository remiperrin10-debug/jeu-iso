/**
 * Lot 9, étape 1 : Croc-en-jambe, Saisir, Pousser, Désarmer, Feinter (Player Core p. 234-239).
 */
import { describe, expect, it } from 'vitest';
import type { GameState, World } from '../src/index.ts';
import {
  applyCombatIntent,
  applyIntent,
  attacksOf,
  createDraft,
  createWorld,
  evaluateManeuver,
  evaluateStrike,
  finalizeDraft,
} from '../src/index.ts';
import { P, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

function world(): World {
  return createWorld([finalizeDraft(createDraft('arene', 12, 12))]);
}

const w = world();

/** Tour de `active`, avec ces créatures. */
function fight(
  active: string,
  list: { id: string; templateId: string; x: number; y: number }[],
): GameState {
  const s = combatState(
    w,
    list.map((c) => ({ id: c.id, templateId: c.templateId, pos: P(c.x, c.y) })),
  );
  return { ...s, combat: s.combat ? { ...s.combat, activeId: active, actionsLeft: 3 } : null };
}

describe('Croc-en-jambe', () => {
  it('réussite : à terre ; critique : 1d6 en plus ; échec critique : on tombe soi-même', () => {
    const s = fight('gob', [
      { id: 'gob', templateId: 'goblin-warrior', x: 2, y: 2 },
      { id: 'kael', templateId: 'kael', x: 3, y: 2 },
    ]);
    const ctx = ctxOf(w, s, scripted([20, 4, 1]));
    applyCombatIntent(ctx, { type: 'maneuver', creatureId: 'gob', kind: 'trip', targetId: 'kael' });
    const k = creature(ctx.s, 'kael');
    expect(k.prone).toBe(true);
    expect(k.hp).toBe(creature(s, 'kael').hp - 4);
    // Deuxième tentative : malus d'attaques multiples (−5) ; 1 naturel : échec critique.
    const ev = evaluateManeuver(ctx.s, w, creature(ctx.s, 'gob'), 'trip', k);
    expect(ev.parts.some((p) => p.label === 'attaques multiples' && p.value === -5)).toBe(true);
    applyCombatIntent(ctx, { type: 'maneuver', creatureId: 'gob', kind: 'trip', targetId: 'kael' });
    expect(creature(ctx.s, 'gob').prone).toBe(true);
  });

  it('il faut une main libre : épée et bouclier, Kael ne peut pas', () => {
    const s = fight('kael', [
      { id: 'kael', templateId: 'kael', x: 2, y: 2 },
      { id: 'gob', templateId: 'goblin-warrior', x: 3, y: 2 },
    ]);
    const ev = evaluateManeuver(s, w, creature(s, 'kael'), 'trip', creature(s, 'gob'));
    expect(ev.possible).toBe(false);
    expect(ev.reason).toContain('main libre');
  });
});

describe('Saisir', () => {
  it('empoigné jusqu’à la fin du prochain tour ; critique : entravé (plus d’attaque) ; se déplacer lâche la prise', () => {
    const s = fight('orc', [
      { id: 'orc', templateId: 'orc-scrapper', x: 2, y: 2 },
      { id: 'sora', templateId: 'sora', x: 3, y: 2 },
    ]);
    const ctx = ctxOf(w, s, scripted([15]));
    applyCombatIntent(ctx, {
      type: 'maneuver',
      creatureId: 'orc',
      kind: 'grapple',
      targetId: 'sora',
    });
    expect(creature(ctx.s, 'sora').restraint).toMatchObject({ kind: 'grabbed', by: 'orc' });
    // L'orc s'éloigne : la prise cesse.
    applyCombatIntent(ctx, { type: 'stride', creatureId: 'orc', path: [P(2, 2), P(1, 2)] });
    expect(creature(ctx.s, 'sora').restraint).toBeNull();

    const s2 = fight('orc', [
      { id: 'orc', templateId: 'orc-scrapper', x: 2, y: 2 },
      { id: 'sora', templateId: 'sora', x: 3, y: 2 },
    ]);
    const ctx2 = ctxOf(w, s2, scripted([20]));
    applyCombatIntent(ctx2, {
      type: 'maneuver',
      creatureId: 'orc',
      kind: 'grapple',
      targetId: 'sora',
    });
    const sora = creature(ctx2.s, 'sora');
    expect(sora.restraint?.kind).toBe('restrained');
    const ev = evaluateStrike(ctx2.s, w, sora, creature(ctx2.s, 'orc'), 'rapier');
    expect(ev.possible).toBe(false);
    const back = evaluateStrike(ctx2.s, w, creature(ctx2.s, 'orc'), sora, 'knuckle-dagger');
    expect(back.offGuardReasons).toContain('entravé');
  });
});

describe('Pousser', () => {
  it('réussite : 5 ft, on peut suivre ; critique : 10 ft', () => {
    const s = fight('orc', [
      { id: 'orc', templateId: 'orc-scrapper', x: 2, y: 2 },
      { id: 'fenn', templateId: 'fenn', x: 3, y: 2 },
    ]);
    const ctx = ctxOf(w, s, scripted([12]));
    applyCombatIntent(ctx, {
      type: 'maneuver',
      creatureId: 'orc',
      kind: 'shove',
      targetId: 'fenn',
      follow: true,
    });
    expect(creature(ctx.s, 'fenn').pos).toMatchObject({ x: 4, y: 2 });
    expect(creature(ctx.s, 'orc').pos).toMatchObject({ x: 3, y: 2 });
    const ctx2 = ctxOf(w, s, scripted([20]));
    applyCombatIntent(ctx2, {
      type: 'maneuver',
      creatureId: 'orc',
      kind: 'shove',
      targetId: 'fenn',
    });
    expect(creature(ctx2.s, 'fenn').pos).toMatchObject({ x: 5, y: 2 });
    // Sans suivre, l'orc reste en place.
    expect(creature(ctx2.s, 'orc').pos).toMatchObject({ x: 2, y: 2 });
    // Critique en suivant : même distance (10 ft), on reste au contact.
    const ctx3 = ctxOf(w, s, scripted([20]));
    applyCombatIntent(ctx3, {
      type: 'maneuver',
      creatureId: 'orc',
      kind: 'shove',
      targetId: 'fenn',
      follow: true,
    });
    expect(creature(ctx3.s, 'orc').pos).toMatchObject({ x: 4, y: 2 });
  });
});

describe('Désarmer', () => {
  it('réussite : prise affaiblie (−2) ; critique : l’arme tombe, on la ramasse', () => {
    const s = fight('sora', [
      { id: 'sora', templateId: 'sora', x: 2, y: 2 },
      { id: 'gob', templateId: 'goblin-warrior', x: 3, y: 2 },
    ]);
    // Sora n'est pas entraînée en Athlétisme : pas de Désarmer.
    expect(
      evaluateManeuver(s, w, creature(s, 'sora'), 'disarm', creature(s, 'gob')).reason,
    ).toContain('entraîné');
    const s2 = fight('orc', [
      { id: 'orc', templateId: 'orc-scrapper', x: 2, y: 2 },
      { id: 'kael', templateId: 'kael', x: 3, y: 2 },
    ]);
    const ctx = ctxOf(w, s2, scripted([12, 20]));
    applyCombatIntent(ctx, {
      type: 'maneuver',
      creatureId: 'orc',
      kind: 'disarm',
      targetId: 'kael',
    });
    const k = creature(ctx.s, 'kael');
    expect(k.effects?.some((e) => e.kind === 'grip' && e.itemId === 'longsword')).toBe(true);
    const ev = evaluateStrike(ctx.s, w, k, creature(ctx.s, 'orc'), 'longsword');
    expect(ev.modifierParts.some((p) => p.label === 'prise affaiblie' && p.value === -2)).toBe(
      true,
    );
    // Deuxième tentative : +2 (prise affaiblie) ; 20 naturel : l'épée tombe.
    applyCombatIntent(ctx, {
      type: 'maneuver',
      creatureId: 'orc',
      kind: 'disarm',
      targetId: 'kael',
    });
    const k2 = creature(ctx.s, 'kael');
    expect(k2.held).not.toContain('longsword');
    expect(k2.dropped).toEqual([{ itemId: 'longsword', pos: { x: 3, y: 2, layer: 0 } }]);
    // Tour de Kael : il ramasse son épée (1 action).
    const turn: GameState = {
      ...ctx.s,
      combat: ctx.s.combat ? { ...ctx.s.combat, activeId: 'kael', actionsLeft: 3 } : null,
    };
    const r = applyIntent(turn, { type: 'pickUp', creatureId: 'kael', itemId: 'longsword' }, w);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(creature(r.state, 'kael').held).toContain('longsword');
    expect(r.state.combat?.actionsLeft).toBe(2);
  });

  it('un monstre désarmé perd l’attaque de son arme', () => {
    const s = fight('kael', [
      { id: 'kael', templateId: 'kael', x: 2, y: 2 },
      { id: 'gob', templateId: 'goblin-warrior', x: 3, y: 2 },
    ]);
    const g = creature(s, 'gob');
    g.dropped = [{ itemId: 'dogslicer', pos: P(3, 2) }];
    expect(attacksOf(w, g).some((a) => a.weaponId === 'dogslicer')).toBe(false);
  });
});

describe('Lâcher une main (Bram et sa grande hache)', () => {
  it('action libre : main libre pour Saisir ; reprendre à deux mains coûte 1 action', () => {
    const s = fight('bram', [
      { id: 'bram', templateId: 'bram', x: 2, y: 2 },
      { id: 'gob', templateId: 'goblin-warrior', x: 3, y: 2 },
    ]);
    const before = evaluateManeuver(s, w, creature(s, 'bram'), 'grapple', creature(s, 'gob'));
    expect(before.possible).toBe(false);
    const r1 = applyIntent(
      s,
      { type: 'grip', creatureId: 'bram', itemId: 'greataxe', hands: 1 },
      w,
    );
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.combat?.actionsLeft).toBe(3);
    const bram = creature(r1.state, 'bram');
    const ev = evaluateManeuver(r1.state, w, bram, 'grapple', creature(r1.state, 'gob'));
    expect(ev.possible).toBe(true);
    // Athlétisme entraîné : For +4, niveau 1 + 2.
    expect(ev.parts[0]).toMatchObject({ label: 'Athlétisme', value: 7 });
    // D'une main, la grande hache ne frappe plus ; reste le poing.
    expect(attacksOf(w, bram).map((a) => a.weaponId)).toEqual(['fist']);
    const r2 = applyIntent(
      r1.state,
      { type: 'grip', creatureId: 'bram', itemId: 'greataxe', hands: 2 },
      w,
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.combat?.actionsLeft).toBe(2);
    expect(creature(r2.state, 'bram').oneHanded ?? []).toEqual([]);
  });
});

describe('Feinter', () => {
  it('réussite : la prochaine attaque au corps à corps seulement ; critique : jusqu’à la fin du prochain tour', () => {
    const s = fight('sora', [
      { id: 'sora', templateId: 'sora', x: 2, y: 2 },
      { id: 'gob', templateId: 'goblin-warrior', x: 3, y: 2 },
    ]);
    const ctx = ctxOf(w, s, scripted([12, 3, 3]));
    applyCombatIntent(ctx, { type: 'feint', creatureId: 'sora', targetId: 'gob' });
    const ev = evaluateStrike(ctx.s, w, creature(ctx.s, 'sora'), creature(ctx.s, 'gob'), 'rapier');
    expect(ev.offGuardReasons.some((r) => r.startsWith('feinte'))).toBe(true);
    // Feinter n'est pas une attaque : pas de malus d'attaques multiples ensuite.
    expect(ev.modifierParts.some((p) => p.label === 'attaques multiples')).toBe(false);
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'sora',
      targetId: 'gob',
      weaponId: 'rapier',
    });
    const after = evaluateStrike(
      ctx.s,
      w,
      creature(ctx.s, 'sora'),
      creature(ctx.s, 'gob'),
      'rapier',
    );
    expect(after.offGuardReasons.some((r) => r.startsWith('feinte'))).toBe(false);

    const ctx2 = ctxOf(w, s, scripted([20]));
    applyCombatIntent(ctx2, { type: 'feint', creatureId: 'sora', targetId: 'gob' });
    const e = creature(ctx2.s, 'gob').effects?.find((x) => x.kind === 'offGuard');
    expect(e).toMatchObject({ vs: 'sora', meleeOnly: true, atTurnEnd: true });
    expect(e?.uses).toBeUndefined();
  });

  it('la feinte réussie cesse à la fin du tour de celui qui feinte', () => {
    const s = fight('sora', [
      { id: 'sora', templateId: 'sora', x: 2, y: 2 },
      { id: 'gob', templateId: 'goblin-warrior', x: 3, y: 2 },
    ]);
    const ctx = ctxOf(w, s, scripted([12]));
    applyCombatIntent(ctx, { type: 'feint', creatureId: 'sora', targetId: 'gob' });
    expect(creature(ctx.s, 'gob').effects?.some((e) => e.kind === 'offGuard')).toBe(true);
    applyCombatIntent(ctx, { type: 'endTurn', creatureId: 'sora' });
    expect(creature(ctx.s, 'gob').effects?.some((e) => e.kind === 'offGuard') ?? false).toBe(false);
  });

  it('il faut être entraîné en Duperie et au contact', () => {
    const s = fight('kael', [
      { id: 'kael', templateId: 'kael', x: 2, y: 2 },
      { id: 'gob', templateId: 'goblin-warrior', x: 3, y: 2 },
    ]);
    expect(applyIntent(s, { type: 'feint', creatureId: 'kael', targetId: 'gob' }, w).ok).toBe(
      false,
    );
  });
});
