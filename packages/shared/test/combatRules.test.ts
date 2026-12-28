import { describe, expect, it } from 'vitest';
import {
  PREGENS,
  applyCombatIntent,
  coverBetween,
  degreeChances,
  degreeOf,
  evaluateStrike,
  inMeleeReach,
  isFlankedBy,
  performStrike,
} from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';
import { testWorld } from './helpers/fixtures.ts';

const world = arenaWorld();

describe('degrés de réussite', () => {
  it('table complète avec 1 et 20 naturels', () => {
    // total, DD, naturel
    expect(degreeOf(25, 15, 10)).toBe('critSuccess');
    expect(degreeOf(24, 15, 10)).toBe('success');
    expect(degreeOf(15, 15, 10)).toBe('success');
    expect(degreeOf(14, 15, 10)).toBe('failure');
    expect(degreeOf(5, 15, 10)).toBe('critFailure');
    expect(degreeOf(6, 15, 10)).toBe('failure');
    // 20 naturel : +1 cran ; 1 naturel : −1 cran
    expect(degreeOf(14, 15, 20)).toBe('success');
    expect(degreeOf(16, 15, 20)).toBe('critSuccess');
    expect(degreeOf(16, 15, 1)).toBe('failure');
    expect(degreeOf(14, 15, 1)).toBe('critFailure');
    expect(degreeOf(40, 15, 1)).toBe('success');
  });

  it('probabilités exactes sur les 20 faces', () => {
    const c = degreeChances(7, 18); // il faut 11 ; 20 naturel = critique
    expect(c.success + c.critSuccess).toBeCloseTo(0.5, 10);
    expect(c.critSuccess).toBeCloseTo(0.05, 10);
  });
});

describe('personnages prêts à jouer (valeurs du cahier des charges)', () => {
  it('Kael, Lyra, Bram et Sora ont les valeurs attendues', () => {
    const v = Object.fromEntries(PREGENS.map((t) => [t.id, t]));
    expect([v.kael?.hpMax, v.lyra?.hpMax, v.sora?.hpMax, v.bram?.hpMax]).toEqual([20, 17, 15, 24]);
    expect([v.kael?.ac, v.lyra?.ac, v.sora?.ac, v.bram?.ac]).toEqual([18, 18, 18, 18]);
    // Lot 2b : Lyra a Elfe agile (+5 ft).
    expect([v.kael?.speedFeet, v.lyra?.speedFeet, v.sora?.speedFeet, v.bram?.speedFeet]).toEqual([
      25, 35, 25, 20,
    ]);
    expect([
      v.kael?.perception,
      v.lyra?.perception,
      v.sora?.perception,
      v.bram?.perception,
    ]).toEqual([6, 7, 6, 6]);
    expect([v.kael?.fortitude, v.kael?.reflex, v.kael?.will]).toEqual([7, 7, 4]);
    expect([v.lyra?.fortitude, v.lyra?.reflex, v.lyra?.will]).toEqual([6, 9, 5]);
    expect([v.sora?.fortitude, v.sora?.reflex, v.sora?.will]).toEqual([4, 9, 6]);
    expect([v.bram?.fortitude, v.bram?.reflex, v.bram?.will]).toEqual([7, 5, 6]);
    expect(v.kael?.attacks).toEqual([{ weaponId: 'longsword', bonus: 9, damageBonus: 4 }]);
    expect(v.lyra?.attacks).toEqual([
      { weaponId: 'compositeShortbow', bonus: 7, damageBonus: 0 },
      { weaponId: 'shortsword', bonus: 7, damageBonus: 1 },
    ]);
    expect(v.sora?.attacks).toEqual([{ weaponId: 'rapier', bonus: 7, damageBonus: 4 }]);
    expect(v.bram?.attacks).toEqual([
      { weaponId: 'greataxe', bonus: 7, damageBonus: 4 },
      { weaponId: 'compositeShortbow', bonus: 5, damageBonus: 2 },
    ]);
    expect(v.bram?.rageTempHp).toBe(3);
    expect([
      v.kael?.intimidation,
      v.lyra?.intimidation,
      v.sora?.intimidation,
      v.bram?.intimidation,
    ]).toEqual([3, 3, 5, 3]);
  });
});

