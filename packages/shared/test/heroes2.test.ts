/** Les héros de la survie, lot 2 : la Couturière, Décompte, Ismérie (survival/heroes2.ts). */
import { describe, expect, it } from 'vitest';
import {
  LAWS,
  OMENS,
  applyDamage,
  applyIntent,
  buildHeroTemplate,
  createSurvivalState,
  evaluateStrike,
  foreseen,
  handSize,
  heroPointsOf,
  kitSpec,
  lawById,
  lawValue,
  maxHpOf,
  omenDamage,
  omenDue,
  omenStatus,
  performStrike,
  rollCheck,
  settle,
  settleOmen,
  slotLayout,
  threadOf,
  throwsLeft,
  waveRepelled,
  worldFor,
} from '../src/index.ts';
import type { GameState, Intent, KitId, Pos, VariantId } from '../src/index.ts';
import { P, apply, arenaWorld, creature, ctxOf } from './helpers/combat.ts';
import { constantRoller, survivalFight } from './helpers/survie.ts';

const world = arenaWorld(16, 16);
const heroOf = (s: GameState) => creature(s, s.survival!.heroId);
const refusal = (s: GameState, intent: Intent): string => {
  const r = applyIntent(s, intent, world);
  return r.ok ? '' : r.message;
};
const foeAt = (id: string, x: number, y: number) => ({
  id,
  templateId: 'hill-giant',
  pos: P(x, y),
});

function begin(kit: KitId, variant?: VariantId): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: kitSpec(kit, variant),
      prepared: [],
      mapId: 'ponts',
      settings: { light: 'day', fog: false, ruined: false },
    },
    world,
  );
}

function fight(
  start: GameState,
  enemies: { id: string; templateId: string; pos: Pos }[],
  traits: string[] = [],
  at: Pos = P(2, 2),
): GameState {
  const run = start.survival!;
  const s0: GameState = { ...start, survival: { ...run, hero: { ...run.hero!, traits } } };
  const s = survivalFight(world, s0, enemies, 'x');
  const id = s.survival!.heroId;
  creature(s, id).pos = at;
  return { ...s, combat: { ...s.combat!, activeId: id, order: [id, ...enemies.map((e) => e.id)] } };
}
const ctxAt = (s: GameState, die = 10) => ctxOf(worldFor(world, s), s, constantRoller(die));

describe('fiches', () => {
  it('la Couturière prépare la liste occulte ; Ismérie a quatre emplacements par rang', () => {
    const seam = buildHeroTemplate(kitSpec('couturiere'), 5);
    expect(seam.spellcasting?.tradition).toBe('occult');
    for (let level = 3; level <= 10; level++) {
      const sc = buildHeroTemplate(kitSpec('couturiere'), level).spellcasting!;
      expect(sc.defaultPrepared).toHaveLength(slotLayout(sc).length);
      const oracle = buildHeroTemplate(kitSpec('ismerie'), level).spellcasting!;
      const top = Math.ceil(level / 2);
      expect(oracle.slotsByRank).toHaveLength(top);
      expect(oracle.slotsByRank.at(-1)).toBe(level % 2 === 1 ? 3 : 4);
    }
  });

  it('Décompte tire avec son Intelligence, et sa Frappe stratégique grandit', () => {
    const t = buildHeroTemplate(kitSpec('decompte'), 3);
    expect(t.attacks.find((a) => a.weaponId === 'shortbow')?.bonus).toBe(4 + 5);
    expect(t.abilities.strategicStrikeDice).toBe(1);
    expect(buildHeroTemplate(kitSpec('decompte'), 9).abilities.strategicStrikeDice).toBe(3);
  });

  it('elles commencent avec leurs sorts, sans rien avoir à préparer', () => {
    const s = begin('couturiere');
    expect(heroOf(s).spellcasting!.slots.map((x) => x.spellId)).toContain('noiseBlast');
    expect(heroOf(begin('ismerie')).spellcasting!.slots).toHaveLength(7);
  });

  it('un niveau garde les lois et les mensonges', () => {
    const base = begin('ismerie');
    const hero = { ...base.survival!.hero!, laws: [{ id: 'peau' as const, good: true }], lies: 1 };
    const s: GameState = {
      ...base,
      survival: { ...base.survival!, hero, pendingLevel: 4, levelTraits: ['voix'] },
    };
    const up = apply(s, { type: 'levelUp', choices: { prepared: [], trait: 'voix' } }, world);
    expect(up.survival!.hero!.laws).toEqual(hero.laws);
    expect(up.survival!.hero!.lies).toBe(1);
    expect(up.survival!.hero!.traits).toEqual(['voix']);
  });
});

