/**
 * Lot 8, étape 3 : le nouveau fortin (fossé, chemin de ronde, tours à meurtrières, donjon à toit,
 * butte), l'escalade et le feuillage.
 */
import { describe, expect, it } from 'vitest';
import type { Creature, GameState } from '../src/index.ts';
import {
  FORT_HEART,
  applyCombatIntent,
  buildTestMaps,
  climbOptions,
  coverBetween,
  createSurvivalState,
  createWorld,
  detectionOf,
  evaluateStrike,
  newCreature,
  planNextAction,
  sightGrid,
  sightLine,
} from '../src/index.ts';
import { P, creature, ctxOf, scripted } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const index = world.maps.fortin;
if (!index) throw new Error('fortin');

/** Une run du fortin, avec des créatures ajoutées (et un combat factice pour les actions). */
function fort(
  extra: { id: string; templateId: string; x: number; y: number; layer?: 0 | 1 }[],
): GameState {
  const s = createSurvivalState(world, { seed: 3 });
  const added: Creature[] = extra.map((e) => {
    const t = world.templates[e.templateId];
    if (!t) throw new Error(e.templateId);
    const c = newCreature(t, e.id, e.id, 'fortin', P(e.x, e.y, e.layer ?? 0), 'vague-1');
    c.side = t.side === 'enemy' ? 'enemy' : c.side;
    return c;
  });
  const first = added[0]?.id ?? 'fenn';
  return {
    ...s,
    creatures: [...s.creatures, ...added],
    combat: {
      group: 'vague-1',
      round: 1,
      order: [first],
      initiative: { [first]: 20 },
      activeId: first,
      actionsLeft: 3,
      attacksThisTurn: 0,
      targetsAttackedThisTurn: [],
      diagonalParity: 0,
      reactionAvailable: {},
      precisionUsedThisRound: {},
      demoralizeImmune: {},
      outcome: null,
      flourishUsed: false,
      acted: [],
      minion: null,
      lastStrike: null,
      initiativeSkill: {},
    },
  };
}

describe('le fortin du lot 8', () => {
  it('fossé, pont, chemin de ronde, tours, donjon et braseros sont en place', () => {
    const at = (x: number, y: number, layer: 0 | 1 = 0) => index.cellAt(x, y, layer);
    expect(at(18, 7)).toMatchObject({ decor: 'water', terrain: 'greaterDifficult', z: 0 });
    expect(at(27, 17)).toMatchObject({ decor: 'wood', terrain: 'normal', z: 1 });
    expect(at(15, 11)).toMatchObject({ walkable: true, z: 3 });
    expect(at(24, 17, 1)).toMatchObject({ walkable: true, z: 3 });
    expect(at(24, 17)).toMatchObject({ walkable: true, z: 1 });
    expect(at(10, 11)).toMatchObject({ walkable: false, opening: 'slit' });
    expect(at(11, 11)).toMatchObject({ walkable: true, z: 4 });
    expect(at(17, 15)).toMatchObject({ walkable: false, opening: 'window' });
    expect(at(17, 17, 1)).toMatchObject({ walkable: true, z: 4 });
    expect(at(13, 14)).toMatchObject({ walkable: false });
    const s = createSurvivalState(world, { seed: 3 });
    expect(creature(s, 'coeur').pos).toMatchObject({ x: FORT_HEART[0], y: FORT_HEART[1] });
    expect(creature(s, 'poterne').name).toBe('Poterne');
  });

  it('du chemin de ronde on voit par-dessus la palissade (et on est vu) ; pas depuis la cour', () => {
    const s = fort([
      { id: 'gob', templateId: 'goblin-warrior', x: 15, y: 9 },
      { id: 'veilleur', templateId: 'garde-fortin', x: 16, y: 11 },
      { id: 'cour', templateId: 'garde-fortin', x: 16, y: 13 },
    ]);
    expect(coverBetween(s, world, creature(s, 'veilleur'), creature(s, 'gob'))).toBe('standard');
    expect(coverBetween(s, world, creature(s, 'gob'), creature(s, 'veilleur'))).toBe('standard');
    expect(coverBetween(s, world, creature(s, 'cour'), creature(s, 'gob'))).toBe('blocked');
  });

  it('depuis une tour, on tire par les meurtrières (abri important)', () => {
    const s = fort([
      { id: 'archer', templateId: 'garde-fortin', x: 11, y: 12 },
      { id: 'gob', templateId: 'goblin-warrior', x: 4, y: 12 },
    ]);
    expect(coverBetween(s, world, creature(s, 'archer'), creature(s, 'gob'))).toBe('greater');
    expect(coverBetween(s, world, creature(s, 'gob'), creature(s, 'archer'))).toBe('greater');
  });

  it('du haut de la butte, on voit une partie de la cour ; d’en bas, rien', () => {
    const g = sightGrid(createSurvivalState(world, { seed: 3 }), world, 'fortin');
    const from = (x: number, y: number) => (index.cellAt(x, y, 0)?.z ?? 0) * 5 + 5;
    const court: { x: number; y: number }[] = [];
    for (let y = 12; y <= 23; y++)
      for (let x = 12; x <= 23; x++) if (index.cellAt(x, y, 0)?.walkable) court.push({ x, y });
    const visible = (ox: number, oy: number) =>
      court.filter(
        (c) =>
          !sightLine(
            g,
            { x: ox, y: oy },
            from(ox, oy),
            c,
            (index.cellAt(c.x, c.y, 0)?.z ?? 0) * 5 + 5,
          ).blocked,
      ).length;
    // Depuis le sol, on ne voit que ce que laisse voir la brèche nord (barricade de 5 ft).
    expect(visible(14, 3)).toBeGreaterThan(visible(21, 5) + 3);
  });
});

