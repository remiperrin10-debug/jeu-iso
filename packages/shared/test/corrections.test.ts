/** Corrections tirées du test joueur aux trois ponts (numéros du rapport du 22/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  SURVIVAL_MAPS,
  WAVE_SPAWNS,
  applyCombatIntent,
  applyDamage,
  arrivalSides,
  checkOutcome,
  cutBridgeProblem,
  defensesKnown,
  evaluateRecall,
  evaluateStrike,
  onBridge,
  pushPath,
  sideName,
  worldFor,
} from '../src/index.ts';
import type { Pos } from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';
import { constantRoller, survivalFight, survivalRun } from './helpers/survie.ts';

const world = arenaWorld(12, 12);

describe('n° 5 : pont coupé', () => {
  const cut = (at: Pos, die: number) => {
    let s = survivalFight(
      world,
      survivalRun(world, 'ponts'),
      [
        { id: 'chef', templateId: 'orc-warchief', pos: at },
        { id: 'loin', templateId: 'goblin-warrior', pos: P(30, 30) },
      ],
      'x',
    );
    const id = s.survival?.heroId ?? '';
    creature(s, id).pos = P(16, 13);
    s = { ...s, combat: { ...s.combat!, activeId: id, order: [id, 'chef', 'loin'] } };
    const ctx = ctxOf(worldFor(world, s), s, constantRoller(die));
    applyCombatIntent(ctx, { type: 'cutBridge', creatureId: id, bridgeId: 'nord' });
    return creature(ctx.s, 'chef');
  };

  it('qui se rattrape au bord revient du côté d’où il vient, jamais dans la cour', () => {
    // Collé à la porte (y = 11) comme au milieu du pont : il finit dehors, indemne.
    for (const y of [8, 9, 10, 11]) {
      const chef = cut(P(17, y, 1), 20);
      expect(SURVIVAL_MAPS.ponts.walls(chef.pos)).toBe(false);
      expect(chef.pos.layer).toBe(0);
      expect(chef.dead).toBe(false);
    }
  });

  it('qui tombe et survit remonte aussi de son côté', () => {
    const chef = cut(P(17, 11, 1), 1);
    expect(chef.dead).toBe(false);
    expect(chef.prone).toBe(true);
    expect(SURVIVAL_MAPS.ponts.walls(chef.pos)).toBe(false);
  });
});

describe('n° 8 : vague perdue', () => {
  it('les ennemis tombés pendant la vague perdue comptent, en nombre et en XP', () => {
    const s = survivalFight(
      world,
      survivalRun(world, 'ponts'),
      [
        { id: 'gob-1', templateId: 'goblin-warrior', pos: P(30, 30) },
        { id: 'gob-2', templateId: 'goblin-warrior', pos: P(31, 30) },
      ],
      'gob-1',
    );
    const before = { kills: s.survival!.kills, xp: s.survival!.xp };
    creature(s, 'gob-1').dead = true;
    creature(s, 'gob-1').hp = 0;
    const ctx = ctxOf(worldFor(world, s), s, constantRoller(10));
    applyDamage(ctx, creature(ctx.s, s.survival!.heartId), 500, false);
    checkOutcome(ctx);
    expect(ctx.s.survival!.phase).toBe('lost');
    expect(ctx.s.survival!.kills).toBe(before.kills + 1);
    expect(ctx.s.survival!.xp).toBeGreaterThan(before.xp);
  });
});

describe('n° 9 : morts-vivants à 0 PV', () => {
  const club = (templateId: string) => {
    const s = combatState(world, [
      { id: 'garde', templateId: 'garde-fortin', pos: P(2, 2) },
      { id: 'cible', templateId, pos: P(3, 2) },
    ]);
    creature(s, 'cible').side = 'enemy';
    const ctx = ctxOf(world, s, scripted([10]));
    applyDamage(ctx, creature(ctx.s, 'cible'), 500, false, 0, 'bludgeoning', true);
    return creature(ctx.s, 'cible');
  };

  it('un squelette frappé à la matraque est détruit ; un gobelin est assommé', () => {
    expect(club('skeleton-guard')).toMatchObject({ dead: true, hp: 0 });
    expect(club('goblin-warrior')).toMatchObject({ dead: false, unconscious: true, hp: 0 });
  });
});

describe('n° 13 : test nu', () => {
  it('raté contre une cible masquée : un événement dit pourquoi, pour l’afficher', () => {
    const s = combatState(world, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(3, 2) },
    ]);
    creature(s, 'gob').effects = [{ kind: 'blur', value: 1, label: 'Flou', sourceId: 'gob' }];
    const ctx = ctxOf(world, s, scripted([3]));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'kael',
      targetId: 'gob',
      weaponId: 'longsword',
    });
    expect(ctx.events.find((e) => e.type === 'flatCheck')).toMatchObject({
      creatureId: 'kael',
      targetId: 'gob',
      awareness: 'concealed',
      dc: 5,
      natural: 3,
      ok: false,
    });
  });
});

describe('n° 14 : Se souvenir', () => {
  const scene = () => {
    const s = combatState(world, [
      { id: 'fenn', templateId: 'fenn-3', pos: P(2, 2) },
      { id: 'os-1', templateId: 'skeleton-guard', pos: P(4, 2) },
      { id: 'os-2', templateId: 'skeleton-guard', pos: P(5, 2) },
      { id: 'mort', templateId: 'plague-zombie', pos: P(6, 3) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(7, 3) },
    ]);
    for (const id of ['os-1', 'os-2', 'mort', 'gob']) creature(s, id).side = 'enemy';
    return s;
  };
  const recall = (s: ReturnType<typeof scene>, targetId: string, die: number) => {
    const ctx = ctxOf(world, s, scripted([die]));
    applyCombatIntent(ctx, { type: 'recall', creatureId: 'fenn', targetId });
    return ctx.s;
  };

  it('la compétence et le DD dépendent de la créature', () => {
    const s = scene();
    const ev = (id: string) => evaluateRecall(s, world, creature(s, 'fenn'), creature(s, id));
    // Garde squelette : niveau −1, mort-vivant ; gobelin : humanoïde.
    expect(ev('os-1')).toMatchObject({ possible: true, skill: 'religion', dc: 13 });
    expect(ev('gob')).toMatchObject({ possible: true, skill: 'society', dc: 13 });
  });

  it('réussite : toutes les créatures de cette sorte, et l’aperçu compte la résistance', () => {
    const before = scene();
    const hit = (s: ReturnType<typeof scene>) =>
      evaluateStrike(s, world, creature(s, 'fenn'), creature(s, 'os-2'), 'staff', {
        defenses: true,
      });
    expect(defensesKnown(before, creature(before, 'os-1'))).toBe(false);
    const s = recall(before, 'os-1', 10);
    expect(s.combat!.actionsLeft).toBe(2);
    expect(defensesKnown(s, creature(s, 'os-2'))).toBe(true);
    expect(defensesKnown(s, creature(s, 'mort'))).toBe(false);
    // Bâton : contondant, le squelette n'y résiste pas ; arbalète : perforant, 5 de moins.
    expect(hit(s).against!.notes).toEqual([]);
    const bolt = evaluateStrike(
      s,
      world,
      { ...creature(s, 'fenn'), templateId: 'garde-fortin' },
      creature(s, 'os-2'),
      'crossbow',
      { defenses: true },
    );
    expect(bolt.against!.notes).toEqual(['résistance 5 (perforants)']);
    expect(bolt.against!.total).toBeLessThan(bolt.averageHit);
  });

  it('réussite critique : une autre créature du même savoir ; échec : ce héros n’insiste pas', () => {
    const crit = recall(scene(), 'os-1', 20);
    expect(crit.lore!.known).toEqual(['skeleton-guard', 'plague-zombie']);
    const miss = recall(scene(), 'os-1', 2);
    expect(miss.lore!.known).toEqual([]);
    expect(() => recall(miss, 'os-2', 20)).toThrow();
    // Un gobelin relève d'un autre savoir : il peut essayer.
    expect(recall(miss, 'gob', 15).lore!.known).toEqual(['goblin-warrior']);
  });
});

describe('n° 27 : côtés d’arrivée annoncés', () => {
  it('tirés dès la préparation, montrés, et tenus par la vague', () => {
    const run = survivalRun(world, 'ponts');
    const w = worldFor(world, run);
    const told = arrivalSides(run);
    expect(told).toHaveLength(1);
    expect(run.survival!.nextSides).toHaveLength(WAVE_SPAWNS.length);
    expect(new Set(run.survival!.nextSides).size).toBe(WAVE_SPAWNS.length);
    const next = apply(run, { type: 'nextWave' }, w);
    expect(next.survival!.sides).toEqual(told);
    expect(arrivalSides(next)).toEqual(told);
    expect(next.survival!.nextSides).toBeUndefined();
    // Les ennemis sont bien là-bas.
    const at = w.maps.ponts!.def.spawns[told![0]!]!;
    for (const c of next.creatures.filter((x) => x.side === 'enemy' && !x.structure))
      expect(Math.max(Math.abs(c.pos.x - at.x), Math.abs(c.pos.y - at.y))).toBeLessThan(8);
  });

  it('rien n’est annoncé tant que la menace n’est pas choisie', () => {
    const run = survivalRun(world, 'ponts');
    const s = {
      ...run,
      survival: { ...run.survival!, threats: [{ faction: 'gobelins', danger: 2 }], threat: null },
    } as unknown as typeof run;
    expect(arrivalSides(s)).toBeNull();
  });

  it('chaque côté porte un nom vu du cœur', () => {
    const run = survivalRun(world, 'ponts');
    const w = worldFor(world, run);
    const names = WAVE_SPAWNS.map((x) => sideName(run, w, x));
    expect(new Set(names).size).toBe(4);
    for (const n of names) expect(n).toMatch(/^(nord|sud)?-?(est|ouest)?$/);
  });
});

describe('n° 28 et 30 : le vide', () => {
  const fight = (enemies: { id: string; templateId: string; pos: Pos }[], hero: Pos) => {
    let s = survivalFight(world, survivalRun(world, 'ponts'), enemies, 'x');
    const id = s.survival?.heroId ?? '';
    creature(s, id).pos = hero;
    s = { ...s, combat: { ...s.combat!, activeId: id, order: [id, ...enemies.map((e) => e.id)] } };
    return { s, id, w: worldFor(world, s) };
  };
  const far = { id: 'loin', templateId: 'goblin-warrior', pos: P(30, 30) };

  it('couper un pont : la raison du refus donne la distance, et l’on sait qui tombera', () => {
    const { s, id, w } = fight(
      [{ id: 'gob', templateId: 'goblin-warrior', pos: P(17, 9, 1) }],
      P(16, 16),
    );
    expect(cutBridgeProblem({ s, world: w }, creature(s, id), 'nord')).toBe(
      'Trop loin : 5 cases, il faut être à 2 au plus.',
    );
    const nord = SURVIVAL_MAPS.ponts.bridges.find((b) => b.id === 'nord')!;
    expect(onBridge(s, nord).map((c) => c.id)).toEqual(['gob']);
  });

  it('mort au fond du ravin : la chute a son événement et le corps est perdu', () => {
    const { s, id, w } = fight(
      [{ id: 'gob', templateId: 'goblin-warrior', pos: P(17, 9, 1) }, far],
      P(16, 13),
    );
    const ctx = ctxOf(w, s, constantRoller(1));
    applyCombatIntent(ctx, { type: 'cutBridge', creatureId: id, bridgeId: 'nord' });
    expect(creature(ctx.s, 'gob')).toMatchObject({ dead: true, fallen: true });
    expect(ctx.events.find((e) => e.type === 'fell')).toMatchObject({
      creatureId: 'gob',
      from: P(17, 9, 1),
      to: null,
    });
  });

  it('survivant : l’événement dit où il remonte', () => {
    const { s, id, w } = fight(
      [{ id: 'chef', templateId: 'orc-warchief', pos: P(17, 9, 1) }, far],
      P(16, 13),
    );
    const ctx = ctxOf(w, s, constantRoller(1));
    applyCombatIntent(ctx, { type: 'cutBridge', creatureId: id, bridgeId: 'nord' });
    const chef = creature(ctx.s, 'chef');
    expect(chef.fallen).toBeUndefined();
    expect(ctx.events.find((e) => e.type === 'fell')).toMatchObject({
      creatureId: 'chef',
      to: chef.pos,
    });
  });

  it('Pousser : on sait d’avance si la cible basculera', () => {
    const { s, id, w } = fight(
      [
        { id: 'bord', templateId: 'goblin-warrior', pos: P(25, 18, 1) },
        { id: 'milieu', templateId: 'goblin-warrior', pos: P(26, 17, 1) },
      ],
      P(25, 17, 1),
    );
    const me = creature(s, id);
    expect(pushPath(s, w, me, creature(s, 'bord'), 5).over).toBe(true);
    const ahead = pushPath(s, w, me, creature(s, 'milieu'), 5);
    expect(ahead).toMatchObject({ over: false });
    expect(ahead.path).toHaveLength(2);
  });
});
