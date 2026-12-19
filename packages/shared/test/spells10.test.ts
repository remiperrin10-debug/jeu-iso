/**
 * Lot 10, étape 1 : les quatre traditions et les nouveaux sorts (Player Core, Remaster).
 * Les dés sont scriptés : chaque test donne les valeurs dans l'ordre où le moteur les lance.
 */
import { describe, expect, it } from 'vitest';
import type { CreatureTemplate, Ctx, GameState, Intent, Roller, World } from '../src/index.ts';
import {
  PREGENS,
  applyCombatIntent,
  applyDamage,
  evaluateStrike,
  preparableSpells,
  resolveSpell,
  saveParts,
  slotLayout,
  spellById,
  spellsOfTradition,
} from '../src/index.ts';
import type { Placement } from './helpers/combat.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world: World = arenaWorld(14, 14);
const fenn = world.templates.fenn as CreatureTemplate;
// Magicien d'essai : les nouveaux tours de magie en plus de ceux de Fenn (DD 17, attaque +7).
(world.templates as Record<string, CreatureTemplate>).mage = {
  ...fenn,
  id: 'mage',
  name: 'Mage',
  spellcasting: {
    ...(fenn.spellcasting as NonNullable<CreatureTemplate['spellcasting']>),
    cantrips: ['daze', 'ignition', 'frostbite', 'guidance', 'vitalityLash'],
  },
};

function state(placements: Placement[], slots: [string, number][] = []): GameState {
  const s = combatState(world, placements);
  for (const c of s.creatures)
    if (c.templateId === 'mage' && c.spellcasting)
      c.spellcasting.slots = slots.map(([spellId, rank]) => ({
        spellId,
        rank,
        kind: 'normal' as const,
        used: false,
      }));
  return s;
}

/** PV perdus par la créature entre l'état de départ et l'état d'arrivée. */
function lost(before: GameState, after: GameState, id: string): number {
  return creature(before, id).hp - creature(after, id).hp;
}

function run(s: GameState, dice: Roller | number[], intent: Intent): Ctx {
  const ctx = ctxOf(world, s, Array.isArray(dice) ? scripted(dice) : dice);
  applyCombatIntent(ctx, intent);
  return ctx;
}

const cast = (
  spellId: string,
  actions: number,
  extra: Partial<Extract<Intent, { type: 'castSpell' }>> = {},
): Intent => ({ type: 'castSpell', creatureId: 'm', spellId, actions, ...extra });

describe('les quatre traditions', () => {
  it('chaque tradition a au moins dix sorts ; boule de feu n’est pas divine', () => {
    for (const t of ['arcane', 'divine', 'occult', 'primal'] as const)
      expect(spellsOfTradition(t).length).toBeGreaterThanOrEqual(10);
    expect(spellById('fireball').traditions).toEqual(['arcane', 'primal']);
    expect(spellById('soothe').traditions).toEqual(['occult']);
    expect(spellsOfTradition('divine').map((x) => x.id)).toContain('sanctuary');
  });

  it('le prêtre prépare dans toute la liste divine ; le magicien dans son grimoire', () => {
    const isaure = PREGENS.find((t) => t.id === 'isaure')?.spellcasting;
    const f = fenn.spellcasting;
    if (!isaure || !f) throw new Error('profils');
    const slot = slotLayout(isaure).find((l) => l.kind === 'normal');
    if (!slot) throw new Error('emplacement');
    const list = preparableSpells(isaure, slot);
    expect(list).toEqual(expect.arrayContaining(['bless', 'heal', 'sanctuary', 'command']));
    expect(list).not.toContain('fireball');
    expect(list).not.toContain('heroism'); // rang 3 : pas dans un emplacement de rang 1
    const fslot = slotLayout(f).find((l) => l.kind === 'normal');
    if (!fslot) throw new Error('emplacement');
    expect(preparableSpells(f, fslot)).not.toContain('command');
  });
});

