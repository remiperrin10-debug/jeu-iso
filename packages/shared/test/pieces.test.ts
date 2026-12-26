/** Pièces de construction : fosse, baril, étendard, cœur renforcé, ouvrage ferré, garde posté. */
import { describe, expect, it } from 'vitest';
import {
  HEART_UPGRADE,
  PLATE,
  WORKS,
  applyDamage,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  defaultHeroSpec,
  evaluateStrike,
  maxHpOf,
  newCreature,
  trapAt,
  triggerTrap,
  waveRepelled,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, Intent, Pos, WorkKind } from '../src/index.ts';
import { P, apply, creature, ctxOf, scripted } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world = createWorld(buildTestMaps());

function start(points = 40): GameState {
  const s = apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [],
      mapId: 'fortin',
      settings: { light: 'night', fog: false, ruined: false },
    },
    world,
  );
  s.survival!.works!.points = points;
  return s;
}
const live = (s: GameState, dice = createRoller(3)): Ctx => ({
  ...ctxOf(worldFor(world, s), s, dice),
  s,
});
const points = (s: GameState): number => s.survival!.works!.points;
const refused = (s: GameState, i: Intent): string => {
  const r = applyIntent(s, i, world);
  return r.ok ? '' : r.message;
};
/** Pose l'ouvrage sur la première case de la cour qui convient. */
function build(s: GameState, kind: WorkKind): { s: GameState; at: Pos } {
  for (let y = 13; y < 23; y++)
    for (let x = 13; x < 23; x++) {
      const r = applyIntent(s, { type: 'buildWork', kind, pos: P(x, y) }, world);
      if (r.ok) return { s: r.state, at: P(x, y) };
    }
  throw new Error(`${kind} : aucune case`);
}
function foe(s: GameState, templateId: string, x: number, y: number): Creature {
  const t = world.templates[templateId]!;
  const c = newCreature(t, `cible-${x}-${y}`, t.name, s.mapId, P(x, y), 'vague-1');
  s.creatures.push(c);
  return c;
}

describe('fosse à pieux', () => {
  it('niveau d6 perforants, à terre sur un échec, une fois par vague', () => {
    const { s, at } = build(start(), 'pit');
    expect(points(s)).toBe(40 - WORKS.pit.cost);
    const orc = foe(s, 'orc-veteran', at.x, at.y);
    const before = orc.hp;
    // Dégâts d'abord (trois d6), puis le jet de Réflexes.
    const ctx = live(s, scripted([4, 4, 4, 5]));
    triggerTrap(ctx, orc, trapAt(s, s.mapId, at)!);
    expect(before - orc.hp).toBe(12);
    expect(orc.prone).toBe(true);
    expect(trapAt(s, s.mapId, at)).toBeUndefined();
    s.survival!.wave = 1;
    waveRepelled(live(s), 'vague-1');
    expect(trapAt(s, s.mapId, at)).toBeDefined();
  });
});

describe('baril incendiaire', () => {
  it('détruit, il explose sur tout le monde à 10 ft', () => {
    const { s, at } = build(start(), 'barrel');
    const near = foe(s, 'orc-veteran', at.x + 1, at.y);
    const far = foe(s, 'orc-veteran', at.x + 5, at.y);
    const hp = near.hp;
    const barrel = s.creatures.find((c) => c.structure === 'barrel')!;
    applyDamage(live(s), barrel, 50, false);
    expect(barrel.dead).toBe(true);
    const log = s.log.map((l) => l.text).join('\n');
    expect(log).toMatch(/explose/);
    expect(log).toMatch(new RegExp(`${near.name} — Baril incendiaire`));
    expect(near.hp).toBeLessThanOrEqual(hp);
    expect(far.hp).toBe(hp);
  });

  it('deux barils voisins sautent en chaîne, une seule fois chacun', () => {
    let { s } = build(start(), 'barrel');
    s = build(s, 'barrel').s;
    const barrels = s.creatures.filter((c) => c.structure === 'barrel');
    expect(barrels).toHaveLength(2);
    // Six partout : l'explosion emporte l'autre baril.
    applyDamage(live(s, constantRoller(20)), barrels[0]!, 50, false);
    expect(barrels.every((b) => b.dead)).toBe(true);
    expect(s.log.filter((l) => l.text.includes('explose'))).toHaveLength(2);
  });
});

describe('étendard', () => {
  it('+1 de statut à l’attaque à 15 ft, pas au-delà', () => {
    const { s, at } = build(start(), 'standard');
    const guard = s.creatures.find((c) => c.npcAlly)!;
    const orc = foe(s, 'orc-veteran', at.x + 1, at.y);
    const w = worldFor(world, s);
    guard.pos = P(at.x, at.y + 1);
    const labels = (): string[] =>
      evaluateStrike(s, w, guard, orc, guard.held[0] ?? 'crossbow').modifierParts.map(
        (p) => p.label,
      );
    expect(labels()).toContain('Étendard');
    guard.pos = P(at.x + 6, at.y);
    expect(labels()).not.toContain('Étendard');
  });
});

describe('améliorer', () => {
  it('le cœur : +20 PV, cinq fois au plus', () => {
    let s = start();
    const max = maxHpOf(world, creature(s, s.survival!.heartId));
    for (let i = 0; i < HEART_UPGRADE.most; i++) s = apply(s, { type: 'reinforceHeart' }, world);
    const heart = creature(s, s.survival!.heartId);
    expect(maxHpOf(world, heart)).toBe(max + 100);
    expect(heart.hp).toBe(max + HEART_UPGRADE.most * HEART_UPGRADE.heal);
    expect(points(s)).toBe(40 - 30);
    expect(refused(s, { type: 'reinforceHeart' })).toMatch(/maximum/);
  });

  it('un ouvrage ferré : +20 PV et Solidité +3, une seule fois', () => {
    let s = start();
    const wall = s.creatures.find((c) => c.structure === 'palisade')!;
    const max = maxHpOf(world, wall);
    s = apply(s, { type: 'plateWork', pos: wall.pos }, world);
    const now = creature(s, wall.id);
    expect(now).toMatchObject({ plated: true, hp: max + PLATE.hp });
    expect(points(s)).toBe(38);
    expect(refused(s, { type: 'plateWork', pos: wall.pos })).toMatch(/ferré/);
    s.survival!.phase = 'fight';
    expect(refused(s, { type: 'reinforceHeart' })).toMatch(/entre les vagues/);
  });

  it('un garde se poste sur une case libre de l’enceinte, et y revient', () => {
    let s = start();
    const guard = s.creatures.find((c) => c.npcAlly)!;
    const { at } = build(s, 'barricade');
    s = apply(s, { type: 'placeGuard', guardId: guard.id, pos: at }, world);
    expect(creature(s, guard.id)).toMatchObject({ pos: at, post: at });
    expect(refused(s, { type: 'placeGuard', guardId: guard.id, pos: P(0, 0) })).not.toBe('');
    expect(refused(s, { type: 'placeGuard', guardId: s.survival!.heroId, pos: at })).toMatch(
      /garde/,
    );
    const c = creature(s, guard.id);
    c.pos = P(at.x + 1, at.y);
    waveRepelled(live(s), 'vague-1');
    expect(c.pos).toEqual(at);
  });
});
