/** Décisions du test à la crypte en Challenger (25/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  SHOP,
  applyIntent,
  bossById,
  levelOfCompanion,
  planNextAction,
  rollPacts,
  rollRewards,
  traineesOf,
  EVENTS,
  applyCombatIntent,
  eventFits,
  flies,
  workProblem,
  applyDamage,
  believedLines,
  buildHeroTemplate,
  buildTestMaps,
  castSpell,
  createRoller,
  createSurvivalState,
  createWorld,
  defaultHeroSpec,
  defensesKnown,
  enemyRoutes,
  gridToScreen,
  newCreature,
  pickGround,
  recallKnowledge,
  resolveSpell,
  throughLore,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, SurvivalMapId } from '../src/index.ts';
import { P, apply, arenaWorld, combatState, ctxOf, scripted } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());

export function start(mapId: SurvivalMapId = 'crypte', challenger = true, seed = 5): GameState {
  return apply(
    createSurvivalState(world, { seed, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [],
      mapId,
      settings: { light: 'day', fog: false, ruined: false, challenger },
    },
    world,
  );
}
const live = (s: GameState): Ctx => ({ ...ctxOf(worldFor(world, s), s, createRoller(3)), s });
const mage = (s: GameState): Creature => s.creatures.find((c) => c.id === s.survival!.heroId)!;

describe('bugs', () => {
  it('n° 1 : tous les trajets possibles, avec la part des arrivants qui prend chacun', () => {
    const s = start();
    const routes = enemyRoutes(s, world);
    expect(routes.length).toBeGreaterThan(1);
    const bySide = new Map<string, number>();
    for (const r of routes) bySide.set(r.side, (bySide.get(r.side) ?? 0) + r.share);
    for (const total of bySide.values()) expect(total).toBeCloseTo(1);
  });

  it('n° 2 : la souris sur un haut de mur donne le sol caché derrière', () => {
    const ix = world.maps['crypte']!;
    let seen = 0;
    for (const wall of ix.def.cells) {
      if (wall.walkable) continue;
      const at = gridToScreen(wall.x, wall.y, wall.z);
      const cell = pickGround(ix, at.x, at.y);
      if (cell?.walkable) seen += 1;
    }
    expect(seen).toBeGreaterThan(50);
  });

  it('n° 7 : un sort de dégâts allume le baril, pas les autres sorts', () => {
    const s = apply(start(), { type: 'nextWave' }, world);
    const me = mage(s);
    const cell = P(me.pos.x + 1, me.pos.y);
    s.creatures.push(
      newCreature(world.templates['baril']!, 'b1', 'Baril', s.mapId, cell, 'fortin'),
    );
    const w = worldFor(world, s);
    s.combat!.activeId = me.id;
    s.combat!.actionsLeft = 3;
    const at = (id: string): boolean => resolveSpell(s, w, me, id, 2, ['b1'], undefined, false).ok;
    expect(at('forceBarrage')).toBe(true);
    expect(at('fear')).toBe(false);
  });

  it('n° 8 : les PV temporaires absorbés se disent au moment du coup', () => {
    const s = start();
    const ctx = live(s);
    const me = ctx.s.creatures.find((c) => c.id === mage(s).id)!;
    me.tempHp = 10;
    const hp = me.hp;
    applyDamage(ctx, me, 12, false);
    expect(me.hp).toBe(hp - 2);
    expect(ctx.events.find((e) => e.type === 'damage')).toMatchObject({ amount: 12, absorbed: 10 });
  });
});

describe('viser et comprendre', () => {
  it('n° 13 : chaque projectile magique a sa cible, la même plusieurs fois si on veut', () => {
    const w = arenaWorld();
    const s = combatState(w, [
      { id: 'mage', templateId: 'fenn', pos: P(1, 1) },
      { id: 'g1', templateId: 'goblin-warrior', pos: P(4, 1) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(4, 3) },
    ]);
    const cast = (targetIds: string[]): GameState => {
      const ctx = ctxOf(w, s, scripted([1, 2, 3]));
      castSpell(ctx, {
        type: 'castSpell',
        creatureId: 'mage',
        spellId: 'forceBarrage',
        actions: 3,
        targetIds,
      });
      return ctx.s;
    };
    const lost = (t: GameState, id: string): number =>
      s.creatures.find((c) => c.id === id)!.hp - t.creatures.find((c) => c.id === id)!.hp;
    const split = cast(['g1', 'g1', 'g2']);
    expect([lost(split, 'g1'), lost(split, 'g2')]).toEqual([5, 4]);
    // L'ordinateur donne une seule cible : elle prend tout.
    const all = cast(['g2']);
    expect([lost(all, 'g1'), lost(all, 'g2')]).toEqual([0, 6]);
    expect(resolveSpell(s, w, s.creatures[0]!, 'forceBarrage', 1, ['g1', 'g2']).ok).toBe(false);
  });

  it('n° 16 : Se souvenir en Challenger : jet secret, et un échec critique ment', () => {
    const fight = (challenger: boolean): GameState => {
      const s = apply(start('crypte', challenger), { type: 'nextWave' }, world);
      const me = mage(s);
      const foe = s.creatures.find((c) => c.side === 'enemy')!;
      foe.pos = P(me.pos.x + 1, me.pos.y);
      s.combat!.activeId = me.id;
      s.combat!.actionsLeft = 3;
      s.pendingReaction = null;
      s.askReactions = false;
      return s;
    };
    const recall = (s: GameState, dice: number[]): GameState => {
      const target = s.creatures.find((c) => c.side === 'enemy')!;
      const ctx = ctxOf(worldFor(world, s), s, scripted(dice));
      recallKnowledge(ctx, { type: 'recall', creatureId: mage(s).id, targetId: target.id });
      return ctx.s;
    };
    const lied = recall(fight(true), [1, 1]);
    const foe = lied.creatures.find((c) => c.side === 'enemy')!;
    expect(defensesKnown(lied, foe)).toBe(true);
    expect(believedLines(lied, world, foe)[0]).toContain('Faiblesses');
    const secret = lied.log.slice(-2).map((l) => l.text);
    expect(secret.join(' ')).toContain('jet secret');
    expect(secret.join(' ')).not.toContain('d20');
    const type = Object.values(lied.lore!.wrong!)[0]!.type;
    expect(throughLore(lied, world, foe, { [type]: 10 }).total).toBeGreaterThan(10);
    // Mode normal : l'échec critique ne dit rien.
    const plain = recall(fight(false), [1]);
    expect(plain.lore?.wrong).toBeUndefined();
    expect(defensesKnown(plain, foe)).toBe(false);
  });
});

describe('la crypte et la défense', () => {
  const door = (s: GameState, x: number, y: number): Creature =>
    s.creatures.find((c) => c.structure === 'door' && c.pos.x === x && c.pos.y === y)!;

  it('n° 20 : en préparation, une porte se ferme de loin et les trajets la contournent', () => {
    let s = start();
    const crossed = (t: GameState): string[] =>
      enemyRoutes(t, world).flatMap((r) =>
        r.path.flatMap((p) =>
          t.creatures.some((c) => c.structure === 'door' && c.pos.x === p.x && c.pos.y === p.y)
            ? [`${p.x},${p.y}`]
            : [],
        ),
      );
    const first = crossed(s)[0]!;
    const [x, y] = first.split(',').map(Number) as [number, number];
    s = apply(s, { type: 'door', creatureId: mage(s).id, doorId: door(s, x, y).id }, world);
    expect(door(s, x, y).doorOpen).toBe(false);
    expect(crossed(s)).not.toContain(first);
    expect(crossed(s).length).toBeGreaterThan(0);
    // Toutes fermées : l'ennemi en ouvre une.
    for (const c of s.creatures.filter((d) => d.structure === 'door' && d.doorOpen))
      s = apply(s, { type: 'door', creatureId: mage(s).id, doorId: c.id }, world);
    expect(crossed(s).length).toBeGreaterThan(0);
  });

  it('n° 19 : ni orage ni étoile sous terre ; cinq événements propres à la crypte', () => {
    const under = EVENTS.filter((e) => eventFits(start('crypte'), e, 1)).map((e) => e.id);
    const above = EVENTS.filter((e) => eventFits(start('fortin'), e, 1)).map((e) => e.id);
    for (const id of ['orage', 'etoile', 'champion']) {
      expect(under).not.toContain(id);
      expect(above).toContain(id);
    }
    expect(under.filter((id) => !above.includes(id))).toHaveLength(5);
  });

  it('n° 29 : le filet cloue au sol ce qui vole, pas ce qui marche ; pas de palissade ici', () => {
    let s = start();
    s.survival!.works!.points = 20;
    expect(workProblem(s, world, 'palisade', P(17, 15))).toBe('Inutile sous terre.');
    s = apply(s, { type: 'buildWork', kind: 'net', pos: P(17, 14) }, world);
    expect(s.traps!.some((t) => t.kind === 'net')).toBe(true);
    s = apply(s, { type: 'nextWave' }, world);
    const fly = newCreature(
      world.templates['giant-bat']!,
      'chauve',
      'Chauve-souris',
      s.mapId,
      P(13, 13),
      s.combat!.group,
    );
    s.creatures = [...s.creatures.filter((c) => c.side !== 'enemy' && !c.npcAlly), fly];
    s.combat = { ...s.combat!, order: [fly.id, mage(s).id], activeId: fly.id, actionsLeft: 3 };
    s.askReactions = false;
    let caught = false;
    for (let seed = 1; seed < 9 && !caught; seed++) {
      const ctx = ctxOf(worldFor(world, s), { ...s }, createRoller(seed));
      applyCombatIntent(ctx, {
        type: 'stride',
        creatureId: fly.id,
        path: [13, 14, 15, 16, 17].map((x) => P(x, 13)),
      });
      expect(ctx.s.traps!.find((t) => t.kind === 'net')!.spent).toBe(true);
      const me = ctx.s.creatures.find((c) => c.id === fly.id)!;
      if (!flies(ctx.world, me)) {
        caught = true;
        expect(me.prone).toBe(true);
        expect(me.pos.x).toBe(16);
      }
    }
    expect(caught).toBe(true);
  });
});

describe('équilibre', () => {
  const rich = (challenger = true): GameState => ({
    ...start('crypte', challenger),
    money: 200000,
  });

  it('ajout : en Challenger, un renfort arrive au niveau 3 et ne monte qu’en payant', () => {
    let s = rich();
    // Un renfort reste un niveau sous le magicien (26/12/2026).
    s.survival!.level = 6;
    s = apply(s, { type: 'survivalBuy', itemId: 'renfort-kael' }, world);
    const kael = (t: GameState): Creature => t.creatures.find((c) => c.companion === 'kael')!;
    expect(levelOfCompanion(kael(s))).toBe(3);
    expect(traineesOf(s)).toHaveLength(1);
    const before = { hp: kael(s).hp, money: s.money };
    s = apply(s, { type: 'trainCompanion', companionId: 'kael' }, world);
    expect(levelOfCompanion(kael(s))).toBe(4);
    expect(kael(s).hp).toBeGreaterThan(before.hp);
    expect(before.money - s.money).toBe(3000);
    s = apply(s, { type: 'trainCompanion', companionId: 'kael' }, world);
    // Jamais au niveau du magicien.
    const more = applyIntent(s, { type: 'trainCompanion', companionId: 'kael' }, world);
    expect(more.ok).toBe(false);
    // Mode normal : il arrive au niveau du magicien.
    let plain = rich(false);
    plain.survival!.level = 5;
    plain = apply(plain, { type: 'survivalBuy', itemId: 'renfort-kael' }, world);
    expect(levelOfCompanion(kael(plain))).toBe(5);
  });

  it('ajout : la récompense « Entraînement » donne un niveau sans payer', () => {
    let s = apply(rich(), { type: 'survivalBuy', itemId: 'renfort-bram' }, world);
    s.survival!.level = 5;
    const offer = rollRewards(live(s), 3);
    expect(offer[1]!.id).toBe('entrainement-bram');
    s.survival!.offer = offer;
    const money = s.money;
    s = apply(s, { type: 'chooseReward', index: 1 }, world);
    expect(levelOfCompanion(s.creatures.find((c) => c.companion === 'bram')!)).toBe(4);
    expect(s.money).toBe(money + (offer[1]!.gold ?? 0));
  });

  it('ajout : les gardes ne sont plus en vente', () => {
    expect(SHOP.some((e) => e.id === 'garde')).toBe(false);
  });

  it('n° 23 : le boss gagne la moitié de ses PV par renfort, et sa zone est annoncée au round 1', () => {
    const fight = (allies: string[]): GameState => {
      let s = rich();
      for (const id of allies)
        s = apply(s, { type: 'survivalBuy', itemId: `renfort-${id}` }, world);
      s.survival!.wave = 4;
      s.survival!.nextBoss = 'grotgar';
      return apply(s, { type: 'nextWave' }, world);
    };
    const bossHp = (s: GameState): number =>
      s.creatures.find((c) => c.id === s.survival!.boss!.creatureId)!.hp;
    const alone = fight([]);
    expect(bossHp(fight(['kael', 'bram']))).toBe(bossHp(alone) * 2);
    if (bossById('grotgar')!.zone) expect(alone.survival!.boss!.omen?.length).toBeGreaterThan(0);
  });

  it('n° 24 : une vague se partage entre briseurs et chasseurs ; un chasseur laisse le cœur', () => {
    const s = apply(start(), { type: 'nextWave' }, world);
    const foes = s.creatures.filter((c) => c.side === 'enemy');
    expect(foes.some((c) => c.role === 'hunter')).toBe(true);
    expect(foes.some((c) => c.role === 'breaker')).toBe(true);
    const heart = s.creatures.find((c) => c.id === s.survival!.heartId)!;
    const target = (role: 'hunter' | 'breaker'): string => {
      const foe = foes.find((c) => c.role === role)!;
      const me = mage(s);
      const t: GameState = structuredClone(s);
      const mover = t.creatures.find((c) => c.id === foe.id)!;
      mover.pos = P(heart.pos.x, heart.pos.y - 3);
      t.creatures.find((c) => c.id === me.id)!.pos = P(heart.pos.x + 3, heart.pos.y - 3);
      t.creatures = t.creatures.filter(
        (c) => c.id === mover.id || c.id === me.id || c.id === heart.id,
      );
      t.combat = { ...t.combat!, order: [mover.id, me.id], activeId: mover.id, actionsLeft: 3 };
      const plan = planNextAction(t, worldFor(world, t));
      return plan.note ?? '';
    };
    expect(target('breaker')).toContain('œur');
    expect(target('hunter')).toContain(mage(s).name);
  });

  it('n° 26 : pas de pacte qui ne gêne personne', () => {
    const s = start();
    const seen = new Set<string>();
    for (let i = 1; i < 120; i++) {
      const ctx = ctxOf(worldFor(world, s), s, createRoller(i));
      for (const o of rollPacts(ctx) ?? []) seen.add(o.pactId);
    }
    expect(seen.has('desertion')).toBe(false);
    expect(seen.has('vermoulu')).toBe(false);
    expect(seen.has('brume')).toBe(false);
    expect(seen.size).toBeGreaterThan(12);
  });
});

describe('interface', () => {
  it('n° 34 : un achat va dans le sac du héros choisi', () => {
    let s: GameState = { ...start(), money: 200000 };
    s = apply(s, { type: 'survivalBuy', itemId: 'renfort-bram' }, world);
    s = apply(
      s,
      { type: 'survivalBuy', itemId: 'potion-soins-mineure', qty: 2, forId: 'bram' },
      world,
    );
    const qty = (id: string): number =>
      s.creatures
        .find((c) => c.id === id)!
        .inventory.find((i) => i.itemId === 'potion-soins-mineure')?.qty ?? 0;
    expect(qty('bram')).toBeGreaterThanOrEqual(2);
    expect(qty(s.survival!.heroId)).toBe(
      start()
        .creatures.find((c) => c.id === s.survival!.heroId)!
        .inventory.find((i) => i.itemId === 'potion-soins-mineure')?.qty ?? 0,
    );
  });
});
