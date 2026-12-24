/**
 * Lot 7, étape 3 : création du magicien (ascendances, écoles, dons), nouveaux sorts et états,
 * métamagie, parchemins et baguettes, écran entre deux vagues (récompenses, intendant, pièges,
 * montée de niveau).
 */
import { describe, expect, it } from 'vitest';
import type { GameState, HeroSpec, World } from '../src/index.ts';
import {
  HERO_TEMPLATE_ID,
  applyCombatIntent,
  applyDamage,
  applyIntent,
  buildHeroTemplate,
  burstRadiusColumns,
  checkOutcome,
  createRoller,
  createSurvivalState,
  defaultHeroSpec,
  evaluateSpellAttack,
  expireTimedEffects,
  heroSpecProblem,
  planNextAction,
  resolveSpell,
  slotLayout,
  templateOf,
  defenseParts,
  turnActions,
  worldFor,
} from '../src/index.ts';
import {
  P,
  apply,
  arenaWorld,
  combatState,
  creature,
  ctxOf,
  launchWave,
  scripted,
} from './helpers/combat.ts';

const world = arenaWorld(14, 14);

const protean: HeroSpec = {
  ...defaultHeroSpec(),
  name: 'Ysa',
  school: 'protean',
  curriculumCantrip: 'gougingClaw',
  cantrips: ['tangleVine', 'electricArc', 'causticBlast', 'shield', 'voidWarp'],
};

/** Combat sur l'arène avec le magicien créé (profil propre à la partie) en premier. */
function heroFight(
  spec: HeroSpec,
  others: { id: string; templateId: string; pos: ReturnType<typeof P> }[],
  heroPos = P(2, 2),
  level = 3,
): { s: GameState; w: World } {
  const t = buildHeroTemplate(spec, level);
  const customTemplates = { [HERO_TEMPLATE_ID]: t };
  const w = worldFor(world, { customTemplates });
  const s = combatState(w, [{ id: 'mage', templateId: HERO_TEMPLATE_ID, pos: heroPos }, ...others]);
  // Pas de Frappe réactive ni de Férocité dans ces tests, sauf mention contraire.
  if (s.combat) for (const o of others) s.combat.reactionAvailable[o.id] = false;
  return { s: { ...s, customTemplates }, w };
}

function cast(
  s: GameState,
  spellId: string,
  extra: {
    targetIds?: string[];
    point?: ReturnType<typeof P>;
    itemId?: string;
    rank?: number;
  } = {},
) {
  return applyIntent(
    s,
    { type: 'castSpell', creatureId: 'mage', spellId, actions: 2, ...extra },
    world,
  );
}

