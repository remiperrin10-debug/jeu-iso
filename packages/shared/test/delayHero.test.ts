/**
 * Lot 9, étape 2 : Retarder (Player Core p. 416) et points d'héroïsme (p. 413).
 */
import { describe, expect, it } from 'vitest';
import type { GameState, Intent } from '../src/index.ts';
import {
  applyCombatIntent,
  applyIntent,
  heroPointsOf,
  increaseDying,
  rollCheck,
  seedState,
} from '../src/index.ts';
import { QUESTS } from '../src/content/quests.ts';
import { setQuest } from '../src/story/progress.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world = arenaWorld(12, 12);

function ok(s: GameState, intent: Intent): GameState {
  const r = applyIntent(s, intent, world);
  if (!r.ok) throw new Error(`${intent.type} refusé : ${r.message}`);
  return r.state;
}

/** Kael, Sora, puis deux gobelins loin d'eux (ils ne gênent pas). */
function fight(): GameState {
  return combatState(world, [
    { id: 'kael', templateId: 'kael', pos: P(1, 1) },
    { id: 'g1', templateId: 'goblin-warrior', pos: P(10, 10) },
    { id: 'sora', templateId: 'sora', pos: P(2, 1) },
    { id: 'g2', templateId: 'goblin-warrior', pos: P(10, 8) },
  ]);
}

describe('Retarder', () => {
  it('Kael retarde après Sora : il quitte l’ordre, puis revient juste après elle', () => {
    let s = fight();
    expect(s.combat?.order).toEqual(['kael', 'g1', 'sora', 'g2']);
    s = ok(s, { type: 'delay', creatureId: 'kael', afterId: 'sora' });
    expect(s.combat?.activeId).toBe('g1');
    expect(s.combat?.delayed).toEqual([{ id: 'kael', afterId: 'sora' }]);
    // Pas de réaction tant qu'il n'est pas revenu.
    expect(s.combat?.reactionAvailable['kael']).toBe(false);
    s = ok(s, { type: 'endTurn', creatureId: 'g1' });
    expect(s.combat?.activeId).toBe('sora');
    s = ok(s, { type: 'endTurn', creatureId: 'sora' });
    expect(s.combat?.activeId).toBe('kael');
    expect(s.combat?.actionsLeft).toBe(3);
    expect(s.combat?.order).toEqual(['g1', 'sora', 'kael', 'g2']);
    expect(s.combat?.delayed ?? []).toEqual([]);
    expect(s.combat?.reactionAvailable['kael']).toBe(true);
    // Sa nouvelle place vaut pour les rounds suivants.
    s = ok(s, { type: 'endTurn', creatureId: 'kael' });
    s = ok(s, { type: 'endTurn', creatureId: 'g2' });
    expect(s.combat?.round).toBe(2);
    expect(s.combat?.activeId).toBe('g1');
  });

  it('seulement au début du tour, et pas après soi-même', () => {
    let s = fight();
    expect(applyIntent(s, { type: 'delay', creatureId: 'kael', afterId: 'kael' }, world).ok).toBe(
      false,
    );
    s = ok(s, { type: 'raiseShield', creatureId: 'kael' });
    const late = applyIntent(s, { type: 'delay', creatureId: 'kael', afterId: 'sora' }, world);
    expect(late.ok ? '' : late.message).toContain('début du tour');
  });

  it('les dégâts persistants ont lieu tout de suite', () => {
    const s = fight();
    creature(s, 'kael').persistent = [{ type: 'bleed', amount: 2 }];
    const ctx = ctxOf(world, s, scripted([3]));
    applyCombatIntent(ctx, { type: 'delay', creatureId: 'kael', afterId: 'sora' });
    expect(creature(ctx.s, 'kael').hp).toBe(creature(s, 'kael').hp - 2);
  });

  it('un round entier sans revenir (la créature attendue est morte) : il rejoue à sa place', () => {
    let s = fight();
    s = ok(s, { type: 'delay', creatureId: 'kael', afterId: 'g2' });
    creature(s, 'g2').dead = true;
    s = ok(s, { type: 'endTurn', creatureId: 'g1' });
    s = ok(s, { type: 'endTurn', creatureId: 'sora' });
    expect(s.combat?.activeId).toBe('kael');
    expect(s.combat?.round).toBe(2);
    expect(s.combat?.order).toEqual(['kael', 'g1', 'sora', 'g2']);
    expect(s.combat?.delayed ?? []).toEqual([]);
  });
});

