/** Les héros de la survie, lot 1 : Vesper, Grisk, Ost (survival/heroes.ts). */
import { describe, expect, it } from 'vitest';
import {
  HERO_EVENTS,
  KITS,
  KIT_IDS,
  OST_HP_PER_PIECE,
  applyDamage,
  applyIntent,
  buildHeroTemplate,
  createSurvivalState,
  customOpen,
  eventFits,
  evaluateStrike,
  forgottenDamage,
  heal,
  heroSpecProblem,
  kitById,
  kitSpec,
  maxGuards,
  maxHpOf,
  openKits,
  performStrike,
  returnsLeft,
  shadeOf,
  slotLayout,
  survivalLoss,
  traitById,
  unlockHint,
  waveRepelled,
  worldFor,
} from '../src/index.ts';
import type { GameState, Intent, KitId, Pos, VariantId } from '../src/index.ts';
import { P, apply, arenaWorld, creature, ctxOf } from './helpers/combat.ts';
import { constantRoller, survivalFight } from './helpers/survie.ts';

const world = arenaWorld(12, 12);
const heroOf = (s: GameState) => creature(s, s.survival!.heroId);
const refusal = (s: GameState, intent: Intent): string => {
  const r = applyIntent(s, intent, world);
  return r.ok ? '' : r.message;
};
const gob = (id: string, pos: Pos) => ({ id, templateId: 'goblin-warrior', pos });

/** Une run qui commence avec ce héros, avant la première vague. */
function begin(kit: KitId, variant?: VariantId, challenger = false): GameState {
  const spec = kitSpec(kit, variant);
  const sc = buildHeroTemplate(spec, 3).spellcasting;
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec,
      prepared: sc?.defaultPrepared ?? [],
      mapId: 'ponts',
      settings: { light: 'day', fog: false, ruined: false, ...(challenger ? { challenger } : {}) },
    },
    world,
  );
}

/** Le héros au milieu de l'arène, à lui de jouer. */
function fight(
  start: GameState,
  enemies: { id: string; templateId: string; pos: Pos }[],
  at: Pos,
  traits: string[] = [],
): GameState {
  const run = start.survival!;
  let s: GameState = {
    ...start,
    survival: { ...run, hero: { ...run.hero!, traits } },
  };
  s = survivalFight(world, s, enemies, 'x');
  const id = s.survival!.heroId;
  creature(s, id).pos = at;
  return { ...s, combat: { ...s.combat!, activeId: id, order: [id, ...enemies.map((e) => e.id)] } };
}
const ctxAt = (s: GameState, die = 10) => ctxOf(worldFor(world, s), s, constantRoller(die));

