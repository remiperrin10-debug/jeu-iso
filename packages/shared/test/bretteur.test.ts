/** Valère, bretteur escrimeur (27/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  applyIntent,
  behind,
  companionTemplateId,
  createSurvivalState,
  evaluateFeint,
  evaluateStrike,
  finisherBlocked,
  hasPanache,
  itemById,
  planNextAction,
  seedState,
} from '../src/index.ts';
import type { GameState, Intent, World } from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature } from './helpers/combat.ts';

const world: World = arenaWorld(30, 12);

function scene(level: number, foes: [number, number][]): GameState {
  const s = combatState(world, [
    { id: 'moi', templateId: companionTemplateId('valere', level), pos: P(5, 5) },
    ...foes.map(([x, y], i) => ({ id: `g${i + 1}`, templateId: 'goblin-warrior', pos: P(x, y) })),
  ]);
  for (const c of s.creatures) if (c.side === 'enemy') c.hp = 500;
  return s;
}
/** Avec du panache qui tient. */
function proud(s: GameState): GameState {
  creature(s, 'moi').effects = [
    { kind: 'panache', value: 5, label: 'Panache', sourceId: 'moi' },
  ] as never;
  creature(s, 'moi').speedFeet += 5;
  return s;
}
function until(s: GameState, intent: Intent, ok: (after: GameState) => boolean): GameState {
  for (let n = 1; n < 600; n++) {
    const after = apply({ ...s, rng: seedState(n) }, intent, world);
    if (ok(after)) return after;
  }
  throw new Error('aucun tirage ne convient');
}
const said = (s: GameState, re: RegExp): number => s.log.filter((l) => re.test(l.text)).length;
const feint: Intent = { type: 'feint', creatureId: 'moi', targetId: 'g1' };
const botte = (kind: 'confident' | 'impaling' | 'bleeding'): Intent => ({
  type: 'finisher',
  creatureId: 'moi',
  targetId: 'g1',
  kind,
});
const strike: Intent = { type: 'strike', creatureId: 'moi', targetId: 'g1', weaponId: 'rapier' };
const hitBack: Intent = {
  type: 'strike',
  creatureId: 'g1',
  targetId: 'moi',
  weaponId: 'dogslicer',
};

