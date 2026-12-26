/** Les héros de la survie, lot 3 : Cendre, le Locataire (survival/heroes3.ts). */
import { describe, expect, it } from 'vitest';
import {
  CARRIED_MAP,
  applyDamage,
  applyIntent,
  beatTargets,
  buildHeroTemplate,
  createSurvivalState,
  evaluateStrike,
  eventHeroes,
  heartCell,
  kitSpec,
  maxHpOf,
  nextSoul,
  occupant,
  performStrike,
  planNextAction,
  repairsInReach,
  slotLayout,
  soulOf,
  startTurn,
  survivalLoss,
  waveRepelled,
  worldFor,
} from '../src/index.ts';
import type { GameState, Intent, KitId, Pos, SoulId, VariantId } from '../src/index.ts';
import { P, apply, arenaWorld, creature, ctxOf } from './helpers/combat.ts';
import { constantRoller, survivalFight } from './helpers/survie.ts';

const world = arenaWorld(12, 12);
const heroOf = (s: GameState) => creature(s, s.survival!.heroId);
const heartOf = (s: GameState) => creature(s, s.survival!.heartId);
const refusal = (s: GameState, intent: Intent): string => {
  const r = applyIntent(s, intent, world);
  return r.ok ? '' : r.message;
};
const giant = (id: string, pos: Pos) => ({ id, templateId: 'hill-giant', pos });

function begin(kit: KitId, variant?: VariantId, challenger = false): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: kitSpec(kit, variant),
      prepared: [],
      mapId: 'fortin',
      settings: { light: 'day', fog: false, ruined: false, ...(challenger ? { challenger } : {}) },
    },
    world,
  );
}

/** Quatre cases plates, libres et alignées dans la cour du fortin. */
const row = (s: GameState): Pos[] => {
  const cells = world.maps.fortin!.def.cells;
  const free = (x: number, y: number, z: number): boolean =>
    cells.some((c) => c.x === x && c.y === y && c.layer === 0 && c.walkable && c.z === z) &&
    !s.creatures.some((k) => k.pos.x === x && k.pos.y === y);
  const c = cells.find((k) => [0, 1, 2, 3].every((d) => free(k.x + d, k.y, k.z)))!;
  return [0, 1, 2, 3].map((d) => P(c.x + d, c.y));
};

function fight(start: GameState, foes: number[], traits: string[] = []): GameState {
  const run = start.survival!;
  const at = row(start);
  const s0: GameState = { ...start, survival: { ...run, hero: { ...run.hero!, traits } } };
  const list = foes.map((d, i) => giant(`g${i + 1}`, at[d]!));
  const s = survivalFight(world, s0, list, 'x');
  const id = s.survival!.heroId;
  creature(s, id).pos = at[0]!;
  return { ...s, combat: { ...s.combat!, activeId: id, order: [id, ...list.map((e) => e.id)] } };
}
const ctxAt = (s: GameState, die = 10) => ctxOf(worldFor(world, s), s, constantRoller(die));