describe('la Couturière', () => {
  const pair = [foeAt('a', 6, 2), foeAt('b', 7, 2), foeAt('c', 7, 3)];
  const sew = (s: GameState, ...targetIds: string[]) =>
    apply(s, { type: 'sew', creatureId: s.survival!.heroId, targetIds }, world);
  const hit = (s: GameState, id: string, amount: number) => {
    const ctx = ctxAt(s);
    applyDamage(ctx, creature(ctx.s, id), amount, false);
    return ctx.s;
  };
  const lost = (before: GameState, after: GameState, id: string) =>
    creature(before, id).hp - creature(after, id).hp;

  it('le premier fil est gratuit, le suivant coûte une action et remplace l’ancien', () => {
    const s = sew(fight(begin('couturiere'), pair), 'a', 'b');
    expect(s.combat!.actionsLeft).toBe(3);
    expect(threadOf(s, 'a')).toEqual(['a', 'b']);
    const again = sew(s, 'b', 'c');
    expect(again.combat!.actionsLeft).toBe(2);
    expect(again.combat!.threads).toEqual([['b', 'c']]);
  });

  it('la moitié des PV perdus par l’un sont perdus par l’autre, une seule fois', () => {
    const s = sew(fight(begin('couturiere'), pair), 'a', 'b');
    const after = hit(s, 'a', 11);
    expect(lost(s, after, 'a')).toBe(11);
    expect(lost(s, after, 'b')).toBe(5);
    expect(lost(s, after, 'c')).toBe(0);
  });

  it('variantes : un tiers seulement, ou trois ennemis au bout du fil', () => {
    const a = sew(fight(begin('couturiere', 'a'), pair), 'a', 'b');
    expect(lost(a, hit(a, 'a', 12), 'b')).toBe(4);
    const b = sew(fight(begin('couturiere', 'b'), pair), 'a', 'b', 'c');
    const after = hit(b, 'a', 12);
    expect([lost(b, after, 'b'), lost(b, after, 'c')]).toEqual([6, 6]);
    expect(
      refusal(fight(begin('couturiere'), pair), {
        type: 'sew',
        creatureId: b.survival!.heroId,
        targetIds: ['a', 'b', 'c'],
      }),
    ).toMatch('deux ennemis');
  });

  it('trop loin l’un de l’autre, le fil casse et elle saigne', () => {
    const s = sew(fight(begin('couturiere'), pair), 'a', 'b');
    const ctx = ctxAt(s);
    creature(ctx.s, 'b').pos = P(12, 2);
    settle(ctx);
    expect(ctx.s.combat!.threads).toEqual([]);
    expect(heroOf(ctx.s).persistent[0]).toMatchObject({
      type: 'bleed',
      dice: { count: 1, sides: 4 },
    });
    const safe = ctxAt(sew(fight(begin('couturiere', 'a'), pair), 'a', 'b'));
    creature(safe.s, 'b').pos = P(12, 2);
    settle(safe);
    expect(heroOf(safe.s).persistent).toEqual([]);
  });

  it('un mort libère le fil ; Reprise le recoud, Nœud coulant étourdit', () => {
    const s = sew(fight(begin('couturiere'), pair), 'a', 'b');
    const plain = hit(s, 'a', 500);
    expect(plain.combat!.threads).toEqual([]);
    const t = sew(fight(begin('couturiere'), pair, ['reprise', 'noeud', 'ourlet']), 'a', 'b');
    const ctx = ctxAt(t);
    creature(ctx.s, 'a').hp = 4;
    applyDamage(ctx, creature(ctx.s, 'a'), 50, false);
    expect(ctx.s.combat!.threads).toEqual([['b', 'c']]);
    expect(creature(ctx.s, 'b').stunned).toBe(1);
    expect(heroOf(ctx.s).tempHp).toBe(6);
  });

  it('Point serré ralentit, puis rend la Vitesse quand le fil est coupé', () => {
    const start = fight(begin('couturiere'), pair, ['point-serre']);
    const speed = creature(start, 'a').speedFeet;
    const s = sew(start, 'a', 'b');
    expect(creature(s, 'a').speedFeet).toBe(speed - 10);
    expect(creature(sew(s, 'b', 'c'), 'a').speedFeet).toBe(speed);
  });

  it('Patron de papier : un ennemi cousu est pris au dépourvu', () => {
    const s = sew(fight(begin('couturiere'), pair, ['patron']), 'a', 'b');
    const w = worldFor(world, s);
    const ev = evaluateStrike(s, w, heroOf(s), creature(s, 'a'), 'dagger', { thrown: true });
    expect(ev.offGuardReasons).toContain('patron de papier');
  });
});

