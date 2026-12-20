/**
 * Lot 12 : vol simplifié, porte du donjon, nouveaux monstres (chauve-souris géante, gargouille,
 * harpie, gobelins spécialisés, araignée ogre, mage squelette).
 */
import { describe, expect, it } from 'vitest';
import type { Creature, GameState, Intent, Roller } from '../src/index.ts';
import {
  BESTIARY,
  KEEP_DOOR,
  WAVES,
  applyCombatIntent,
  applyIntent,
  buildTestMaps,
  createSurvivalState,
  createWorld,
  newCreature,
  planNextAction,
  saveParts,
  sightGrid,
} from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf } from './helpers/combat.ts';

/** Dés constants : chaque dé donne `v` (borné à son nombre de faces). */
function constant(v: number): Roller {
  return {
    get state() {
      return 0;
    },
    die: (sides) => Math.min(v, sides),
    dice: (count, sides) => Array.from({ length: count }, () => Math.min(v, sides)),
  };
}

const fortWorld = createWorld(buildTestMaps());

/** Une run du fortin avec des créatures en plus et un combat où `first` agit. */
function fort(
  extra: { id: string; templateId: string; x: number; y: number }[],
  opts: { noGuards?: boolean } = {},
): GameState {
  const s = createSurvivalState(fortWorld, { seed: 3 });
  const added: Creature[] = extra.map((e) => {
    const t = fortWorld.templates[e.templateId];
    if (!t) throw new Error(e.templateId);
    return newCreature(t, e.id, e.id, 'fortin', P(e.x, e.y), 'vague-1');
  });
  const first = added[0]?.id ?? 'fenn';
  const base = opts.noGuards ? s.creatures.filter((c) => !c.npcAlly) : s.creatures;
  return {
    ...s,
    creatures: [...base, ...added],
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

function act(s: GameState, intent: Intent, dice: Roller = constant(10)): GameState {
  const ctx = ctxOf(fortWorld, s, dice);
  applyCombatIntent(ctx, intent);
  return ctx.s;
}

describe('vol simplifié', () => {
  it('les volants ont leur Vitesse de vol ; le diablotin d’air vole', () => {
    const t = (id: string) => BESTIARY.find((x) => x.id === id);
    expect(t('giant-bat')).toMatchObject({ fly: true, speedFeet: 30, landSpeedFeet: 15 });
    expect(t('gargoyle')).toMatchObject({ fly: true, speedFeet: 40 });
    expect(t('harpy')).toMatchObject({ fly: true, speedFeet: 60 });
    expect(t('air-scamp')).toMatchObject({ fly: true, speedFeet: 40 });
    expect(t('earth-scamp')?.fly).toBeUndefined();
  });

  it('une gargouille passe par-dessus la palissade (pas d’escalade) et se pose', () => {
    const s = fort([{ id: 'garg', templateId: 'gargoyle', x: 16, y: 9 }]);
    const plan = planNextAction(s, fortWorld);
    expect(plan.type).toBe('stride');
    if (plan.type !== 'stride') return;
    const after = act(s, plan);
    const g = creature(after, 'garg');
    const cell = fortWorld.maps.fortin?.cellAtPos(g.pos);
    expect(cell?.walkable).toBe(true);
    expect(g.pos.y).toBeGreaterThan(9);
  });

  it('un orc, lui, ne passe pas au-dessus de la palissade', () => {
    const s = fort([{ id: 'orc', templateId: 'orc-veteran', x: 16, y: 9 }]);
    expect(planNextAction(s, fortWorld).type).toBe('climb');
  });
});

describe('porte du donjon', () => {
  it('ouverte au départ ; Interagir la ferme : elle bloque le passage et la vue', () => {
    const s = fort([{ id: 'gob', templateId: 'goblin-warrior', x: 20, y: 17 }]);
    const door = creature(s, 'porte-donjon');
    expect(door.pos).toMatchObject({ x: KEEP_DOOR[0], y: KEEP_DOOR[1] });
    expect(door.doorOpen).toBe(true);
    const openGrid = sightGrid(s, fortWorld, 'fortin');
    const closed = act(s, { type: 'door', creatureId: 'gob', doorId: 'porte-donjon' });
    expect(creature(closed, 'porte-donjon').doorOpen).toBe(false);
    expect(closed.combat?.actionsLeft).toBe(2);
    const i = KEEP_DOOR[1] * openGrid.width + KEEP_DOOR[0];
    expect(sightGrid(closed, fortWorld, 'fortin').top[i]).toBeGreaterThan(openGrid.top[i] ?? -1);
    // On ne passe plus : marcher à travers la porte est refusé.
    expect(() =>
      act(closed, {
        type: 'stride',
        creatureId: 'gob',
        path: [P(20, 17), P(19, 17), P(18, 17)],
      }),
    ).toThrow();
    // Fermée, on peut la briser (Solidité 5) ; ouverte, on ne la frappe pas.
    const hit = act(
      closed,
      { type: 'strike', creatureId: 'gob', targetId: 'porte-donjon', weaponId: 'dogslicer' },
      constant(20),
    );
    expect(creature(hit, 'porte-donjon').hp).toBeLessThan(door.hp);
    const reopened = act(closed, { type: 'door', creatureId: 'gob', doorId: 'porte-donjon' });
    expect(creature(reopened, 'porte-donjon').doorOpen).toBe(true);
    expect(() =>
      act(reopened, {
        type: 'strike',
        creatureId: 'gob',
        targetId: 'porte-donjon',
        weaponId: 'dogslicer',
      }),
    ).toThrow();
  });

  it('hors combat, ouvrir ou fermer la porte ne coûte rien', () => {
    const s0 = createSurvivalState(fortWorld, { seed: 3 });
    const s: GameState = {
      ...s0,
      creatures: s0.creatures.map((c) => (c.id === 'fenn' ? { ...c, pos: P(20, 17) } : c)),
    };
    const r = applyIntent(
      s,
      { type: 'door', creatureId: 'fenn', doorId: 'porte-donjon' },
      fortWorld,
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(creature(r.state, 'porte-donjon').doorOpen).toBe(false);
  });

  it('l’IA ouvre la porte fermée derrière laquelle sont ses adversaires ; un loup la brise', () => {
    const shut = (s: GameState): GameState => ({
      ...s,
      creatures: s.creatures.map((c) =>
        c.id === 'porte-donjon'
          ? { ...c, doorOpen: false }
          : c.id === 'fenn'
            ? { ...c, pos: P(17, 16) }
            : c,
      ),
    });
    const s = shut(
      fort([{ id: 'orc', templateId: 'orc-scrapper', x: 20, y: 17 }], { noGuards: true }),
    );
    const plan = planNextAction(s, fortWorld);
    expect(plan).toMatchObject({ type: 'door', doorId: 'porte-donjon' });
    const wolf = shut(fort([{ id: 'loup', templateId: 'wolf', x: 20, y: 17 }], { noGuards: true }));
    wolf.creatures = wolf.creatures.map((c) => (c.id === 'loup' ? { ...c, side: 'enemy' } : c));
    expect(planNextAction(wolf, fortWorld)).toMatchObject({
      type: 'strike',
      targetId: 'porte-donjon',
    });
  });
});

describe('nouveaux monstres', () => {
  const world = arenaWorld(14, 14);

  it('chauve-souris géante : Battement d’ailes quand un ennemi adjacent la blesse', () => {
    const s = combatState(world, [
      { id: 'kael', templateId: 'renfort-kael-3', pos: P(5, 5) },
      { id: 'bat', templateId: 'giant-bat', pos: P(6, 5) },
      { id: 'lyra', templateId: 'renfort-lyra-3', pos: P(7, 6) },
    ]);
    const kael = creature(s, 'kael');
    const weaponId = world.templates[kael.templateId]?.attacks[0]?.weaponId ?? '';
    const ctx = ctxOf(world, s, constant(20));
    applyCombatIntent(ctx, { type: 'strike', creatureId: 'kael', targetId: 'bat', weaponId });
    if (creature(ctx.s, 'bat').dead) return; // tuée net : pas de réaction (rare, dés maximaux).
    expect(ctx.events.some((e) => e.type === 'reaction' && e.name === 'Battement d’ailes')).toBe(
      true,
    );
    expect(creature(ctx.s, 'kael').hp).toBeLessThan(kael.hp);
    expect(creature(ctx.s, 'lyra').hp).toBeLessThan(creature(s, 'lyra').hp);
    expect(ctx.s.combat?.reactionAvailable.bat).toBe(false);
  });

  it('harpie : la puanteur rend nauséeux (et ralenti sur un échec critique) au début du tour', () => {
    const s = combatState(world, [
      { id: 'harpie', templateId: 'harpy', pos: P(2, 2) },
      { id: 'kael', templateId: 'renfort-kael-3', pos: P(6, 2) },
    ]);
    const ctx = ctxOf(world, s, constant(1));
    applyCombatIntent(ctx, { type: 'endTurn', creatureId: 'harpie' });
    const k = creature(ctx.s, 'kael');
    expect(k.effects?.some((e) => e.kind === 'sickened')).toBe(true);
    expect(k.effects?.some((e) => e.kind === 'slowed' && e.whileSickened)).toBe(true);
    expect(ctx.s.combat?.actionsLeft).toBe(2);
    // Réussite : immunisé une minute.
    const ok = ctxOf(world, s, constant(20));
    applyCombatIntent(ok, { type: 'endTurn', creatureId: 'harpie' });
    expect(creature(ok.s, 'kael').effects?.some((e) => e.kind === 'stenchImmune')).toBe(true);
  });

  it('harpie : Vents affamés attire la cible au contact', () => {
    const s = combatState(world, [
      { id: 'harpie', templateId: 'harpy', pos: P(2, 2) },
      { id: 'kael', templateId: 'renfort-kael-3', pos: P(5, 2) },
    ]);
    const ctx = ctxOf(world, s, constant(1));
    applyCombatIntent(ctx, { type: 'hungryWinds', creatureId: 'harpie', targetId: 'kael' });
    expect(creature(ctx.s, 'kael').pos).toMatchObject({ x: 3, y: 2 });
    expect(ctx.s.combat?.actionsLeft).toBe(1);
  });

  it('chantre de guerre : le Chant gobelin baisse la Volonté de deux ennemis', () => {
    const s = combatState(world, [
      { id: 'chantre', templateId: 'goblin-war-chanter', pos: P(2, 2) },
      { id: 'kael', templateId: 'renfort-kael-3', pos: P(5, 2) },
      { id: 'lyra', templateId: 'renfort-lyra-3', pos: P(5, 4) },
    ]);
    const plan = planNextAction(s, world);
    expect(['goblinSong', 'castSpell']).toContain(plan.type);
    const ctx = ctxOf(world, s, constant(20));
    applyCombatIntent(ctx, {
      type: 'goblinSong',
      creatureId: 'chantre',
      targetIds: ['kael', 'lyra'],
    });
    const k = creature(ctx.s, 'kael');
    const before = saveParts(world, creature(s, 'kael'), 'will');
    const after = saveParts(world, k, 'will');
    expect(after.reduce((n, p) => n + p.value, 0)).toBe(
      before.reduce((n, p) => n + p.value, 0) - 1,
    );
    expect(creature(ctx.s, 'lyra').effects?.some((e) => e.kind === 'goblinSong')).toBe(true);
  });

  it('lanceurs ennemis : le pyro et le mage squelette ont des sorts que l’IA sait lancer', () => {
    const s = combatState(world, [
      { id: 'mage', templateId: 'skeletal-mage', pos: P(2, 2) },
      { id: 'kael', templateId: 'renfort-kael-3', pos: P(5, 2) },
      { id: 'lyra', templateId: 'renfort-lyra-3', pos: P(6, 2) },
    ]);
    const plan = planNextAction(s, world);
    expect(plan.type).toBe('castSpell');
    const pyro = combatState(world, [
      { id: 'pyro', templateId: 'goblin-pyro', pos: P(2, 2) },
      { id: 'kael', templateId: 'renfort-kael-3', pos: P(5, 2) },
    ]);
    expect(planNextAction(pyro, world).type).toBe('castSpell');
  });

  it('araignée ogre : sa toile retient (S’échapper DD 22)', () => {
    const s = combatState(world, [
      { id: 'araignee', templateId: 'ogre-spider', pos: P(2, 2) },
      { id: 'kael', templateId: 'renfort-kael-3', pos: P(6, 2) },
    ]);
    const ctx = ctxOf(world, s, constant(15));
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'araignee',
      targetId: 'kael',
      weaponId: 'ogre-spider-web',
    });
    expect(creature(ctx.s, 'kael').restraint).toMatchObject({ kind: 'webbed', dc: 22 });
  });

  it('les vagues de survie emploient les monstres du lot 12', () => {
    const pools = new Set(WAVES.flatMap((w) => [...w.pool, ...(w.fixed ?? [])]));
    for (const id of [
      'giant-bat',
      'gargoyle',
      'harpy',
      'goblin-pyro',
      'goblin-war-chanter',
      'goblin-commando',
      'ogre-spider-weak',
      'skeletal-mage',
    ])
      expect(pools.has(id)).toBe(true);
  });

  it('ajustement faible (Monster Core p. 6) : l’araignée ogre des vagues du milieu', () => {
    const t = fortWorld.templates['ogre-spider-weak'];
    expect(t).toMatchObject({ level: 4, ac: 20, hpMax: 55, fortitude: 13 });
    expect(t?.attacks[0]).toMatchObject({
      bonus: 13,
      damageBonus: 6,
      afflictionId: 'ogre-spider-venom-weak',
    });
    expect(t?.attacks[1]?.webDc).toBe(20);
  });
});