describe('tours de magie', () => {
  it('Hébétement : dégâts mentaux, étourdi 1 sur un échec critique', () => {
    const s = state([
      { id: 'm', templateId: 'mage', pos: P(2, 2) },
      { id: 'o', templateId: 'orc-warchief', pos: P(6, 2) },
    ]);
    // 1d6 = 4, Volonté : 1 naturel → échec critique (dégâts doublés).
    const ctx = run(s, [4, 1], cast('daze', 2, { targetIds: ['o'] }));
    expect(lost(s, ctx.s, 'o')).toBe(8);
    expect(creature(ctx.s, 'o').stunned).toBe(1);
  });

  it('Hébétement : sans effet sur une créature sans esprit', () => {
    const s = state([
      { id: 'm', templateId: 'mage', pos: P(2, 2) },
      { id: 'z', templateId: 'zombie-shambler', pos: P(5, 2) },
    ]);
    const ctx = run(s, [], cast('daze', 2, { targetIds: ['z'] }));
    expect(creature(ctx.s, 'z').hp).toBe(20);
  });

  it('Fouet de vitalité : morts-vivants seulement ; faiblesse à la vitalité', () => {
    const s = state([
      { id: 'm', templateId: 'mage', pos: P(2, 2) },
      { id: 'z', templateId: 'zombie-shambler', pos: P(5, 2) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(5, 4) },
    ]);
    const m = creature(s, 'm');
    expect(resolveSpell(s, world, m, 'vitalityLash', 2, ['g']).ok).toBe(false);
    // 2d6 = 3 + 3, Vigueur 15 + 6 = 21 : réussite → moitié (3), + faiblesse 5.
    const ctx = run(s, [3, 3, 15], cast('vitalityLash', 2, { targetIds: ['z'] }));
    expect(creature(ctx.s, 'z').hp).toBe(20 - 3 - 5);
  });

  it('Ignition : au contact, des d6 ; critique : feu persistant', () => {
    const s = state([
      { id: 'm', templateId: 'mage', pos: P(2, 2) },
      { id: 'o', templateId: 'plague-zombie', pos: P(3, 2) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(12, 12) },
    ]);
    // (Zombie : pas de Frappe réactive.) Attaque : 20 naturel → critique ; 2d6 = 5 + 6, doublés.
    const ctx = run(s, [20, 5, 6], cast('ignition', 2, { targetIds: ['o'] }));
    const o = creature(ctx.s, 'o');
    expect(lost(s, ctx.s, 'o')).toBe(22);
    expect(o.persistent).toContainEqual({ amount: 0, type: 'fire', dice: { count: 1, sides: 6 } });
  });

  it('Ignition : à distance, des d4', () => {
    const s = state([
      { id: 'm', templateId: 'mage', pos: P(2, 2) },
      { id: 'o', templateId: 'orc-warchief', pos: P(6, 2) },
    ]);
    // Attaque : 15 + 7 = 22 contre CA ≤ 21 : touché ; 2d4 = 4 + 4.
    const ctx = run(s, [15, 4, 4], cast('ignition', 2, { targetIds: ['o'] }));
    expect(lost(s, ctx.s, 'o')).toBe(8);
  });

  it('Morsure du froid : échec critique → faiblesse 1 au contondant', () => {
    const s = state([
      { id: 'm', templateId: 'mage', pos: P(2, 2) },
      { id: 'o', templateId: 'orc-warchief', pos: P(6, 2) },
    ]);
    const ctx = run(s, [1, 1, 1], cast('frostbite', 2, { targetIds: ['o'] }));
    const o = creature(ctx.s, 'o');
    expect(lost(s, ctx.s, 'o')).toBe(4);
    expect(o.effects).toContainEqual(
      expect.objectContaining({ kind: 'weakness', value: 1, damageType: 'bludgeoning' }),
    );
    const before = o.hp;
    applyDamage(ctx, o, 3, false, 0, 'bludgeoning');
    expect(o.hp).toBe(before - 4);
  });

  it('Assistance divine : +1 au prochain jet, puis consommée ; une fois par combat', () => {
    const s = state([
      { id: 'm', templateId: 'mage', pos: P(2, 2) },
      { id: 'kael', templateId: 'kael', pos: P(4, 2) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(8, 8) },
    ]);
    const ctx = run(s, [], cast('guidance', 1, { targetIds: ['kael'] }));
    const kael = creature(ctx.s, 'kael');
    expect(saveParts(world, kael, 'will')).toContainEqual({
      label: 'Assistance divine',
      value: 1,
    });
    expect(resolveSpell(ctx.s, world, creature(ctx.s, 'm'), 'guidance', 1, ['kael']).ok).toBe(
      false,
    );
  });
});

