/**
 * Lot 7 : magicien de niveau 3, intensification des sorts, convocations (sbires), capacités des
 * créatures du Monster Core (renversement, empoignade, venin, toile, souffle, résistances).
 */
import { describe, expect, it } from 'vitest';
import type { GameState, Intent } from '../src/index.ts';
import {
  FENN_LEVEL3,
  adjustDamage,
  applyDamage,
  applyCombatIntent,
  applyIntent,
  castableRanks,
  createInitialState,
  heightenSteps,
  shieldSpellHardness,
  slotLayout,
  spellById,
  spellDamageAt,
  summonChoices,
  summonMaxLevel,
} from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world = arenaWorld(12, 12);

function fennVs(templateId = 'goblin-warrior', at = P(6, 2), hp?: number): GameState {
  const s = combatState(world, [
    { id: 'fenn', templateId: 'fenn-3', pos: P(2, 2) },
    { id: 'gob', templateId, pos: at },
  ]);
  // L'adversaire est toujours un ennemi (même avec le profil d'une créature convocable).
  return {
    ...s,
    creatures: s.creatures.map((c) =>
      c.id === 'gob' ? { ...c, side: 'enemy', group: 'g', ...(hp ? { hp } : {}) } : c,
    ),
  };
}

/** Prépare la convocation de mort-vivant dans un emplacement de rang 2. */
function undeadAtRank2(s: GameState): GameState {
  return {
    ...s,
    creatures: s.creatures.map((c) =>
      c.id === 'fenn' && c.spellcasting
        ? {
            ...c,
            spellcasting: {
              ...c.spellcasting,
              slots: c.spellcasting.slots.map((x, i) =>
                i === 5 ? { ...x, spellId: 'summonUndead' } : x,
              ),
            },
          }
        : c,
    ),
  };
}

function summon(
  s: GameState,
  spellId: string,
  summonId: string,
  point = P(5, 2),
  rank?: number,
): GameState {
  const intent: Intent = {
    type: 'castSpell',
    creatureId: 'fenn',
    spellId,
    actions: 3,
    point,
    summonId,
    ...(rank !== undefined ? { rank } : {}),
  };
  return apply(s, intent, world);
}

describe('lot 7 — magicien niveau 3', () => {
  it('fiche de Fenn au niveau 3 (Player Core) : PV, CA, sorts, emplacements', () => {
    const t = FENN_LEVEL3;
    expect(t.level).toBe(3);
    // 6 (elfe) + (6 + 0) × 3 + Robustesse 3
    expect(t.hpMax).toBe(27);
    // 10 + Dex 2 + entraîné (3 + 2)
    expect(t.ac).toBe(17);
    expect(t.spellcasting?.attack).toBe(9);
    expect(t.spellcasting?.dc).toBe(19);
    expect(t.will).toBe(1 + 3 + 4);
    const layout = slotLayout(t.spellcasting ?? ({} as never));
    expect(layout.map((l) => `${l.rank}${l.kind[0]}`)).toEqual([
      '1n',
      '1n',
      '1n',
      '1c',
      '2n',
      '2n',
      '2c',
    ]);
    // La campagne garde ses 6 héros de niveau 1 ; Fenn niveau 3 est réservé au mode survie.
    const s = createInitialState(world, 'exterieur', 'depart');
    expect(s.creatures.filter((c) => c.side === 'party').map((c) => c.id)).toEqual([
      'kael',
      'lyra',
      'bram',
      'sora',
      'isaure',
      'fenn',
    ]);
    const solo = createInitialState(world, 'exterieur', 'depart', { party: ['fenn-3'] });
    expect(solo.creatures.filter((c) => c.side === 'party').map((c) => c.id)).toEqual(['fenn']);
    expect(creature(solo, 'fenn').templateId).toBe('fenn-3');
  });

  it('intensification : tours de magie au rang 2, sorts lancés plus haut', () => {
    expect(spellDamageAt(spellById('electricArc'), 2)).toMatchObject({ count: 3, sides: 4 });
    expect(spellDamageAt(spellById('telekineticProjectile'), 3)).toMatchObject({ count: 4 });
    expect(spellDamageAt(spellById('causticBlast'), 2)?.count).toBe(1);
    expect(spellDamageAt(spellById('causticBlast'), 3)?.count).toBe(2);
    expect(spellDamageAt(spellById('breatheFire'), 2)?.count).toBe(4);
    expect(heightenSteps(spellById('forceBarrage'), 3)).toBe(1);
    expect(spellDamageAt(spellById('forceBolt'), 3)).toMatchObject({ count: 2, flat: 2 });
    expect(shieldSpellHardness(FENN_LEVEL3)).toBe(5);
    expect(shieldSpellHardness({ ...FENN_LEVEL3, level: 5 })).toBe(10);
    expect(summonMaxLevel(1)).toBe(-1);
    expect(summonMaxLevel(2)).toBe(1);
    expect(summonMaxLevel(3)).toBe(2);
    expect(summonMaxLevel(5)).toBe(5);
  });

  it('préparation par rang : un sort de rang 2 ne va pas dans un emplacement de rang 1', () => {
    let s = createInitialState(world, 'exterieur', 'depart', { party: ['fenn-3'] });
    const prepared = [
      'summonAnimal',
      'sleep',
      'grease',
      'breatheFire',
      'summonUndead',
      'summonAnimal',
      'forceBarrage',
    ];
    s = apply(s, { type: 'setPrepared', creatureId: 'fenn', prepared }, world);
    expect(creature(s, 'fenn').spellcasting?.slots.map((x) => x.rank)).toEqual([
      1, 1, 1, 1, 2, 2, 2,
    ]);
    const bad = applyIntent(
      s,
      {
        type: 'setPrepared',
        creatureId: 'fenn',
        prepared: ['summonElemental', ...prepared.slice(1)],
      },
      world,
    );
    expect(bad.ok).toBe(false);
    // Le programme n'accepte que ses sorts.
    const bad2 = applyIntent(
      s,
      {
        type: 'setPrepared',
        creatureId: 'fenn',
        prepared: [...prepared.slice(0, 3), 'sleep', ...prepared.slice(4)],
      },
      world,
    );
    expect(bad2.ok).toBe(false);
  });
});

