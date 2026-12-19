/**
 * Lot 9, étape 4 : états du Player Core (p. 442-447) : aveuglé, ébloui, assourdi, fatigué,
 * drainé, condamné, confus, fasciné, accéléré.
 */
import { describe, expect, it } from 'vitest';
import type { GameState, Intent, TimedEffect } from '../src/index.ts';
import {
  applyCombatIntent,
  applyDrained,
  applyIntent,
  detectionOf,
  evaluateStrike,
  heal,
  increaseDying,
  maxHpOf,
  perceptionDc,
  restRecovery,
  saveParts,
} from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world = arenaWorld(12, 12);

function effect(kind: TimedEffect['kind'], extra: Partial<TimedEffect> = {}): TimedEffect {
  return { kind, value: 1, label: kind, ...extra };
}

function duel(): GameState {
  return combatState(world, [
    { id: 'kael', templateId: 'kael', pos: P(2, 2) },
    { id: 'g', templateId: 'goblin-warrior', pos: P(3, 2) },
  ]);
}

function ok(s: GameState, intent: Intent): GameState {
  const r = applyIntent(s, intent, world);
  if (!r.ok) throw new Error(`${intent.type} refusé : ${r.message}`);
  return r.state;
}

describe('sens', () => {
  it('aveuglé : la cible voisine n’est qu’entendue (cachée, test nu DD 11) ; −4 en Perception', () => {
    const s = duel();
    const kael = creature(s, 'kael');
    const dc = perceptionDc(world, kael);
    kael.effects = [effect('blinded')];
    expect(detectionOf(s, world, kael, creature(s, 'g'))).toBe('hidden');
    expect(evaluateStrike(s, world, kael, creature(s, 'g'), 'longsword').flatDc).toBe(11);
    expect(perceptionDc(world, kael)).toBe(dc - 4);
  });

  it('ébloui : tout est masqué (test nu DD 5)', () => {
    const s = duel();
    creature(s, 'kael').effects = [effect('dazzled')];
    expect(detectionOf(s, world, creature(s, 'kael'), creature(s, 'g'))).toBe('concealed');
    expect(
      evaluateStrike(s, world, creature(s, 'kael'), creature(s, 'g'), 'longsword').flatDc,
    ).toBe(5);
  });

  it('assourdi et aveuglé : la cible n’est plus détectée du tout', () => {
    const s = duel();
    creature(s, 'kael').effects = [effect('blinded'), effect('deafened')];
    expect(detectionOf(s, world, creature(s, 'kael'), creature(s, 'g'))).toBe('undetected');
  });
});

describe('fatigué, drainé, condamné', () => {
  it('fatigué : −1 à la CA et aux sauvegardes', () => {
    const s = duel();
    const kael = creature(s, 'kael');
    kael.fatigued = true;
    const ev = evaluateStrike(s, world, creature(s, 'g'), kael, 'dogslicer');
    expect(ev.dcParts).toContainEqual({ label: 'fatigué', value: -1 });
    expect(saveParts(world, kael, 'will')).toContainEqual({ label: 'fatigué', value: -1 });
  });

  it('drainé 2 : PV max et PV −2 (niveau 1), Vigueur −2, soins plafonnés', () => {
    const s = duel();
    const ctx = ctxOf(world, s, scripted([]));
    const kael = creature(ctx.s, 'kael');
    applyDrained(ctx, kael, 2);
    expect(maxHpOf(world, kael)).toBe(18);
    expect(kael.hp).toBe(18);
    expect(saveParts(world, kael, 'fortitude')).toContainEqual({ label: 'drainé 2', value: -2 });
    kael.hp = 10;
    heal(ctx, kael, 50, 'potion');
    expect(kael.hp).toBe(18);
    // Le repos fait baisser drainé de 1.
    restRecovery(kael);
    expect(kael.drained).toBe(1);
  });

  it('condamné 1 : mourant 3 suffit pour mourir', () => {
    const s = duel();
    const kael = creature(s, 'kael');
    Object.assign(kael, { hp: 0, unconscious: true, dying: 2, doomed: 1, heroPoints: 0 });
    const ctx = ctxOf(world, s, scripted([]));
    increaseDying(ctx, creature(ctx.s, 'kael'), 1);
    expect(creature(ctx.s, 'kael').dead).toBe(true);
  });
});

