/**
 * Lot 7, étape 2 : mode survie — le fortin (ouvrages, gardes), les vagues (budget d'XP), la fin
 * d'une vague (tout est récupéré) ou de la run (cœur détruit, chef de guerre vaincu), l'IA de siège
 * et les capacités des nouveaux ennemis (Férocité, Cri de guerre, arbalète, matraque, kobolds),
 * les chausse-trappes.
 */
import { describe, expect, it } from 'vitest';
import type { Creature, GameState } from '../src/index.ts';
import {
  WAVES,
  applyCombatIntent,
  applyDamage,
  applyIntent,
  checkOutcome,
  createRoller,
  createSurvivalState,
  creatureXp,
  evaluateStrike,
  isFlankedBy,
  newCreature,
  planNextAction,
  seedState,
  templateOf,
  waveRoster,
} from '../src/index.ts';
import {
  P,
  apply,
  arenaWorld,
  combatState,
  creature,
  ctxOf,
  launchWave,
  scripted,
} from './helpers/combat.ts';

const world = arenaWorld(12, 12);

function startRun(seed = 3): GameState {
  return apply(createSurvivalState(world, { seed }), { type: 'nextWave' }, world);
}

function enemiesOf(s: GameState): Creature[] {
  return s.creatures.filter((c) => c.side === 'enemy' && !c.dead);
}

/** Ajoute un ouvrage ou un garde du fortin sur l'arène. */
function withFort(
  s: GameState,
  items: { id: string; templateId: string; x: number; y: number }[],
): GameState {
  const added = items.map((i) => {
    const t = world.templates[i.templateId];
    if (!t) throw new Error(i.templateId);
    return newCreature(t, i.id, i.id, 'arene', P(i.x, i.y), 'fortin');
  });
  return { ...s, creatures: [...s.creatures, ...added] };
}

/** Anneau de palissade autour de (cx, cy), avec des trous éventuels. */
function ring(cx: number, cy: number, gaps: [number, number][] = [], templateId = 'palissade') {
  const out: { id: string; templateId: string; x: number; y: number }[] = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const x = cx + dx;
      const y = cy + dy;
      if (gaps.some(([a, b]) => a === x && b === y)) continue;
      out.push({ id: `pal-${x}-${y}`, templateId, x, y });
    }
  return out;
}

