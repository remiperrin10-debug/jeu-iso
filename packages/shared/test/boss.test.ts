/** Survie, étape C : boss des vagues 5 et 10. */
import { describe, expect, it } from 'vitest';
import {
  BOSSES,
  applyIntent,
  bossPhase,
  bossRound,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  defaultHeroSpec,
  inOmen,
  lightAt,
  livingBoss,
  planNextAction,
  waveRepelled,
  worldFor,
  destinations,
  landBoss,
} from '../src/index.ts';
import type { Ctx, GameState, SurvivalMapId } from '../src/index.ts';
import { P, apply, creature, ctxOf, launchWave, goOut } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const prepared = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];

function start(mapId: SurvivalMapId = 'fortin', seed = 5): GameState {
  return apply(
    createSurvivalState(world, { seed, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared,
      mapId,
      settings: { light: 'night', fog: false, ruined: false },
    },
    world,
  );
}

/** Vague du boss lancée. */
function facing(id: string, mapId: SurvivalMapId = 'fortin'): Ctx {
  const s = start(mapId);
  const def = BOSSES.find((b) => b.id === id)!;
  s.survival!.wave = def.wave - 1;
  s.survival!.nextBoss = id;
  const t = launchWave(s, world);
  return ctxOf(worldFor(world, t), t, createRoller(11));
}

describe('boss', () => {
  it('avant les vagues 5 et 10, la contrée de la sortie décide lequel', () => {
    for (const [before, wave] of [
      [4, 5],
      [9, 10],
    ] as const) {
      const seen = new Set<string>();
      for (let seed = 1; seed < 40; seed++) {
        const s = start('fortin', seed);
        s.survival!.wave = before;
        const ctx = ctxOf(worldFor(world, s), s, createRoller(seed));
        waveRepelled(ctx, `vague-${before}`);
        expect(ctx.s.survival!.nextBoss).toBeNull();
        const r = ctx.s.survival!.region!;
        const place = destinations(r)[seed % destinations(r).length]!;
        ctx.s.survival!.pendingLevel = null;
        const t = goOut(ctx.s, world, place).survival!;
        expect(t.threats).toBeNull();
        expect(t.nextBoss).toBe(landBoss(r, r.places[place]!.land, wave));
        seen.add(t.nextBoss!);
      }
      expect([...seen].sort()).toEqual(
        BOSSES.filter((b) => b.wave === wave)
          .map((b) => b.id)
          .sort(),
      );
    }
  });

  for (const def of BOSSES)
    for (const map of ['fortin', 'village', 'ponts', 'crypte', 'escalier'] as const)
      it(`${def.id} sur ${map} : il arrive avec sa garde, change de phase une fois`, () => {
        const ctx = facing(def.id, map);
        const found = livingBoss(ctx.s)!;
        expect(found.boss.name).toBe(ctx.world.templates[def.templateId]!.name);
        const foes = (): number =>
          ctx.s.creatures.filter((c) => c.side === 'enemy' && !c.dead).length;
        const before = foes();
        expect(before).toBeGreaterThan(def.guards.length);
        bossPhase(ctx);
        expect(foes()).toBe(before);
        found.boss.hp = 5;
        bossPhase(ctx);
        expect(foes()).toBe(before + (def.phase.calls?.length ?? 0));
        bossPhase(ctx);
        expect(foes()).toBe(before + (def.phase.calls?.length ?? 0));
        const index = ctx.world.maps[map]!;
        const taken = new Set<string>();
        for (const c of ctx.s.creatures.filter((x) => x.side === 'enemy')) {
          expect(index.cellAtPos(c.pos)?.walkable).toBe(true);
          const k = `${c.pos.x},${c.pos.y},${c.pos.layer}`;
          expect(taken.has(k)).toBe(false);
          taken.add(k);
          expect(ctx.s.combat!.order).toContain(c.id);
        }
      });

  it('zone annoncée au round 2, frappée au round 3 ; en sortir évite tout', () => {
    for (const leave of [true, false]) {
      const ctx = facing('grotgar');
      const s = ctx.s;
      const hero = creature(s, s.survival!.heroId);
      s.combat!.round = 2;
      bossRound(ctx);
      expect(s.survival!.boss!.omen!.length).toBeGreaterThan(5);
      const target = s.creatures.find(
        (c) => c.side === 'party' && !c.structure && inOmen(s, c.pos),
      )!;
      for (const c of s.creatures)
        if (c.side === 'party' && !c.structure && c.id !== target.id) c.pos = P(1, 1);
      if (leave) target.pos = P(1, 3);
      const hp = target.hp;
      const heart = creature(s, s.survival!.heartId).hp;
      s.combat!.round = 3;
      ctx.dice = createRoller(3);
      bossRound(ctx);
      if (leave) expect(target.hp).toBe(hp);
      else expect(target.hp).toBeLessThan(hp);
      expect(creature(s, s.survival!.heartId).hp).toBe(heart);
      expect(s.survival!.boss!.omen).toBeNull();
      expect(hero).toBeDefined();
    }
  });

  it('boss abattu : la zone annoncée ne tombe pas', () => {
    const ctx = facing('grotgar');
    ctx.s.combat!.round = 2;
    bossRound(ctx);
    livingBoss(ctx.s)!.boss.dead = true;
    ctx.events.length = 0;
    ctx.s.combat!.round = 3;
    bossRound(ctx);
    expect(ctx.events).toEqual([]);
    expect(ctx.s.survival!.boss!.omen).toBeNull();
  });

  it('un garde mené par l’ordinateur sort de la zone', () => {
    const ctx = facing('grotgar');
    const s = ctx.s;
    const guard = s.creatures.find((c) => c.npcAlly)!;
    s.combat!.activeId = guard.id;
    s.combat!.actionsLeft = 1;
    s.survival!.boss!.omen = [{ x: guard.pos.x, y: guard.pos.y }];
    const plan = planNextAction(s, ctx.world);
    expect(plan.type).toBe('stride');
    const r = applyIntent(s, plan, world);
    if (!r.ok) throw new Error(r.message);
    expect(inOmen(s, creature(r.state, guard.id).pos)).toBe(false);
  });

  it('le Fossoyeur relève un mort, un round sur deux', () => {
    const ctx = facing('fossoyeur');
    const s = ctx.s;
    const mob = s.creatures.find((c) => c.side === 'enemy' && c.templateId !== 'boss-fossoyeur')!;
    mob.dead = true;
    mob.hp = 0;
    s.combat!.round = 3;
    bossRound(ctx);
    expect(mob.dead).toBe(true);
    s.combat!.round = 4;
    bossRound(ctx);
    expect(mob.dead).toBe(false);
    expect(mob.hp).toBe(Math.ceil(ctx.world.templates[mob.templateId]!.hpMax / 2));
    // Une seule fois par créature.
    mob.dead = true;
    s.combat!.round = 6;
    bossRound(ctx);
    expect(mob.dead).toBe(true);
  });

  it('le Fossoyeur ne relève pas un corps perdu au fond du ravin', () => {
    const ctx = facing('fossoyeur');
    for (const c of ctx.s.creatures)
      if (c.side === 'enemy' && c.templateId !== 'boss-fossoyeur')
        Object.assign(c, { dead: true, hp: 0, fallen: true });
    ctx.s.combat!.round = 4;
    bossRound(ctx);
    expect(ctx.s.creatures.filter((c) => c.fallen && !c.dead)).toEqual([]);
  });

  it('Vashara éteint les feux jusqu’à la fin de la vague', () => {
    const ctx = facing('vashara', 'village');
    const at = P(5, 20);
    for (const c of ctx.s.creatures) if (c.side === 'party' && !c.structure) c.held = [];
    expect(lightAt(ctx.s, ctx.world, 'village', at)).toBe(2);
    livingBoss(ctx.s)!.boss.hp = 1;
    bossPhase(ctx);
    expect(lightAt(ctx.s, ctx.world, 'village', at)).toBe(0);
    waveRepelled(ctx, 'vague-10');
    expect(ctx.s.survival!.doused).toBe(false);
  });

  it('boss de la vague 5 vaincu : une relique à choisir parmi trois', () => {
    const ctx = facing('matriarche');
    ctx.s.combat = null;
    waveRepelled(ctx, 'vague-5');
    const offer = ctx.s.survival!.relicOffer!;
    expect(offer).toHaveLength(3);
    expect(new Set(offer.map((r) => r.id)).size).toBe(3);
    expect(ctx.s.survival!.relics ?? []).toEqual([]);
    const next = applyIntent(ctx.s, { type: 'nextWave' }, world);
    expect(next.ok ? '' : next.message).toMatch(/relique/);
    const r = applyIntent(ctx.s, { type: 'chooseRelic', index: 1 }, world);
    if (!r.ok) throw new Error(r.message);
    expect(r.state.survival!.relics).toEqual([offer[1]!.id]);
    expect(r.state.survival!.relicOffer).toBeNull();
  });

  it('déjà quatre reliques : on en échange une, ou l’on prend l’or', () => {
    const ctx = facing('matriarche');
    ctx.s.combat = null;
    ctx.s.survival!.relics = ['braise', 'orage', 'crane', 'miroir'];
    const money = ctx.s.money;
    waveRepelled(ctx, 'vague-5');
    expect(ctx.s.survival!.relicOffer).toHaveLength(4);
    const wave = ctx.s.money - money;
    // Une relique contre une autre : il faut dire laquelle on rend.
    expect(applyIntent(ctx.s, { type: 'chooseRelic', index: 0 }, world).ok).toBe(false);
    const swap = applyIntent(ctx.s, { type: 'chooseRelic', index: 0, drop: 'crane' }, world);
    if (!swap.ok) throw new Error(swap.message);
    expect(swap.state.survival!.relics).toHaveLength(4);
    expect(swap.state.survival!.relics).not.toContain('crane');
    expect(swap.state.survival!.relics).toContain(ctx.s.survival!.relicOffer![0]!.id);
    const r = applyIntent(ctx.s, { type: 'chooseRelic', index: 3 }, world);
    if (!r.ok) throw new Error(r.message);
    expect(r.state.money).toBe(money + wave + 8000);
    expect(r.state.survival!.relics).toHaveLength(4);
  });
});