describe('confus', () => {
  it('pris au dépourvu ; frappe au hasard à son tour (allié compris) ; pas de Retarder', () => {
    const s = combatState(world, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(3, 2) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(4, 2) },
    ]);
    const g = creature(s, 'g');
    g.effects = [effect('confused')];
    creature(s, 'kael').hp = 60;
    creature(s, 'g2').hp = 60;
    const ev = evaluateStrike(s, world, creature(s, 'kael'), g, 'longsword');
    expect(ev.offGuardReasons).toContain('confus');
    // Fin du tour de Kael : le gobelin confus joue seul (3 Frappes), puis g2 prend la main.
    // Dés : cible (d2), attaque (d20), dégâts (d6) ; Kael lève son bouclier au 2e coup (raté).
    const ctx = ctxOf(world, s, scripted([2, 15, 3, 1, 15, 2, 2]));
    applyCombatIntent(ctx, { type: 'endTurn', creatureId: 'kael' });
    expect(ctx.s.combat?.activeId).toBe('g2');
    expect(creature(ctx.s, 'g2').hp).toBe(57);
    expect(ctx.s.log.filter((l) => l.text.includes('frappe (Coupe-chien)'))).toHaveLength(3);
    expect(ctx.s.log.some((l) => l.text.includes('est confus'))).toBe(true);
    // Retarder est impossible pour un confus.
    const s2 = duel();
    creature(s2, 'kael').effects = [effect('confused')];
    const r = applyIntent(s2, { type: 'delay', creatureId: 'kael', afterId: 'g' }, world);
    expect(r.ok).toBe(false);
  });

  it('sans autre cible, il se frappe lui-même ; blessé, test nu DD 11 pour en sortir', () => {
    const s = combatState(world, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    const g = creature(s, 'g');
    // Aveuglé et assourdi : Kael ne lui est pas détecté, il n'a pas d'autre cible.
    g.effects = [effect('confused'), effect('blinded'), effect('deafened')];
    g.hp = 40;
    // Dégâts 1d6 = 4 (+0), puis test nu 15 : il reprend ses esprits et joue normalement.
    const ctx = ctxOf(world, s, scripted([4, 15]));
    applyCombatIntent(ctx, { type: 'endTurn', creatureId: 'kael' });
    const after = creature(ctx.s, 'g');
    expect(after.hp).toBeLessThan(40);
    expect(after.effects?.some((e) => e.kind === 'confused') ?? false).toBe(false);
    expect(ctx.s.log.some((l) => l.text.includes('se frappe lui-même'))).toBe(true);
  });
});

describe('fasciné', () => {
  it('pas de Démoraliser sauf contre sa source ; une Frappe contre un allié y met fin', () => {
    const s = combatState(world, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'sora', templateId: 'sora', pos: P(2, 3) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(3, 2) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(3, 3) },
    ]);
    creature(s, 'kael').effects = [effect('fascinated', { sourceId: 'g2' })];
    const no = applyIntent(s, { type: 'demoralize', creatureId: 'kael', targetId: 'g' }, world);
    expect(no.ok ? '' : no.message).toContain('fasciné');
    const yes = applyIntent(s, { type: 'demoralize', creatureId: 'kael', targetId: 'g2' }, world);
    expect(yes.ok).toBe(true);
    // Le gobelin frappe Sora (une alliée de Kael) : la fascination cesse.
    const t: GameState = {
      ...s,
      combat: s.combat ? { ...s.combat, activeId: 'g', actionsLeft: 3 } : null,
    };
    const after = ok(t, {
      type: 'strike',
      creatureId: 'g',
      targetId: 'sora',
      weaponId: 'dogslicer',
    });
    expect(creature(after, 'kael').effects?.some((e) => e.kind === 'fascinated') ?? false).toBe(
      false,
    );
  });
});

describe('accéléré', () => {
  it('4 actions, la 4e seulement pour Frapper ou Marcher', () => {
    let s = combatState(world, [
      { id: 'g', templateId: 'goblin-warrior', pos: P(8, 8) },
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
    ]);
    creature(s, 'kael').effects = [effect('quickened')];
    s = ok(s, { type: 'endTurn', creatureId: 'g' });
    expect(s.combat?.activeId).toBe('kael');
    expect(s.combat?.actionsLeft).toBe(4);
    s = ok(s, { type: 'raiseShield', creatureId: 'kael' });
    s = ok(s, { type: 'seek', creatureId: 'kael', point: P(3, 3) });
    expect(s.combat?.actionsLeft).toBe(2);
    s = ok(s, { type: 'seek', creatureId: 'kael', point: P(3, 3) });
    expect(s.combat?.actionsLeft).toBe(1);
    const refused = applyIntent(s, { type: 'seek', creatureId: 'kael', point: P(3, 3) }, world);
    expect(refused.ok).toBe(false);
    s = ok(s, { type: 'stride', creatureId: 'kael', path: [P(2, 2), P(3, 3)] });
    expect(s.combat?.actionsLeft).toBe(0);
  });
});
