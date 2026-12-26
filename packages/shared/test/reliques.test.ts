/** Survie, étape B : événements entre les vagues et reliques. */
import { describe, expect, it } from 'vitest';
import {
  BOONS,
  EVENTS,
  MAX_RELICS,
  RELICS,
  SCARS,
  addScar,
  adjustDamage,
  applyDamage,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  cursedDef,
  defaultHeroSpec,
  destinations,
  eventChance,
  eventChoiceProblem,
  eventEnds,
  eventHeroes,
  itemById,
  newCreature,
  outcomeOf,
  rollEvent,
  templateOf,
  threatDef,
  waveRepelled,
  workPointsPerWave,
  worldFor,
} from '../src/index.ts';
import type { Ctx, EventDef, GameState, ScarId } from '../src/index.ts';
import { P, apply, creature, ctxOf, launchWave } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const prepared = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];

function start(seed = 5): GameState {
  return apply(
    createSurvivalState(world, { seed, setup: true }),
    { type: 'configureHero', spec: defaultHeroSpec(), prepared },
    world,
  );
}

function repelled(wave: number, seed = 5): GameState {
  const s = start(seed);
  s.survival!.wave = wave;
  const ctx = ctxOf(worldFor(world, s), s, createRoller(seed));
  waveRepelled(ctx, `vague-${wave}`);
  return ctx.s;
}

/** Vague 1 lancée avec ces reliques ; un gobelin est posé à côté du magicien et c'est son tour. */
function fight(relics: string[]): { ctx: Ctx; hero: string; foe: string } {
  let s = start();
  s.survival!.relics = relics;
  s = launchWave(s, world);
  const w = worldFor(world, s);
  const hero = creature(s, s.survival!.heroId);
  const foes = s.creatures.filter((c) => c.side === 'enemy');
  foes[0]!.pos = P(hero.pos.x + 1, hero.pos.y);
  foes[1]!.pos = P(hero.pos.x + 2, hero.pos.y);
  s.combat!.activeId = foes[0]!.id;
  return { ctx: ctxOf(w, s, createRoller(3)), hero: hero.id, foe: foes[0]!.id };
}

