/** Test joueur 2 (village, 26/12/2026) : corrections et réglages demandés par Rémi. */
import { describe, expect, it } from 'vitest';
import {
  MAX_GUARDS,
  SHOP,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  companionCap,
  companionTemplateId,
  createSurvivalState,
  createWorld,
  cursedDef,
  defaultHeroSpec,
  detectionOf,
  grantReward,
  guardRoom,
  guardWarning,
  guardsIn,
  maxBallistas,
  maxHpOf,
  planNextAction,
  survivalMapOf,
  workCost,
  worldFor,
} from '../src/index.ts';
import type { Ctx, GameState, Reward, WaveDef } from '../src/index.ts';
import { P, apply, ctxOf } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world = createWorld(buildTestMaps());

function start(challenger = false, mapId: 'fortin' | 'village' = 'fortin'): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [],
      mapId,
      settings: {
        light: 'night',
        fog: false,
        ruined: false,
        ...(challenger ? { challenger, tier: 1 as const } : {}),
      },
    },
    world,
  );
}
const live = (s: GameState): Ctx => ({ ...ctxOf(worldFor(world, s), s, constantRoller(10)), s });
const guards = (s: GameState): number => s.creatures.filter((c) => c.npcAlly && !c.dead).length;
const recruits = (qty: number): Reward => ({
  kind: 'reinforcement',
  id: 'garde',
  qty,
  label: `${qty} recrues`,
  description: '',
});

describe('garnison pleine', () => {
  it('prévient avant, puis loge qui peut l’être et paie le reste', () => {
    const s = start();
    const room = MAX_GUARDS - guards(s);
    expect(guardWarning(s, room)).toBeNull();
    expect(guardWarning(s, room + 1)).toMatch(/10 po/);
    expect(guardRoom(s, room + 1)).toEqual({ join: room, over: 1 });
    const money = s.money;
    grantReward(live(s), recruits(room + 1), 'Essai');
    expect(guards(s)).toBe(MAX_GUARDS);
    expect(s.money - money).toBe(1000);
    expect(guardWarning(s, 2)).toMatch(/pleine/);
    grantReward(live(s), recruits(2), 'Essai');
    expect(guards(s)).toBe(MAX_GUARDS);
    expect(s.money - money).toBe(3000);
  });

  it('compte les gardes d’un lot', () => {
    expect(guardsIn({ ...recruits(2), more: [{ id: 'pieces', qty: 5 }] })).toBe(2);
    expect(guardsIn(null)).toBe(0);
  });
});

describe('les gardes contournent nos pièges', () => {
  it('ne marchent sur aucune chausse-trappe, même sur le chemin le plus court', () => {
    const s = start();
    const fight = applyIntent(s, { type: 'nextWave' }, world);
    if (!fight.ok) throw new Error(fight.message);
    const st = fight.state;
    const guard = st.creatures.find((c) => c.npcAlly)!;
    const foe = st.creatures.find((c) => c.side === 'enemy')!;
    st.creatures = st.creatures.filter(
      (c) => c.structure || c.id === guard.id || c.id === foe.id || c.id === st.survival!.heroId,
    );
    // Un garde sans arbalète : il doit marcher pour frapper.
    guard.templateId = companionTemplateId('bram', 3);
    // Une bande dégagée de la cour : cinq cases de long, trois de haut.
    const index = world.maps[guard.mapId]!;
    const free = (x: number, y: number): boolean => {
      const c = index.cellAt(x, y, 0);
      return (
        !!c?.walkable &&
        survivalMapOf(st).walls(c) &&
        !st.creatures.some((k) => !k.dead && k.pos.x === x && k.pos.y === y)
      );
    };
    let at: { x: number; y: number } | null = null;
    for (let y = 5; y < 30 && !at; y++)
      for (let x = 5; x < 30 && !at; x++)
        if ([0, 1, 2, 3, 4].every((dx) => [-1, 0, 1].every((dy) => free(x + dx, y + dy))))
          at = { x, y };
    if (!at) throw new Error('Cour trop encombrée.');
    const { x, y } = at;
    guard.pos = P(x, y);
    foe.pos = P(x + 4, y);
    // Un piège juste sur la ligne droite.
    st.traps = [1, 2].map((dx) => ({
      id: `t${dx}`,
      kind: 'caltrops' as const,
      mapId: guard.mapId,
      pos: P(x + dx, y),
    }));
    st.combat = { ...st.combat!, activeId: guard.id, actionsLeft: 3, round: 5 };
    let walked = 0;
    let now = st;
    for (let i = 0; i < 3; i++) {
      const plan = planNextAction(now, worldFor(world, now));
      if (plan.type === 'stride') {
        walked++;
        for (const p of plan.path)
          expect(st.traps.some((t) => t.pos.x === p.x && t.pos.y === p.y)).toBe(false);
      }
      const r = applyIntent(now, plan, world);
      if (!r.ok || r.state.combat?.activeId !== guard.id) break;
      now = r.state;
    }
    expect(walked).toBeGreaterThan(0);
  });
});