describe('création du magicien', () => {
  it('profil niveau 3 : PV, DD, CA, Vitesse, emplacements du programme', () => {
    const spec = defaultHeroSpec();
    expect(heroSpecProblem(spec, 3)).toBeNull();
    const t = buildHeroTemplate(spec, 3);
    // Elfe 6 + (6 + Con 1) × 3 + Robustesse 3 = 30.
    expect(t.hpMax).toBe(30);
    expect(t.spellcasting?.dc).toBe(19);
    expect(t.spellcasting?.attack).toBe(9);
    expect(t.ac).toBe(17);
    expect(t.speedFeet).toBe(35);
    expect(t.reflex).toBe(7);
    const layout = slotLayout(t.spellcasting ?? ({} as never));
    expect(layout.map((l) => `${l.rank}${l.kind[0]}`)).toEqual([
      '1n',
      '1n',
      '1n',
      '1c',
      '2n',
      '2n',
      '2c',
    ]);
    expect(t.spellcasting?.cantrips).toContain('telekineticProjectile');
    expect(t.spellcasting?.focus?.spells).toEqual(['forceBolt']);
  });

  it('niveau 5 : primes, Réflexes expert, rang 3 ; programme de l’école', () => {
    const spec: HeroSpec = {
      ...protean,
      ancestryFeats: ['nimble-elf', 'otherworldly-magic'],
      innateCantrip: 'telekineticProjectile',
      classFeats: ['reach-spell', 'cantrip-expansion'],
      // Lot 10 : avec Lumière et Hébétement, 7 tours préparés (Extension), le programme et l'inné.
      cantrips: [...protean.cantrips, 'light', 'daze'],
    };
    expect(heroSpecProblem(spec, 5)).toBeNull();
    const t = buildHeroTemplate(spec, 5);
    expect(t.hpMax).toBe(6 + (6 + 2) * 5 + 5);
    expect(t.reflex).toBe(3 + 9);
    expect(t.spellcasting?.slotsByRank).toEqual([3, 3, 2]);
    expect(t.spellcasting?.curriculum?.spells).toEqual(['spiderSting', 'vampiricFeast']);
    expect(t.spellcasting?.repertoire).toContain('fireball');
    expect(t.spellcasting?.focus?.spells).toEqual(['scrambleBody']);
    expect(t.spellcasting?.cantrips).toHaveLength(9);
  });

  it('refuse les choix impossibles', () => {
    const d = defaultHeroSpec();
    expect(heroSpecProblem({ ...d, ancestryFeats: ['orc-ferocity'] }, 3)).toMatch(/ascendance/);
    expect(heroSpecProblem({ ...d, weapon: 'greataxe' }, 3)).toMatch(/Familiarité/);
    expect(heroSpecProblem({ ...d, classFeats: [] }, 3)).toMatch(/magicien/);
    expect(
      heroSpecProblem({ ...d, cantrips: ['shield', 'shield', 'a', 'b', 'c'] }, 3),
    ).not.toBeNull();
    expect(heroSpecProblem({ ...d, name: ' ' }, 3)).toMatch(/nom/);
    expect(
      heroSpecProblem({ ...d, ancestry: 'human', ancestryFeats: ['natural-ambition'] }, 3),
    ).toMatch(/Ambition|don/);
    expect(
      heroSpecProblem(
        {
          ...d,
          ancestry: 'human',
          ancestryFeats: ['natural-ambition'],
          classFeats: ['cantrip-expansion', 'widen-spell'],
          cantrips: [
            'electricArc',
            'causticBlast',
            'shield',
            'tangleVine',
            'voidWarp',
            'gougingClaw',
            'light',
          ],
        },
        3,
      ),
    ).toBeNull();
  });

  it('écran de création, puis vague : le profil vit dans l’état de la partie', () => {
    const s0 = createSurvivalState(world, { seed: 4, setup: true });
    expect(s0.survival?.phase).toBe('setup');
    expect(applyIntent(s0, { type: 'nextWave' }, world).ok).toBe(false);
    const spec = { ...defaultHeroSpec(), name: 'Mirelle', color: '#ff8800' };
    const prepared = buildHeroTemplate(spec, 3).spellcasting?.defaultPrepared ?? [];
    const bad = applyIntent(s0, { type: 'configureHero', spec, prepared: ['x'] }, world);
    expect(bad.ok).toBe(false);
    const s1 = apply(s0, { type: 'configureHero', spec, prepared }, world);
    const hero = creature(s1, s1.survival?.heroId ?? '');
    expect(s1.survival).toMatchObject({ phase: 'prep', level: 3 });
    expect(hero).toMatchObject({ name: 'Mirelle', color: '#ff8800', templateId: HERO_TEMPLATE_ID });
    expect(hero.hp).toBe(30);
    expect(templateOf(worldFor(world, s1), hero).hpMax).toBe(30);
    expect(apply(s1, { type: 'nextWave' }, world).survival?.wave).toBe(1);
  });
});

