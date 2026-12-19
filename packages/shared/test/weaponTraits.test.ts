/**
 * Lot 9, étape 3 : traits d'armes (Player Core p. 282-283) et effets critiques spécialisés
 * (p. 283), avec l'étourdissement.
 */
import { describe, expect, it } from 'vitest';
import type { GameState, World } from '../src/index.ts';
import {
  WEAPONS,
  applyCombatIntent,
  applyIntent,
  bestDamageType,
  canAct,
  evaluateStrike,
  performStrike,
  pregenAtLevel,
} from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world = arenaWorld(12, 12);

/** Le même monde, avec Kael et Bram de niveau 5. */
const world5: World = {
  ...world,
  templates: {
    ...world.templates,
    kael: pregenAtLevel('kael', 5),
    bram: pregenAtLevel('bram', 5),
  },
};

function duel(hero: string, foe = 'goblin-warrior', dx = 1, w: World = world): GameState {
  return combatState(w, [
    { id: hero, templateId: hero, pos: P(2, 2) },
    { id: 'g', templateId: foe, pos: P(2 + dx, 2) },
  ]);
}

describe('traits d’armes', () => {
  it('polyvalent : le type qui fait le plus mal (épée longue : P contre une résistance tranchante)', () => {
    const w: World = {
      ...world,
      templates: {
        ...world.templates,
        dummy: { ...world.templates['goblin-warrior']!, id: 'dummy', resistances: { slashing: 5 } },
      },
    };
    const s = duel('kael', 'dummy', 1, w);
    expect(bestDamageType(w, creature(s, 'g'), WEAPONS['longsword']!)).toBe('piercing');
    expect(bestDamageType(w, creature(s, 'g'), WEAPONS['mace']!)).toBe('bludgeoning');
  });

  it('à deux mains : le bâton de Fenn fait 1d8 si l’autre main est libre', () => {
    const s = duel('fenn');
    const fenn = creature(s, 'fenn');
    const twoHands = evaluateStrike(s, world, fenn, creature(s, 'g'), 'staff').averageHit;
    fenn.held = ['staff', 'dagger'];
    fenn.inventory.push({ itemId: 'dagger', qty: 1 });
    const oneHand = evaluateStrike(s, world, fenn, creature(s, 'g'), 'staff').averageHit;
    expect(twoHands - oneHand).toBe(2);
  });

  it('puissante (cimeterre) : +1 à la 2e attaque du tour, +2 ensuite', () => {
    const s = duel('kael');
    const kael = creature(s, 'kael');
    kael.held = ['scimitar'];
    const first = evaluateStrike(s, world, kael, creature(s, 'g'), 'scimitar').averageHit;
    if (s.combat) s.combat.weaponAttacks = { scimitar: 1 };
    const second = evaluateStrike(s, world, kael, creature(s, 'g'), 'scimitar').averageHit;
    if (s.combat) s.combat.weaponAttacks = { scimitar: 2 };
    const third = evaluateStrike(s, world, kael, creature(s, 'g'), 'scimitar').averageHit;
    expect([second - first, third - first]).toEqual([1, 2]);
  });

  it('revers (grand gourdin) : +1 après avoir raté avec lui ce tour-ci', () => {
    const s = duel('orc-warchief', 'goblin-warrior');
    const orc = creature(s, 'orc-warchief');
    const ctx = ctxOf(world, s, scripted([1]));
    performStrike(ctx, orc, creature(ctx.s, 'g'), 'greatclub');
    expect(ctx.s.combat?.missedWith).toEqual(['greatclub']);
    const ev = evaluateStrike(ctx.s, world, orc, creature(ctx.s, 'g'), 'greatclub');
    expect(ev.modifierParts).toContainEqual({ label: 'revers', value: 1 });
  });

  it('fatal (pic de guerre) : sur un critique, d10 doublé et un d10 de plus', () => {
    const s = duel('kael');
    creature(s, 'kael').held = ['pick'];
    creature(s, 'g').hp = 60;
    const ctx = ctxOf(world, s, scripted([20, 6, 4]));
    performStrike(ctx, creature(ctx.s, 'kael'), creature(ctx.s, 'g'), 'pick');
    expect(creature(ctx.s, 'g').hp).toBe(60 - (2 * (6 + 4) + 4));
    expect(ctx.s.log.some((l) => l.text.includes('fatal 1d10 (4)'))).toBe(true);
  });

  it('salve (arc long) : −2 à 30 ft ou moins', () => {
    const near = duel('lyra', 'goblin-warrior', 4);
    creature(near, 'lyra').held = ['longbow'];
    const ev = evaluateStrike(near, world, creature(near, 'lyra'), creature(near, 'g'), 'longbow');
    expect(ev.modifierParts).toContainEqual({ label: 'salve', value: -2 });
    const far = duel('lyra', 'goblin-warrior', 8);
    creature(far, 'lyra').held = ['longbow'];
    const ev2 = evaluateStrike(far, world, creature(far, 'lyra'), creature(far, 'g'), 'longbow');
    expect(ev2.modifierParts.some((p) => p.label === 'salve')).toBe(false);
  });

  it('lancer (dague) : Dextérité, facteur 10 ft, Force aux dégâts ; elle tombe près de la cible', () => {
    const s = duel('sora', 'goblin-warrior', 3);
    const sora = creature(s, 'sora');
    sora.held = ['rapier', 'dagger'];
    const ev = evaluateStrike(s, world, sora, creature(s, 'g'), 'dagger', { thrown: true });
    expect(ev.possible).toBe(true);
    expect(ev.modifierParts).toContainEqual({ label: 'portée (2 facteurs)', value: -2 });
    // Au contact, la dague (finesse) prend aussi la Dextérité : même bonus d'attaque.
    const melee = evaluateStrike(s, world, sora, creature(s, 'g'), 'dagger');
    expect(melee.possible).toBe(false);
    expect(ev.attack.bonus).toBe(melee.attack.bonus);
    expect(ev.attack.damageBonus).toBe(0); // Force +0
    const r = applyIntent(
      s,
      { type: 'strike', creatureId: 'sora', targetId: 'g', weaponId: 'dagger', thrown: true },
      world,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const after = creature(r.state, 'sora');
    expect(after.held).toEqual(['rapier']);
    expect(after.dropped).toEqual([{ itemId: 'dagger', pos: { x: 5, y: 2, layer: 0 } }]);
    // La rapière ne se lance pas.
    expect(
      applyIntent(
        s,
        { type: 'strike', creatureId: 'sora', targetId: 'g', weaponId: 'rapier', thrown: true },
        world,
      ).ok,
    ).toBe(false);
  });
});

describe('effets critiques spécialisés', () => {
  it('niveau 5 : DD de classe et accès (Kael : groupe épée)', () => {
    const k5 = pregenAtLevel('kael', 5);
    expect(k5.abilities.critSpec).toEqual({ groups: ['sword'] });
    expect(k5.classDc).toBe(10 + 4 + 7);
    expect(pregenAtLevel('kael', 1).abilities.critSpec).toBeUndefined();
  });

  it('épée (Kael niveau 5) : la cible est prise au dépourvu jusqu’au début de son prochain tour', () => {
    const s = duel('kael', 'goblin-warrior', 1, world5);
    creature(s, 'g').hp = 60;
    const ctx = ctxOf(world5, s, scripted([20, 5]));
    performStrike(ctx, creature(ctx.s, 'kael'), creature(ctx.s, 'g'), 'longsword');
    const e = creature(ctx.s, 'g').effects?.find((x) => x.kind === 'offGuard');
    expect(e).toMatchObject({ sourceId: 'kael', endsRound: 2 });
    // Kael de niveau 1 : pas d'effet.
    const s1 = duel('kael');
    creature(s1, 'g').hp = 60;
    const ctx1 = ctxOf(world, s1, scripted([20, 5]));
    performStrike(ctx1, creature(ctx1.s, 'kael'), creature(ctx1.s, 'g'), 'longsword');
    expect(creature(ctx1.s, 'g').effects ?? []).toEqual([]);
  });

  it('hache (Bram niveau 5, en rage) : la créature voisine subit le dé de l’arme', () => {
    const s = combatState(world5, [
      { id: 'bram', templateId: 'bram', pos: P(2, 2) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(3, 2) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(3, 3) },
    ]);
    creature(s, 'g').hp = 80;
    creature(s, 'g2').hp = 30;
    const ctx = ctxOf(world5, s, scripted([]));
    applyCombatIntent(ctx, { type: 'rage', creatureId: 'bram' });
    ctx.dice = scripted([20, 9]);
    performStrike(ctx, creature(ctx.s, 'bram'), creature(ctx.s, 'g'), 'greataxe');
    expect(creature(ctx.s, 'g2').hp).toBe(30 - 9);
  });

  it('lance (groupe choisi par le guerrier) : maladroit 1 jusqu’au début de son prochain tour', () => {
    const w: World = {
      ...world5,
      templates: {
        ...world5.templates,
        kael: {
          ...world5.templates['kael']!,
          abilities: { ...world5.templates['kael']!.abilities, critSpec: { groups: ['spear'] } },
        },
      },
    };
    const s = duel('kael', 'goblin-warrior', 1, w);
    creature(s, 'kael').held = ['spear'];
    creature(s, 'g').hp = 60;
    const ctx = ctxOf(w, s, scripted([20, 3]));
    performStrike(ctx, creature(ctx.s, 'kael'), creature(ctx.s, 'g'), 'spear');
    expect(creature(ctx.s, 'g').effects?.find((x) => x.kind === 'clumsy')).toMatchObject({
      value: 1,
      sourceId: 'kael',
    });
    const ev = evaluateStrike(ctx.s, w, creature(ctx.s, 'kael'), creature(ctx.s, 'g'), 'spear');
    expect(ev.dcParts).toContainEqual({ label: 'maladroit 1', value: -1 });
  });
});

describe('étourdi', () => {
  it('ne peut pas agir ; au début de son tour, perd autant d’actions', () => {
    const s = duel('kael');
    const g = creature(s, 'g');
    g.stunned = 1;
    expect(canAct(g)).toBe(false);
    const r = applyIntent(s, { type: 'endTurn', creatureId: 'kael' }, world);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.combat?.activeId).toBe('g');
    expect(r.state.combat?.actionsLeft).toBe(2);
    expect(creature(r.state, 'g').stunned).toBeUndefined();
  });
});