describe('le cœur', () => {
  it('renforcé : +20 au maximum, 3 PV rendus', () => {
    const s = start();
    s.survival!.works!.points = 10;
    const heart = (x: GameState) => x.creatures.find((c) => c.id === x.survival!.heartId)!;
    heart(s).hp = 50;
    const max = maxHpOf(world, heart(s));
    const t = apply(s, { type: 'reinforceHeart' }, world);
    expect(maxHpOf(world, heart(t))).toBe(max + 20);
    expect(heart(t).hp).toBe(53);
  });
});

describe('équilibre du Challenger', () => {
  it('un quart d’ennemis en plus aux vagues 2 à 4 et 7 à 9 seulement', () => {
    const s = start(true);
    const plain = start();
    const def: WaveDef = { name: 'x', budget: 1000, pool: ['goblin-warrior'], sides: 1 };
    const ratio = (n: number): number =>
      cursedDef(s, n, def).budget / cursedDef(plain, n, def).budget;
    expect(ratio(3) / ratio(5)).toBeCloseTo(1.25, 1);
    expect(ratio(8) / ratio(6)).toBeCloseTo(1.25, 1);
    expect(ratio(10)).toBeCloseTo(ratio(5), 1);
  });

  it('une baliste à 8 pièces, une seule avant la vague 5', () => {
    const s = start(true);
    expect(workCost(s, 'ballista')).toBe(8);
    expect(workCost(start(), 'ballista')).toBe(5);
    expect(maxBallistas(s)).toBe(1);
    s.survival!.wave = 4;
    expect(maxBallistas(s)).toBe(2);
  });

  it('un renfort reste un niveau sous le magicien ; pas de rune +2 avant la vague 10', () => {
    const s = start(true);
    s.survival!.level = 5;
    expect(companionCap(s)).toBe(4);
    s.survival!.level = 3;
    expect(companionCap(s)).toBe(3);
    for (const id of ['rune-puissance-arme-2', 'rune-puissance-armure-2'])
      expect(SHOP.find((e) => e.id === id)!.minWave).toBe(10);
  });
});

describe('le dernier ennemi', () => {
  it('est repéré par la défense et marche sur le cœur', () => {
    const s = apply(start(), { type: 'nextWave' }, world);
    const [last, ...rest] = s.creatures.filter((c) => c.side === 'enemy');
    for (const c of rest) c.dead = true;
    s.creatures = s.creatures.filter((c) => !c.npcAlly);
    const mage = s.creatures.find((c) => c.id === s.survival!.heroId)!;
    s.combat = {
      ...s.combat!,
      order: [mage.id, last!.id],
      activeId: mage.id,
      actionsLeft: 3,
      round: 1,
    };
    expect(['hidden', 'undetected']).toContain(detectionOf(s, worldFor(world, s), mage, last!));
    const t = apply(s, { type: 'endTurn', creatureId: mage.id }, world);
    const foe = t.creatures.find((c) => c.id === last!.id)!;
    expect(foe.exposed).toBe(true);
    expect(
      detectionOf(
        t,
        worldFor(world, t),
        t.creatures.find((c) => c.id === mage.id)!,
        foe,
      ),
    ).toBe('observed');
    expect(planNextAction(t, worldFor(world, t)).note).toMatch(/cœur|rapproche|palissade/);
  });
});