describe('événements', () => {
  it('un par sortie, à toutes les vagues, et il faut répondre avant la vague', () => {
    for (let w = 1; w < 10; w++) {
      const s = repelled(w);
      expect(s.survival!.eventId ?? null, `vague ${w}`).toBeNull();
      const t = apply(s, { type: 'travel', place: destinations(s.survival!.region!)[0]! }, world);
      expect(EVENTS.map((e) => e.id)).toContain(t.survival!.eventId);
    }
    const s = apply(repelled(1), { type: 'chooseReward', index: 0 }, world);
    expect(applyIntent(s, { type: 'nextWave' }, world).ok).toBe(false);
    expect(launchWave(s, world).survival!.phase).toBe('fight');
  });

  it('données : un choix gratuit et sans jet dans chaque événement, objets et suites connus', () => {
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    const planted = new Set<string>();
    for (const e of EVENTS) {
      const last = e.choices.at(-1)!;
      expect(last.cost ?? last.check, e.id).toBeUndefined();
      for (const c of e.choices) {
        if (c.check) expect(c.failure, `${e.id} ${c.label}`).toBeDefined();
        else expect(c.failure ?? c.crit ?? c.fumble, `${e.id} ${c.label}`).toBeUndefined();
        for (const o of [c.success, c.failure, c.crit, c.fumble]) {
          if (o?.item) itemById(o.item.id);
          if (o?.next) planted.add(o.next);
        }
      }
    }
    expect([...planted].sort()).toEqual(
      EVENTS.filter((e) => e.chained)
        .map((e) => e.id)
        .sort(),
    );
  });

  it('chaque choix s’applique, à tous les degrés', () => {
    const play = (e: EventDef, i: number, seed: number): GameState => {
      const s = repelled(3, 8);
      s.survival!.eventId = e.id;
      s.survival!.pendingLevel = null;
      s.money = 20000;
      s.survival!.works!.points = 20;
      s.rng = createRoller(seed).state;
      expect(eventChoiceProblem(s, e.choices[i]!)).toBeNull();
      const t = apply(s, { type: 'chooseEvent', index: i }, world);
      return t.survival!.eventRoll ? apply(t, { type: 'settleEvent', reroll: false }, world) : t;
    };
    for (const e of EVENTS)
      e.choices.forEach((c, i) => {
        const seen = new Set<string>();
        for (
          let seed = 1;
          seed <= 1 || (c.check && seed <= 80 && (seed <= 20 || seen.size < 2));
          seed++
        ) {
          const s = play(e, i, seed);
          const note = s.survival!.eventNote!;
          expect(s.survival!.eventId).toBeNull();
          expect(note.title).toBe(e.title);
          expect(!!note.roll).toBe(!!c.check);
          const o = note.roll ? outcomeOf(c, note.roll.faces[note.roll.natural - 1]!) : c.success;
          expect(note.text).toBe(o.text);
          seen.add(note.text);
          expect(s.survival!.boons ?? []).toEqual([...(o.boons ?? [])]);
          expect(s.survival!.relics ?? []).toHaveLength(o.relic ? 1 : 0);
          expect((s.survival!.scars ?? []).map((x) => x.id)).toEqual([...(o.scars ?? [])]);
          expect(s.survival!.eventNext ?? []).toEqual(o.next ? [o.next] : []);
        }
        if (c.check) expect(seen.size, `${e.id} : ${c.label}`).toBeGreaterThan(1);
      });
  }, 120_000);

  it('chances affichées : les vingt faces, regroupées par dénouement', () => {
    const c = EVENTS.find((e) => e.id === 'puits')!.choices[0]!;
    // +9 contre DD 18 : 9 et plus réussissent, 19 et 20 en critique, 1 en échec critique.
    expect(eventChance(c, 9, 18)).toBe(60);
    expect(eventEnds(c, 9, 18).map((x) => x.chance)).toEqual([10, 50, 35, 5]);
  });

  it('un renfort peut tenter sa chance, et la séquelle est pour lui', () => {
    const s = repelled(3, 8);
    const w = worldFor(world, s);
    const team = eventHeroes(s, w, 'athletics');
    expect(team.map((x) => x.hero.id)).toEqual([s.survival!.heroId]);
    s.creatures.push({
      ...newCreature(world.templates['renfort-kael-3']!, 'kael', 'Kael', 'fortin', P(1, 1)),
      side: 'party',
      companion: 'kael',
    });
    expect(eventHeroes(s, w, 'athletics')[0]!.hero.id).toBe('kael');
    expect(eventHeroes(s, w, 'arcana')[0]!.hero.id).toBe(s.survival!.heroId);
    s.survival!.eventId = 'puits';
    s.survival!.pendingLevel = null;
    for (let seed = 1; seed < 40; seed++) {
      s.rng = createRoller(seed).state;
      let t = apply(s, { type: 'chooseEvent', index: 0, heroId: 'kael' }, world);
      if (t.survival!.eventRoll) t = apply(t, { type: 'settleEvent', reroll: false }, world);
      expect(t.survival!.eventNote!.roll!.heroId).toBe('kael');
      for (const x of t.survival!.scars ?? [])
        expect(x.heroId).toBe(x.id === 'cheville' ? 'kael' : undefined);
    }
    expect(applyIntent(s, { type: 'chooseEvent', index: 0, heroId: 'personne' }, world).ok).toBe(
      false,
    );
  });

  it('jet raté : le héros peut le relancer contre 1 point d’héroïsme, une seule fois', () => {
    const base = repelled(3, 8);
    base.survival!.eventId = 'puits';
    base.survival!.pendingLevel = null;
    const { heroId } = base.survival!;
    let tested = 0;
    for (let seed = 1; seed < 40; seed++) {
      const s = structuredClone(base);
      creature(s, heroId).heroPoints = 1;
      s.rng = createRoller(seed).state;
      const t = apply(s, { type: 'chooseEvent', index: 1 }, world);
      const first = t.survival!.eventRoll?.roll;
      if (!first) {
        expect(t.survival!.eventNote!.roll!.faces[t.survival!.eventNote!.roll!.natural - 1]).toBe(
          'success',
        );
        continue;
      }
      tested++;
      // Rien n'est joué tant que le joueur n'a pas tranché.
      expect(t.survival!.eventId).toBe('puits');
      expect(t.survival!.scars ?? []).toEqual([]);
      expect(applyIntent(t, { type: 'chooseEvent', index: 2 }, world).ok).toBe(false);
      expect(applyIntent(t, { type: 'nextWave' }, world).ok).toBe(false);
      const u = apply(t, { type: 'settleEvent', reroll: true }, world);
      expect(creature(u, heroId).heroPoints).toBe(0);
      expect(u.survival!.eventId).toBeNull();
      expect(u.survival!.eventRoll).toBeNull();
      expect(u.survival!.eventNote!.roll!.first).toBe(first.natural);
      expect(applyIntent(u, { type: 'settleEvent', reroll: true }, world).ok).toBe(false);
      // Sans point : le raté compte tout de suite.
      const poor = structuredClone(s);
      creature(poor, heroId).heroPoints = 0;
      const v = apply(poor, { type: 'chooseEvent', index: 1 }, world).survival!;
      expect(v.eventId).toBeNull();
      expect(v.scars!.map((x) => x.id)).toEqual(['cauchemars']);
    }
    expect(tested).toBeGreaterThan(5);
  });

  it('la suite d’un choix passe avant le hasard, à la prochaine sortie', () => {
    const s = repelled(3, 8);
    s.survival!.eventNext = ['echeance'];
    const ctx = ctxOf(world, s, createRoller(4));
    rollEvent(ctx);
    expect(ctx.s.survival!.eventId).toBe('echeance');
    expect(ctx.s.survival!.eventNext).toEqual([]);
    for (let i = 0; i < 60; i++) {
      rollEvent(ctx);
      expect(EVENTS.find((e) => e.id === ctx.s.survival!.eventId)!.chained).toBeFalsy();
    }
  });

  it('traces : à chaque vague, puis elles s’éteignent ; on peut soigner les mauvaises', () => {
    let s = start();
    const run = s.survival!;
    for (const id of Object.keys(SCARS) as ScarId[]) addScar(s, id, run.heroId);
    const before = creature(s, run.heroId);
    const heartHp = creature(s, run.heartId).hp;
    expect(workPointsPerWave(s)).toBe(4 + 3 - 2);
    const def = threatDef(1, null);
    expect(cursedDef(s, 1, def).budget).toBe(Math.round(def.budget * 1.1 * 0.9));
    expect(cursedDef(s, 1, def).extra).toEqual(['giant-bat']);
    s = launchWave(s, world);
    const hero = creature(s, run.heroId);
    expect(creature(s, run.heartId).hp).toBe(heartHp - 10);
    expect(hero).toMatchObject({ fatigued: true, drained: 1, doomed: 1, tempHp: 10 });
    expect(hero.speedFeet).toBe(before.speedFeet);
    expect(hero.effects!.some((e) => e.kind === 'clumsy')).toBe(true);
    const ctx = ctxOf(worldFor(world, s), s, createRoller(1));
    waveRepelled(ctx, 'vague-1');
    const after = ctx.s.survival!;
    expect(after.scars!.some((x) => x.id === 'epuise')).toBe(false);
    expect(after.scars!.every((x) => x.left === 2)).toBe(true);
    const healed = creature(ctx.s, run.heroId);
    expect(healed.drained ?? 0).toBe(0);
    // Soigner : payant, et jamais une bonne trace.
    ctx.s.combat = null;
    ctx.s.survival!.pendingLevel = null;
    ctx.s.money = 1500;
    const at = (id: ScarId): number => after.scars!.findIndex((x) => x.id === id);
    const cured = apply(ctx.s, { type: 'cureScar', index: at('cheville') }, world);
    expect(cured.money).toBe(0);
    expect(cured.survival!.scars!.some((x) => x.id === 'cheville')).toBe(false);
    expect(applyIntent(cured, { type: 'cureScar', index: at('cote') }, world).ok).toBe(false);
    expect(applyIntent(ctx.s, { type: 'cureScar', index: at('elan') }, world).ok).toBe(false);
  });

  it('refus sans argent ; jamais deux fois le même tant qu’il en reste', () => {
    const s = repelled(1);
    s.survival!.eventId = 'marchand';
    s.money = 0;
    expect(applyIntent(s, { type: 'chooseEvent', index: 0 }, world).ok).toBe(false);
    s.survival!.eventsSeen = EVENTS.slice(1).map((e) => e.id);
    const ctx = ctxOf(world, s, createRoller(4));
    rollEvent(ctx);
    expect(ctx.s.survival!.eventId).toBe(EVENTS[0]!.id);
  });

  it('effets sur la prochaine vague seulement', () => {
    let s = start();
    s.survival!.boons = Object.keys(BOONS) as (keyof typeof BOONS)[];
    const def = threatDef(1, null);
    expect(cursedDef(s, 1, def).budget).toBe(Math.round(def.budget * 1.25 * 0.8));
    const heartHp = creature(s, s.survival!.heartId).hp;
    s = launchWave(s, world);
    expect(creature(s, s.survival!.heartId).hp).toBe(heartHp - 20);
    const hero = creature(s, s.survival!.heroId);
    expect(hero.fatigued).toBe(true);
    expect(hero.tempHp).toBe(8);
    for (const c of s.creatures.filter((x) => x.side === 'enemy' && x.id !== s.combat!.activeId)) {
      expect(c.frightened).toBe(1);
      expect(c.speedFeet).toBe(world.templates[c.templateId]!.speedFeet - 10);
    }
    const ctx = ctxOf(worldFor(world, s), s, createRoller(1));
    waveRepelled(ctx, 'vague-1');
    expect(ctx.s.survival!.boons).toEqual([]);
    expect(creature(ctx.s, hero.id).tempHp).toBe(0);
  });
});