describe('escalader', () => {
  it('par-dessus la palissade : 15 ft, 5 ft par réussite, pris au dépourvu en montant', () => {
    const s = fort([
      { id: 'orc', templateId: 'orc-scrapper', x: 16, y: 9 },
      { id: 'veilleur', templateId: 'garde-fortin', x: 17, y: 11 },
    ]);
    const options = climbOptions(s, world, creature(s, 'orc'));
    const up = options.find((o) => o.to.x === 16 && o.to.y === 11);
    expect(up).toMatchObject({ kind: 'palisade', dc: 15, neededFeet: 15 });
    const ctx = ctxOf(world, s, scripted([12, 12, 12]));
    applyCombatIntent(ctx, { type: 'climb', creatureId: 'orc', to: P(16, 11) });
    expect(creature(ctx.s, 'orc').climb).toMatchObject({ progressFeet: 5, neededFeet: 15 });
    const ev = evaluateStrike(
      ctx.s,
      world,
      creature(ctx.s, 'veilleur'),
      creature(ctx.s, 'orc'),
      'crossbow',
    );
    expect(ev.offGuardReasons).toContain('escalade');
    applyCombatIntent(ctx, { type: 'climb', creatureId: 'orc', to: P(16, 11) });
    applyCombatIntent(ctx, { type: 'climb', creatureId: 'orc', to: P(16, 11) });
    const orc = creature(ctx.s, 'orc');
    expect(orc.pos).toMatchObject({ x: 16, y: 11 });
    expect(orc.climb).toBeUndefined();
  });

  it('échec critique en pleine escalade : chute, dégâts, à terre', () => {
    const s = fort([{ id: 'orc', templateId: 'orc-scrapper', x: 16, y: 9 }]);
    const ctx = ctxOf(world, s, scripted([20, 1]));
    applyCombatIntent(ctx, { type: 'climb', creatureId: 'orc', to: P(16, 11) });
    expect(creature(ctx.s, 'orc').climb?.progressFeet).toBe(10);
    const hp = creature(ctx.s, 'orc').hp;
    applyCombatIntent(ctx, { type: 'climb', creatureId: 'orc', to: P(16, 11) });
    const orc = creature(ctx.s, 'orc');
    expect(orc.climb).toBeUndefined();
    expect(orc.prone).toBe(true);
    expect(orc.hp).toBe(hp - 5);
    expect(orc.pos).toMatchObject({ x: 16, y: 9 });
  });

  it('une fenêtre du donjon (DD 10) ; pas une meurtrière ; un loup n’escalade pas', () => {
    const s = fort([
      { id: 'orc', templateId: 'orc-scrapper', x: 17, y: 14 },
      { id: 'loup', templateId: 'wolf', x: 15, y: 9 },
      { id: 'gob', templateId: 'goblin-warrior', x: 9, y: 11 },
    ]);
    const win = climbOptions(s, world, creature(s, 'orc')).find((o) => o.kind === 'window');
    expect(win).toMatchObject({ to: { x: 17, y: 16, layer: 0 }, dc: 10, neededFeet: 5 });
    expect(climbOptions(s, world, creature(s, 'loup'))).toHaveLength(0);
    // Le gobelin contre la tour nord-ouest : pas par la meurtrière en (10, 11).
    expect(
      climbOptions(s, world, creature(s, 'gob')).some((o) => o.to.x === 11 && o.to.y === 11),
    ).toBe(false);
  });

  it('l’IA : un orc sans chemin vers le cœur escalade la palissade', () => {
    const s = fort([{ id: 'orc', templateId: 'orc-veteran', x: 16, y: 9 }]);
    const plan = planNextAction(s, world);
    expect(plan.type).toBe('climb');
  });
});

describe('feuillage', () => {
  it('une créature dans un sous-bois est masquée', () => {
    const s = fort([
      { id: 'gob', templateId: 'goblin-warrior', x: 30, y: 5 },
      { id: 'orc', templateId: 'orc-scrapper', x: 26, y: 2 },
    ]);
    // Deux ennemis : l'orc (vision dans le noir) regarde le gobelin… du même camp ; on regarde
    // donc depuis Fenn placé dehors, dans un monde éclairé (vision dans le noir du gobelin).
    const fenn = { ...creature(s, 'fenn'), pos: P(26, 5) };
    const lit: GameState = {
      ...s,
      creatures: s.creatures.map((c) => (c.id === 'fenn' ? fenn : c)),
    };
    const gob = creature(lit, 'gob');
    const a = detectionOf(lit, world, gob, fenn);
    expect(a === 'observed' || a === 'concealed').toBe(true);
    // Le gobelin voit dans le noir ; Fenn est sur l'herbe : observé. Fenn dans le sous-bois : masqué.
    expect(detectionOf(lit, world, gob, { ...fenn, pos: P(31, 4) })).toBe('concealed');
  });
});
