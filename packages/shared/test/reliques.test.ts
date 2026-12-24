/** Survie, étape B : événements entre les vagues et reliques. */
import { describe, expect, it } from 'vitest';
import {
  BOONS,
  EVENTS,
  EVENT_WAVES,
  MAX_RELICS,
  RELICS,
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
  eventChoiceProblem,
  itemById,
  rollEvent,
  templateOf,
  threatDef,
  waveRepelled,
  worldFor,
} from '../src/index.ts';
import type { Ctx, EventDef, GameState } from '../src/index.ts';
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
  it('après les vagues impaires seulement, et il faut répondre avant la vague', () => {
    for (let w = 1; w < 10; w++)
      expect(!!repelled(w).survival!.eventId, `vague ${w}`).toBe(EVENT_WAVES.includes(w));
    let s = apply(repelled(1), { type: 'chooseReward', index: 0 }, world);
    s = apply(s, { type: 'chooseThreat', index: 0 }, world);
    const blocked = applyIntent(s, { type: 'nextWave' }, world);
    expect(blocked.ok).toBe(false);
    expect(launchWave(s, world).survival!.phase).toBe('fight');
  });

  it('données : un choix gratuit et sans jet dans chaque événement, objets connus', () => {
    for (const e of EVENTS) {
      const last = e.choices.at(-1)!;
      expect(last.cost ?? last.check, e.id).toBeUndefined();
      for (const c of e.choices) {
        if (c.check) expect(c.failure, `${e.id} ${c.label}`).toBeDefined();
        for (const o of [c.success, c.failure]) if (o?.item) itemById(o.item.id);
      }
    }
  });

  it('chaque choix s’applique, réussi comme raté', () => {
    const play = (e: EventDef, i: number, seed: number): GameState => {
      const s = repelled(3, 8);
      s.survival!.eventId = e.id;
      s.survival!.pendingLevel = null;
      s.money = 20000;
      s.survival!.works!.points = 20;
      s.rng = createRoller(seed).state;
      expect(eventChoiceProblem(s, e.choices[i]!)).toBeNull();
      return apply(s, { type: 'chooseEvent', index: i }, world);
    };
    for (const e of EVENTS)
      e.choices.forEach((c, i) => {
        const texts = new Set<string>();
        for (let seed = 1; seed <= (c.check ? 25 : 1); seed++) {
          const s = play(e, i, seed);
          expect(s.survival!.eventId).toBeNull();
          expect(s.survival!.eventNote!.title).toBe(e.title);
          texts.add(s.survival!.eventNote!.text.replace(/^.*\. /, ''));
          const ok = s.survival!.eventNote!.text.endsWith(c.success.text);
          const o = ok ? c.success : c.failure!;
          expect(s.survival!.boons ?? []).toEqual([...(o.boons ?? [])]);
          expect(s.survival!.relics ?? []).toHaveLength(o.relic ? 1 : 0);
        }
        if (c.check) expect(texts.size, `${e.id} : ${c.label}`).toBeGreaterThan(1);
      });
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
  it(`${MAX_RELICS} au plus : au-delà, de l’or`, () => {
    const s = repelled(1);
    s.survival!.relics = RELICS.slice(0, MAX_RELICS).map((r) => r.id);
    s.survival!.eventId = 'autel';
    const t = apply(s, { type: 'chooseEvent', index: 0 }, world);
    expect(t.survival!.relics).toHaveLength(MAX_RELICS);
    expect(t.money).toBe(s.money + 8000);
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