describe('points d’héroïsme', () => {
  it('1 au départ ; relancer un jet raté (on garde le second)', () => {
    const s: GameState = {
      ...combatState(world, [
        { id: 'kael', templateId: 'kael', pos: P(1, 1) },
        { id: 'g1', templateId: 'goblin-warrior', pos: P(2, 1) },
      ]),
      askReactions: true,
    };
    expect(heroPointsOf(creature(s, 'kael'))).toBe(1);
    expect(heroPointsOf(creature(s, 'g1'))).toBe(0);
    // On cherche une graine où la Frappe de Kael rate au premier jet.
    let pending: GameState | null = null;
    for (let seed = 1; seed < 200 && !pending; seed++) {
      const t = { ...s, rng: seedState(seed) };
      const r = applyIntent(
        t,
        { type: 'strike', creatureId: 'kael', targetId: 'g1', weaponId: 'longsword' },
        world,
      );
      if (r.ok && r.state.pendingReaction?.question.reaction === 'heroPoint') pending = r.state;
    }
    expect(pending).not.toBeNull();
    if (!pending) return;
    expect(pending.pendingReaction?.question.defaultYes).toBe(false);
    const yes = ok(pending, { type: 'react', creatureId: 'kael', use: true });
    expect(creature(yes, 'kael').heroPoints).toBe(0);
    expect(yes.log.some((l) => l.text.includes('dépense un point d’héroïsme'))).toBe(true);
    const no = ok(pending, { type: 'react', creatureId: 'kael', use: false });
    expect(heroPointsOf(creature(no, 'kael'))).toBe(1);
  });

  it('jet de sauvegarde raté : relance avec le second résultat', () => {
    const s = fight();
    const ctx = ctxOf(world, s, scripted([2, 19]));
    // Sans question posée (tests), la relance n'est jamais choisie d'office.
    const d = rollCheck(ctx, creature(ctx.s, 'kael'), [{ label: 'Vigueur', value: 7 }], 20, {
      label: 'Vigueur',
    });
    expect(d).toBe('critFailure');
    expect(heroPointsOf(creature(ctx.s, 'kael'))).toBe(1);
  });

  it('Rétablissement héroïque : mourant qui mourrait → stabilisé à 0 PV, sans blessé', () => {
    const s = fight();
    Object.assign(creature(s, 'sora'), { hp: 0, unconscious: true, dying: 3, wounded: 1 });
    const ctx = ctxOf(world, s, scripted([]));
    increaseDying(ctx, creature(ctx.s, 'sora'), 1);
    const sora = creature(ctx.s, 'sora');
    expect(sora.dead).toBe(false);
    expect(sora.dying).toBe(0);
    expect(sora.wounded).toBe(1);
    expect(sora.hp).toBe(0);
    expect(sora.unconscious).toBe(true);
    expect(heroPointsOf(sora)).toBe(0);
    // Plus de point : la fois suivante, c'est la mort.
    sora.dying = 3;
    increaseDying(ctx, sora, 1);
    expect(sora.dead).toBe(true);
  });

  it('+1 par étape de quête franchie, 3 au plus', () => {
    const s = fight();
    creature(s, 'kael').heroPoints = 3;
    const ctx = ctxOf(world, s, scripted([]));
    const [id, def] = Object.entries(QUESTS)[0] ?? [];
    if (!id || !def) throw new Error('aucune quête');
    const stages = Object.keys(def.stages);
    const [first = '', second = ''] = stages;
    // Recevoir une quête ne rapporte rien ; franchir une étape, si.
    setQuest(ctx, id, first, 'active');
    expect(heroPointsOf(creature(ctx.s, 'sora'))).toBe(1);
    setQuest(ctx, id, second, 'active');
    expect(heroPointsOf(creature(ctx.s, 'kael'))).toBe(3);
    expect(heroPointsOf(creature(ctx.s, 'sora'))).toBe(2);
    // Même étape une seconde fois : rien de plus.
    setQuest(ctx, id, second, 'active');
    expect(heroPointsOf(creature(ctx.s, 'sora'))).toBe(2);
  });
});