describe('mode survie : la run', () => {
  it('crée le fortin : magicien niveau 3, 2 gardes, palissade, porte, barricades, cœur, pièges', () => {
    const s = createSurvivalState(world, { seed: 3 });
    expect(s.mapId).toBe('fortin');
    const fenn = creature(s, 'fenn');
    expect(templateOf(world, fenn).level).toBe(3);
    const kinds = (k: string) => s.creatures.filter((c) => c.structure === k).length;
    // Lot 8, étape 3 : 60 cases d'anneau, moins 4 tours (5 cases chacune), la porte (2), la
    // poterne et les 2 brèches.
    expect(kinds('palisade')).toBe(35);
    expect(kinds('gate')).toBe(3);
    expect(kinds('barricade')).toBe(2);
    expect(kinds('heart')).toBe(1);
    expect(s.creatures.filter((c) => c.npcAlly).map((c) => c.name)).toEqual(['Garde 1', 'Garde 2']);
    expect(s.creatures.filter((c) => c.side === 'enemy')).toHaveLength(0);
    expect(s.survival).toMatchObject({ wave: 0, phase: 'prep', heroId: 'fenn', heartId: 'coeur' });
    expect(s.traps).toHaveLength(5);
    expect(s.selectedIds).toEqual(['fenn']);
    // Les ennemis de la campagne ne sont pas dans la run.
    expect(s.creatures.some((c) => c.id.startsWith('gobelin-'))).toBe(false);
  });

  it('la palissade et la porte bloquent le passage ; les gardes ne se contrôlent pas', () => {
    const s = createSurvivalState(world, { seed: 3 });
    const r = applyIntent(
      s,
      {
        type: 'move',
        characterId: 'fenn',
        path: [P(21, 17), P(22, 17), P(23, 17), P(24, 17), P(25, 17)],
      },
      world,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/ouvrage/);
    expect(applyIntent(s, { type: 'select', characterIds: ['garde-1'] }, world).ok).toBe(false);
    expect(applyIntent(s, { type: 'engage', targetId: 'garde-1' }, world).ok).toBe(false);
  });

  it('les vagues respectent leur budget d’XP (GM Core) ; la 10e amène le chef de guerre', () => {
    expect(creatureXp(-1, 3)).toBe(10);
    expect(creatureXp(1, 3)).toBe(20);
    expect(creatureXp(3, 3)).toBe(40);
    expect(creatureXp(-2, 3)).toBe(0);
    expect(WAVES).toHaveLength(10);
    WAVES.forEach((def, i) => {
      const roster = waveRoster(world, i + 1, 3, createRoller(seedState(i + 11)));
      const xp = roster.reduce((n, id) => n + creatureXp(world.templates[id]?.level ?? 0, 3), 0);
      expect(roster.length).toBeGreaterThan(0);
      expect(xp).toBeLessThanOrEqual(def.budget);
      // Il ne reste pas de quoi ajouter un ennemi de la réserve.
      const cheapest = Math.min(
        ...def.pool.map((id) => creatureXp(world.templates[id]?.level ?? 0, 3)),
      );
      if (roster.length < 14) expect(def.budget - xp).toBeLessThan(cheapest);
    });
    // Lot 8, étape 4 : le chef de guerre et deux orques vétérans (réglé par simulation).
    expect(waveRoster(world, 10, 3, createRoller(1)).slice(0, 3)).toEqual([
      'orc-warchief',
      'orc-veteran',
      'orc-veteran',
    ]);
  });

  it('lancer une vague : les ennemis arrivent aux bords ; les ouvrages n’ont pas de tour', () => {
    const s = startRun();
    expect(s.survival).toMatchObject({ wave: 1, phase: 'fight' });
    expect(s.combat?.group).toBe('vague-1');
    const foes = enemiesOf(s);
    expect(foes.length).toBe(5); // lot 12 : 50 XP de gobelins (10 XP chacun au niveau 3)
    for (const e of foes) {
      expect(e.group).toBe('vague-1');
      const outside = e.pos.x < 10 || e.pos.x > 19 || e.pos.y < 10 || e.pos.y > 19;
      expect(outside).toBe(true);
    }
    const order = s.combat?.order ?? [];
    expect(order).toContain('fenn');
    expect(order).toContain('garde-1');
    expect(order).toContain('garde-2');
    expect(order.some((id) => creature(s, id).structure)).toBe(false);
    expect(applyIntent(s, { type: 'nextWave' }, world).ok).toBe(false);
  });

  it('vague repoussée : ennemis retirés, fortin reconstruit, sorts récupérés, or et récompenses', () => {
    const s = startRun();
    const ctx = ctxOf(world, s, createRoller(5));
    const slot = creature(ctx.s, 'fenn').spellcasting?.slots[0];
    if (slot) slot.used = true;
    applyDamage(ctx, creature(ctx.s, 'palissade-1'), 100, false);
    applyDamage(ctx, creature(ctx.s, 'porte-1'), 12, false);
    ctx.s.traps = [];
    expect(creature(ctx.s, 'palissade-1').dead).toBe(true);
    for (const e of enemiesOf(ctx.s)) applyDamage(ctx, e, 100, false);
    checkOutcome(ctx);
    const after = ctx.s;
    expect(after.combat).toBeNull();
    expect(after.survival).toMatchObject({ wave: 1, phase: 'prep', kills: 5, xp: 50 });
    expect(after.creatures.some((c) => c.side === 'enemy')).toBe(false);
    expect(creature(after, 'palissade-1')).toMatchObject({ dead: false, hp: 40 });
    expect(creature(after, 'porte-1').hp).toBe(20);
    expect(creature(after, 'fenn').spellcasting?.slots.every((x) => !x.used)).toBe(true);
    // Lot 9 : un point d'héroïsme par vague repoussée (le magicien, pas les gardes).
    expect(creature(after, 'fenn').heroPoints).toBe(2);
    expect(after.creatures.filter((c) => c.npcAlly).every((c) => c.heroPoints === undefined)).toBe(
      true,
    );
    // Étape 3 : les chausse-trappes ne reviennent plus seules ; 15 po et trois récompenses.
    expect(after.traps).toHaveLength(0);
    expect(after.money).toBe(s.money + 1500);
    expect(after.survival?.offer?.map((r) => r.kind)).toEqual([
      'consumable',
      'reinforcement',
      'permanent',
    ]);
    // Il faut choisir une récompense avant la vague suivante.
    expect(applyIntent(after, { type: 'nextWave' }, world).ok).toBe(false);
    const chosen = apply(after, { type: 'chooseReward', index: 1 }, world);
    expect(chosen.creatures.filter((c) => c.npcAlly && !c.dead)).toHaveLength(4);
    expect(apply(chosen, { type: 'nextWave' }, world).survival?.wave).toBe(2);
  });

  it('après la vague, les gardes reprennent leur poste ; qui est dehors rentre dans la cour', () => {
    const s = startRun();
    const ctx = ctxOf(world, s, createRoller(5));
    // Un garde est sorti par la brèche de la barricade détruite ; Fenn se tient dans la brèche.
    applyDamage(ctx, creature(ctx.s, 'barricade-1'), 100, false);
    creature(ctx.s, 'garde-1').pos = P(18, 6);
    creature(ctx.s, 'fenn').pos = P(18, 10);
    for (const e of enemiesOf(ctx.s)) applyDamage(ctx, e, 100, false);
    checkOutcome(ctx);
    expect(creature(ctx.s, 'barricade-1')).toMatchObject({ dead: false, pos: { x: 18, y: 10 } });
    expect(creature(ctx.s, 'garde-1').pos).toMatchObject({ x: 15, y: 11 });
    const fenn = creature(ctx.s, 'fenn').pos;
    expect(fenn.x > 10 && fenn.x < 25 && fenn.y > 10 && fenn.y < 25).toBe(true);
  });

  it('un garde ne sort pas du fortin pour aller au contact : il tire', () => {
    const s = startRun();
    const guard = 'garde-2';
    const turn: GameState = {
      ...s,
      combat: s.combat ? { ...s.combat, activeId: guard, actionsLeft: 3 } : null,
      creatures: s.creatures.map((c) =>
        c.side === 'enemy' ? { ...c, pos: P(14, 8 - Number(c.id.slice(-1))) } : c,
      ),
    };
    // La barricade nord est détruite : un passage existe, mais le garde reste dans la cour.
    const ctx = ctxOf(world, turn, createRoller(5));
    applyDamage(ctx, creature(ctx.s, 'barricade-1'), 100, false);
    const plan = planNextAction(ctx.s, world);
    expect(plan.type).not.toBe('stride');
  });

  it('cœur du fortin détruit : la run est perdue', () => {
    const s = startRun();
    const ctx = ctxOf(world, s, createRoller(5));
    applyDamage(ctx, creature(ctx.s, 'coeur'), 200, false);
    checkOutcome(ctx);
    expect(ctx.s.combat?.outcome).toBe('defeat');
    expect(ctx.s.survival).toMatchObject({
      phase: 'lost',
      lostReason: 'Le cœur du fortin est détruit.',
    });
    expect(ctx.events.some((e) => e.type === 'waveEnded' && e.result === 'lost')).toBe(true);
  });

  it('magicien à terre mais gardes debout : la vague continue ; plus de défenseur : perdu', () => {
    const s = startRun();
    const ctx = ctxOf(world, s, createRoller(5));
    applyDamage(ctx, creature(ctx.s, 'fenn'), creature(ctx.s, 'fenn').hp, false);
    expect(creature(ctx.s, 'fenn').unconscious).toBe(true);
    expect(checkOutcome(ctx)).toBe(false);
    for (const g of ['garde-1', 'garde-2']) applyDamage(ctx, creature(ctx.s, g), 100, false);
    // Les gardes, personnages non joueurs ordinaires, meurent à 0 PV.
    expect(creature(ctx.s, 'garde-1').dead).toBe(true);
    checkOutcome(ctx);
    expect(ctx.s.survival?.lostReason).toBe('Plus personne ne peut défendre le fortin.');
  });

  it('10e vague repoussée : la run est gagnée', () => {
    const s0 = createSurvivalState(world, { seed: 4 });
    const s1 = apply(
      { ...s0, survival: s0.survival ? { ...s0.survival, wave: 9 } : null },
      { type: 'nextWave' },
      world,
    );
    expect(enemiesOf(s1).some((c) => c.name === 'Chef de guerre orque 1')).toBe(true);
    const ctx = ctxOf(world, s1, createRoller(5));
    for (const e of enemiesOf(ctx.s)) {
      if (ctx.s.combat) ctx.s.combat.reactionAvailable[e.id] = false; // pas de Férocité
      applyDamage(ctx, e, 200, false);
    }
    checkOutcome(ctx);
    expect(ctx.s.survival).toMatchObject({ wave: 10, phase: 'won' });
    expect(applyIntent(ctx.s, { type: 'nextWave' }, world).ok).toBe(false);
  });
});