describe('nouveaux sorts', () => {
  it('Griffe lacérante : contact, 3d6 au rang 2 et 3 saignement persistant', () => {
    const { s } = heroFight(protean, [{ id: 'orc', templateId: 'orc-veteran', pos: P(3, 2) }]);
    const ctx = ctxOf(worldFor(world, s), s, scripted([15, 3, 3, 3]));
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'mage',
      spellId: 'gougingClaw',
      actions: 2,
      targetIds: ['orc'],
    });
    const orc = creature(ctx.s, 'orc');
    expect(orc.hp).toBe(23 - 9);
    expect(orc.persistent).toEqual([{ amount: 3, type: 'bleed' }]);
    // Hors de portée de contact : refusé.
    const far = heroFight(protean, [{ id: 'orc', templateId: 'orc-veteran', pos: P(6, 2) }]);
    expect(cast(far.s, 'gougingClaw', { targetIds: ['orc'] }).ok).toBe(false);
  });

  it('Liane entravante : critique = immobilisé et −10 ft pendant 2 rounds au rang 2', () => {
    const { s, w } = heroFight(protean, [{ id: 'orc', templateId: 'orc-veteran', pos: P(6, 2) }]);
    const ctx = ctxOf(w, s, scripted([20]));
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'mage',
      spellId: 'tangleVine',
      actions: 2,
      targetIds: ['orc'],
    });
    const orc = creature(ctx.s, 'orc');
    expect(orc.speedFeet).toBe(25 - 10);
    expect(orc.effects?.map((e) => e.kind).sort()).toEqual(['immobilized', 'speed']);
    expect(orc.effects?.[0]?.endsRound).toBe(3);
    expireTimedEffects(ctx, 'mage', 2);
    expect(creature(ctx.s, 'orc').effects).toHaveLength(2);
    expireTimedEffects(ctx, 'mage', 3);
    expect(creature(ctx.s, 'orc')).toMatchObject({ effects: [], speedFeet: 25 });
  });

  it('Distorsion du vide ne touche pas un mort-vivant', () => {
    const { s } = heroFight(protean, [{ id: 'sq', templateId: 'skeleton-guard', pos: P(5, 2) }]);
    const r = cast(s, 'voidWarp', { targetIds: ['sq'] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/vivantes/);
  });

  it('Corps chamboulé (échec critique) : nauséeux 2 et lent ; vomir le réduit', () => {
    const { s, w } = heroFight(protean, [{ id: 'orc', templateId: 'orc-veteran', pos: P(5, 2) }]);
    const ctx = ctxOf(w, s, scripted([1]));
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'mage',
      spellId: 'scrambleBody',
      actions: 2,
      targetIds: ['orc'],
    });
    const orc = creature(ctx.s, 'orc');
    expect(orc.effects?.find((e) => e.kind === 'sickened')).toMatchObject({ value: 2, dc: 19 });
    expect(turnActions(w, orc, false)).toBe(2);
    // −2 aux jets de sauvegarde et à la CA.
    const ev = evaluateSpellAttack(ctx.s, w, creature(ctx.s, 'mage'), orc, 30);
    expect(ev.dc).toBe(18 - 2);
    // Au tour de l'orque : vomir (Vigueur +8 − 2, nat 20 → réussite critique : −2).
    ctx.s.combat = ctx.s.combat ? { ...ctx.s.combat, activeId: 'orc', actionsLeft: 2 } : null;
    ctx.dice = scripted([20]);
    applyCombatIntent(ctx, { type: 'retch', creatureId: 'orc' });
    expect(creature(ctx.s, 'orc').effects?.some((e) => e.kind === 'sickened')).toBe(false);
    expect(turnActions(w, creature(ctx.s, 'orc'), false)).toBe(3);
  });

  it('Lenteur : échec = lent 1 pendant 1 minute', () => {
    const spec = {
      ...protean,
      ancestryFeats: ['nimble-elf', 'otherworldly-magic'],
      innateCantrip: 'telekineticProjectile',
      classFeats: ['reach-spell', 'widen-spell'],
    };
    const { s, w } = heroFight(
      spec,
      [{ id: 'orc', templateId: 'orc-veteran', pos: P(5, 2) }],
      P(2, 2),
      5,
    );
    const mage = creature(s, 'mage');
    if (mage.spellcasting)
      mage.spellcasting.slots.push({ spellId: 'slow', rank: 3, kind: 'normal', used: false });
    const ctx = ctxOf(w, s, scripted([5]));
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'mage',
      spellId: 'slow',
      actions: 2,
      targetIds: ['orc'],
    });
    expect(creature(ctx.s, 'orc').effects?.[0]).toMatchObject({
      kind: 'slowed',
      value: 1,
      endsRound: 11,
    });
    expect(turnActions(w, creature(ctx.s, 'orc'), false)).toBe(2);
  });

  it('Boule de feu : explosion de 20 ft (Élargissement : 25 ft)', () => {
    expect(burstRadiusColumns(P(6, 6), 20)).toHaveLength(44);
    const spec = {
      ...defaultHeroSpec(),
      ancestryFeats: ['nimble-elf', 'otherworldly-magic'],
      innateCantrip: 'gougingClaw',
      classFeats: ['widen-spell', 'reach-spell'],
    };
    const gobs = [
      { id: 'g1', templateId: 'goblin-warrior', pos: P(8, 8) },
      { id: 'g2', templateId: 'goblin-warrior', pos: P(10, 8) },
      { id: 'g3', templateId: 'goblin-warrior', pos: P(13, 8) },
    ];
    const { s, w } = heroFight(spec, gobs, P(1, 1), 5);
    const mage = creature(s, 'mage');
    const r = resolveSpell(s, w, mage, 'fireball', 2, [], P(8, 8), false, 3);
    expect(r.ok).toBe(true);
    expect(r.targets.map((t) => t.id).sort()).toEqual(['g1', 'g2']);
    mage.spellshape = 'widen';
    const wide = resolveSpell(s, w, mage, 'fireball', 2, [], P(8, 8), false, 3);
    expect(wide.columns.length).toBeGreaterThan(r.columns.length);
    expect(wide.targets.map((t) => t.id).sort()).toEqual(['g1', 'g2', 'g3']);
  });

  it('Allonge de sort : un sort de contact à 30 ft ; perdue si l’action suivante n’est pas un sort', () => {
    const spec = { ...protean, classFeats: ['reach-spell'] };
    const { s, w } = heroFight(spec, [{ id: 'orc', templateId: 'orc-veteran', pos: P(7, 2) }]);
    const s1 = apply(s, { type: 'spellshape', creatureId: 'mage', kind: 'reach' }, w);
    expect(creature(s1, 'mage').spellshape).toBe('reach');
    const ok = applyIntent(
      s1,
      {
        type: 'castSpell',
        creatureId: 'mage',
        spellId: 'gougingClaw',
        actions: 2,
        targetIds: ['orc'],
      },
      world,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(creature(ok.state, 'mage').spellshape).toBeNull();
    const moved = apply(s1, { type: 'stride', creatureId: 'mage', path: [P(2, 2), P(2, 3)] }, w);
    expect(creature(moved, 'mage').spellshape).toBeNull();
    // Sans le don : refusé.
    const plain = heroFight(protean, []);
    expect(
      applyIntent(plain.s, { type: 'spellshape', creatureId: 'mage', kind: 'widen' }, world).ok,
    ).toBe(false);
  });

  it('Armure mystique : +1 d’objet à la CA, sans cumul avec des habits +1', () => {
    const { s, w } = heroFight(defaultHeroSpec(), [
      { id: 'orc', templateId: 'orc-veteran', pos: P(5, 2) },
    ]);
    const mage = creature(s, 'mage');
    if (mage.spellcasting)
      mage.spellcasting.slots[0] = { spellId: 'mysticArmor', rank: 1, kind: 'normal', used: false };
    const s1 = apply(
      s,
      { type: 'castSpell', creatureId: 'mage', spellId: 'mysticArmor', actions: 2 },
      w,
    );
    const before = evaluateSpellAttack(s, w, creature(s, 'orc'), creature(s, 'mage'), 30).dc;
    expect(evaluateSpellAttack(s1, w, creature(s1, 'orc'), creature(s1, 'mage'), 30).dc).toBe(
      before + 1,
    );
    const rich = buildHeroTemplate(
      { ...defaultHeroSpec(), permanent: ['habits-explorateur-1'] },
      3,
    );
    expect(rich.ac).toBe(18);
    expect(rich.acItemBonus).toBe(1);
  });

  it('Fortification de convocation : seulement sur une créature que l’on a convoquée', () => {
    const spec = {
      ...defaultHeroSpec(),
      school: 'boundary' as const,
      curriculumCantrip: 'voidWarp',
      cantrips: ['electricArc', 'causticBlast', 'shield', 'tangleVine', 'telekineticProjectile'],
    };
    const { s } = heroFight(spec, [{ id: 'orc', templateId: 'orc-veteran', pos: P(5, 2) }]);
    const r = applyIntent(
      s,
      {
        type: 'castSpell',
        creatureId: 'mage',
        spellId: 'fortifySummoning',
        actions: 1,
        targetIds: ['orc'],
      },
      world,
    );
    expect(r.ok).toBe(false);
  });

  it('Brûle-le ! : Souffle de feu +1 aux dégâts (rang 1)', () => {
    const spec: HeroSpec = { ...defaultHeroSpec(), ancestry: 'goblin', ancestryFeats: ['burn-it'] };
    const { s, w } = heroFight(spec, [{ id: 'orc', templateId: 'orc-veteran', pos: P(3, 2) }]);
    const mage = creature(s, 'mage');
    if (mage.spellcasting)
      mage.spellcasting.slots[0] = { spellId: 'breatheFire', rank: 1, kind: 'normal', used: false };
    // 2d6 = 2 + 2, +1 ; Réflexes nat 10 + 7 = 17 contre DD 19 (échec) → 5.
    const ctx = ctxOf(w, s, scripted([2, 2, 10]));
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'mage',
      spellId: 'breatheFire',
      actions: 2,
      point: P(3, 2),
      rank: 1,
    });
    expect(creature(ctx.s, 'orc').hp).toBe(23 - 5);
  });

  it('Férocité orque : une fois par vague', () => {
    const spec: HeroSpec = {
      ...defaultHeroSpec(),
      ancestry: 'orc',
      ancestryFeats: ['orc-ferocity'],
    };
    const { s, w } = heroFight(spec, []);
    const ctx = ctxOf(w, s, createRoller(3));
    applyDamage(ctx, creature(ctx.s, 'mage'), creature(ctx.s, 'mage').hp, false);
    expect(creature(ctx.s, 'mage')).toMatchObject({ hp: 1, wounded: 1, ferocityUsed: true });
    if (ctx.s.combat) ctx.s.combat.reactionAvailable.mage = true;
    applyDamage(ctx, creature(ctx.s, 'mage'), 5, false);
    expect(creature(ctx.s, 'mage').unconscious).toBe(true);
  });
});