describe('fiches', () => {
  it('chaque héros a une fiche valable du niveau 3 au niveau 10, dix cartes et trois événements', () => {
    for (const k of KITS) {
      expect(heroSpecProblem(k.spec, 3), k.id).toBeNull();
      expect(k.traits).toHaveLength(10);
      expect(HERO_EVENTS.filter((e) => e.kit === k.id)).toHaveLength(3);
      let before = 0;
      for (let level = 3; level <= 10; level++) {
        const t = buildHeroTemplate(k.spec, level);
        expect(t.hpMax).toBeGreaterThan(before);
        before = t.hpMax;
      }
    }
    const ids = KITS.flatMap((k) => k.traits.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('Ost : harnois et bouclier ; Grisk : dague lancée à +9 au niveau 3', () => {
    const ost = buildHeroTemplate(kitSpec('ost'), 3);
    expect(ost.ac).toBe(10 + 6 + 5);
    expect(ost.immunities).toEqual(['poison', 'bleed']);
    const grisk = buildHeroTemplate(kitSpec('grisk'), 3);
    expect(grisk.attacks[0]?.bonus).toBe(4 + 5);
    expect(grisk.spellcasting).toBeUndefined();
  });

  it('un client ne peut pas changer la fiche d’un héros', () => {
    const s = apply(
      createSurvivalState(world, { seed: 5, setup: true }),
      {
        type: 'configureHero',
        spec: { ...kitSpec('ost'), name: 'Triche', oaths: ['mur', 'mur'], traits: ['plaques'] },
        prepared: [],
        mapId: 'ponts',
      },
      world,
    );
    expect(s.survival!.hero).toEqual(kitSpec('ost'));
  });

  it('les événements d’un héros ne viennent qu’à lui', () => {
    const e = HERO_EVENTS.find((x) => x.kit === 'ost')!;
    expect(eventFits(begin('ost'), e, 3)).toBe(true);
    expect(eventFits(begin('vesper'), e, 3)).toBe(false);
  });
});

describe('Vesper, celle qui revient', () => {
  const hit = (s: GameState, amount = 500) => {
    const ctx = ctxAt(s);
    applyDamage(ctx, heroOf(ctx.s), amount, false);
    return ctx.s;
  };

  it('à 0 PV, elle se relève au tiers de ses PV et oublie un sort du plus haut rang', () => {
    const s = fight(begin('vesper'), [gob('g', P(5, 5))], P(2, 2));
    const max = maxHpOf(worldFor(world, s), heroOf(s));
    const after = hit(s);
    expect(heroOf(after).hp).toBe(Math.floor(max / 3));
    expect(heroOf(after).unconscious).toBe(false);
    const [lost] = after.survival!.hero!.forgotten!;
    const slots = heroOf(after).spellcasting!.slots;
    expect(slots.filter((x) => x.spellId === lost).every((x) => x.used)).toBe(true);
    expect(Math.max(...slots.filter((x) => x.spellId === lost).map((x) => x.rank))).toBe(2);
    expect(forgottenDamage(after)).toBe(1);
  });

  it('quand il ne reste rien à oublier, elle tombe', () => {
    let s = fight(begin('vesper'), [gob('g', P(5, 5))], P(2, 2));
    const n = returnsLeft(s);
    expect(n).toBeGreaterThan(2);
    for (let i = 0; i < n; i++) {
      s = hit(s);
      expect(heroOf(s).hp).toBeGreaterThan(0);
    }
    expect(returnsLeft(s)).toBe(0);
    expect(heroOf(hit(s)).hp).toBe(0);
  });

  it('entre deux vagues, un autre sort prend la place, et l’oublié ne se prépare plus', () => {
    const s = hit(fight(begin('vesper'), [gob('g', P(5, 5))], P(2, 2)));
    const lost = s.survival!.hero!.forgotten![0]!;
    const ctx = ctxAt({ ...s, combat: null });
    waveRepelled(ctx, 'x');
    const slots = heroOf(ctx.s).spellcasting!.slots;
    expect(slots.some((x) => x.spellId === lost)).toBe(false);
    expect(slots.every((x) => !x.used && x.spellId)).toBe(true);
    const sc = ctx.world.templates[heroOf(ctx.s).templateId]!.spellcasting!;
    expect(sc.repertoire).not.toContain(lost);
    expect(slotLayout(sc)).toHaveLength(slots.length);
  });

  it('variantes : 1 PV pour l’entière ; deux sorts et une page qui brûle pour l’autre', () => {
    const a = hit(fight(begin('vesper', 'a'), [gob('g', P(5, 5))], P(2, 2)));
    expect(heroOf(a).hp).toBe(1);
    const b = hit(fight(begin('vesper', 'b'), [gob('g', P(3, 2))], P(2, 2)));
    expect(b.survival!.hero!.forgotten).toHaveLength(2);
    expect(b.creatures.find((c) => c.id === 'g')?.dead ?? true).toBe(true);
  });

  it('cartes : moitié des PV, rang le plus bas, premier retour gratuit, ennemis effrayés', () => {
    const s = fight(begin('vesper'), [gob('g', P(4, 2))], P(2, 2), ['cendre', 'marge', 'regard']);
    const max = maxHpOf(worldFor(world, s), heroOf(s));
    const after = hit(s);
    expect(heroOf(after).hp).toBe(Math.floor(max / 2));
    expect(creature(after, 'g').frightened).toBe(2);
    const lost = after.survival!.hero!.forgotten![0];
    expect(heroOf(after).spellcasting!.slots.find((x) => x.spellId === lost)?.rank).toBe(1);
    const free = hit(fight(begin('vesper'), [gob('g', P(5, 5))], P(2, 2), ['heure']));
    expect(free.survival!.hero!.forgotten ?? []).toHaveLength(0);
    expect(hit(free).survival!.hero!.forgotten).toHaveLength(1);
  });
});

describe('Grisk Sans-Ombre', () => {
  const send = (s: GameState, to: Pos) =>
    apply(s, { type: 'shade', creatureId: s.survival!.heroId, to }, world);

  it('l’ombre sort pour une action, et prend la cible au dépourvu', () => {
    const s = fight(begin('grisk'), [gob('g', P(7, 2))], P(2, 2));
    const out = send(s, P(8, 2));
    expect(out.combat!.actionsLeft).toBe(s.combat!.actionsLeft - 1);
    expect(shadeOf(out)?.pos).toEqual(P(8, 2));
    const w = worldFor(world, out);
    const ev = evaluateStrike(out, w, heroOf(out), creature(out, 'g'), 'dagger', { thrown: true });
    expect(ev.offGuardReasons).toContain('l’ombre dans son dos');
    expect(ev.from).toEqual(P(8, 2));
    // Lancée d'à côté : pas de malus de portée ; sans l'ombre, 30 ft font deux malus.
    const alone = evaluateStrike(s, worldFor(world, s), heroOf(s), creature(s, 'g'), 'dagger', {
      thrown: true,
    });
    expect(alone.modifierParts.some((p) => p.label.startsWith('portée'))).toBe(true);
    expect(ev.modifierParts.some((p) => p.label.startsWith('portée'))).toBe(false);
  });

  it('refus : trop loin, case occupée, un autre héros', () => {
    const s = fight(begin('grisk'), [gob('g', P(8, 2))], P(2, 2));
    const id = s.survival!.heroId;
    expect(refusal(s, { type: 'shade', creatureId: id, to: P(10, 2) })).toMatch('30 ft');
    expect(refusal(s, { type: 'shade', creatureId: id, to: P(8, 2) })).toMatch('occupée');
    expect(refusal(s, { type: 'shade', creatureId: id, swap: true })).toMatch('ombre');
    const v = fight(begin('vesper'), [gob('g', P(8, 2))], P(2, 2));
    expect(refusal(v, { type: 'shade', creatureId: v.survival!.heroId, to: P(3, 3) })).toMatch(
      'ombre',
    );
  });

  it('la dague revient dans sa main', () => {
    const s = send(fight(begin('grisk'), [gob('g', P(7, 2))], P(2, 2)), P(8, 2));
    const id = s.survival!.heroId;
    const w = worldFor(world, s);
    const ev = evaluateStrike(s, w, heroOf(s), creature(s, 'g'), 'dagger', { thrown: true });
    expect(ev.attack.damageBonus).toBe(1);
    const after = apply(
      s,
      { type: 'strike', creatureId: id, targetId: 'g', weaponId: 'dagger', thrown: true },
      world,
    );
    expect(heroOf(after).held).toContain('dagger');
    expect(heroOf(after).dropped ?? []).toEqual([]);
  });

  it('un coup sur l’ombre lui coûte la moitié ; en entier pour l’ombre tenue ; rien la première fois avec l’ombre épaisse', () => {
    const lossOf = (variant?: VariantId, traits: string[] = []): number => {
      const s = send(fight(begin('grisk', variant), [gob('g', P(7, 2))], P(2, 2), traits), P(8, 2));
      const ctx = ctxAt(s);
      applyDamage(ctx, shadeOf(ctx.s)!, 11, false);
      expect(shadeOf(ctx.s)).toBeDefined();
      expect(shadeOf(ctx.s)!.hp).toBe(heroOf(ctx.s).hp);
      return heroOf(s).hp - heroOf(ctx.s).hp;
    };
    expect(lossOf()).toBe(6);
    expect(lossOf('a')).toBe(11);
    expect(lossOf(undefined, ['ombre-epaisse'])).toBe(0);
  });

  it('variantes : déplacer l’ombre sans action une fois par tour ; échanger les places', () => {
    const a = send(fight(begin('grisk', 'a'), [gob('g', P(7, 2))], P(2, 2)), P(5, 2));
    expect(a.combat!.actionsLeft).toBe(3);
    expect(send(a, P(6, 2)).combat!.actionsLeft).toBe(2);
    const b = send(fight(begin('grisk', 'b'), [gob('g', P(7, 2))], P(2, 2)), P(5, 2));
    const swapped = apply(b, { type: 'shade', creatureId: b.survival!.heroId, swap: true }, world);
    expect(heroOf(swapped).pos).toEqual(P(5, 2));
    expect(shadeOf(swapped)!.pos).toEqual(P(2, 2));
  });

  it('l’ombre ne compte ni comme défenseur, ni comme sbire à maintenir : elle reste au tour suivant', () => {
    let s = send(fight(begin('grisk'), [gob('g', P(10, 10))], P(2, 2)), P(3, 3));
    const id = s.survival!.heroId;
    s = apply(s, { type: 'endTurn', creatureId: id }, world);
    s = apply(s, { type: 'endTurn', creatureId: 'g' }, world);
    expect(shadeOf(s)).toBeDefined();
    expect(s.combat!.order).not.toContain(shadeOf(s)!.id);
    expect(survivalLoss(s)).toBeNull();
  });
});

describe('Ost, l’Armure vide', () => {
  it('un garde de plus au départ et deux de plus au maximum', () => {
    const plain = begin('vesper');
    const s = begin('ost');
    const guards = (x: GameState) => x.creatures.filter((c) => c.npcAlly && !c.dead).length;
    expect(guards(s)).toBe(guards(plain) + 1);
    expect(maxGuards(s)).toBe(maxGuards(plain) + 2);
  });

  it('rien ne le soigne ; on le répare avec des pièces, entre deux vagues', () => {
    const s = begin('ost');
    const ctx = ctxAt(s);
    const hero = heroOf(ctx.s);
    hero.hp -= 20;
    const hurt = hero.hp;
    expect(heal(ctx, hero, 10, 'Potion', 'potion')).toBe(0);
    expect(hero.hp).toBe(hurt);
    expect(
      refusal(ctx.s, {
        type: 'useItem',
        creatureId: hero.id,
        itemId: 'potion-soins-mineure',
        targetId: hero.id,
      }),
    ).toMatch(/répare|pas/);
    expect(refusal(ctx.s, { type: 'careFor', patientId: hero.id })).toMatch('Personne à soigner');
    const pieces = ctx.s.survival!.works!.points;
    const mended = apply(ctx.s, { type: 'mendHero', qty: 1 }, world);
    expect(heroOf(mended).hp).toBe(hurt + OST_HP_PER_PIECE);
    expect(mended.survival!.works!.points).toBe(pieces - 1);
    const full = apply(mended, { type: 'mendHero', qty: 99 }, world);
    expect(heroOf(full).hp).toBe(maxHpOf(worldFor(world, full), heroOf(full)));
    expect(refusal(full, { type: 'mendHero', qty: 1 })).toMatch('bosse');
  });

  it('un garde tué laisse un serment, choisi parmi trois, et le bonus tient', () => {
    const s = fight(begin('ost'), [gob('g', P(5, 5))], P(2, 2));
    const ctx = ctxAt(s);
    const guard = ctx.s.creatures.find((c) => c.npcAlly)!;
    applyDamage(ctx, guard, 500, false);
    expect(ctx.s.survival!.oathDue).toBe(1);
    const prep: GameState = { ...ctx.s, combat: null };
    const after = ctxAt(prep);
    waveRepelled(after, 'x');
    expect(after.s.survival!.oathOffer).toHaveLength(3);
    expect(refusal(after.s, { type: 'nextWave' })).toMatch('serment');
    const picked: GameState = {
      ...after.s,
      survival: { ...after.s.survival!, oathOffer: ['mur', 'lame', 'fer'] },
    };
    const w0 = worldFor(world, picked).templates[heroOf(picked).templateId]!;
    const walled = apply(picked, { type: 'chooseOath', index: 0 }, world);
    expect(worldFor(world, walled).templates[heroOf(walled).templateId]!.ac).toBe(w0.ac + 1);
    expect(walled.survival!.oathOffer).toBeNull();
    const iron = apply(picked, { type: 'chooseOath', index: 2 }, world);
    expect(heroOf(iron).hp).toBe(heroOf(picked).hp + 8);
  });

  it('variantes : deux serments au départ ; le premier garde tué se relève', () => {
    const a = begin('ost', 'a');
    expect(a.survival!.oathOffer).toHaveLength(3);
    const one = apply(a, { type: 'chooseOath', index: 0 }, world);
    expect(one.survival!.oathOffer).toHaveLength(3);
    expect(apply(one, { type: 'chooseOath', index: 0 }, world).survival!.oathOffer).toBeNull();
    const ctx = ctxAt(fight(begin('ost', 'b'), [gob('g', P(5, 5))], P(2, 2)));
    const [first, second] = ctx.s.creatures.filter((c) => c.npcAlly);
    applyDamage(ctx, first!, 500, false);
    expect(first!.dead).toBe(false);
    applyDamage(ctx, second!, 500, false);
    expect(second!.dead).toBe(true);
    expect(ctx.s.survival!.oathDue).toBe(1);
  });

  it('Frappe de représailles : le garde subit moins, l’ennemi à portée est frappé', () => {
    const start = begin('ost');
    // Trois cases plates et libres de suite, sur la carte des ponts.
    const cells = world.maps.ponts!.def.cells;
    const flat = cells.find((c) =>
      [0, 1, 2].every((d) => {
        const x = cells.find((k) => k.x === c.x + d && k.y === c.y && k.layer === 0);
        return (
          !!x?.walkable &&
          x.z === c.z &&
          !start.creatures.some((k) => k.pos.x === x.x && k.pos.y === x.y)
        );
      }),
    )!;
    const at = (d: number): Pos => P(flat.x + d, flat.y);
    const s = fight(start, [gob('g', at(1))], at(0));
    const guard = s.creatures.find((c) => c.npcAlly)!;
    guard.pos = at(2);
    s.combat!.activeId = 'g';
    s.combat!.reactionAvailable[s.survival!.heroId] = true;
    const ctx = ctxAt(s, 15);
    performStrike(ctx, creature(ctx.s, 'g'), creature(ctx.s, guard.id), 'dogslicer');
    expect(ctx.s.log.some((l) => l.text.includes('dégâts évités'))).toBe(true);
    expect(ctx.s.combat!.reactionAvailable[s.survival!.heroId]).toBe(false);
    expect(ctx.s.creatures.find((c) => c.id === 'g')?.hp ?? 0).toBeLessThan(creature(s, 'g').hp);
  });
});

describe('cartes, niveaux et question', () => {
  it('un combattant choisit une de ses cartes en montant de niveau', () => {
    const base = begin('grisk');
    const s: GameState = {
      ...base,
      survival: { ...base.survival!, pendingLevel: 4, levelTraits: ['poche', 'rire', 'croc'] },
    };
    expect(refusal(s, { type: 'levelUp', choices: { prepared: [] } })).toMatch('trois');
    const up = apply(s, { type: 'levelUp', choices: { prepared: [], trait: 'poche' } }, world);
    expect(up.survival!.hero!.traits).toEqual(['poche']);
    expect(up.survival!.level).toBe(4);
    const t = worldFor(world, up).templates[heroOf(up).templateId]!;
    expect(t.abilities.thrownReach).toBe(20);
  });

  it('Vesper entière retrouve tout en montant de niveau', () => {
    for (const [variant, left] of [
      ['a', 0],
      [undefined, 1],
    ] as const) {
      const base = begin('vesper', variant);
      const hero = { ...base.survival!.hero!, forgotten: ['fear'] };
      const s: GameState = { ...base, survival: { ...base.survival!, hero, pendingLevel: 4 } };
      const spec = { ...hero, classFeats: [...hero.classFeats, 'widen-spell'] };
      const prepared = buildHeroTemplate(spec, 4).spellcasting!.defaultPrepared;
      const up = apply(
        s,
        { type: 'levelUp', choices: { classFeat: 'widen-spell', prepared } },
        world,
      );
      expect(up.survival!.hero!.forgotten ?? []).toHaveLength(left);
    }
  });

  it('la question ne se pose qu’après une victoire, et une seule fois', () => {
    const s = begin('ost');
    expect(refusal(s, { type: 'answerHero', variant: 'a' })).toMatch('question');
    const won: GameState = { ...s, survival: { ...s.survival!, phase: 'won', victory: true } };
    const said = apply(won, { type: 'answerHero', variant: 'b' }, world);
    expect(said.survival!.heroAnswer).toBe('b');
    expect(refusal(said, { type: 'answerHero', variant: 'a' })).toMatch('déjà');
  });

  it('déblocages : Vesper seule, puis Grisk au boss de la vague 5, puis un par victoire', () => {
    expect(openKits({ fifth: false, wins: 0 })).toEqual(['vesper']);
    expect(openKits({ fifth: true, wins: 0 })).toEqual(['vesper', 'grisk']);
    expect(openKits({ fifth: true, wins: 1 })).toEqual(['vesper', 'grisk', 'ost']);
    expect(openKits({ fifth: true, wins: 9 })).toEqual(KIT_IDS);
    expect(customOpen({ fifth: true, wins: KITS.length - 2 })).toBe(false);
    expect(customOpen({ fifth: true, wins: KITS.length - 1 })).toBe(true);
    expect(unlockHint('grisk', { fifth: false, wins: 0 })).toMatch('vague 5');
    expect(unlockHint('ost', { fifth: true, wins: 0 })).toMatch('Encore une victoire');
    expect(unlockHint('custom', { fifth: true, wins: 0 })).toMatch(`${KITS.length - 1} victoires`);
    expect(traitById('rivets')?.name).toBe('Rivets neufs');
    expect(kitById('personne')).toBeUndefined();
  });
});