describe('ouvrages du fortin', () => {
  const base = (): GameState =>
    withFort(
      combatState(world, [
        { id: 'orc', templateId: 'orc-veteran', pos: P(4, 2) },
        { id: 'fenn', templateId: 'fenn-3', pos: P(8, 2) },
      ]),
      [{ id: 'pal', templateId: 'palissade', x: 3, y: 2 }],
    );

  it('Solidité 10 retranchée de chaque coup ; immunité aux attaques non létales', () => {
    // Tranche-cou : nat 5 + 7 = 12 (touche CA 10, sans critique), 1d8 = 8, +4 → 12 − 10 = 2.
    const ctx = ctxOf(world, base(), scripted([5, 8]));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'orc',
      targetId: 'pal',
      weaponId: 'necksplitter',
    });
    expect(creature(ctx.s, 'pal').hp).toBe(38);
    applyDamage(ctx, creature(ctx.s, 'pal'), 30, false, 0, undefined, true);
    expect(creature(ctx.s, 'pal').hp).toBe(38);
  });

  it('ni prise en tenaille, ni cible de sort, ni effrayé', () => {
    const s = base();
    const ally = withFort(s, []).creatures;
    expect(isFlankedBy(s, world, creature(s, 'pal'), creature(s, 'orc'))).toBe(false);
    expect(ally.length).toBe(3);
    const fennTurn: GameState = {
      ...s,
      combat: s.combat ? { ...s.combat, activeId: 'fenn' } : null,
    };
    const r = applyIntent(
      fennTurn,
      {
        type: 'castSpell',
        creatureId: 'fenn',
        spellId: 'forceBarrage',
        actions: 2,
        targetIds: ['pal'],
      },
      world,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/objet/);
    const d = applyIntent(s, { type: 'demoralize', creatureId: 'orc', targetId: 'pal' }, world);
    expect(d.ok).toBe(false);
  });

  it('lot 8 : la palissade (15 ft) coupe la vue et les tirs ; une barricade donne un abri standard', () => {
    const fighters = combatState(world, [
      { id: 'kob', templateId: 'kobold-scout', pos: P(2, 2) },
      { id: 'fenn', templateId: 'fenn-3', pos: P(8, 2) },
    ]);
    const s = withFort(fighters, [{ id: 'pal', templateId: 'palissade', x: 7, y: 2 }]);
    const ev = evaluateStrike(s, world, creature(s, 'kob'), creature(s, 'fenn'), 'crossbow');
    expect(ev.possible).toBe(false);
    const b = withFort(fighters, [{ id: 'bar', templateId: 'barricade', x: 7, y: 2 }]);
    const evb = evaluateStrike(b, world, creature(b, 'kob'), creature(b, 'fenn'), 'crossbow');
    expect(evb.dcParts.some((p) => p.label === 'abri' && p.value === 2)).toBe(true);
    // Palissade détruite : la vue est libre.
    const broken = {
      ...s,
      creatures: s.creatures.map((c) => (c.id === 'pal' ? { ...c, dead: true } : c)),
    };
    const evd = evaluateStrike(
      broken,
      world,
      creature(broken, 'kob'),
      creature(broken, 'fenn'),
      'crossbow',
    );
    expect(evd.possible).toBe(true);
  });
});