describe('parchemins et baguettes', () => {
  it('le parchemin est consommé ; la baguette sert une fois par vague', () => {
    const { s } = heroFight(defaultHeroSpec(), [
      { id: 'orc', templateId: 'orc-veteran', pos: P(5, 2) },
    ]);
    const mage = creature(s, 'mage');
    mage.inventory.push(
      { itemId: 'parchemin-terreur', qty: 1 },
      { itemId: 'baguette-projectile', qty: 1 },
    );
    const s1 = (() => {
      const r = cast(s, 'fear', { targetIds: ['orc'], itemId: 'parchemin-terreur' });
      if (!r.ok) throw new Error(r.message);
      return r.state;
    })();
    expect(creature(s1, 'mage').inventory.some((i) => i.itemId === 'parchemin-terreur')).toBe(
      false,
    );
    expect(creature(s1, 'orc').frightened).toBeGreaterThanOrEqual(0);
    const fresh = { ...s, combat: s.combat ? { ...s.combat, actionsLeft: 3 } : null };
    const w1 = cast(fresh, 'forceBarrage', { targetIds: ['orc'], itemId: 'baguette-projectile' });
    expect(w1.ok).toBe(true);
    if (!w1.ok) return;
    const again = {
      ...w1.state,
      combat: w1.state.combat ? { ...w1.state.combat, actionsLeft: 3 } : null,
    };
    const w2 = cast(again, 'forceBarrage', { targetIds: ['orc'], itemId: 'baguette-projectile' });
    expect(w2.ok).toBe(false);
  });
});

