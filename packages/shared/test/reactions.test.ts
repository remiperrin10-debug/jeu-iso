import { describe, expect, it } from 'vitest';
import type { GameState, Intent } from '../src/index.ts';
import { applyIntent, seedState } from '../src/index.ts';
import { P, arenaWorld, combatState, creature } from './helpers/combat.ts';

const world = arenaWorld();

function ok(s: GameState, intent: Intent): GameState {
  const r = applyIntent(s, intent, world);
  if (!r.ok) throw new Error(`${intent.type} refusé : ${r.message}`);
  return r.state;
}

function asking(s: GameState): GameState {
  return { ...s, askReactions: true };
}

/** Sans les champs qui diffèrent forcément entre « demandé » et « automatique ». */
function comparable(s: GameState): unknown {
  return { ...s, rev: 0, askReactions: false, pendingReaction: null };
}

describe('réactions en direct', () => {
  const duel = (): GameState =>
    combatState(world, [
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'kael', templateId: 'kael', pos: P(5, 4) },
    ]);
  const flee: Intent = { type: 'stride', creatureId: 'g1', path: [P(4, 4), P(3, 4), P(2, 4)] };

  it('Frappe réactive : la question met l’action en attente, rien ne bouge encore', () => {
    const s = asking(duel());
    const r = applyIntent(s, flee, world);
    if (!r.ok) throw new Error(r.message);
    const p = r.state.pendingReaction;
    expect(p?.question).toMatchObject({
      creatureId: 'kael',
      reaction: 'reactiveStrike',
      title: 'Frappe réactive',
      defaultYes: true,
    });
    expect(p?.question.text).toContain('quitte une case');
    expect(r.events).toEqual([{ type: 'reactionAsked', creatureId: 'kael' }]);
    expect(creature(r.state, 'g1').pos).toEqual(P(4, 4));
    // Tout le reste attend la réponse ; seul Kael répond.
    const other = applyIntent(r.state, { type: 'endTurn', creatureId: 'g1' }, world);
    expect(other.ok ? '' : other.message).toContain('En attente de la réaction de kael');
    const wrong = applyIntent(r.state, { type: 'react', creatureId: 'g1', use: true }, world);
    expect(wrong.ok).toBe(false);
    // L'état en attente reste sérialisable (sauvegarde, réseau).
    expect(JSON.parse(JSON.stringify(r.state))).toEqual(r.state);
  });

  it('oui : même résultat qu’une réaction automatique ; non : le gobelin s’éloigne sans être frappé', () => {
    // Lot 9 : sans point d'héroïsme (la Frappe réactive ratée proposerait une relance).
    const base = asking(duel());
    creature(base, 'kael').heroPoints = 0;
    const pending = ok(base, flee);
    const yes = ok(pending, { type: 'react', creatureId: 'kael', use: true });
    expect(yes.pendingReaction).toBeNull();
    expect(yes.rev).toBe(pending.rev + 1);
    expect(yes.log.some((l) => l.text.includes('Frappe réactive'))).toBe(true);
    const autoBase = duel();
    creature(autoBase, 'kael').heroPoints = 0;
    const auto = ok(autoBase, flee);
    expect(comparable(yes)).toEqual(comparable(auto));

    const no = ok(pending, { type: 'react', creatureId: 'kael', use: false });
    expect(no.log.some((l) => l.text.includes('Frappe réactive'))).toBe(false);
    expect(creature(no, 'g1').pos).toEqual(P(2, 4));
    expect(no.combat?.reactionAvailable['kael']).toBe(true);
  });

  it('case décochée sur la fiche : on demande quand même, la réponse par défaut est « non »', () => {
    const s = asking(duel());
    creature(s, 'kael').reactions.reactiveStrike = false;
    const pending = ok(s, flee);
    expect(pending.pendingReaction?.question.defaultYes).toBe(false);
    // Sans réactions demandées, la case décochée suffit : pas de Frappe réactive.
    const auto = duel();
    creature(auto, 'kael').reactions.reactiveStrike = false;
    expect(ok(auto, flee).log.some((l) => l.text.includes('Frappe réactive'))).toBe(false);
  });

  it('Blocage au bouclier : la question donne les dégâts ; bloquer en évite 5', () => {
    let found = false;
    for (let seed = 1; seed <= 300 && !found; seed++) {
      const s = asking(duel());
      s.rng = seedState(seed);
      creature(s, 'kael').shieldRaised = true;
      const strike: Intent = {
        type: 'strike',
        creatureId: 'g1',
        targetId: 'kael',
        weaponId: 'dogslicer',
      };
      const r = applyIntent(s, strike, world);
      if (!r.ok) throw new Error(r.message);
      const q = r.state.pendingReaction?.question;
      if (q?.reaction !== 'shieldBlock') continue;
      found = true;
      expect(q.text).toMatch(/va subir \d+ dégâts/);
      const yes = ok(r.state, { type: 'react', creatureId: 'kael', use: true });
      const no = ok(r.state, { type: 'react', creatureId: 'kael', use: false });
      const lost = (st: GameState): number => 20 - creature(st, 'kael').hp;
      expect(lost(no) - lost(yes)).toBe(Math.min(5, lost(no)));
      expect(creature(no, 'kael').shieldHp).toBe(creature(s, 'kael').shieldHp);
    }
    expect(found).toBe(true);
  });

  it('Esquive agile : demandée avant le jet d’attaque', () => {
    const s = asking(
      combatState(world, [
        { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
        { id: 'sora', templateId: 'sora', pos: P(5, 4) },
      ]),
    );
    const pending = ok(s, {
      type: 'strike',
      creatureId: 'g1',
      targetId: 'sora',
      weaponId: 'dogslicer',
    });
    expect(pending.pendingReaction?.question.reaction).toBe('nimbleDodge');
    expect(pending.log).toEqual(s.log);
    const yes = ok(pending, { type: 'react', creatureId: 'sora', use: true });
    expect(yes.log.some((l) => l.text.includes('Esquive agile'))).toBe(true);
    expect(yes.log.some((l) => l.text.includes('CA'))).toBe(true);
  });
});