describe('Décompte', () => {
  const foe = [foeAt('a', 6, 2)];
  const withHand = (hand: number[], traits: string[] = [], variant?: VariantId): GameState => {
    const s = fight(begin('decompte', variant), foe, traits);
    return { ...s, survival: { ...s.survival!, hand } };
  };
  const shoot = (s: GameState, die = 10) => {
    const ctx = ctxAt(s, die);
    performStrike(ctx, heroOf(ctx.s), creature(ctx.s, 'a'), 'shortbow');
    return ctx;
  };
  const rolled = (ctx: ReturnType<typeof shoot>): number => {
    const e = ctx.events.find((x) => x.type === 'roll');
    return e?.type === 'roll' ? e.detail.natural : 0;
  };

  it('il commence avec trois dés, quatre ou deux selon la variante', () => {
    expect(begin('decompte').survival!.hand).toHaveLength(3);
    const exact = begin('decompte', 'a');
    expect(exact.survival!.hand).toHaveLength(4);
    expect(heroPointsOf(heroOf(exact))).toBe(0);
    expect(handSize(begin('decompte', 'b'))).toBe(2);
  });

  it('sa Frappe joue le meilleur dé, ou celui qu’il choisit, puis en tire un autre', () => {
    const s = withHand([4, 17, 9]);
    expect(foreseen(s, heroOf(s))).toBe(17);
    const best = shoot(s, 12);
    expect(rolled(best)).toBe(17);
    expect(best.s.survival!.hand).toEqual([4, 12, 9]);
    const picked = apply(s, { type: 'hand', creatureId: heroOf(s).id, pick: 0 }, world);
    expect(foreseen(picked, heroOf(picked))).toBe(4);
    const poor = shoot(picked, 12);
    expect(rolled(poor)).toBe(4);
    expect(poor.s.survival!.handPick).toBeUndefined();
  });

  it('une sauvegarde sort le plus mauvais dé (le deuxième avec « Je retiens un »)', () => {
    const save = (s: GameState) => {
      const ctx = ctxAt(s, 12);
      rollCheck(ctx, heroOf(ctx.s), [{ label: 'Réflexes', value: 0 }], 15, { label: 'essai' });
      return ctx.s.survival!.hand;
    };
    expect(save(withHand([4, 17, 9]))).toEqual([12, 17, 9]);
    expect(save(withHand([4, 17, 9], ['retenue']))).toEqual([4, 17, 12]);
  });

  it('le boulier rejette la main une fois par vague', () => {
    const s = withHand([1, 2, 3]);
    const anew: Intent = { type: 'hand', creatureId: heroOf(s).id, anew: true };
    expect(throwsLeft(s)).toBe(1);
    const next = apply(s, anew, world);
    expect(next.survival!.hand).not.toEqual([1, 2, 3]);
    expect(refusal(next, anew)).toMatch('déjà servi');
    expect(
      throwsLeft({
        ...next,
        survival: { ...next.survival!, hero: { ...next.survival!.hero!, traits: ['rechange'] } },
      }),
    ).toBe(1);
  });

  it('Report : une Frappe ratée ne compte pas ; Cause et effet : un petit dé blesse quand même', () => {
    const plain = shoot(withHand([2, 2, 2]));
    expect(plain.s.combat!.attacksThisTurn).toBe(1);
    const s = withHand([2, 2, 2], ['report', 'cause']);
    const ctx = shoot(s, 5);
    expect(ctx.s.combat!.attacksThisTurn).toBe(0);
    expect(creature(s, 'a').hp - creature(ctx.s, 'a').hp).toBe(10);
  });

  it('Preuve par neuf et Arrondi supérieur changent les dés tirés', () => {
    let first = true;
    expect(shoot(withHand([20, 20, 20], ['preuve']), 9).s.survival!.hand).toContain(19);
    // Le premier d20 est le test nu contre une cible masquée.
    const low = ctxOf(
      worldFor(world, withHand([20, 20, 20])),
      withHand([20, 20, 20], ['arrondi']),
      {
        ...constantRoller(1),
        die: (sides) => (first ? ((first = false), sides) : 1),
      },
    );
    performStrike(low, heroOf(low.s), creature(low.s, 'a'), 'shortbow');
    expect(low.s.survival!.hand).toContain(4);
  });

  it('L’erreur volontaire : le premier ennemi du round joue son plus mauvais dé', () => {
    const s = withHand([3, 18], [], 'b');
    const { cells } = world.maps[s.mapId]!.def;
    const flat = cells.find(
      (c) =>
        c.walkable &&
        c.layer === 0 &&
        cells.some((d) => d.walkable && d.x === c.x + 1 && d.y === c.y && d.z === c.z),
    )!;
    heroOf(s).pos = P(flat.x, flat.y);
    creature(s, 'a').pos = P(flat.x + 1, flat.y);
    const ctx = ctxAt(s, 15);
    const weapon = worldFor(world, s).templates['hill-giant']!.attacks[0]!.weaponId;
    performStrike(ctx, creature(ctx.s, 'a'), heroOf(ctx.s), weapon, { reaction: true });
    expect(rolled(ctx)).toBe(3);
    expect(ctx.s.survival!.hand).toEqual([15, 18]);
    performStrike(ctx, creature(ctx.s, 'a'), heroOf(ctx.s), weapon, { reaction: true });
    expect(ctx.s.survival!.hand).toEqual([15, 18]);
  });

  it('la Frappe stratégique ne vaut que pour la première Frappe du tour', () => {
    const s = withHand([15, 15, 15]);
    const w = worldFor(world, s);
    const avg = (x: GameState) =>
      evaluateStrike(x, w, heroOf(x), creature(x, 'a'), 'shortbow').expectedDamage;
    const later: GameState = { ...s, combat: { ...s.combat!, attacksThisTurn: 1 } };
    expect(avg(s) - avg(later)).toBeGreaterThan(1);
  });
});