describe('reliques', () => {
  it(`${MAX_RELICS} au plus : au-delà, on échange ou l’on prend l’or`, () => {
    const s = repelled(1);
    s.survival!.relics = RELICS.slice(0, MAX_RELICS).map((r) => r.id);
    s.survival!.eventId = 'autel';
    const t = apply(s, { type: 'chooseEvent', index: 0 }, world);
    expect(t.survival!.relics).toHaveLength(MAX_RELICS);
    expect(t.survival!.relicOffer).toHaveLength(2);
    const gold = apply(t, { type: 'chooseRelic', index: 1 }, world);
    expect(gold.money).toBe(t.money + 8000);
    const drop = s.survival!.relics[0]!;
    const swap = apply(t, { type: 'chooseRelic', index: 0, drop }, world);
    expect(swap.survival!.relics).toHaveLength(MAX_RELICS);
    expect(swap.survival!.relics).not.toContain(drop);
  });

  it('Cœur de braise : +3 dégâts de feu contre les ennemis', () => {
    const { ctx, foe, hero } = fight(['braise']);
    expect(adjustDamage(ctx, creature(ctx.s, foe), 4, 'fire')).toBe(7);
    expect(adjustDamage(ctx, creature(ctx.s, foe), 4, 'cold')).toBe(4);
    expect(adjustDamage(ctx, creature(ctx.s, hero), 4, 'fire')).toBe(4);
  });

  it('Crâne affamé et Éclat d’orage : à la mort d’un ennemi', () => {
    const { ctx, foe, hero } = fight(['crane', 'orage']);
    creature(ctx.s, hero).hp = 10;
    const all = ctx.s.creatures.filter((c) => c.side === 'enemy');
    for (const c of all) c.hp = 5;
    // Le deuxième est à 5 ft du premier : l'éclair le tue, et le magicien regagne deux fois 3 PV.
    for (const c of all.slice(2)) c.pos = P(1, 1);
    applyDamage(ctx, creature(ctx.s, foe), 50, false);
    expect(all[1]!.dead).toBe(true);
    expect(creature(ctx.s, hero).hp).toBe(16);
  });

  it('Miroir fêlé et Ronces vivantes : l’attaquant au contact est blessé', () => {
    const { ctx, foe, hero } = fight(['miroir', 'ronces']);
    const g = creature(ctx.s, foe);
    g.hp = 20;
    applyDamage(ctx, creature(ctx.s, hero), 3, false);
    expect(g.hp).toBe(16);
    const wall = ctx.s.creatures.find((c) => c.structure === 'barricade')!;
    wall.pos = P(g.pos.x, g.pos.y + 1);
    applyDamage(ctx, wall, 5, false, 0, 'slashing');
    expect(g.hp).toBe(13);
    g.pos = P(1, 1);
    applyDamage(ctx, creature(ctx.s, hero), 3, false);
    expect(g.hp).toBe(13);
  });

  it('un ennemi tué par le Miroir pendant sa Frappe ne bloque pas la partie', () => {
    const { ctx, foe, hero } = fight(['miroir']);
    let s = ctx.s;
    creature(s, foe).hp = 1;
    s.combat!.actionsLeft = 3;
    const weapon = templateOf(ctx.world, creature(s, foe)).attacks[0]!.weaponId;
    // Par les vraies intentions : on refait le tour jusqu'à ce qu'une Frappe touche.
    for (let seed = 1; seed < 40 && !creature(s, foe).dead; seed++)
      s = apply(
        { ...ctx.s, rng: createRoller(seed).state },
        { type: 'strike', creatureId: foe, targetId: hero, weaponId: weapon },
        world,
      );
    expect(creature(s, foe).dead).toBe(true);
    expect(s.combat!.activeId).not.toBe(foe);
  });

  it('Sceau du maçon : +2 de Solidité', () => {
    const lost = (relics: string[]): number => {
      const { ctx } = fight(relics);
      const wall = ctx.s.creatures.find((c) => c.structure === 'barricade')!;
      const before = wall.hp;
      applyDamage(ctx, wall, 10, false, 0, 'slashing');
      return before - wall.hp;
    };
    expect(lost([]) - lost(['macon'])).toBe(2);
  });

  it('Larme de phénix : une fois par vague', () => {
    const { ctx, hero } = fight(['phenix']);
    applyDamage(ctx, creature(ctx.s, hero), 200, false);
    expect(creature(ctx.s, hero).hp).toBe(1);
    applyDamage(ctx, creature(ctx.s, hero), 200, false);
    expect(creature(ctx.s, hero).hp).toBe(0);
  });

  it('Grimoire sans fin : le premier sort de la vague garde son emplacement', () => {
    const { ctx, hero, foe } = fight(['grimoire']);
    const s = ctx.s;
    s.combat!.activeId = hero;
    s.combat!.actionsLeft = 3;
    const free = (x: GameState): number =>
      creature(x, hero).spellcasting!.slots.filter((k) => !k.used).length;
    const slot = creature(s, hero).spellcasting!.slots.find((k) => k.spellId === 'forceBarrage')!;
    const cast = (x: GameState): GameState =>
      apply(
        x,
        {
          type: 'castSpell',
          creatureId: hero,
          spellId: slot.spellId,
          actions: 1,
          rank: slot.rank,
          targetIds: [foe],
        },
        world,
      );
    creature(s, foe).hp = 200;
    const once = cast(s);
    expect(free(once)).toBe(free(s));
    expect(free(cast(once))).toBe(free(s) - 1);
  });

  it('au début de la vague : Gemme, Talonnières, Bannière, Masque ; Pièce à la fin', () => {
    const base = launchWave(start(), world);
    let s = start();
    s.survival!.relics = ['gemme', 'vent', 'banniere', 'passeur'];
    s = launchWave(s, world);
    const id = s.survival!.heroId;
    expect(creature(s, id).speedFeet).toBe(creature(base, id).speedFeet + 10);
    expect(creature(s, id).spellcasting!.focusPoints).toBe(
      creature(base, id).spellcasting!.focusPoints + 1,
    );
    for (const g of s.creatures.filter((c) => c.npcAlly)) expect(g.tempHp).toBe(8);
    const n = s.creatures.filter((c) => c.side === 'enemy').length;
    const win = (x: GameState): number => {
      const ctx = ctxOf(worldFor(world, x), x, createRoller(1));
      waveRepelled(ctx, 'vague-1');
      return ctx.s.money - x.money;
    };
    expect(win(s) - win(base)).toBe(n * 100);
  });

  it('Pierre de garde : le cœur regagne 5 PV au nouveau round', () => {
    const { ctx } = fight(['pierre']);
    let s = ctx.s;
    creature(s, s.survival!.heartId).hp = 40;
    const round = s.combat!.round;
    for (let i = 0; i < 20 && s.combat?.round === round; i++)
      s = apply(s, { type: 'endTurn', creatureId: s.combat.activeId }, world);
    expect(creature(s, s.survival!.heartId).hp).toBe(45);
  });
});