describe('sorts de rang 1 à 3', () => {
  it('Injonction : échec critique → à terre, et tout son tour y passe', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'o', templateId: 'orc-scrapper', pos: P(6, 2) },
      ],
      [['command', 1]],
    );
    const ctx = run(s, [1], cast('command', 2, { targetIds: ['o'] }));
    expect(ctx.s.combat?.reactionAvailable.o).toBe(false);
    applyCombatIntent(ctx, { type: 'endTurn', creatureId: 'm' });
    const o = creature(ctx.s, 'o');
    expect(ctx.s.combat?.activeId).toBe('o');
    expect(o.prone).toBe(true);
    expect(ctx.s.combat?.actionsLeft).toBe(0);
  });

  it('Sanctuaire : échec du jet de Volonté → action perdue, puis plus d’attaque ce tour', () => {
    const s = state(
      [
        { id: 'g', templateId: 'goblin-warrior', pos: P(5, 2) },
        { id: 'm', templateId: 'mage', pos: P(4, 2) },
      ],
      [['sanctuary', 1]],
    );
    s.combat!.activeId = 'm';
    const ctx = run(s, [], cast('sanctuary', 2, { targetIds: ['m'] }));
    expect(creature(ctx.s, 'm').effects).toContainEqual(
      expect.objectContaining({ kind: 'sanctuary', dc: 17 }),
    );
    ctx.s.combat!.activeId = 'g';
    ctx.s.combat!.actionsLeft = 3;
    ctx.dice = scripted([5]); // Volonté 5 + 3 = 8 < 17 : échec
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'g',
      targetId: 'm',
      weaponId: 'dogslicer',
    });
    expect(ctx.s.combat?.actionsLeft).toBe(2);
    expect(creature(ctx.s, 'm').hp).toBe(creature(s, 'm').hp);
    const g = creature(ctx.s, 'g');
    expect(evaluateStrike(ctx.s, world, g, creature(ctx.s, 'm'), 'dogslicer').possible).toBe(false);
  });

  it('Sanctuaire : réussite → l’attaque a lieu ; un acte hostile du protégé y met fin', () => {
    const s = state(
      [
        { id: 'g', templateId: 'goblin-warrior', pos: P(5, 2) },
        { id: 'm', templateId: 'mage', pos: P(4, 2) },
      ],
      [['sanctuary', 1]],
    );
    s.combat!.activeId = 'm';
    const ctx = run(s, [], cast('sanctuary', 2, { targetIds: ['m'] }));
    ctx.s.combat!.activeId = 'g';
    ctx.s.combat!.actionsLeft = 3;
    // Volonté 14 + 3 = 17 : réussite ; Frappe : 2 → raté.
    ctx.dice = scripted([14, 2]);
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'g',
      targetId: 'm',
      weaponId: 'dogslicer',
    });
    expect(ctx.s.combat?.actionsLeft).toBe(2);
    ctx.s.combat!.activeId = 'm';
    ctx.s.combat!.actionsLeft = 3;
    ctx.dice = scripted([1, 1]);
    applyCombatIntent(ctx, cast('daze', 2, { targetIds: ['g'] }));
    expect(creature(ctx.s, 'm').effects?.some((e) => e.kind === 'sanctuary')).toBe(false);
  });

  it('Frappe assurée : deux d20, le meilleur', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'o', templateId: 'orc-warchief', pos: P(3, 2) },
      ],
      [['sureStrike', 1]],
    );
    const ctx = run(s, [], cast('sureStrike', 1));
    const st = creature(ctx.s, 'm');
    const weapon = st.held.find((id) => id !== '') ?? 'staff';
    ctx.dice = scripted([2, 19, 4]);
    applyCombatIntent(ctx, { type: 'strike', creatureId: 'm', targetId: 'o', weaponId: weapon });
    expect(lost(s, ctx.s, 'o')).toBeGreaterThan(0);
    expect(st.effects?.some((e) => e.kind === 'sureStrike')).toBe(false);
  });

  it('Arme runique : +1 à l’attaque et deux dés de dégâts', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'kael', templateId: 'kael', pos: P(3, 2) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(4, 2) },
      ],
      [['runicWeapon', 1]],
    );
    const kael = creature(s, 'kael');
    const before = evaluateStrike(s, world, kael, creature(s, 'g'), 'longsword');
    const ctx = run(s, [], cast('runicWeapon', 2, { targetIds: ['kael'] }));
    const after = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'kael'),
      creature(ctx.s, 'g'),
      'longsword',
    );
    expect(after.modifier).toBe(before.modifier + 1);
    expect(after.expectedDamage).toBeGreaterThan(before.expectedDamage);
  });

  it('Résistance aux énergies : feu 5 ; une énergie hors liste est refusée', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'kael', templateId: 'kael', pos: P(3, 2) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(9, 9) },
      ],
      [['resistEnergy', 2]],
    );
    expect(() =>
      run(s, [], cast('resistEnergy', 2, { targetIds: ['kael'], energy: 'mental' })),
    ).toThrow();
    const ctx = run(s, [], cast('resistEnergy', 2, { targetIds: ['kael'], energy: 'fire' }));
    applyDamage(ctx, creature(ctx.s, 'kael'), 7, false, 0, 'fire');
    expect(lost(s, ctx.s, 'kael')).toBe(2);
  });

  it('Rapidité : accéléré ; Héroïsme : +1 aux sauvegardes', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'kael', templateId: 'kael', pos: P(3, 2) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(9, 9) },
      ],
      [
        ['haste', 3],
        ['heroism', 3],
      ],
    );
    let ctx = run(s, [], cast('haste', 2, { targetIds: ['kael'] }));
    expect(creature(ctx.s, 'kael').effects).toContainEqual(
      expect.objectContaining({ kind: 'quickened' }),
    );
    ctx.s.combat!.actionsLeft = 3;
    ctx = run(ctx.s, [], cast('heroism', 2, { targetIds: ['kael'] }));
    expect(saveParts(world, creature(ctx.s, 'kael'), 'fortitude')).toContainEqual(
      expect.objectContaining({ value: 1 }),
    );
  });

  it('Cécité : échec critique → aveuglé jusqu’à la fin du combat ; une fois par combat', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'o', templateId: 'orc-scrapper', pos: P(5, 2) },
      ],
      [
        ['blindness', 3],
        ['blindness', 3],
      ],
    );
    const ctx = run(s, [1], cast('blindness', 2, { targetIds: ['o'] }));
    const eff = creature(ctx.s, 'o').effects?.find((e) => e.kind === 'blinded');
    expect(eff).toBeDefined();
    expect(eff?.endsRound).toBeUndefined();
    expect(resolveSpell(ctx.s, world, creature(ctx.s, 'm'), 'blindness', 2, ['o']).ok).toBe(false);
  });

  it('Éclair : ligne, 4d12 électricité, Réflexes basique', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'o', templateId: 'orc-warchief', pos: P(6, 2) },
      ],
      [['lightningBolt', 3]],
    );
    // 4d12 = 3+3+3+3 = 12 ; Réflexes 1 → échec critique : 24.
    const ctx = run(s, [3, 3, 3, 3, 1], cast('lightningBolt', 2, { point: P(7, 2) }));
    expect(lost(s, ctx.s, 'o')).toBe(24);
  });

  it('Coup de tonnerre : 1d12 électricité et 1d4 son', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'o', templateId: 'orc-warchief', pos: P(6, 2) },
      ],
      [['thunderstrike', 1]],
    );
    // 1d12 = 6, 1d4 = 2, Réflexes : échec (10) → 6 + 2.
    const ctx = run(s, [6, 2, 2], cast('thunderstrike', 2, { targetIds: ['o'] }));
    expect(lost(s, ctx.s, 'o')).toBe(8);
  });

  it('Couleurs étourdissantes : échec → étourdi 1, aveuglé, ébloui', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'o', templateId: 'orc-scrapper', pos: P(3, 2) },
      ],
      [['dizzyingColors', 1]],
    );
    const ctx = run(s, [8], cast('dizzyingColors', 2, { point: P(3, 2) }));
    const o = creature(ctx.s, 'o');
    expect(o.stunned).toBe(1);
    expect(o.effects?.map((e) => e.kind)).toEqual(expect.arrayContaining(['blinded', 'dazzled']));
  });
});
