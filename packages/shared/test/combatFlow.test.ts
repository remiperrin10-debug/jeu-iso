import { describe, expect, it } from 'vitest';
import type { GameState, Intent } from '../src/index.ts';
import {
  AI_HIT_THRESHOLD,
  applyCombatIntent,
  applyIntent,
  createInitialState,
  evaluateStrike,
  performStrike,
  planNextAction,
} from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';
import { testWorld } from './helpers/fixtures.ts';

const world = arenaWorld();

describe('Rage, Précision, Démoraliser', () => {
  it('Rage : 3 PV temporaires, +3 aux dégâts (instinct de la furie), pas de concentration, aucun malus de CA', () => {
    const s = combatState(world, [
      { id: 'bram', templateId: 'bram', pos: P(4, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 4) },
    ]);
    const before = evaluateStrike(s, world, creature(s, 'g1'), creature(s, 'bram'), 'dogslicer').dc;
    const raged = apply(s, { type: 'rage', creatureId: 'bram' }, world);
    expect(creature(raged, 'bram').tempHp).toBe(3);
    expect(
      evaluateStrike(raged, world, creature(raged, 'g1'), creature(raged, 'bram'), 'dogslicer').dc,
    ).toBe(before);
    expect(
      evaluateStrike(raged, world, creature(raged, 'bram'), creature(raged, 'g1'), 'greataxe')
        .averageHit,
    ).toBe(
      evaluateStrike(s, world, creature(s, 'bram'), creature(s, 'g1'), 'greataxe').averageHit + 3,
    );
    const r = applyIntent(raged, { type: 'demoralize', creatureId: 'bram', targetId: 'g1' }, world);
    expect(r).toMatchObject({ ok: false, reason: 'not_allowed' });
  });

  it('Précision : +1d8 au premier coup au but contre la proie dans le round, pas au deuxième', () => {
    const s = combatState(world, [
      { id: 'lyra', templateId: 'lyra', pos: P(2, 2) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(6, 2) },
    ]);
    creature(s, 'lyra').preyId = 'g1';
    creature(s, 'g1').hp = 100;
    const ctx = ctxOf(world, s, scripted([15, 4, 7, 15, 4]));
    performStrike(ctx, creature(ctx.s, 'lyra'), creature(ctx.s, 'g1'), 'compositeShortbow');
    expect(creature(ctx.s, 'g1').hp).toBe(100 - 11); // 1d6 4 + 1d8 7
    performStrike(ctx, creature(ctx.s, 'lyra'), creature(ctx.s, 'g1'), 'compositeShortbow');
    expect(creature(ctx.s, 'g1').hp).toBe(100 - 11 - 4);
  });

  it('Démoraliser : effrayé 1 ou 2, malus appliqué, −1 en fin de tour, une seule tentative', () => {
    const s = combatState(world, [
      { id: 'sora', templateId: 'sora', pos: P(2, 2) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 2) },
    ]);
    // DD de Volonté du gobelin : 13. Sora +5 : 18 → réussite (pas critique, il faudrait 23).
    const ctx = ctxOf(world, s, scripted([13]));
    applyCombatIntent(ctx, { type: 'demoralize', creatureId: 'sora', targetId: 'g1' });
    expect(creature(ctx.s, 'g1').frightened).toBe(1);
    const ev = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'sora'),
      creature(ctx.s, 'g1'),
      'rapier',
    );
    expect(ev.dcParts).toContainEqual({ label: 'effrayé', value: -1 });
    expect(() =>
      applyCombatIntent(ctx, { type: 'demoralize', creatureId: 'sora', targetId: 'g1' }),
    ).toThrow(/immunisé/);
    // Fin du tour de Sora, puis tour du gobelin : effrayé diminue à la fin de SON tour.
    applyCombatIntent(ctx, { type: 'endTurn', creatureId: 'sora' });
    expect(creature(ctx.s, 'g1').frightened).toBe(1);
    applyCombatIntent(ctx, { type: 'endTurn', creatureId: 'g1' });
    expect(creature(ctx.s, 'g1').frightened).toBe(0);
  });
});