describe('Cendre', () => {
  it('le cœur quitte la carte, garde ses PV, et sa case est libre', () => {
    const plain = begin('ismerie');
    const s = begin('cendre');
    expect(heartOf(s).mapId).toBe(CARRIED_MAP);
    expect(heartOf(s).hp).toBe(heartOf(plain).hp);
    expect(occupant(plain, 'fortin', heartOf(plain).pos)?.structure).toBe('heart');
    expect(occupant(s, 'fortin', heartOf(s).pos)).toBeUndefined();
    expect(heartCell(s, [0, 0])).toEqual([heroOf(s).pos.x, heroOf(s).pos.y]);
  });

  it('le cœur prend chaque coup ; elle en garde la moitié, trois quarts ou un quart', () => {
    for (const [variant, part] of [
      [undefined, 6],
      ['a', 9],
      ['b', 3],
    ] as const) {
      const s = fight(begin('cendre', variant), [2]);
      const ctx = ctxAt(s);
      applyDamage(ctx, heroOf(ctx.s), 12, false);
      expect(heartOf(s).hp - heartOf(ctx.s).hp).toBe(12);
      expect(heroOf(s).hp - heroOf(ctx.s).hp).toBe(part);
    }
    const s = fight(begin('cendre'), [1]);
    const w = worldFor(world, s);
    const ev = evaluateStrike(s, w, creature(s, 'g1'), heroOf(s), 'greatclub');
    expect(ev.dcParts).toContainEqual({ label: 'le cœur les attire', value: -2 });
  });

  it('si le cœur s’arrête, la run est perdue', () => {
    const ctx = ctxAt(fight(begin('cendre'), [2]));
    heartOf(ctx.s).hp = 3;
    applyDamage(ctx, heroOf(ctx.s), 12, false);
    expect(survivalLoss(ctx.s)).toMatch('détruit');
  });

  it('Battement : du feu à 10 ft, une fois par tour, pour 5 PV du cœur', () => {
    const s = fight(begin('cendre'), [1, 2, 3]);
    expect(beatTargets(s, worldFor(world, s)).map((c) => c.id)).toEqual(['g1', 'g2']);
    const beat: Intent = { type: 'heartbeat', creatureId: heroOf(s).id };
    const after = apply(s, beat, world);
    expect(heartOf(s).hp - heartOf(after).hp).toBe(5);
    expect(creature(after, 'g3').hp).toBe(creature(s, 'g3').hp);
    expect(after.combat!.actionsLeft).toBe(2);
    expect(refusal(after, beat)).toMatch('déjà battu');
    const twice = apply(fight(begin('cendre', 'a'), [1], ['deux-battements']), beat, world);
    expect(heartOf(twice).hp).toBe(heartOf(s).hp);
    expect(refusal(twice, beat)).toBe('');
  });

  it('Dernier battement : le coup mortel va au cœur, une seule fois', () => {
    const ctx = ctxAt(fight(begin('cendre'), [2], ['dernier-battement']));
    const [hp, heart] = [heroOf(ctx.s).hp, heartOf(ctx.s).hp];
    applyDamage(ctx, heroOf(ctx.s), 72, false);
    expect(heroOf(ctx.s).hp).toBe(hp);
    expect(heart - heartOf(ctx.s).hp).toBe(72);
    expect(ctx.s.survival!.lastBeat).toBe(true);
  });

  it('un ennemi va vers elle et la frappe, même avec un garde à côté de lui', () => {
    const s = fight(begin('cendre'), [2]);
    const guard = s.creatures.find((c) => c.npcAlly)!;
    guard.pos = row(begin('cendre'))[3]!;
    s.combat!.activeId = 'g1';
    const plan = planNextAction(s, worldFor(world, s));
    expect(plan.type === 'stride' || (plan.type === 'strike' && plan.targetId)).toBeTruthy();
    if (plan.type === 'strike') expect(plan.targetId).toBe(heroOf(s).id);
  });

  it('pendant la vague, le cœur se répare sur elle', () => {
    const s = fight(begin('cendre'), [3]);
    heartOf(s).hp -= 20;
    const list = repairsInReach(s, worldFor(world, s), heroOf(s)).map((c) => c.id);
    expect(list[0]).toBe(s.survival!.heartId);
  });
});