describe('Valère, bretteur', () => {
  it('fiche : PV, sauvegardes, Vitesse ; il s’engage chez le marchand', () => {
    const t = world.templates[companionTemplateId('valere', 3)]!;
    // 8 + (10 + 2) × 3 + Robustesse 3.
    expect(t.hpMax).toBe(47);
    expect(t.fortitude).toBe(2 + 4 + 3);
    expect(t.speedFeet).toBe(30);
    expect(t.skills?.deception).toBe(2 + 4 + 3);
    const s = createSurvivalState(world, { seed: 3 });
    s.money = 100000;
    const after = apply(s, { type: 'survivalBuy', itemId: 'renfort-valere' }, world);
    for (const i of creature(after, 'valere').inventory)
      expect(itemById(i.itemId).name).toBeTruthy();
  });

  it('Feinter : réussi, le panache tient et la Vitesse monte ; raté, il est bref', () => {
    const s = scene(3, [[6, 5]]);
    const ev = evaluateFeint(s, world, creature(s, 'moi'), creature(s, 'g1'));
    expect(ev.parts).toContainEqual({ label: 'combattant stylé', value: 1 });
    const panache = (x: GameState) => creature(x, 'moi').effects?.find((e) => e.kind === 'panache');
    const good = until(s, feint, (x) => said(x, /→ réussite/) > 0);
    expect(panache(good)?.endsRound).toBeUndefined();
    expect(creature(good, 'moi').speedFeet).toBe(35);
    creature(s, 'moi').frightened = 4;
    const poor = until(s, feint, (x) => said(x, /→ échec\./) > 0);
    expect(panache(poor)?.endsRound).toBe(2);
    const awful = until(s, feint, (x) => said(x, /→ échec critique/) > 0);
    expect(panache(awful)).toBeUndefined();
  });

  it('Frappe précise : +2 avec le panache, 2d6 sur une botte ; +3 et 3d6 au niveau 5', () => {
    for (const [level, dice] of [
      [3, 2],
      [5, 3],
    ] as const) {
      const s = scene(level, [[6, 5]]);
      const mean = (x: GameState, finisher = false) =>
        evaluateStrike(x, world, creature(x, 'moi'), creature(x, 'g1'), 'rapier', { finisher })
          .averageHit;
      const plain = mean(s);
      proud(s);
      expect(mean(s)).toBe(plain + dice);
      expect(mean(s, true)).toBe(plain + dice * 3.5);
    }
  });

  it('Botte assurée : il faut le panache, on le perd, et plus d’attaque ce tour-ci', () => {
    const s = scene(3, [[6, 5]]);
    expect(applyIntent(s, botte('confident'), world).ok).toBe(false);
    const after = apply(proud(s), botte('confident'), world);
    expect(hasPanache(creature(after, 'moi'))).toBe(false);
    expect(creature(after, 'moi').speedFeet).toBe(30);
    expect(after.combat).toMatchObject({ actionsLeft: 2, finisherDone: true });
    expect(applyIntent(after, strike, world).ok).toBe(false);
    expect(finisherBlocked(after, world, creature(after, 'moi'))).toMatch(/par tour/);
    // Feinter n'est pas une attaque : il peut refaire le plein pour le tour suivant.
    expect(applyIntent(after, feint, world).ok).toBe(true);
    const shove: Intent = { type: 'maneuver', creatureId: 'moi', targetId: 'g1', kind: 'shove' };
    expect(applyIntent(after, shove, world).ok).toBe(false);
  });

  it('ratée, elle entame quand même : la moitié des dés, tous au niveau 6 ; rien en échec critique', () => {
    const lost = (x: GameState) => 500 - creature(x, 'g1').hp;
    const s = proud(scene(3, [[6, 5]]));
    const miss = until(s, botte('confident'), (x) => said(x, /→ échec\./) > 0);
    expect(lost(miss)).toBeGreaterThanOrEqual(1);
    expect(lost(miss)).toBeLessThanOrEqual(6);
    // 3d6 entiers au niveau 6 : jamais moins de 3 (la moitié peut donner 1).
    const six = proud(scene(6, [[6, 5]]));
    creature(six, 'moi').frightened = 4;
    for (let n = 1; n < 200; n++) {
      const x = apply({ ...six, rng: seedState(n) }, botte('confident'), world);
      if (said(x, /→ échec\./)) expect(lost(x)).toBeGreaterThanOrEqual(3);
      if (said(x, /→ échec critique/)) expect(lost(x)).toBe(0);
    }
  });

  it('Dans la foulée : achever l’ennemi rend le panache', () => {
    const s = proud(
      scene(3, [
        [6, 5],
        [15, 5],
      ]),
    );
    creature(s, 'g1').hp = 1;
    const after = until(s, botte('confident'), (x) => said(x, /→ réussite/) > 0);
    expect(hasPanache(creature(after, 'moi'))).toBe(true);
  });

  it('Botte empalante (niveau 4) : un jet pour deux ennemis alignés', () => {
    const s = proud(
      scene(4, [
        [6, 6],
        [7, 7],
      ]),
    );
    expect(behind(s, world, creature(s, 'moi'), creature(s, 'g1'))?.id).toBe('g2');
    const after = until(
      s,
      botte('impaling'),
      (x) => creature(x, 'g1').hp < 500 && creature(x, 'g2').hp < 500,
    );
    expect(said(after, /La lame continue vers g2/)).toBe(1);
    // Personne derrière : refusée, rien n'est dépensé.
    const alone = proud(scene(4, [[6, 5]]));
    expect(applyIntent(alone, botte('impaling'), world).ok).toBe(false);
    // Niveau 3 : pas encore.
    expect(applyIntent(proud(scene(3, [[6, 5]])), botte('impaling'), world).ok).toBe(false);
  });

  it('Botte sanglante (niveau 8) et Botte exemplaire (niveau 9)', () => {
    const s = proud(scene(9, [[6, 5]]));
    const after = until(s, botte('bleeding'), (x) => said(x, /→ réussite\./) > 0);
    expect(creature(after, 'g1').persistent).toEqual([
      { amount: 0, type: 'bleed', dice: { count: 4, sides: 6 } },
    ]);
    expect(creature(after, 'g1').effects?.some((e) => e.kind === 'offGuard')).toBe(true);
  });

  it('Parade extravagante : +2 à la CA ; un coup raté donne le panache', () => {
    let s = scene(3, [[6, 5]]);
    const ac = (x: GameState) =>
      evaluateStrike(x, world, creature(x, 'g1'), creature(x, 'moi'), 'dogslicer').dc;
    const before = ac(s);
    s = apply(s, { type: 'extravagantParry', creatureId: 'moi' }, world);
    expect(ac(s)).toBe(before + 2);
    s.combat!.activeId = 'g1';
    const after = until(s, hitBack, (x) => said(x, /→ échec\./) > 0);
    // Gagné pendant le round 1, après son tour : jusqu'à la fin de son tour du round 2.
    const own = creature(after, 'moi').effects?.find((e) => e.kind === 'panache');
    expect(own).toMatchObject({ endsRound: 2, atTurnEnd: true });
  });

  it('Riposte opportune : sur un échec critique, une réaction ; une de plus au niveau 10', () => {
    const s = scene(3, [[6, 5]]);
    s.combat!.activeId = 'g1';
    const after = until(s, hitBack, (x) => said(x, /moi riposte/) > 0);
    expect(after.combat?.reactionAvailable.moi).toBe(false);
    expect(after.combat?.finisherDone).toBeUndefined();
    const ten = scene(10, [[6, 5]]);
    ten.combat!.activeId = 'g1';
    const spare = until(ten, hitBack, (x) => said(x, /moi riposte/) > 0);
    expect(spare.combat?.reactionAvailable.moi).toBe(true);
    expect(creature(spare, 'moi').riposteSpent).toBe(true);
  });

  it('l’ordinateur sait le jouer : feinte, botte, puis en garde', () => {
    const s = scene(3, [[6, 5]]);
    expect(planNextAction(s, world).type).toBe('feint');
    proud(s);
    expect(planNextAction(s, world)).toMatchObject({ type: 'finisher', kind: 'confident' });
    s.combat!.finisherDone = true;
    expect(planNextAction(s, world).type).toBe('extravagantParry');
  });
});