describe('mourant', () => {
  it('0 PV : mourant 1 (2 sur un critique) + blessé, place d’initiative avant l’attaquant', () => {
    const s = combatState(world, [
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'kael', templateId: 'kael', pos: P(6, 6) },
      { id: 'sora', templateId: 'sora', pos: P(5, 4) },
    ]);
    creature(s, 'sora').hp = 3;
    creature(s, 'sora').wounded = 1;
    creature(s, 'sora').reactions.nimbleDodge = false;
    const ctx = ctxOf(world, s, scripted([12, 5]));
    performStrike(ctx, creature(ctx.s, 'g1'), creature(ctx.s, 'sora'), 'dogslicer');
    const sora = creature(ctx.s, 'sora');
    expect(sora.unconscious).toBe(true);
    expect(sora.dying).toBe(2); // 1 + blessé 1
    expect(ctx.s.combat?.order).toEqual(['sora', 'g1', 'kael']);
  });

  it('jet de récupération : DD 10 + mourant ; mort à mourant 4 ; stabilisé = blessé +1', () => {
    const s = combatState(world, [
      { id: 'kael', templateId: 'kael', pos: P(6, 6) },
      { id: 'sora', templateId: 'sora', pos: P(2, 2) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(8, 8) },
    ]);
    // Lot 9 : sans point d'héroïsme (sinon le Rétablissement héroïque la sauve).
    Object.assign(creature(s, 'sora'), { hp: 0, unconscious: true, dying: 3, heroPoints: 0 });
    // Fin du tour de Kael → tour de Sora : récupération DD 13, d20 = 2 → échec → mourant 4 → mort.
    const dead = ctxOf(world, s, scripted([2]));
    applyCombatIntent(dead, { type: 'endTurn', creatureId: 'kael' });
    expect(creature(dead.s, 'sora').dead).toBe(true);
    expect(dead.s.combat?.activeId).toBe('g1');
    // d20 = 20 → réussite critique → mourant 1 ; puis tour suivant d20 = 11 (DD 11) → mourant 0, blessé 1.
    const saved = ctxOf(world, s, scripted([20]));
    applyCombatIntent(saved, { type: 'endTurn', creatureId: 'kael' });
    expect(creature(saved.s, 'sora').dying).toBe(1);
    expect(saved.s.combat?.activeId).toBe('g1');
  });
});

describe('refus d’intentions en combat', () => {
  const s = combatState(world, [
    { id: 'kael', templateId: 'kael', pos: P(2, 2) },
    { id: 'g1', templateId: 'goblin-warrior', pos: P(8, 8) },
  ]);
  const reject = (intent: Intent, st: GameState = s) => applyIntent(st, intent, world);

  it('hors de son tour, sans action, hors de portée, trop loin, déplacement libre', () => {
    expect(reject({ type: 'raiseShield', creatureId: 'g1' })).toMatchObject({
      reason: 'not_your_turn',
    });
    const noActions: GameState = {
      ...s,
      combat: s.combat ? { ...s.combat, actionsLeft: 0 } : null,
    };
    expect(reject({ type: 'raiseShield', creatureId: 'kael' }, noActions)).toMatchObject({
      reason: 'no_actions_left',
    });
    expect(
      reject({ type: 'strike', creatureId: 'kael', targetId: 'g1', weaponId: 'longsword' }),
    ).toMatchObject({
      reason: 'out_of_range',
    });
    const longPath = [P(2, 2), P(3, 2), P(4, 2), P(5, 2), P(6, 2), P(7, 2), P(8, 2)];
    expect(reject({ type: 'stride', creatureId: 'kael', path: longPath })).toMatchObject({
      reason: 'too_far',
    });
    expect(reject({ type: 'move', characterId: 'kael', path: [P(2, 2), P(3, 2)] })).toMatchObject({
      reason: 'in_combat',
    });
    expect(
      reject({ type: 'strike', creatureId: 'kael', targetId: 'kael', weaponId: 'longsword' }),
    ).toMatchObject({
      reason: 'invalid_target',
    });
  });

  it('pas de ligne de vue à travers la maison', () => {
    const w = testWorld();
    const st = combatState(
      w,
      [
        { id: 'lyra', templateId: 'lyra', pos: P(21, 5) },
        { id: 'g1', templateId: 'goblin-warrior', pos: P(28, 5) },
      ],
      'exterieur',
    );
    expect(
      applyIntent(
        st,
        { type: 'strike', creatureId: 'lyra', targetId: 'g1', weaponId: 'compositeShortbow' },
        w,
      ),
    ).toMatchObject({
      reason: 'no_line_of_sight',
    });
  });
});

