/**
 * Lot 2b : sorts, nouveaux états (à terre, endormi), dons de niveau 1, Bond et chute,
 * abri aux coins, Attaque surprise. Les dés sont scriptés (scripted) pour chaque test.
 */
import { describe, expect, it } from 'vitest';
import type { Ctx, GameState, Intent, Roller, World } from '../src/index.ts';
import {
  BESTIARY,
  PREGENS,
  applyCombatIntent,
  applyIntent,
  buildTestMaps,
  coneColumns,
  coverBetween,
  createInitialState,
  createWorld,
  evaluateStrike,
  leapTargets,
  performStrike,
  resolveSpell,
} from '../src/index.ts';
import type { Placement } from './helpers/combat.ts';
import { P, apply, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world = arenaWorld();

function run(w: World, s: GameState, dice: Roller | number[], intent: Intent): Ctx {
  const ctx = ctxOf(w, s, Array.isArray(dice) ? scripted(dice) : dice);
  applyCombatIntent(ctx, intent);
  return ctx;
}

function state(placements: Placement[], w: World = world): GameState {
  return combatState(w, placements);
}

const cast = (
  creatureId: string,
  spellId: string,
  actions: number,
  extra: { targetIds?: string[]; point?: { x: number; y: number; layer: 0 | 1 } } = {},
): Intent => ({ type: 'castSpell', creatureId, spellId, actions, ...extra });

describe('personnages lanceurs de sorts', () => {
  it('Isaure et Fenn : PV, CA, Vitesse, attaque et DD des sorts, emplacements', () => {
    const v = Object.fromEntries(PREGENS.map((t) => [t.id, t]));
    expect([v.isaure?.hpMax, v.fenn?.hpMax]).toEqual([18, 12]);
    expect([v.isaure?.ac, v.fenn?.ac]).toEqual([15, 15]);
    expect([v.isaure?.speedFeet, v.fenn?.speedFeet]).toEqual([25, 35]);
    expect([v.isaure?.spellcasting?.attack, v.isaure?.spellcasting?.dc]).toEqual([7, 17]);
    expect([v.fenn?.spellcasting?.attack, v.fenn?.spellcasting?.dc]).toEqual([7, 17]);
    const s = createInitialState(createWorld(buildTestMaps()), 'exterieur', 'depart');
    const isaure = creature(s, 'isaure').spellcasting;
    const fenn = creature(s, 'fenn').spellcasting;
    expect(isaure?.slots.map((x) => `${x.kind}:${x.spellId}`)).toEqual([
      'normal:bless',
      'normal:heal',
      'font:heal',
      'font:heal',
      'font:heal',
      'font:heal',
    ]);
    expect(fenn?.slots.map((x) => `${x.kind}:${x.spellId}`)).toEqual([
      'normal:sleep',
      'normal:forceBarrage',
      'curriculum:breatheFire',
    ]);
    expect([isaure?.focusPoints, fenn?.focusPoints]).toEqual([1, 1]);
    // 6 personnages et 12 gobelins sur la carte extérieure.
    expect(s.creatures.filter((c) => c.side === 'party')).toHaveLength(6);
    expect(s.creatures.filter((c) => c.side === 'enemy')).toHaveLength(12);
  });

  it('préparation des sorts : listes autorisées, refusée en combat', () => {
    const w = createWorld(buildTestMaps());
    const s = createInitialState(w, 'exterieur', 'depart');
    const ok = apply(
      s,
      { type: 'setPrepared', creatureId: 'fenn', prepared: ['grease', 'sleep', 'forceBarrage'] },
      w,
    );
    expect(creature(ok, 'fenn').spellcasting?.slots.map((x) => x.spellId)).toEqual([
      'grease',
      'sleep',
      'forceBarrage',
    ]);
    // L'emplacement du programme n'accepte que Souffle de feu ou Projectile magique.
    expect(
      applyIntent(
        s,
        { type: 'setPrepared', creatureId: 'fenn', prepared: ['grease', 'sleep', 'grease'] },
        w,
      ),
    ).toMatchObject({ ok: false });
    const fight = apply(s, { type: 'engage', targetId: 'gobelin-1' }, w);
    expect(
      applyIntent(
        fight,
        { type: 'setPrepared', creatureId: 'fenn', prepared: ['grease', 'sleep', 'forceBarrage'] },
        w,
      ),
    ).toMatchObject({ ok: false, reason: 'in_combat' });
  });
});

describe('Guérison, Stabilisation, Bénédiction du guérisseur', () => {
  it('1 action au contact : un mourant reprend connaissance, blessé +1, reste à terre ; d10 (Mains guérisseuses)', () => {
    const s = state([
      { id: 'isaure', templateId: 'isaure', pos: P(4, 4) },
      { id: 'sora', templateId: 'sora', pos: P(5, 4) },
      { id: 'kael', templateId: 'kael', pos: P(8, 8) },
      { id: 'gx', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    Object.assign(creature(s, 'sora'), {
      hp: 0,
      dying: 1,
      wounded: 0,
      unconscious: true,
      prone: true,
    });
    const ctx = run(world, s, [10], cast('isaure', 'heal', 1, { targetIds: ['sora'] }));
    const sora = creature(ctx.s, 'sora');
    expect(sora.hp).toBe(10); // un d10 grâce à Mains guérisseuses
    expect([sora.dying, sora.wounded, sora.unconscious, sora.prone]).toEqual([0, 1, false, true]);
    expect(ctx.s.combat?.actionsLeft).toBe(2);
    // Hors contact : refusé.
    expect(() => run(world, s, [5], cast('isaure', 'heal', 1, { targetIds: ['kael'] }))).toThrow(
      /toucher/,
    );
  });

  it('2 actions à 30 ft : +8 PV, +2 avec Bénédiction du guérisseur ; 3 actions : soigne aussi les ennemis', () => {
    const s = state([
      { id: 'isaure', templateId: 'isaure', pos: P(1, 1) },
      { id: 'kael', templateId: 'kael', pos: P(5, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(1, 5) },
    ]);
    creature(s, 'kael').hp = 2;
    creature(s, 'g1').hp = 1;
    const blessed = run(
      world,
      s,
      [],
      cast('isaure', 'healersBlessing', 1, { targetIds: ['kael'] }),
    );
    expect(creature(blessed.s, 'isaure').spellcasting?.focusPoints).toBe(0);
    const healed = run(world, blessed.s, [3], cast('isaure', 'heal', 2, { targetIds: ['kael'] }));
    expect(creature(healed.s, 'kael').hp).toBe(2 + 3 + 8 + 2);
    const area = run(world, s, [4], cast('isaure', 'heal', 3));
    expect(creature(area.s, 'kael').hp).toBe(6);
    expect(creature(area.s, 'g1').hp).toBe(5);
  });

  it('5 Guérison par jour (1 préparée + 4 de la source divine), puis refus', () => {
    let s = state([
      { id: 'isaure', templateId: 'isaure', pos: P(1, 1) },
      { id: 'kael', templateId: 'kael', pos: P(2, 1) },
      { id: 'gx', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    for (let i = 0; i < 5; i++) {
      s = run(world, s, [1], cast('isaure', 'heal', 1, { targetIds: ['kael'] })).s;
      s.combat = { ...(s.combat as NonNullable<GameState['combat']>), actionsLeft: 3 };
    }
    expect(() => run(world, s, [1], cast('isaure', 'heal', 1, { targetIds: ['kael'] }))).toThrow(
      /dépensés/,
    );
  });

  it('Stabilisation : le mourant perd mourant, blessé +1, reste inconscient', () => {
    const s = state([
      { id: 'isaure', templateId: 'isaure', pos: P(1, 1) },
      { id: 'sora', templateId: 'sora', pos: P(6, 1) },
      { id: 'gx', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    Object.assign(creature(s, 'sora'), { hp: 0, dying: 2, unconscious: true });
    const ctx = run(world, s, [], cast('isaure', 'stabilize', 2, { targetIds: ['sora'] }));
    const sora = creature(ctx.s, 'sora');
    expect([sora.dying, sora.wounded, sora.unconscious]).toEqual([0, 1, true]);
  });
});

describe('Bénédiction', () => {
  it('+1 aux attaques des alliés à 15 ft ; Maintenir : +10 ft, pas le round du lancement', () => {
    const s = state([
      { id: 'isaure', templateId: 'isaure', pos: P(1, 1) },
      { id: 'kael', templateId: 'kael', pos: P(3, 1) },
      { id: 'lyra', templateId: 'lyra', pos: P(1, 6) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 1) },
    ]);
    const ctx = run(world, s, [], cast('isaure', 'bless', 2));
    const kaelParts = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'kael'),
      creature(ctx.s, 'g1'),
      'longsword',
    );
    expect(kaelParts.modifierParts).toContainEqual({ label: 'Bénédiction', value: 1 });
    const lyraParts = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'lyra'),
      creature(ctx.s, 'g1'),
      'compositeShortbow',
    );
    expect(lyraParts.modifierParts.some((p) => p.label === 'Bénédiction')).toBe(false);
    expect(() =>
      run(world, ctx.s, [], { type: 'sustain', creatureId: 'isaure', spellId: 'bless' }),
    ).toThrow(/déjà/);
    const next = JSON.parse(JSON.stringify(ctx.s)) as GameState;
    if (next.combat) Object.assign(next.combat, { round: 2, actionsLeft: 3 });
    const sustained = run(world, next, [], {
      type: 'sustain',
      creatureId: 'isaure',
      spellId: 'bless',
    });
    expect(creature(sustained.s, 'isaure').bless?.radius).toBe(25);
    expect(
      evaluateStrike(
        sustained.s,
        world,
        creature(sustained.s, 'lyra'),
        creature(sustained.s, 'g1'),
        'compositeShortbow',
      ).modifierParts,
    ).toContainEqual({ label: 'Bénédiction', value: 1 });
  });
});

describe('Sommeil et état endormi', () => {
  it('échec = endormi ; −4 CA et pris au dépourvu ; les dégâts réveillent ; incapacité', () => {
    const s = state([
      { id: 'fenn', templateId: 'fenn', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(5, 4) },
      { id: 'kael', templateId: 'kael', pos: P(3, 4) },
    ]);
    creature(s, 'g1').hp = 100;
    const ctx = run(world, s, [3, 18], cast('fenn', 'sleep', 2, { point: P(4, 4) }));
    expect(creature(ctx.s, 'g1').asleep).toBe(true);
    expect(creature(ctx.s, 'g2').asleep).toBe(false);
    const ev = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'kael'),
      creature(ctx.s, 'g1'),
      'longsword',
    );
    expect(ev.dc).toBe(16 - 2 - 4);
    expect(ev.offGuardReasons).toContain('endormi');
    const hit = ctxOf(world, ctx.s, scripted([5, 3]));
    performStrike(hit, creature(hit.s, 'kael'), creature(hit.s, 'g1'), 'longsword');
    expect(creature(hit.s, 'g1').asleep).toBe(false);

    // Incapacité : une créature de niveau > 2 × rang (ici 3) améliore son résultat d'un cran.
    const big = { ...(BESTIARY[0] as (typeof BESTIARY)[number]), id: 'gros', level: 3 };
    const w2 = arenaWorld();
    (w2.templates as Record<string, typeof big>).gros = big;
    const s2 = combatState(w2, [
      { id: 'fenn', templateId: 'fenn', pos: P(1, 1) },
      { id: 'o1', templateId: 'gros', pos: P(4, 4) },
    ]);
    // 9 + 3 = 12 contre 17 : échec, amélioré en réussite par l'incapacité.
    const c2 = run(w2, s2, [9], cast('fenn', 'sleep', 2, { point: P(4, 4) }));
    expect(creature(c2.s, 'o1').asleep).toBe(false);
  });

  it('un allié au contact réveille le dormeur ; au début de son tour, Perception DD 10', () => {
    const s = state([
      { id: 'g2', templateId: 'goblin-warrior', pos: P(5, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'kael', templateId: 'kael', pos: P(8, 8) },
    ]);
    creature(s, 'g1').asleep = true;
    const woken = run(world, s, [], { type: 'wake', creatureId: 'g2', targetId: 'g1' });
    expect(creature(woken.s, 'g1').asleep).toBe(false);
    // Fin du tour de g2 : g1 dort encore et teste sa Perception (+2 −4) : 12 → 10, réveillé.
    const ended = run(world, s, [12], { type: 'endTurn', creatureId: 'g2' });
    expect(creature(ended.s, 'g1').asleep).toBe(false);
    expect(ended.s.combat?.activeId).toBe('g1');
    const still = run(world, s, [5], { type: 'endTurn', creatureId: 'g2' });
    expect(creature(still.s, 'g1').asleep).toBe(true);
    expect(still.s.combat?.activeId).toBe('kael');
  });
});

describe('Graisse, à terre, Se relever', () => {
  it('échec = à terre ; à terre : pris au dépourvu, −2 aux attaques ; Se relever coûte 1 action', () => {
    const s = state([
      { id: 'fenn', templateId: 'fenn', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'kael', templateId: 'kael', pos: P(3, 4) },
    ]);
    const prepared = creature(s, 'fenn').spellcasting;
    if (prepared) prepared.slots[0] = { spellId: 'grease', kind: 'normal', rank: 1, used: false };
    const ctx = run(world, s, [2], cast('fenn', 'grease', 2, { point: P(4, 4) }));
    expect(creature(ctx.s, 'g1').prone).toBe(true);
    expect(ctx.s.zones).toHaveLength(1);
    expect(ctx.s.zones[0]?.endsRound).toBe(11);
    const ev = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'kael'),
      creature(ctx.s, 'g1'),
      'longsword',
    );
    expect(ev.offGuardReasons).toContain('à terre');
    const gob = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'g1'),
      creature(ctx.s, 'kael'),
      'dogslicer',
    );
    expect(gob.modifierParts).toContainEqual({ label: 'à terre', value: -2 });
    const g1Turn = JSON.parse(JSON.stringify(ctx.s)) as GameState;
    if (g1Turn.combat) Object.assign(g1Turn.combat, { activeId: 'g1', actionsLeft: 3 });
    expect(() => run(world, g1Turn, [], { type: 'step', creatureId: 'g1', to: P(5, 5) })).toThrow(
      /relever/,
    );
    // Se relever est une action de déplacement : Kael, au contact, fait une Frappe réactive (ratée).
    const up = run(world, g1Turn, [1], { type: 'stand', creatureId: 'g1' });
    expect(up.s.log.some((l) => l.text.includes('Frappe réactive'))).toBe(true);
    expect(creature(up.s, 'g1').prone).toBe(false);
    expect(up.s.combat?.actionsLeft).toBe(2);
  });

  it('entrer dans la graisse en marchant : un jet ; un échec fait tomber et arrête le déplacement', () => {
    const s = state([
      { id: 'kael', templateId: 'kael', pos: P(1, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    s.zones.push({
      id: 'z',
      kind: 'grease',
      mapId: 'arene',
      cells: [P(3, 4), P(4, 4)],
      dc: 17,
      casterId: 'x',
      endsRound: 9,
    });
    const path = [P(1, 4), P(2, 4), P(3, 4), P(4, 4), P(5, 4)];
    const fell = run(world, s, [1], { type: 'stride', creatureId: 'kael', path });
    expect(creature(fell.s, 'kael').pos).toEqual(P(3, 4));
    expect(creature(fell.s, 'kael').prone).toBe(true);
    const passed = run(world, s, [19], { type: 'stride', creatureId: 'kael', path });
    expect(creature(passed.s, 'kael').pos).toEqual(P(5, 4));
    expect(creature(passed.s, 'kael').prone).toBe(false);
  });
});

describe('sorts de zone et de dégâts', () => {
  it('cône de 15 ft : 7 cases dans l’axe, 6 en diagonale', () => {
    const east = coneColumns({ x: 0, y: 0 }, { x: 1, y: 0 }, 15)
      .map((c) => `${c.x},${c.y}`)
      .sort();
    expect(east).toEqual(['1,0', '2,-1', '2,0', '2,1', '3,-1', '3,0', '3,1'].sort());
    const diag = coneColumns({ x: 0, y: 0 }, { x: 1, y: 1 }, 15)
      .map((c) => `${c.x},${c.y}`)
      .sort();
    expect(diag).toEqual(['1,1', '1,2', '1,3', '2,1', '2,2', '3,1'].sort());
  });

  it('Souffle de feu : dégâts lancés une fois, Réflexes basique (0, moitié, entier, double), alliés compris', () => {
    const s = state([
      { id: 'fenn', templateId: 'fenn', pos: P(4, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 4) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(6, 5) },
      { id: 'g3', templateId: 'goblin-warrior', pos: P(7, 4) },
      { id: 'kael', templateId: 'kael', pos: P(6, 3) },
    ]);
    for (const id of ['g1', 'g2', 'g3']) creature(s, id).hp = 100;
    creature(s, 'kael').hp = 20;
    // 2d6 = 3 + 4 ; g1 20 (critique : 0), g2 10 (réussite : 3), g3 1 naturel (échec critique : 14),
    // Kael 9 + 7 = 16 (échec : 7).
    const ctx = run(
      world,
      s,
      [3, 4, 20, 10, 1, 9],
      cast('fenn', 'breatheFire', 2, { point: P(5, 4) }),
    );
    expect([creature(ctx.s, 'g1').hp, creature(ctx.s, 'g2').hp, creature(ctx.s, 'g3').hp]).toEqual([
      100, 97, 86,
    ]);
    expect(creature(ctx.s, 'kael').hp).toBe(13);
    expect(creature(ctx.s, 'fenn').spellcasting?.slots[2]?.used).toBe(true);
  });

  it('Projectile magique : 1 projectile par action, automatique ; objet lié pour le relancer une fois', () => {
    const s = state([
      { id: 'fenn', templateId: 'fenn', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    creature(s, 'g1').hp = 100;
    const ctx = run(world, s, [2, 3, 4], cast('fenn', 'forceBarrage', 3, { targetIds: ['g1'] }));
    expect(creature(ctx.s, 'g1').hp).toBe(100 - 12);
    const again = JSON.parse(JSON.stringify(ctx.s)) as GameState;
    if (again.combat) again.combat.actionsLeft = 3;
    const bond = run(world, again, [1], cast('fenn', 'forceBarrage', 1, { targetIds: ['g1'] }));
    expect(creature(bond.s, 'fenn').spellcasting?.bondUsed).toBe(true);
    expect(creature(bond.s, 'g1').hp).toBe(88 - 2);
    expect(() =>
      run(world, bond.s, [1], cast('fenn', 'forceBarrage', 1, { targetIds: ['g1'] })),
    ).toThrow(/dépensés/);
  });

  it('Lance divine : attaque de sort (+7), compte pour les attaques multiples ; double sur un critique', () => {
    const s = state([
      { id: 'isaure', templateId: 'isaure', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(6, 1) },
    ]);
    creature(s, 'g1').hp = 100;
    const ctx = run(world, s, [19, 2, 3], cast('isaure', 'divineLance', 2, { targetIds: ['g1'] }));
    expect(creature(ctx.s, 'g1').hp).toBe(100 - 10);
    expect(ctx.s.combat?.attacksThisTurn).toBe(1);
    expect(ctx.s.log.some((l) => l.text.includes('+7 attaque de sort'))).toBe(true);
  });

  it('Arc électrique : 2 cibles, un seul jet de dégâts ; Explosion caustique : acide persistant', () => {
    const s = state([
      { id: 'fenn', templateId: 'fenn', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 1) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(4, 3) },
    ]);
    creature(s, 'g1').hp = 100;
    creature(s, 'g2').hp = 100;
    const arc = run(
      world,
      s,
      [2, 3, 5, 15],
      cast('fenn', 'electricArc', 2, { targetIds: ['g1', 'g2'] }),
    );
    expect([creature(arc.s, 'g1').hp, creature(arc.s, 'g2').hp]).toEqual([95, 98]);
    const blast = run(world, s, [6, 1], cast('fenn', 'causticBlast', 2, { point: P(4, 1) }));
    expect(creature(blast.s, 'g1').hp).toBe(100 - 12);
    expect(creature(blast.s, 'g1').persistent).toEqual([{ amount: 1, type: 'acid' }]);
    // Fin du tour de g1 : 1 dégât d'acide, puis jet plat 15 : l'acide cesse.
    const g1Turn = JSON.parse(JSON.stringify(blast.s)) as GameState;
    if (g1Turn.combat) Object.assign(g1Turn.combat, { activeId: 'g1', actionsLeft: 3 });
    const ended = run(world, g1Turn, [15], { type: 'endTurn', creatureId: 'g1' });
    expect(creature(ended.s, 'g1').hp).toBe(87);
    expect(creature(ended.s, 'g1').persistent).toEqual([]);
  });

  it('Bouclier : +1 CA (le meilleur bonus de circonstance), bloque 5 dégâts, puis plus de Bouclier', () => {
    const s = state([
      { id: 'fenn', templateId: 'fenn', pos: P(4, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 4) },
    ]);
    const ctx = run(world, s, [], cast('fenn', 'shield', 1));
    const ev = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'g1'),
      creature(ctx.s, 'fenn'),
      'dogslicer',
    );
    expect(ev.dc).toBe(16);
    const hit = ctxOf(world, ctx.s, scripted([15, 6]));
    performStrike(hit, creature(hit.s, 'g1'), creature(hit.s, 'fenn'), 'dogslicer');
    expect(creature(hit.s, 'fenn').hp).toBe(12 - 1);
    expect(creature(hit.s, 'fenn').shieldSpellSpent).toBe(true);
    const again = JSON.parse(JSON.stringify(hit.s)) as GameState;
    if (again.combat) Object.assign(again.combat, { activeId: 'fenn', actionsLeft: 3 });
    expect(() => run(world, again, [], cast('fenn', 'shield', 1))).toThrow(/plus de Bouclier/);
  });
});

describe('dons de niveau 1', () => {
  it('Charge soudaine : deux Marcher et une Frappe pour 2 actions (déluge)', () => {
    const s = state([
      { id: 'kael', templateId: 'kael', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(8, 1) },
      { id: 'gx', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    const path = [1, 2, 3, 4, 5, 6, 7].map((x) => P(x, 1));
    const ctx = run(world, s, [15, 5], {
      type: 'suddenCharge',
      creatureId: 'kael',
      path,
      targetId: 'g1',
      weaponId: 'longsword',
    });
    expect(creature(ctx.s, 'kael').pos).toEqual(P(7, 1));
    expect(creature(ctx.s, 'g1').dead).toBe(true);
    expect(ctx.s.combat?.actionsLeft).toBe(1);
    expect(ctx.s.combat?.flourishUsed).toBe(true);
    // Trop loin : 11 cases, plus que deux fois 25 ft.
    const far = state([
      { id: 'kael', templateId: 'kael', pos: P(0, 0) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    const long = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => P(x, 0)).concat([P(9, 1), P(9, 2)]);
    expect(() =>
      run(world, far, [], {
        type: 'suddenCharge',
        creatureId: 'kael',
        path: long,
        targetId: 'g1',
        weaponId: 'longsword',
      }),
    ).toThrow(/Trop loin/);
  });

  it('Bouclier réactif : seulement si lever le bouclier transforme le coup en échec', () => {
    const s = state([
      { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 4) },
      { id: 'kael', templateId: 'kael', pos: P(4, 4) },
    ]);
    const saved = ctxOf(world, s, scripted([12]));
    performStrike(saved, creature(saved.s, 'g1'), creature(saved.s, 'kael'), 'dogslicer');
    expect(creature(saved.s, 'kael').hp).toBe(20);
    expect(creature(saved.s, 'kael').shieldRaised).toBe(true);
    expect(saved.s.combat?.reactionAvailable.kael).toBe(false);
    const useless = ctxOf(world, s, scripted([16, 3]));
    performStrike(useless, creature(useless.s, 'g1'), creature(useless.s, 'kael'), 'dogslicer');
    expect(useless.s.combat?.reactionAvailable.kael).toBe(true);
    expect(creature(useless.s, 'kael').hp).toBe(17);
  });

  it('Esquive agile : +2 CA contre l’attaque, au prix de la réaction', () => {
    const s = state([
      { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 4) },
      { id: 'sora', templateId: 'sora', pos: P(4, 4) },
    ]);
    const ctx = ctxOf(world, s, scripted([12]));
    performStrike(ctx, creature(ctx.s, 'g1'), creature(ctx.s, 'sora'), 'dogslicer');
    expect(creature(ctx.s, 'sora').hp).toBe(15);
    expect(ctx.s.combat?.reactionAvailable.sora).toBe(false);
  });

  it('Tir du chasseur : deux Frappes contre la proie, attaques multiples ; un seul déluge par tour', () => {
    const s = state([
      { id: 'lyra', templateId: 'lyra', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 1) },
    ]);
    creature(s, 'lyra').preyId = 'g1';
    creature(s, 'g1').hp = 100;
    const ctx = run(world, s, [15, 4, 3, 12], {
      type: 'huntedShot',
      creatureId: 'lyra',
      weaponId: 'compositeShortbow',
    });
    expect(creature(ctx.s, 'g1').hp).toBe(100 - 7);
    expect(ctx.s.combat?.attacksThisTurn).toBe(2);
    expect(ctx.s.combat?.actionsLeft).toBe(2);
    expect(() =>
      run(world, ctx.s, [], {
        type: 'huntedShot',
        creatureId: 'lyra',
        weaponId: 'compositeShortbow',
      }),
    ).toThrow(/déluge/);
  });

  it('Médecine de guerre : Médecine +5 contre DD 15, 2d8 PV, une fois par jour et par cible', () => {
    const s = state([
      { id: 'lyra', templateId: 'lyra', pos: P(1, 1) },
      { id: 'kael', templateId: 'kael', pos: P(2, 1) },
      { id: 'gx', templateId: 'goblin-warrior', pos: P(9, 9) },
    ]);
    creature(s, 'kael').hp = 5;
    const ctx = run(world, s, [12, 4, 6], {
      type: 'battleMedicine',
      creatureId: 'lyra',
      targetId: 'kael',
    });
    expect(creature(ctx.s, 'kael').hp).toBe(15);
    expect(() =>
      run(world, ctx.s, [12, 1, 1], {
        type: 'battleMedicine',
        creatureId: 'lyra',
        targetId: 'kael',
      }),
    ).toThrow(/déjà/);
  });

  it('Chance halfeline : relance un jet de sauvegarde raté, une seule fois', () => {
    const s = state([
      { id: 'fenn', templateId: 'fenn', pos: P(1, 1) },
      { id: 'sora', templateId: 'sora', pos: P(4, 4) },
    ]);
    const prepared = creature(s, 'fenn').spellcasting;
    if (prepared) prepared.slots[0] = { spellId: 'grease', kind: 'normal', rank: 1, used: false };
    const ctx = run(world, s, [1, 20], cast('fenn', 'grease', 2, { point: P(4, 4) }));
    expect(creature(ctx.s, 'sora').prone).toBe(false);
    expect(creature(ctx.s, 'sora').halflingLuckUsed).toBe(true);
  });

  it('Ténacité naine : effrayé diminue de 2 en fin de tour', () => {
    const s = state([
      { id: 'bram', templateId: 'bram', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(8, 8) },
    ]);
    creature(s, 'bram').frightened = 2;
    const ctx = run(world, s, [], { type: 'endTurn', creatureId: 'bram' });
    expect(creature(ctx.s, 'bram').frightened).toBe(0);
  });

  it('Attaque surprise : initiative en Discrétion, cibles pas encore jouées prises au dépourvu au round 1', () => {
    const s = state([
      { id: 'sora', templateId: 'sora', pos: P(4, 4) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 4) },
    ]);
    const combat = s.combat;
    if (!combat) throw new Error('combat');
    combat.initiativeSkill.sora = 'stealth';
    const ev = evaluateStrike(s, world, creature(s, 'sora'), creature(s, 'g1'), 'rapier');
    expect(ev.offGuardReasons).toEqual(['attaque surprise']);
    expect(ev.averageHit).toBe(3.5 + 4 + 3.5); // rapière + Dextérité + attaque sournoise
    combat.round = 2;
    expect(
      evaluateStrike(s, world, creature(s, 'sora'), creature(s, 'g1'), 'rapier').offGuard,
    ).toBe(false);
    // Sur la carte : Sora Évite d'être remarquée et lance l'initiative en Discrétion.
    const w = createWorld(buildTestMaps());
    const fight = apply(
      createInitialState(w, 'exterieur', 'depart', { seed: 5 }),
      { type: 'engage', targetId: 'gobelin-1' },
      w,
    );
    expect(fight.combat?.initiativeSkill.sora).toBe('stealth');
    expect(fight.combat?.initiativeSkill.kael).toBe('perception');
  });
});

describe('Bond et chute', () => {
  const terrace = arenaWorld(10, 10, (patch) => patch(0, 0, 3, 9, { z: 2 }));

  it('portée du Bond : 10 ft (Vitesse < 30), 15 ft (Vitesse ≥ 30) ; pas vers le haut', () => {
    const s = combatState(terrace, [
      { id: 'kael', templateId: 'kael', pos: P(5, 5) },
      { id: 'lyra', templateId: 'lyra', pos: P(5, 7) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(9, 0) },
    ]);
    const kael = leapTargets(s, terrace, creature(s, 'kael')).map((c) => `${c.x},${c.y}`);
    expect(kael).toContain('7,5');
    expect(kael).not.toContain('8,5');
    expect(kael).not.toContain('3,5'); // la terrasse est 2 niveaux plus haut
    const lyra = leapTargets(s, terrace, creature(s, 'lyra')).map((c) => `${c.x},${c.y}`);
    expect(lyra).toContain('8,7');
  });

  it('chute de 10 ft : 5 dégâts contondants et à terre ; Chute féline : aucun dégât', () => {
    const s = combatState(terrace, [
      { id: 'kael', templateId: 'kael', pos: P(3, 3) },
      { id: 'sora', templateId: 'sora', pos: P(3, 6) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(9, 0) },
    ]);
    const ctx = run(terrace, s, [], { type: 'leap', creatureId: 'kael', to: P(4, 3) });
    expect(creature(ctx.s, 'kael').hp).toBe(15);
    expect(creature(ctx.s, 'kael').prone).toBe(true);
    const soraTurn = JSON.parse(JSON.stringify(s)) as GameState;
    if (soraTurn.combat) soraTurn.combat.activeId = 'sora';
    const cat = run(terrace, soraTurn, [], { type: 'leap', creatureId: 'sora', to: P(4, 6) });
    expect(creature(cat.s, 'sora').hp).toBe(15);
    expect(creature(cat.s, 'sora').prone).toBe(false);
  });
});

describe('abri aux coins', () => {
  it('une ligne qui frôle le coin d’un mur donne un abri standard, celui d’une créature un abri inférieur', () => {
    const walled = arenaWorld(10, 10, (patch) => patch(1, 0, 1, 0, { z: 1, walkable: false }));
    const s = combatState(walled, [
      { id: 'lyra', templateId: 'lyra', pos: P(0, 0) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(2, 2) },
    ]);
    expect(coverBetween(s, walled, creature(s, 'lyra'), creature(s, 'g1'))).toBe('standard');
    const open = state([
      { id: 'lyra', templateId: 'lyra', pos: P(0, 0) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(2, 2) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(0, 1) },
    ]);
    expect(coverBetween(open, world, creature(open, 'lyra'), creature(open, 'g1'))).toBe('lesser');
  });
});

describe('aperçu des sorts', () => {
  it('Sommeil : la zone de 4 cases, les créatures dedans, refus hors de portée', () => {
    const s = state([
      { id: 'fenn', templateId: 'fenn', pos: P(0, 0) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 4) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(5, 5) },
    ]);
    const r = resolveSpell(s, world, creature(s, 'fenn'), 'sleep', 2, [], P(4, 4));
    expect(r.ok).toBe(true);
    expect(r.columns).toHaveLength(4);
    expect(r.targets.map((t) => t.id).sort()).toEqual(['g1', 'g2']);
    const far = resolveSpell(s, world, creature(s, 'fenn'), 'sleep', 2, [], P(8, 8));
    expect(far.ok).toBe(false);
  });
});