describe('entre deux vagues', () => {
  function configured(seed = 5): GameState {
    const s0 = createSurvivalState(world, { seed, setup: true });
    const spec = defaultHeroSpec();
    const prepared = buildHeroTemplate(spec, 3).spellcasting?.defaultPrepared ?? [];
    return apply(s0, { type: 'configureHero', spec, prepared }, world);
  }

  /** Lance la vague suivante et la gagne tout de suite. */
  function winWave(s: GameState): GameState {
    let x = s;
    if (x.survival?.offer?.length) x = apply(x, { type: 'chooseReward', index: 0 }, world);
    x = launchWave(x, world);
    const ctx = ctxOf(worldFor(world, x), x, createRoller(9));
    // Un boss ne meurt pas avant sa seconde phase : ici, elle est réputée passée.
    if (ctx.s.survival?.boss) ctx.s.survival.boss.enraged = true;
    for (const e of ctx.s.creatures.filter((c) => c.side === 'enemy' && !c.dead)) {
      if (ctx.s.combat) ctx.s.combat.reactionAvailable[e.id] = false;
      applyDamage(ctx, e, 300, false);
    }
    checkOutcome(ctx);
    return ctx.s;
  }

  it('intendant : garde, chausse-trappes posées d’un clic, habits +1', () => {
    const s = configured();
    const money = s.money;
    const g = apply(s, { type: 'survivalBuy', itemId: 'garde' }, world);
    expect(g.money).toBe(money - 1000);
    expect(g.creatures.filter((c) => c.npcAlly)).toHaveLength(3);
    const c = apply(g, { type: 'survivalBuy', itemId: 'chausse-trappes' }, world);
    expect(c.survival?.stock?.caltrops).toBe(1);
    const traps = c.traps?.length ?? 0;
    const placed = apply(c, { type: 'placeTrap', kind: 'caltrops', pos: P(12, 12) }, world);
    expect(placed.traps).toHaveLength(traps + 1);
    expect(placed.survival?.stock?.caltrops).toBe(0);
    expect(
      applyIntent(placed, { type: 'placeTrap', kind: 'caltrops', pos: P(12, 13) }, world).ok,
    ).toBe(false);
    // Lot 10, étape 3 : la rune de puissance d'armure +1 (40 po) se grave depuis le sac.
    const poor = applyIntent(
      { ...s, money: 0 },
      { type: 'survivalBuy', itemId: 'rune-puissance-armure-1' },
      world,
    );
    expect(poor.ok).toBe(false);
    const rich = apply(
      { ...s, money: 20000 },
      { type: 'survivalBuy', itemId: 'rune-puissance-armure-1' },
      world,
    );
    expect(rich.money).toBe(20000 - 4000);
    const heroId = rich.survival?.heroId ?? '';
    const etched = apply(
      rich,
      { type: 'etchRune', creatureId: heroId, itemId: 'rune-puissance-armure-1' },
      world,
    );
    const hero = creature(etched, heroId);
    expect(templateOf(worldFor(world, etched), hero).ac).toBe(17);
    expect(
      defenseParts(worldFor(world, etched), hero, 'none', []).reduce((t, p) => t + p.value, 0),
    ).toBe(18);
    expect(
      applyIntent(etched, { type: 'survivalBuy', itemId: 'rune-puissance-armure-1' }, world).ok,
    ).toBe(false);
  });

  it('niveau 4 après la vague 3, niveau 5 après la vague 7', () => {
    let s = configured();
    for (let i = 0; i < 3; i++) s = winWave(s);
    expect(s.survival).toMatchObject({ wave: 3, pendingLevel: 4 });
    expect(s.survival?.offer).toHaveLength(3);
    s = apply(s, { type: 'chooseReward', index: 0 }, world);
    expect(applyIntent(s, { type: 'nextWave' }, world).ok).toBe(false);
    const spec4 = {
      ...(s.survival?.hero ?? defaultHeroSpec()),
      classFeats: ['reach-spell', 'widen-spell'],
    };
    const prepared4 = buildHeroTemplate(spec4, 4).spellcasting?.defaultPrepared ?? [];
    expect(prepared4).toHaveLength(8);
    s = apply(
      s,
      { type: 'levelUp', choices: { classFeat: 'widen-spell', prepared: prepared4 } },
      world,
    );
    const hero = creature(s, s.survival?.heroId ?? '');
    expect(s.survival).toMatchObject({ level: 4, pendingLevel: null });
    expect(hero.hp).toBe(6 + 7 * 4 + 4);
    expect(templateOf(worldFor(world, s), hero).abilities.widenSpell).toBe(true);
    for (let i = 0; i < 4; i++) s = winWave(s);
    expect(s.survival).toMatchObject({ wave: 7, pendingLevel: 5 });
    s = apply(s, { type: 'chooseReward', index: 2 }, world);
    const spec5 = {
      ...(s.survival?.hero ?? defaultHeroSpec()),
      ancestryFeats: ['nimble-elf', 'otherworldly-magic'],
      innateCantrip: 'gougingClaw',
    };
    const prepared5 = buildHeroTemplate(spec5, 5).spellcasting?.defaultPrepared ?? [];
    s = apply(
      s,
      {
        type: 'levelUp',
        choices: {
          ancestryFeat: 'otherworldly-magic',
          innateCantrip: 'gougingClaw',
          prepared: prepared5,
        },
      },
      world,
    );
    const h5 = creature(s, s.survival?.heroId ?? '');
    const t5 = templateOf(worldFor(world, s), h5);
    expect(t5.level).toBe(5);
    expect(h5.spellcasting?.slots.some((x) => x.rank === 3)).toBe(true);
    expect(t5.spellcasting?.cantrips).toContain('gougingClaw');
  });

  it('une run complète jouée par l’ordinateur avec le magicien créé', () => {
    let s = configured(21);
    let steps = 0;
    while (s.survival && (s.survival.phase === 'prep' || s.survival.phase === 'fight')) {
      if (++steps > 8000) throw new Error('run trop longue');
      if (!s.combat) {
        const run = s.survival;
        if (run.offer?.length) s = apply(s, { type: 'chooseReward', index: steps % 3 }, world);
        if (run.pendingLevel && run.hero) {
          const lvl = run.pendingLevel;
          const spec = {
            ...run.hero,
            ...(lvl === 4 ? { classFeats: [...run.hero.classFeats, 'widen-spell'] } : {}),
            ...(lvl === 5
              ? {
                  ancestryFeats: [...run.hero.ancestryFeats, 'otherworldly-magic'],
                  innateCantrip: 'gougingClaw',
                }
              : {}),
          };
          const prepared = buildHeroTemplate(spec, lvl).spellcasting?.defaultPrepared ?? [];
          s = apply(
            s,
            {
              type: 'levelUp',
              choices: {
                ...(lvl === 4
                  ? { classFeat: 'widen-spell' }
                  : { ancestryFeat: 'otherworldly-magic', innateCantrip: 'gougingClaw' }),
                prepared,
              },
            },
            world,
          );
        }
        s = launchWave(s, world);
        continue;
      }
      const plan = planNextAction(s, worldFor(world, s));
      const r = applyIntent(s, plan, world);
      s = r.ok ? r.state : apply(s, { type: 'endTurn', creatureId: s.combat.activeId }, world);
    }
    expect(['won', 'lost']).toContain(s.survival?.phase);
  }, 90000);
});