describe('ordres des gardes', () => {
  const field = (order: 'hold' | 'charge' | null): GameState => {
    let s = start(false, 'village');
    s = apply(s, { type: 'orderGuard', guardId: null, order }, world);
    s = apply(s, { type: 'nextWave' }, world);
    const guard = s.creatures.find((c) => c.npcAlly)!;
    guard.templateId = companionTemplateId('bram', 3);
    const foe = s.creatures.find((c) => c.side === 'enemy')!;
    s.creatures = s.creatures.filter((c) => c.structure || [guard.id, foe.id].includes(c.id));
    s.combat = { ...s.combat!, activeId: guard.id, actionsLeft: 3 };
    foe.exposed = true;
    return s;
  };

  it('tenir : il ne quitte pas son poste ; charger : il sort de l’enceinte', () => {
    const hold = field('hold');
    expect(planNextAction(hold, worldFor(world, hold)).type).not.toBe('stride');
    const charge = field('charge');
    expect(['stride', 'door', 'suddenCharge', 'rage']).toContain(
      planNextAction(charge, worldFor(world, charge)).type,
    );
  });

  it('se reprend en redonnant sa liberté ; refusé pendant une vague', () => {
    let s = apply(start(), { type: 'orderGuard', guardId: null, order: 'crew' }, world);
    expect(s.creatures.filter((c) => c.npcAlly).every((c) => c.guardOrder === 'crew')).toBe(true);
    s = apply(s, { type: 'orderGuard', guardId: null, order: null }, world);
    expect(s.creatures.some((c) => c.guardOrder)).toBe(false);
    const fight = apply(s, { type: 'nextWave' }, world);
    expect(applyIntent(fight, { type: 'orderGuard', guardId: null, order: 'hold' }, world).ok).toBe(
      false,
    );
  });
});

describe('barrer une porte', () => {
  it('coûte une pièce, arrête la main de l’ennemi, pas la nôtre', () => {
    const s = start();
    const mage = s.creatures.find((c) => c.id === s.survival!.heroId)!;
    const doorId = 'porte-donjon';
    const shut = apply(s, { type: 'door', creatureId: mage.id, doorId }, world);
    const pieces = shut.survival!.works!.points;
    const barred = apply(shut, { type: 'barDoor', creatureId: mage.id, doorId }, world);
    const door = (x: GameState) => x.creatures.find((c) => c.id === doorId)!;
    expect(door(barred).barred).toBe(true);
    expect(barred.survival!.works!.points).toBe(pieces - 1);
    expect(applyIntent(barred, { type: 'barDoor', creatureId: mage.id, doorId }, world).ok).toBe(
      false,
    );
    const open = apply(barred, { type: 'door', creatureId: mage.id, doorId }, world);
    expect(door(open)).toMatchObject({ doorOpen: true });
    expect(door(open).barred).toBeUndefined();
    const fight = apply(barred, { type: 'nextWave' }, world);
    const foe = fight.creatures.find((c) => c.side === 'enemy')!;
    foe.templateId = 'goblin-warrior';
    foe.pos = { x: door(fight).pos.x, y: door(fight).pos.y + 1, layer: 0 };
    fight.combat = { ...fight.combat!, activeId: foe.id, actionsLeft: 3 };
    const r = applyIntent(fight, { type: 'door', creatureId: foe.id, doorId }, world);
    expect(r.ok ? '' : r.message).toMatch(/barrée/);
  });
});