describe('Frappe', () => {
  it('pénalité d’attaques multiples : 0 / −5 / −10, et 0 / −4 / −8 avec une arme agile', () => {
    const s = combatState(world, [
      { id: 'lyra', templateId: 'lyra', pos: P(4, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 4) },
    ]);
    const mods = (n: number, weapon: string): number => {
      const st = { ...s, combat: s.combat ? { ...s.combat, attacksThisTurn: n } : null };
      return evaluateStrike(st, world, creature(st, 'lyra'), creature(st, 'g1'), weapon).modifier;
    };
    expect([
      mods(0, 'compositeShortbow'),
      mods(1, 'compositeShortbow'),
      mods(2, 'compositeShortbow'),
    ]).toEqual([7, 2, -3]);
    // Lot 5 : Lyra dégaine son épée courte (elle garde l'arc dans l'autre main).
    creature(s, 'lyra').held = ['compositeShortbow', 'shortsword'];
    expect([
      mods(0, 'shortsword'),
      mods(1, 'shortsword'),
      mods(2, 'shortsword'),
      mods(3, 'shortsword'),
    ]).toEqual([7, 3, -1, -1]);
    // Une réaction n'applique pas la pénalité.
    const st = { ...s, combat: s.combat ? { ...s.combat, attacksThisTurn: 2 } : null };
    expect(
      evaluateStrike(st, world, creature(st, 'lyra'), creature(st, 'g1'), 'shortsword', {
        reaction: true,
      }).modifier,
    ).toBe(7);
  });

  it('critique : dégâts doublés (précision comprise), dé mortel ajouté après', () => {
    // Sora et Kael prennent le gobelin en tenaille : il est pris au dépourvu.
    const s = combatState(world, [
      { id: 'sora', templateId: 'sora', pos: P(3, 4) },
      { id: 'kael', templateId: 'kael', pos: P(5, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
    ]);
    const ctx = ctxOf(world, s, scripted([20, 3, 4, 5]));
    // Le gobelin a 6 PV ; on lui en donne plus pour lire les dégâts.
    creature(ctx.s, 'g1').hp = 100;
    performStrike(ctx, creature(ctx.s, 'sora'), creature(ctx.s, 'g1'), 'rapier');
    // 2 × (1d6 3 + 4 Dex + 1d6 sournoise 4) + mortel d8 5 = 27
    expect(creature(ctx.s, 'g1').hp).toBe(100 - 27);
    expect(ctx.events.find((e) => e.type === 'damage')).toMatchObject({
      amount: 27,
      critical: true,
    });
  });

  it('attaque sournoise seulement contre une cible prise au dépourvu', () => {
    const s = combatState(world, [
      { id: 'sora', templateId: 'sora', pos: P(3, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
    ]);
    const ctx = ctxOf(world, s, scripted([15, 3]));
    creature(ctx.s, 'g1').hp = 100;
    performStrike(ctx, creature(ctx.s, 'sora'), creature(ctx.s, 'g1'), 'rapier');
    expect(creature(ctx.s, 'g1').hp).toBe(100 - 7); // 1d6 (3) + 4, pas de sournoise
  });

  it('prise en tenaille : alliés exactement opposés et capables d’attaquer', () => {
    const base = [
      { id: 'kael', templateId: 'kael', pos: P(3, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
    ];
    const s1 = combatState(world, [...base, { id: 'bram', templateId: 'bram', pos: P(5, 4) }]);
    expect(isFlankedBy(s1, world, creature(s1, 'g1'), creature(s1, 'kael'))).toBe(true);
    const s2 = combatState(world, [...base, { id: 'bram', templateId: 'bram', pos: P(5, 5) }]);
    expect(isFlankedBy(s2, world, creature(s2, 'g1'), creature(s2, 'kael'))).toBe(false);
    const s3 = combatState(world, [...base, { id: 'bram', templateId: 'bram', pos: P(5, 4) }]);
    creature(s3, 'bram').unconscious = true;
    expect(isFlankedBy(s3, world, creature(s3, 'g1'), creature(s3, 'kael'))).toBe(false);
    const diag = combatState(world, [
      { id: 'kael', templateId: 'kael', pos: P(3, 3) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'bram', templateId: 'bram', pos: P(5, 5) },
    ]);
    expect(isFlankedBy(diag, world, creature(diag, 'g1'), creature(diag, 'kael'))).toBe(true);
    const ev = evaluateStrike(s1, world, creature(s1, 'kael'), creature(s1, 'g1'), 'longsword');
    expect(ev.offGuard).toBe(true);
    expect(ev.dc).toBe(14);
  });

  it('hauteur : pas de corps à corps entre le pont (z = 2) et le chemin (z = 0)', () => {
    const w = testWorld();
    const s = combatState(
      w,
      [
        { id: 'kael', templateId: 'kael', pos: P(19, 14, 1) },
        { id: 'g1', templateId: 'goblin-warrior', pos: P(20, 14, 0) },
      ],
      'exterieur',
    );
    expect(inMeleeReach(w, creature(s, 'kael'), creature(s, 'g1'))).toBe(false);
    const ev = evaluateStrike(s, w, creature(s, 'kael'), creature(s, 'g1'), 'longsword');
    expect(ev.possible).toBe(false);
    expect(ev.reasonCode).toBe('out_of_range');
    // À 1 niveau d'écart (marche d'escalier), le corps à corps est possible.
    const s2 = combatState(
      w,
      [
        { id: 'kael', templateId: 'kael', pos: P(10, 5) },
        { id: 'g1', templateId: 'goblin-warrior', pos: P(11, 5) },
      ],
      'exterieur',
    );
    expect(inMeleeReach(w, creature(s2, 'kael'), creature(s2, 'g1'))).toBe(true);
  });

  it('abri et ligne de vue sur la carte extérieure', () => {
    const w = testWorld();
    const make = (
      a: [number, number, 0 | 1],
      b: [number, number, 0 | 1],
      extra: [number, number][] = [],
    ) =>
      combatState(
        w,
        [
          { id: 'lyra', templateId: 'lyra', pos: P(...a) },
          { id: 'g1', templateId: 'goblin-warrior', pos: P(...b) },
          ...extra.map(([x, y], i) => ({ id: `x${i}`, templateId: 'kael', pos: P(x, y) })),
        ],
        'exterieur',
      );
    const cov = (s: ReturnType<typeof make>): string =>
      coverBetween(s, w, creature(s, 'lyra'), creature(s, 'g1'));
    // Derrière la haie du chemin creux : abri standard.
    expect(cov(make([10, 12, 0], [10, 14, 0]))).toBe('standard');
    // Derrière un allié : abri inférieur.
    expect(cov(make([10, 8, 0], [10, 10, 0], [[10, 9]]))).toBe('lesser');
    // À travers la maison : pas de ligne de vue.
    expect(cov(make([21, 5, 0], [28, 5, 0]))).toBe('blocked');
    // Du pont vers le chemin : rien entre les deux.
    expect(cov(make([19, 14, 1], [16, 14, 0]))).toBe('none');
  });

  it('portée : −2 par facteur au-delà du premier ; Chasser une proie annule le 2e', () => {
    const s = combatState(world, [
      { id: 'lyra', templateId: 'lyra', pos: P(0, 0) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(0, 0) },
    ]);
    // Carte de 10 × 10 : on se sert de la carte de test pour les longues distances.
    const w = testWorld();
    const far = combatState(
      w,
      [
        { id: 'lyra', templateId: 'lyra', pos: P(0, 0) },
        { id: 'g1', templateId: 'goblin-warrior', pos: P(0, 15) }, // 75 ft : 2e facteur
      ],
      'exterieur',
    );
    const ev = evaluateStrike(
      far,
      w,
      creature(far, 'lyra'),
      creature(far, 'g1'),
      'compositeShortbow',
    );
    expect(ev.modifierParts).toContainEqual({ label: 'portée (2 facteurs)', value: -2 });
    creature(far, 'lyra').preyId = 'g1';
    expect(
      evaluateStrike(far, w, creature(far, 'lyra'), creature(far, 'g1'), 'compositeShortbow')
        .modifier,
    ).toBe(7);
    expect(s.creatures).toHaveLength(2);
  });
});

describe('réactions', () => {
  it('Frappe réactive : déclenchée par Marcher à l’allonge de Kael, pas par Faire un pas, une fois par round', () => {
    const base = (): ReturnType<typeof combatState> =>
      combatState(world, [
        { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
        { id: 'kael', templateId: 'kael', pos: P(5, 4) },
      ]);
    // Marcher : d20 du gobelin non utilisé, Kael frappe (d20 2 → échec), on garde le gobelin en vie.
    const ctx = ctxOf(world, base(), scripted([2]));
    applyCombatIntent(ctx, { type: 'stride', creatureId: 'g1', path: [P(4, 4), P(3, 4), P(2, 4)] });
    expect(ctx.events.some((e) => e.type === 'reaction' && e.name === 'Frappe réactive')).toBe(
      true,
    );
    expect(ctx.s.combat?.reactionAvailable['kael']).toBe(false);
    expect(ctx.s.combat?.attacksThisTurn).toBe(0);
    expect(creature(ctx.s, 'g1').pos).toEqual(P(2, 4));
    // Faire un pas : aucune réaction.
    const ctx2 = ctxOf(world, base(), scripted([]));
    applyCombatIntent(ctx2, { type: 'step', creatureId: 'g1', to: P(3, 4) });
    expect(ctx2.events.some((e) => e.type === 'reaction')).toBe(false);
  });

  it('Frappe réactive : un tir à côté de Kael la déclenche, et un coup mortel arrête l’action', () => {
    const s = combatState(world, [
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'kael', templateId: 'kael', pos: P(5, 4) },
      { id: 'lyra', templateId: 'lyra', pos: P(4, 8) },
    ]);
    const ctx = ctxOf(world, s, scripted([15, 6]));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'g1',
      targetId: 'lyra',
      weaponId: 'shortbow',
    });
    expect(creature(ctx.s, 'g1').dead).toBe(true);
    expect(creature(ctx.s, 'lyra').hp).toBe(17);
  });

  it('Blocage au bouclier : −5 dégâts, le bouclier subit le reste, inutilisable une fois brisé', () => {
    const s = combatState(world, [
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'kael', templateId: 'kael', pos: P(5, 4) },
    ]);
    creature(s, 'kael').shieldRaised = true;
    // Critique : 2 × (1d6 6) = 12 → 5 bloqués, Kael et le bouclier prennent 7.
    const ctx = ctxOf(world, s, scripted([20, 6]));
    performStrike(ctx, creature(ctx.s, 'g1'), creature(ctx.s, 'kael'), 'dogslicer');
    expect(creature(ctx.s, 'kael').hp).toBe(20 - 7);
    expect(creature(ctx.s, 'kael').shieldHp).toBe(13);
    expect(ctx.events.find((e) => e.type === 'damage')).toMatchObject({ amount: 7, blocked: 5 });
    // Bouclier à 13 PV : un nouveau blocage de 5 dégâts restants le brise (8 ≤ seuil 10).
    const s2 = JSON.parse(JSON.stringify(ctx.s)) as typeof s;
    if (s2.combat) s2.combat.reactionAvailable['kael'] = true;
    const ctx2 = ctxOf(world, s2, scripted([20, 5]));
    performStrike(ctx2, creature(ctx2.s, 'g1'), creature(ctx2.s, 'kael'), 'dogslicer');
    expect(creature(ctx2.s, 'kael').shieldBroken).toBe(true);
    expect(creature(ctx2.s, 'kael').shieldRaised).toBe(false);
  });
});