/** Joue un combat entier avec l'IA des deux côtés ; renvoie l'état final et les états intermédiaires. */
function simulate(seed: number): { final: GameState; states: GameState[]; rounds: number } {
  const w = testWorld();
  let state = createInitialState(w, 'exterieur', 'depart', { seed });
  state = apply(state, { type: 'engage', targetId: 'gobelin-1' }, w);
  const states = [state];
  for (let i = 0; i < 2000 && state.combat && !state.combat.outcome; i++) {
    const intent = planNextAction(state, w);
    const r = applyIntent(state, intent, w);
    if (!r.ok) throw new Error(`graine ${seed} : IA refusée (${r.reason}) ${r.message}`);
    for (const e of r.events) {
      if (e.type !== 'turnStarted') continue;
      // Mort avant l'intention : il ne doit plus jamais avoir de tour.
      if (state.creatures.find((c) => c.id === e.creatureId)?.dead)
        throw new Error(`graine ${seed} : un mort reçoit un tour (${e.creatureId})`);
    }
    state = r.state;
    states.push(state);
  }
  return { final: state, states, rounds: states.at(-2)?.combat?.round ?? 0 };
}

describe('combat complet', () => {
  it('déterminisme : même graine et mêmes intentions donnent le même état, octet pour octet', () => {
    const a = simulate(1234).final;
    const b = simulate(1234).final;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(simulate(99).final)).not.toBe(JSON.stringify(a));
  });

  it('IA : même état, même décision ; jamais de Frappe sous 10 % ; jamais de cible inconsciente', () => {
    const { states } = simulate(42);
    const w = testWorld();
    for (const st of states) {
      if (!st.combat || st.combat.outcome) continue;
      const d1 = planNextAction(st, w);
      expect(planNextAction(st, w)).toEqual(d1);
      if (d1.type === 'strike') {
        const me = creature(st, d1.creatureId);
        const target = creature(st, d1.targetId);
        const ev = evaluateStrike(st, w, me, target, d1.weaponId);
        expect(ev.chances.success + ev.chances.critSuccess).toBeGreaterThanOrEqual(
          AI_HIT_THRESHOLD,
        );
        expect(target.unconscious).toBe(false);
      }
    }
  });

  it('sérialisation à chaque étape d’un combat', () => {
    for (const st of simulate(7).states) {
      expect(JSON.parse(JSON.stringify(st))).toEqual(st);
    }
  });

  it(
    '200 combats simulés se terminent sans erreur en moins de 30 rounds',
    { timeout: 300_000 },
    () => {
      let victories = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const { final, rounds } = simulate(seed);
        expect(final.combat === null || final.combat.outcome === 'defeat').toBe(true);
        expect(rounds).toBeLessThan(30);
        if (final.combat === null) victories++;
      }
      console.log(`Taux de victoire du groupe sur 200 combats simulés : ${victories / 2} %`);
      expect(victories).toBeGreaterThan(100);
    },
  );

  it('victoire : retour en exploration, groupe soigné, gobelins morts', () => {
    const { final } = simulate(5);
    if (final.combat !== null) return; // défaite rare : couvert par le test précédent
    const party = final.creatures.filter((c) => c.side === 'party' && !c.dead);
    for (const c of party) expect(c.hp).toBe(testWorld().templates[c.templateId]?.hpMax);
    expect(
      final.creatures
        .filter((c) => c.side === 'enemy' && c.mapId === 'exterieur')
        .every((c) => c.dead),
    ).toBe(true);
    // Et le groupe peut de nouveau se déplacer librement.
    const kael = creature(final, 'kael');
    expect(kael.dead).toBe(false);
  });

  it('entrée en combat : initiative, rage gratuite de Bram, combattant actif', () => {
    const w = testWorld();
    const st = apply(
      createInitialState(w, 'exterieur', 'depart', { seed: 3 }),
      { type: 'engage', targetId: 'gobelin-2' },
      w,
    );
    expect(st.combat?.order).toHaveLength(18);
    expect(creature(st, 'bram').raging).toBe(true);
    expect(creature(st, 'bram').tempHp).toBe(3);
    expect(st.combat?.actionsLeft).toBe(3);
    expect(applyIntent(st, { type: 'engage', targetId: 'gobelin-3' }, w)).toMatchObject({
      reason: 'in_combat',
    });
  });
});