describe('lot 8 : sort Lumière', () => {
  it('se lance hors combat, sur soi : l’orbe suit le lanceur ; en combat, sur une case à portée', () => {
    const spec: HeroSpec = { ...protean, cantrips: [...protean.cantrips.slice(0, 4), 'light'] };
    const { s: fight, w } = heroFight(spec, [
      { id: 'gob', templateId: 'goblin-warrior', pos: P(12, 12) },
    ]);
    const calm: GameState = { ...fight, combat: null };
    const lit = applyIntent(
      calm,
      { type: 'castSpell', creatureId: 'mage', spellId: 'light', actions: 2, point: P(2, 2) },
      w,
    );
    expect(lit.ok).toBe(true);
    if (!lit.ok) return;
    expect(lit.state.lights).toEqual([
      expect.objectContaining({ casterId: 'mage', attachedTo: 'mage', brightFeet: 20 }),
    ]);
    // En combat : une case vide à 30 ft ; l'orbe reste sur place.
    const s2 = apply(
      fight,
      { type: 'castSpell', creatureId: 'mage', spellId: 'light', actions: 2, point: P(8, 2) },
      w,
    );
    expect(s2.lights?.[0]).toMatchObject({ pos: { x: 8, y: 2 } });
    expect(s2.lights?.[0]?.attachedTo).toBeUndefined();
    expect(s2.combat?.actionsLeft).toBe(1);
  });
});