describe('le Locataire', () => {
  const at = (s: GameState, soul: SoulId): GameState => ({
    ...s,
    survival: { ...s.survival!, hero: { ...s.survival!.hero!, soul } },
  });
  /** Son tour commence, au round voulu. */
  const turn = (s: GameState, round: number, die = 1) => {
    const ctx = ctxAt(s, die);
    ctx.s.combat!.round = round;
    startTurn(ctx, ctx.s.survival!.heroId);
    return ctx.s;
  };

  it('les trois âmes ont les mêmes PV à chaque niveau', () => {
    for (let level = 3; level <= 10; level++) {
      const hp = ([0, 1, 2] as const).map(
        (soul) => buildHeroTemplate({ ...kitSpec('locataire'), soul }, level).hpMax,
      );
      expect(new Set(hp).size, `niveau ${level}`).toBe(1);
      const sc = buildHeroTemplate({ ...kitSpec('locataire'), soul: 1 }, level).spellcasting!;
      expect(sc.defaultPrepared).toHaveLength(slotLayout(sc).length);
    }
  });

  it('une âme par round, chacune avec ses armes, ses sorts et son cadeau', () => {
    const s0 = fight(begin('locataire'), [3]);
    const hp = maxHpOf(worldFor(world, s0), heroOf(s0));
    expect(nextSoul(s0)).toBe(0);
    const one = turn(s0, 1);
    expect(soulOf(one)).toBe(0);
    expect(heroOf(one).held).toEqual(['greataxe']);
    expect(heroOf(one).raging).toBe(true);
    expect(heroOf(one).spellcasting).toBeNull();
    const two = turn(one, 2);
    expect(soulOf(two)).toBe(1);
    expect(heroOf(two).raging).toBe(false);
    expect(heroOf(two).spellcasting!.slots).toHaveLength(5);
    expect(two.combat!.actionsLeft).toBe(4);
    heroOf(two).spellcasting!.slots[0]!.used = true;
    const three = turn(two, 3);
    expect(soulOf(three)).toBe(2);
    expect(heroOf(three).held).toEqual(['rapier']);
    const w = worldFor(world, three);
    creature(three, 'g1').pos = row(begin('locataire'))[1]!;
    expect(maxHpOf(w, heroOf(three))).toBe(hp);
    expect(
      evaluateStrike(three, w, heroOf(three), creature(three, 'g1'), 'rapier').offGuardReasons,
    ).toContain('arrivée de Mouche');
    const five = turn(turn(three, 4), 5);
    expect(soulOf(five)).toBe(1);
    expect(heroOf(five).spellcasting!.slots[0]!.used).toBe(true);
  });

  it('un critique reçu en réveille une autre, qui joue le prochain round', () => {
    const s = turn(fight(begin('locataire'), [3]), 1);
    const ctx = ctxAt(s, 1);
    applyDamage(ctx, heroOf(ctx.s), 4, true);
    expect(soulOf(ctx.s)).toBe(1);
    expect(nextSoul(ctx.s)).toBe(1);
    expect(soulOf(turn(ctx.s, 2))).toBe(1);
    const calm = ctxAt(s, 1);
    applyDamage(calm, heroOf(calm.s), 4, false);
    expect(soulOf(calm.s)).toBe(0);
  });

  it('Trousseau de clés : l’âme du premier round se choisit avant la vague', () => {
    const s = begin('locataire');
    const picked = apply(s, { type: 'soul', creatureId: heroOf(s).id, to: 2 }, world);
    expect(soulOf(picked)).toBe(1);
    expect(soulOf(turn(fight(picked, [3]), 1))).toBe(2);
  });

  it('Colocation passe la main pour 1 action, sans cadeau ; les autres versions refusent', () => {
    const swap = (s: GameState): Intent => ({ type: 'soul', creatureId: heroOf(s).id, to: 1 });
    const s = turn(fight(begin('locataire', 'a'), [3]), 1);
    expect(heroOf(s).raging).toBe(false);
    const other = apply(s, swap(s), world);
    expect(soulOf(other)).toBe(1);
    expect(other.combat!.actionsLeft).toBe(2);
    expect(refusal(other, { ...swap(s), to: 2 } as Intent)).toMatch('déjà été passée');
    const plain = turn(fight(begin('locataire'), [3]), 1);
    expect(refusal(plain, swap(plain))).toMatch('ne choisit pas');
  });

  it('Bail à vie : cadeaux doublés, ordre au hasard', () => {
    const s = at(fight(begin('locataire', 'b'), [3]), 0);
    const first: GameState = { ...s, survival: { ...s.survival!, soulFirst: 1 } };
    const one = turn(first, 1);
    expect(one.combat!.actionsLeft).toBe(5);
    expect(nextSoul(one)).toBeNull();
    expect(soulOf(turn(one, 2, 1))).toBe(0);
    expect(soulOf(turn(one, 2, 2))).toBe(2);
  });

  it('cartes : fête des voisins, quatrième locataire, insomnie', () => {
    const party = turn(fight(begin('locataire'), [3], ['fete']), 1);
    expect(party.combat!.actionsLeft).toBe(4);
    expect(heroOf(party).raging).toBe(true);
    const ctx = ctxAt(fight(begin('locataire'), [3], ['quatrieme']));
    applyDamage(ctx, heroOf(ctx.s), 500, false);
    expect(heroOf(ctx.s).hp).toBe(15);
    applyDamage(ctx, heroOf(ctx.s), 500, false);
    expect(heroOf(ctx.s).hp).toBe(0);
    const s = turn(fight(begin('locataire'), [1], ['insomnie']), 1);
    s.combat!.activeId = 'g1';
    heroOf(s).hp = 500;
    const night = ctxAt(s, 19);
    performStrike(night, creature(night.s, 'g1'), heroOf(night.s), 'greatclub');
    expect(creature(night.s, 'g1').hp).toBeLessThan(creature(s, 'g1').hp);
    expect(soulOf(night.s)).toBe(2);
  });

  it('après la vague, le notaire revient et retrouve tous ses sorts', () => {
    const s = turn(turn(fight(begin('locataire'), []), 1), 2);
    heroOf(s).spellcasting!.slots[0]!.used = true;
    const later = turn(s, 3);
    const ctx = ctxAt({ ...later, combat: null });
    waveRepelled(ctx, 'vague-1');
    expect(soulOf(ctx.s)).toBe(1);
    expect(heroOf(ctx.s).spellcasting!.slots.every((x) => !x.used)).toBe(true);
    expect(nextSoul(ctx.s)).toBe(0);
  });

  it('aux événements, il répond avec la meilleure des trois', () => {
    const s = begin('locataire');
    const w = worldFor(world, s);
    const bonus = (check: 'arcana' | 'athletics' | 'stealth') =>
      eventHeroes(s, w, check).find((x) => x.hero.id === s.survival!.heroId)!.bonus;
    expect([bonus('arcana'), bonus('athletics'), bonus('stealth')]).toEqual([11, 11, 11]);
  });
});