describe('IA de siège', () => {
  it('fortin fermé : l’ennemi s’en prend à la palissade', () => {
    const s = withFort(
      combatState(world, [
        { id: 'gob', templateId: 'goblin-warrior', pos: P(3, 6) },
        { id: 'fenn', templateId: 'fenn-3', pos: P(6, 6) },
      ]),
      ring(6, 6),
    );
    const plan = planNextAction(s, world);
    expect(plan.type).toBe('stride');
    const near = apply(s, plan, world);
    const strike = planNextAction(near, world);
    expect(strike.type).toBe('strike');
    if (strike.type === 'strike') expect(strike.targetId.startsWith('pal-')).toBe(true);
  });

  it('une brèche : il passe par là et va au cœur plutôt que de frapper la palissade', () => {
    const s = withFort(
      combatState(world, [
        { id: 'gob', templateId: 'goblin-warrior', pos: P(4, 6) },
        { id: 'fenn', templateId: 'fenn-3', pos: P(10, 10) },
      ]),
      [...ring(6, 6, [[6, 7]]), { id: 'coeur', templateId: 'coeur-fortin', x: 6, y: 6 }],
    );
    // Le gobelin touche la palissade (5, 6) mais ne la frappe pas : il contourne par la brèche.
    const plan = planNextAction(s, world);
    expect(plan.type).toBe('stride');
    let cur = apply(s, plan, world);
    let next = planNextAction(cur, world);
    if (next.type === 'stride') {
      cur = apply(cur, next, world);
      next = planNextAction(cur, world);
    }
    expect(next.type).toBe('strike');
    if (next.type === 'strike') expect(next.targetId).toBe('coeur');
  });

  it('un garde tire à l’arbalète par-dessus une barricade, puis recharge (2 actions)', () => {
    const s = withFort(
      combatState(world, [
        { id: 'gob', templateId: 'goblin-warrior', pos: P(2, 6) },
        { id: 'fenn', templateId: 'fenn-3', pos: P(11, 0) },
      ]),
      [...ring(6, 6, [], 'barricade'), { id: 'garde', templateId: 'garde-fortin', x: 6, y: 6 }],
    );
    const turn: GameState = {
      ...s,
      combat: s.combat
        ? { ...s.combat, activeId: 'garde', order: ['garde', 'gob', 'fenn'], acted: ['garde'] }
        : null,
    };
    const plan = planNextAction(turn, world);
    expect(plan).toMatchObject({ type: 'strike', weaponId: 'crossbow', targetId: 'gob' });
    const ctx = ctxOf(world, turn, scripted([2]));
    applyCombatIntent(ctx, plan);
    expect(creature(ctx.s, 'garde').unloaded).toEqual(['crossbow']);
    expect(ctx.s.combat?.actionsLeft).toBe(2);
    // Deuxième tir : recharger (1 action) puis tirer (1 action).
    const ctx2 = ctxOf(world, ctx.s, scripted([2]));
    applyCombatIntent(ctx2, {
      type: 'strike',
      creatureId: 'garde',
      targetId: 'gob',
      weaponId: 'crossbow',
    });
    expect(ctx2.s.combat?.actionsLeft).toBe(0);
    // Plus qu'une action : pas assez pour recharger et tirer.
    const one: GameState = {
      ...ctx.s,
      combat: ctx.s.combat ? { ...ctx.s.combat, actionsLeft: 1 } : null,
    };
    expect(
      applyIntent(
        one,
        { type: 'strike', creatureId: 'garde', targetId: 'gob', weaponId: 'crossbow' },
        world,
      ).ok,
    ).toBe(false);
  });
});