describe('lot 7 — convocations', () => {
  it('choix des créatures selon le rang (Monster Core)', () => {
    const animal = spellById('summonAnimal');
    expect(summonChoices(animal, 1).map((t) => t.id)).toEqual(['giant-rat', 'viper']);
    expect(summonChoices(animal, 2).map((t) => t.id)).toEqual([
      'giant-rat',
      'viper',
      'wolf',
      'hunting-spider',
    ]);
    expect(summonChoices(spellById('summonUndead'), 2).map((t) => t.id)).toEqual([
      'skeleton-guard',
      'zombie-shambler',
      'plague-zombie',
      'wolf-skeleton',
    ]);
    expect(summonChoices(spellById('summonElemental'), 2).map((t) => t.id)).toEqual([
      'air-scamp',
      'earth-scamp',
      'fire-scamp',
    ]);
    const s = fennVs();
    expect(castableRanks(world, creature(s, 'fenn'), 'summonAnimal')).toEqual([1, 2]);
    expect(castableRanks(world, creature(s, 'fenn'), 'electricArc')).toEqual([2]);
  });

  it('lancer : la créature apparaît et agit aussitôt (2 actions), puis rend la main', () => {
    let s = fennVs();
    // Un loup ne vient pas au rang 1.
    const refused = applyIntent(
      s,
      {
        type: 'castSpell',
        creatureId: 'fenn',
        spellId: 'summonAnimal',
        actions: 3,
        point: P(5, 2),
        summonId: 'wolf',
        rank: 1,
      },
      world,
    );
    expect(refused).toMatchObject({ ok: false, reason: 'invalid_target' });
    // Case trop loin (plus de 30 ft) ou occupée.
    expect(
      applyIntent(
        s,
        {
          type: 'castSpell',
          creatureId: 'fenn',
          spellId: 'summonAnimal',
          actions: 3,
          point: P(9, 2),
          summonId: 'giant-rat',
        },
        world,
      ).ok,
    ).toBe(false);
    s = summon(s, 'summonAnimal', 'giant-rat');
    const rat = s.creatures.find((c) => c.templateId === 'giant-rat');
    expect(rat?.summon).toMatchObject({ casterId: 'fenn', rank: 1, sustainedRound: 1 });
    expect(rat?.side).toBe('party');
    expect(s.combat?.minion?.id).toBe(rat?.id);
    expect(s.combat?.activeId).toBe(rat?.id);
    expect(s.combat?.actionsLeft).toBe(2);
    // L'emplacement de rang 1 le plus bas a servi.
    expect(
      creature(s, 'fenn')
        .spellcasting?.slots.filter((x) => x.used)
        .map((x) => x.rank),
    ).toEqual([1]);
    // Le rat attaque le gobelin (au contact), puis rend la main : Fenn n'a plus d'action.
    s = apply(
      s,
      { type: 'strike', creatureId: rat?.id ?? '', targetId: 'gob', weaponId: 'rat-jaws' },
      world,
    );
    expect(s.combat?.actionsLeft).toBe(1);
    expect(s.combat?.attacksThisTurn).toBe(1);
    s = apply(s, { type: 'endTurn', creatureId: rat?.id ?? '' }, world);
    expect(s.combat?.minion).toBeNull();
    expect(s.combat?.activeId).toBe('fenn');
    expect(s.combat?.actionsLeft).toBe(0);
    // Le rat n'a pas d'initiative : il n'est pas dans l'ordre.
    expect(s.combat?.order).toEqual(['fenn', 'gob']);
  });

  it('Maintenir : le sbire agit de nouveau ; sans cela il disparaît à la fin du tour', () => {
    let s = summon(fennVs(), 'summonAnimal', 'giant-rat');
    const ratId = s.combat?.minion?.id ?? '';
    s = apply(s, { type: 'endMinion', creatureId: ratId }, world);
    s = apply(s, { type: 'endTurn', creatureId: 'fenn' }, world);
    // Le gobelin joue (ou passe), puis c'est de nouveau Fenn, au round 2.
    if (s.combat?.activeId === 'gob') s = apply(s, { type: 'endTurn', creatureId: 'gob' }, world);
    expect(s.combat?.activeId).toBe('fenn');
    expect(s.combat?.round).toBe(2);
    // Maintenir : 1 action, et le rat a 2 actions.
    s = apply(
      s,
      { type: 'sustain', creatureId: 'fenn', spellId: 'summonAnimal', summonId: ratId },
      world,
    );
    expect(s.combat?.activeId).toBe(ratId);
    expect(s.combat?.actionsLeft).toBe(2);
    // Une seule fois par round.
    s = apply(s, { type: 'endMinion', creatureId: ratId }, world);
    expect(s.combat?.actionsLeft).toBe(2);
    expect(
      applyIntent(
        s,
        { type: 'sustain', creatureId: 'fenn', spellId: 'summonAnimal', summonId: ratId },
        world,
      ).ok,
    ).toBe(false);
    s = apply(s, { type: 'endTurn', creatureId: 'fenn' }, world);
    if (s.combat?.activeId === 'gob') s = apply(s, { type: 'endTurn', creatureId: 'gob' }, world);
    // Round 3 : pas maintenu → il disparaît à la fin du tour de Fenn.
    expect(s.creatures.some((c) => c.id === ratId)).toBe(true);
    const r = applyIntent(s, { type: 'endTurn', creatureId: 'fenn' }, world);
    expect(r.ok && r.events.some((e) => e.type === 'banished' && e.creatureId === ratId)).toBe(
      true,
    );
    if (r.ok) expect(r.state.creatures.some((c) => c.id === ratId)).toBe(false);
  });

  it('un sbire renvoyé à 0 PV disparaît ; la victoire renvoie les autres ; il ne compte pas pour la défaite', () => {
    let s = summon(fennVs(), 'summonUndead', 'skeleton-guard');
    const skel = s.combat?.minion?.id ?? '';
    // 0 PV : renvoyé (trait summoned), et Fenn reprend la main.
    const ctx = ctxOf(world, s, scripted([]));
    const sk = ctx.s.creatures.find((c) => c.id === skel);
    if (!sk) throw new Error('squelette');
    applyDamage(ctx, sk, 9, false, 0, 'bludgeoning');
    expect(ctx.s.creatures.some((c) => c.id === skel)).toBe(false);
    expect(ctx.events.some((e) => e.type === 'banished')).toBe(true);
    expect(ctx.s.combat?.minion).toBeNull();
    expect(ctx.s.combat?.activeId).toBe('fenn');
    // Victoire : le gobelin meurt, le squelette s'en va avec la fin du combat.
    s = { ...s, creatures: s.creatures.map((c) => (c.id === 'gob' ? { ...c, hp: 1 } : c)) };
    const strike: Intent = {
      type: 'strike',
      creatureId: skel,
      targetId: 'gob',
      weaponId: 'skeleton-claw',
    };
    // On rejoue avec des graines jusqu'à toucher.
    let won: GameState | null = null;
    for (let seed = 1; seed < 60 && !won; seed++) {
      const r = applyIntent({ ...s, rng: seed }, strike, world);
      if (r.ok && r.state.combat === null) won = r.state;
    }
    expect(won).not.toBeNull();
    expect(won?.creatures.some((c) => c.summon)).toBe(false);
  });

  it('résistances, faiblesses et immunités (squelette, zombi, diablotin de feu)', () => {
    let s = summon(fennVs(), 'summonUndead', 'skeleton-guard');
    const ctx = ctxOf(world, s, scripted([]));
    const skel = ctx.s.creatures.find((c) => c.templateId === 'skeleton-guard');
    if (!skel) throw new Error('squelette');
    expect(adjustDamage(ctx, skel, 7, 'slashing')).toBe(2);
    expect(adjustDamage(ctx, skel, 7, 'bludgeoning')).toBe(7);
    expect(adjustDamage(ctx, skel, 7, 'poison')).toBe(0);
    s = summon(undeadAtRank2(fennVs()), 'summonUndead', 'plague-zombie', P(5, 2), 2);
    const ctx2 = ctxOf(world, s, scripted([]));
    const z = ctx2.s.creatures.find((c) => c.templateId === 'plague-zombie');
    if (!z) throw new Error('zombi');
    expect(adjustDamage(ctx2, z, 4, 'slashing')).toBe(14);
    s = summon(fennVs(), 'summonElemental', 'fire-scamp');
    const ctx3 = ctxOf(world, s, scripted([]));
    const f = ctx3.s.creatures.find((c) => c.templateId === 'fire-scamp');
    if (!f) throw new Error('diablotin');
    expect(adjustDamage(ctx3, f, 6, 'fire')).toBe(0);
    expect(adjustDamage(ctx3, f, 2, 'cold')).toBe(5);
  });

  it('zombi : lent (1 action), empoignade juste après une Frappe réussie, immobilise ; S’échapper', () => {
    const s = summon(fennVs('goblin-warrior', P(6, 2)), 'summonUndead', 'zombie-shambler');
    const z = s.combat?.minion?.id ?? '';
    // Ralenti 1 : une seule action pour un sbire.
    expect(s.combat?.actionsLeft).toBe(1);
    expect(templateLevel(s, z)).toBe(-1);
    // Empoignade sans Frappe juste avant : refusée.
    expect(applyIntent(s, { type: 'followUp', creatureId: z, kind: 'grab' }, world).ok).toBe(false);
    // Avec un état préparé : la Frappe du poing vient de toucher.
    const ready: GameState = JSON.parse(JSON.stringify(s)) as GameState;
    if (!ready.combat) throw new Error('combat');
    ready.combat.actionsLeft = 2;
    ready.combat.lastStrike = { attackerId: z, targetId: 'gob', effects: ['grab'] };
    let grabbed: GameState | null = null;
    for (let seed = 1; seed < 80 && !grabbed; seed++) {
      const r = applyIntent(
        { ...ready, rng: seed },
        { type: 'followUp', creatureId: z, kind: 'grab' },
        world,
      );
      if (r.ok && r.state.creatures.find((c) => c.id === 'gob')?.restraint) grabbed = r.state;
    }
    expect(grabbed).not.toBeNull();
    const g = grabbed ? creature(grabbed, 'gob') : null;
    expect(g?.restraint).toMatchObject({ kind: 'grabbed', by: z, dc: 17, endsAfterTurnOf: 'fenn' });
    // Le gobelin empoigné ne peut plus marcher ; il est pris au dépourvu.
    if (!grabbed?.combat) throw new Error('combat');
    const goblinTurn: GameState = JSON.parse(JSON.stringify(grabbed)) as GameState;
    if (!goblinTurn.combat) throw new Error('combat');
    goblinTurn.combat.minion = null;
    goblinTurn.combat.activeId = 'gob';
    goblinTurn.combat.actionsLeft = 3;
    const walk = applyIntent(
      goblinTurn,
      { type: 'stride', creatureId: 'gob', path: [P(6, 2), P(7, 2)] },
      world,
    );
    expect(walk.ok).toBe(false);
    if (!walk.ok) expect(walk.message).toContain('empoigné');
    let free: GameState | null = null;
    for (let seed = 1; seed < 80 && !free; seed++) {
      const r = applyIntent(
        { ...goblinTurn, rng: seed },
        { type: 'escape', creatureId: 'gob' },
        world,
      );
      if (r.ok && !r.state.creatures.find((c) => c.id === 'gob')?.restraint) free = r.state;
    }
    expect(free).not.toBeNull();
  });

  it('loup : renversement après une Frappe réussie (Croc-en-jambe sans malus) et attaque en meute', () => {
    const s = summon(fennVs('goblin-warrior', P(6, 2), 40), 'summonAnimal', 'wolf', P(5, 2), 2);
    const wolf = s.combat?.minion?.id ?? '';
    const ctx = ctxOf(world, s, scripted([20, 1, 20, 1]));
    // Frappe (nat 20 = critique) : dégâts 1d6 = 1, ×2 ; puis renversement : Athlétisme nat 20.
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: wolf,
      targetId: 'gob',
      weaponId: 'wolf-jaws',
    });
    expect(ctx.s.combat?.lastStrike).toMatchObject({ attackerId: wolf, effects: ['knockdown'] });
    expect(ctx.s.combat?.attacksThisTurn).toBe(1);
    applyCombatIntent(ctx, { type: 'followUp', creatureId: wolf, kind: 'knockdown' });
    // Critique : 2 × (1 + 2) = 6 ; puis Croc-en-jambe réussi : à terre (critique : +1d6 = 1).
    const gob = ctx.s.creatures.find((c) => c.id === 'gob');
    expect(gob?.prone).toBe(true);
    expect(gob?.hp).toBe(40 - 6 - 1);
    // Ses 2 actions dépensées, le loup rend la main à Fenn.
    expect(ctx.s.combat?.minion).toBeNull();
    expect(ctx.s.combat?.activeId).toBe('fenn');
  });

  it('vipère : le venin inflige des dégâts de poison ; un mort-vivant y est immunisé', () => {
    const s = summon(fennVs('skeleton-guard', P(6, 2)), 'summonAnimal', 'viper');
    const viper = s.combat?.minion?.id ?? '';
    // Frappe : nat 15 (touche), dégâts 1d8−3 : 8 → 5 ; le squelette garde (4 PV) y passe ;
    // l'immunité au poison n'entre pas en jeu.
    const ctx = ctxOf(world, s, scripted([15, 8]));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: viper,
      targetId: 'gob',
      weaponId: 'viper-fangs',
    });
    expect(ctx.s.creatures.find((c) => c.id === 'gob')?.afflictions ?? []).toEqual([]);
    // Contre un gobelin : jet de Vigueur raté (1) → stade 1 : 1d8 poison.
    const s2 = summon(fennVs(), 'summonAnimal', 'viper');
    const v2 = s2.combat?.minion?.id ?? '';
    const ctx2 = ctxOf(world, s2, scripted([15, 4, 1, 3]));
    applyCombatIntent(ctx2, {
      type: 'strike',
      creatureId: v2,
      targetId: 'gob',
      weaponId: 'viper-fangs',
    });
    const gob = ctx2.s.creatures.find((c) => c.id === 'gob');
    expect(gob?.afflictions).toEqual([{ id: 'viper-venom', stage: 1, roundsLeft: 4 }]);
    // 6 PV − 1 (crocs) − 3 (poison)
    expect(gob?.hp).toBe(2);
  });

  it('araignée : la toile immobilise (S’échapper DD 17) ; diablotin : souffle puis recharge', () => {
    const s = summon(
      fennVs('goblin-warrior', P(9, 2)),
      'summonAnimal',
      'hunting-spider',
      P(5, 2),
      2,
    );
    const sp = s.combat?.minion?.id ?? '';
    const ctx = ctxOf(world, s, scripted([18]));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: sp,
      targetId: 'gob',
      weaponId: 'spider-web',
    });
    expect(ctx.s.creatures.find((c) => c.id === 'gob')?.restraint).toMatchObject({
      kind: 'webbed',
      dc: 17,
    });
    const s2 = summon(fennVs('goblin-warrior', P(7, 2), 40), 'summonElemental', 'earth-scamp');
    const sc = s2.combat?.minion?.id ?? '';
    // Recharge 1d4 = 2 ; dégâts 2d6 = 3 + 3 ; Réflexes du gobelin : nat 2 → échec : 6 dégâts.
    const ctx2 = ctxOf(world, s2, scripted([2, 3, 3, 2]));
    applyCombatIntent(ctx2, { type: 'breath', creatureId: sc, point: P(7, 2) });
    expect(ctx2.s.creatures.find((c) => c.id === 'gob')?.hp).toBe(40 - 6);
    expect(ctx2.s.creatures.find((c) => c.id === sc)?.breathReadyRound).toBe(4);
  });
});

function templateLevel(s: GameState, id: string): number {
  return world.templates[creature(s, id).templateId]?.level ?? NaN;
}