describe('Ismérie', () => {
  /** Une vague finie, avec ces chiffres, après cette prédiction. */
  const after = (
    omen: string,
    tally: Partial<NonNullable<NonNullable<GameState['survival']>['tally']>>,
    o: { variant?: VariantId; traits?: string[] } = {},
  ): GameState => {
    const s0 = begin('ismerie', o.variant);
    const run = s0.survival!;
    const s: GameState = {
      ...s0,
      survival: {
        ...run,
        hero: { ...run.hero!, traits: o.traits ?? [] },
        tally: { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 4, ...tally },
        omen: { offer: [omen], chosen: omen },
      },
    };
    const ctx = ctxAt(s);
    settleOmen(ctx);
    return ctx.s;
  };

  it('chaque prédiction écrit une loi connue, et chaque loi a sa prédiction', () => {
    for (const o of OMENS) expect(lawById(o.law), o.id).toBeTruthy();
    expect(new Set(OMENS.map((o) => o.law)).size).toBe(LAWS.length);
  });

  it('elle doit choisir une prédiction parmi trois avant la vague', () => {
    const s = begin('ismerie');
    expect(s.survival!.omen!.offer).toHaveLength(3);
    expect(omenDue(s)).toBe(true);
    expect(refusal(s, { type: 'chooseOmen', silent: true })).toMatch('se taire');
    const said = apply(s, { type: 'chooseOmen', index: 1 }, world);
    expect(omenDue(said)).toBe(false);
    expect(said.survival!.omen!.chosen).toBe(s.survival!.omen!.offer[1]);
    const mute = begin('ismerie', 'b');
    expect(omenDue(apply(mute, { type: 'chooseOmen', silent: true }, world))).toBe(false);
  });

  it('juste : la loi s’applique et 15 po tombent ; fausse : son revers', () => {
    const base = begin('ismerie');
    const ac = (s: GameState) => worldFor(world, s).templates[heroOf(s).templateId]!.ac;
    const right = after('intouchable', {});
    expect(ac(right)).toBe(ac(base) + 1);
    expect(right.money).toBe(base.money + 1500);
    const wrong = after('intouchable', { heroHurt: 3 });
    expect(ac(wrong)).toBe(ac(base) - 1);
    expect(wrong.money).toBe(base.money);
    expect(wrong.survival!.omenNote).toMatchObject({ right: false });
  });

  it('la grande menteuse compte double ; la muette paie aussi 6 PV', () => {
    expect(lawValue(after('intouchable', {}, { variant: 'a' }).survival!.hero, 'peau')).toBe(2);
    const mute = after('intouchable', { heroHurt: 3 }, { variant: 'b' });
    const w = worldFor(world, mute);
    expect(maxHpOf(w, heroOf(mute))).toBe(buildHeroTemplate(kitSpec('ismerie'), 3).hpMax - 6);
  });

  it('Parjure oublie une erreur sur deux ; Double sens écrit deux lois', () => {
    const first = after('intouchable', { heroHurt: 3 }, { traits: ['parjure'] });
    expect(first.survival!.hero!.laws ?? []).toEqual([]);
    expect(first.survival!.perjured).toBe(true);
    const twice = after('intouchable', {}, { traits: ['double-sens'] });
    expect(twice.survival!.hero!.laws).toHaveLength(2);
  });

  it('la prédiction se suit pendant la vague, et « Elle l’avait dit » renforce ses sorts', () => {
    const s0 = fight(begin('ismerie'), [foeAt('a', 6, 2)], ['transe']);
    const s: GameState = {
      ...s0,
      survival: { ...s0.survival!, omen: { offer: ['intouchable'], chosen: 'intouchable' } },
    };
    expect(omenStatus(s)).toBe('open');
    expect(omenDamage(s)).toBe(2);
    const ctx = ctxAt(s);
    applyDamage(ctx, heroOf(ctx.s), 5, false);
    expect(omenStatus(ctx.s)).toBe('broken');
    expect(omenDamage(ctx.s)).toBe(0);
  });

  it('à la fin de la vague, la loi s’écrit et trois autres prédictions attendent', () => {
    const s0 = fight(begin('ismerie'), []);
    const s: GameState = {
      ...s0,
      combat: null,
      survival: {
        ...s0.survival!,
        tally: { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 0 },
        omen: { offer: ['coeur-intact'], chosen: 'coeur-intact' },
      },
    };
    const ctx = ctxAt(s);
    waveRepelled(ctx, 'vague-1');
    expect(ctx.s.survival!.hero!.laws).toEqual([{ id: 'coeur', good: true }]);
    expect(ctx.s.survival!.omen!.chosen).toBeNull();
    expect(ctx.s.survival!.omen!.offer).toHaveLength(3);
  });
});