describe('ennemis des vagues', () => {
  it('Férocité (orque) : reste à 1 PV, blessé 1, une fois par round (réaction)', () => {
    const s = combatState(world, [
      { id: 'fenn', templateId: 'fenn-3', pos: P(2, 2) },
      { id: 'orc', templateId: 'orc-scrapper', pos: P(6, 2) },
    ]);
    const ctx = ctxOf(world, s, createRoller(1));
    applyDamage(ctx, creature(ctx.s, 'orc'), 30, false);
    expect(creature(ctx.s, 'orc')).toMatchObject({ hp: 1, wounded: 1, dead: false });
    expect(ctx.s.combat?.reactionAvailable.orc).toBe(false);
    applyDamage(ctx, creature(ctx.s, 'orc'), 5, false);
    expect(creature(ctx.s, 'orc').dead).toBe(true);
  });

  it('matraque du garde (non létale) : l’ennemi est assommé et ne compte plus', () => {
    const s = withFort(
      combatState(world, [{ id: 'gob', templateId: 'goblin-warrior', pos: P(3, 2) }]),
      [{ id: 'garde', templateId: 'garde-fortin', x: 2, y: 2 }],
    );
    const turn: GameState = {
      ...s,
      combat: s.combat
        ? { ...s.combat, activeId: 'garde', order: ['garde', 'gob'], acted: ['garde'] }
        : null,
    };
    // Nat 19 (touche), 1d6 = 6 + 3 = 9 ≥ 6 PV.
    const ctx = ctxOf(world, turn, scripted([19, 6]));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'garde',
      targetId: 'gob',
      weaponId: 'sap',
    });
    expect(creature(ctx.s, 'gob')).toMatchObject({ unconscious: true, dead: false, hp: 0 });
    // Plus d'ennemi debout : le combat est gagné.
    expect(ctx.s.combat).toBeNull();
  });

  it('Cri de guerre : +1 aux attaques et aux dégâts des orques à 60 ft jusqu’au tour du chef', () => {
    const s = combatState(world, [
      { id: 'chef', templateId: 'orc-warchief', pos: P(2, 2) },
      { id: 'vet', templateId: 'orc-veteran', pos: P(5, 5) },
      { id: 'fenn', templateId: 'fenn-3', pos: P(6, 6) },
    ]);
    const before = evaluateStrike(
      s,
      world,
      creature(s, 'vet'),
      creature(s, 'fenn'),
      'necksplitter',
    );
    const after = apply(s, { type: 'battleCry', creatureId: 'chef' }, world);
    expect(creature(after, 'vet').battleCryBy).toBe('chef');
    const ev = evaluateStrike(
      after,
      world,
      creature(after, 'vet'),
      creature(after, 'fenn'),
      'necksplitter',
    );
    expect(ev.modifier).toBe(before.modifier + 1);
    expect(planNextAction(s, world).type).toBe('battleCry');
  });

  it('kobold guerrier : attaque sournoise 1d4 avec sa lance contre une cible prise au dépourvu', () => {
    const s = combatState(world, [
      { id: 'kob', templateId: 'kobold-warrior', pos: P(3, 2) },
      { id: 'fenn', templateId: 'fenn-3', pos: P(4, 2) },
    ]);
    const prone = {
      ...s,
      creatures: s.creatures.map((c) => (c.id === 'fenn' ? { ...c, prone: true } : c)),
    };
    // Nat 15 ; lance 1d6 = 3 +1, sournoise 1d4 = 4 → 8.
    const ctx = ctxOf(world, prone, scripted([15, 3, 4]));
    const hp = creature(prone, 'fenn').hp;
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'kob',
      targetId: 'fenn',
      weaponId: 'kobold-spear',
    });
    expect(creature(ctx.s, 'fenn').hp).toBe(hp - 8);
  });
});

describe('chausse-trappes', () => {
  function trapState(): GameState {
    const s = combatState(world, [
      { id: 'gob', templateId: 'goblin-warrior', pos: P(2, 2) },
      { id: 'fenn', templateId: 'fenn-3', pos: P(9, 9) },
    ]);
    return { ...s, traps: [{ id: 'ct', kind: 'caltrops', mapId: 'arene', pos: P(3, 2) }] };
  }

  it('échec à l’Acrobaties : 1d4, saignement persistant, −5 ft ; le piège est usé', () => {
    // Acrobaties nat 2 + 5 = 7 < 14 ; 1d4 = 3.
    const ctx = ctxOf(world, trapState(), scripted([2, 3]));
    applyCombatIntent(ctx, {
      type: 'stride',
      creatureId: 'gob',
      path: [P(2, 2), P(3, 2), P(4, 2)],
    });
    const gob = creature(ctx.s, 'gob');
    expect(gob.hp).toBe(6 - 3);
    expect(gob.persistent).toEqual([{ amount: 1, type: 'bleed', slowFeet: 5 }]);
    expect(gob.speedFeet).toBe(20);
    expect(gob.pos).toMatchObject({ x: 4, y: 2 });
    expect(ctx.s.traps).toEqual([]);
  });

  it('réussite : rien, le piège reste', () => {
    const ctx = ctxOf(world, trapState(), scripted([15]));
    applyCombatIntent(ctx, { type: 'stride', creatureId: 'gob', path: [P(2, 2), P(3, 2)] });
    expect(creature(ctx.s, 'gob').hp).toBe(6);
    expect(ctx.s.traps).toHaveLength(1);
  });
});

describe('une run jouée par l’ordinateur', () => {
  it('se termine sans erreur (victoire ou défaite), vague après vague', () => {
    for (const seed of [11, 12]) {
      let s = createSurvivalState(world, { seed });
      let steps = 0;
      while (s.survival && (s.survival.phase === 'prep' || s.survival.phase === 'fight')) {
        if (++steps > 6000) throw new Error(`run ${seed} trop longue`);
        if (!s.combat) {
          if (s.survival.offer?.length) s = apply(s, { type: 'chooseReward', index: 0 }, world);
          s = launchWave(s, world);
          continue;
        }
        const plan = planNextAction(s, world);
        const r = applyIntent(s, plan, world);
        s = r.ok ? r.state : apply(s, { type: 'endTurn', creatureId: s.combat.activeId }, world);
      }
      expect(['won', 'lost']).toContain(s.survival?.phase);
      expect(s.survival?.wave).toBeGreaterThanOrEqual(1);
      expect(s.survival?.kills).toBeGreaterThan(0);
    }
  }, 60000);
});
