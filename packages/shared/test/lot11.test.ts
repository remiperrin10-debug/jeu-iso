/**
 * Lot 11, étape 1 : lanceurs spontanés, barde (muse maître de musique) et ensorceleur (lignage
 * draconique), progression des prétirés aux niveaux 3 à 5. Les dés sont scriptés.
 */
import { describe, expect, it } from 'vitest';
import type { Ctx, GameState, Intent, Roller, World } from '../src/index.ts';
import {
  COMPANION_PRICE,
  COMPANION_TEMPLATES,
  applyCombatIntent,
  applyDamage,
  applyIntent,
  buildHeroTemplate,
  checkOutcome,
  createRoller,
  createSurvivalState,
  defaultHeroSpec,
  worldFor,
  castableRanks,
  defenseParts,
  enterRage,
  evaluateStrike,
  expireTimedEffects,
  knownSpells,
  levelDc,
  resolveSpell,
  saveParts,
  spellAvailability,
  spellById,
  spellSave,
} from '../src/index.ts';
import type { Placement } from './helpers/combat.ts';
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

const world: World = arenaWorld(14, 14);

function state(placements: Placement[]): GameState {
  const s = combatState(world, placements);
  // Pas de réaction des ennemis (Frappe réactive, Esquive) dans ces tests.
  if (s.combat)
    for (const c of s.creatures) if (c.side === 'enemy') s.combat.reactionAvailable[c.id] = false;
  for (const c of s.creatures) if (c.side === 'enemy') c.hp = 60;
  return s;
}

function run(s: GameState, dice: Roller | number[], intent: Intent): Ctx {
  const ctx = ctxOf(world, s, Array.isArray(dice) ? scripted(dice) : dice);
  applyCombatIntent(ctx, intent);
  return ctx;
}

const cast = (
  who: string,
  spellId: string,
  actions: number,
  extra: Partial<Extract<Intent, { type: 'castSpell' }>> = {},
): Intent => ({ type: 'castSpell', creatureId: who, spellId, actions, ...extra });

const lost = (before: GameState, after: GameState, id: string): number =>
  creature(before, id).hp - creature(after, id).hp;

describe('progression des prétirés (niveaux 3 à 5)', () => {
  it('profils des renforts : sept classes, trois niveaux, réservés à la survie', () => {
    expect(COMPANION_TEMPLATES).toHaveLength(21);
    expect(COMPANION_TEMPLATES.every((t) => t.survivalOnly && t.side === 'party')).toBe(true);
    const t = (id: string) => world.templates[id];
    // Kael : 8 + (10 + 2) × 3 + Robustesse 3 ; maître des armes au niveau 5 (+4 + 5 + 6).
    expect(t('renfort-kael-3')?.hpMax).toBe(47);
    expect(t('renfort-kael-3')?.will).toBe(1 + 7);
    expect(t('renfort-kael-5')?.attacks[0]?.bonus).toBe(4 + 11);
    // Sora : attaque sournoise 2d6 au niveau 5 ; Pied léger au niveau 3.
    expect(t('renfort-sora-5')?.abilities.sneakAttackDice).toBe(2);
    expect(t('renfort-sora-3')?.speedFeet).toBe(30);
    // Isaure : source divine (4 puis 5), emplacements 3/2 puis 3/3/2.
    expect(t('renfort-isaure-3')?.spellcasting?.slotsByRank).toEqual([3, 2]);
    expect(t('renfort-isaure-5')?.spellcasting?.font?.count).toBe(5);
    // Elio (barde) : Représentation experte au niveau 3 (Cha 4 + 7).
    expect(t('renfort-elio-3')?.skills?.performance).toBe(11);
    expect(t('renfort-ysolde-5')?.fortitude).toBe(3 + 9);
  });

  it('la source divine du prêtre est au rang le plus haut', () => {
    const s = state([{ id: 'isaure', templateId: 'renfort-isaure-5', pos: P(2, 2) }]);
    const fonts = creature(s, 'isaure').spellcasting?.slots.filter((x) => x.kind === 'font');
    expect(fonts).toHaveLength(5);
    expect(fonts?.every((x) => x.rank === 3)).toBe(true);
  });

  it('Pas furieux : +5 ft (25 pour un nain), +10 ft en rage', () => {
    const s = state([{ id: 'bram', templateId: 'renfort-bram-3', pos: P(2, 2) }]);
    expect(creature(s, 'bram').speedFeet).toBe(25);
    const ctx = ctxOf(world, s, scripted([]));
    enterRage(ctx, creature(ctx.s, 'bram'));
    expect(creature(ctx.s, 'bram').speedFeet).toBe(30);
  });
});

describe('lancement spontané', () => {
  const s = state([
    { id: 'elio', templateId: 'renfort-elio-3', pos: P(2, 2) },
    { id: 'g', templateId: 'goblin-warrior', pos: P(6, 2) },
  ]);

  it('tout le répertoire est connu ; un sort non emblématique ne s’intensifie pas', () => {
    const elio = creature(s, 'elio');
    const known = knownSpells(world, elio);
    expect(known).toEqual(
      expect.arrayContaining(['courageousAnthem', 'fear', 'soothe', 'noiseBlast']),
    );
    expect(castableRanks(world, elio, 'fear')).toEqual([1]);
    expect(castableRanks(world, elio, 'soothe')).toEqual([1, 2]);
    expect(castableRanks(world, elio, 'invisibility')).toEqual([2]);
    expect(spellAvailability(world, elio, 'fireball').source).toBeNull();
  });

  it('les emplacements se vident, quel que soit le sort', () => {
    const x: GameState = JSON.parse(JSON.stringify(s));
    const elio = creature(x, 'elio');
    for (const slot of elio.spellcasting?.slots ?? []) if (slot.rank === 1) slot.used = true;
    expect(castableRanks(world, elio, 'fear')).toEqual([]);
    expect(spellAvailability(world, elio, 'fear').source).toBeNull();
    // Apaisement (emblématique) se lance encore dans un emplacement de rang 2.
    expect(castableRanks(world, elio, 'soothe')).toEqual([2]);
  });

  it('rien à préparer', () => {
    const out = applyIntent(
      { ...s, combat: null },
      { type: 'setPrepared', creatureId: 'elio', prepared: [] },
      world,
    );
    expect(out.ok).toBe(false);
  });
});

describe('barde : Hymne de courage, Composition persistante, Contre-représentation', () => {
  const s = state([
    { id: 'elio', templateId: 'renfort-elio-3', pos: P(2, 2) },
    { id: 'kael', templateId: 'renfort-kael-3', pos: P(3, 3) },
    { id: 'g', templateId: 'goblin-warrior', pos: P(4, 3) },
  ]);

  it('+1 aux attaques et aux dégâts des alliés, pas des ennemis ; une composition par tour', () => {
    const before = evaluateStrike(s, world, creature(s, 'kael'), creature(s, 'g'), 'longsword');
    const ctx = run(s, [], cast('elio', 'courageousAnthem', 1));
    const kael = creature(ctx.s, 'kael');
    expect(kael.effects?.some((e) => e.kind === 'anthem')).toBe(true);
    expect(creature(ctx.s, 'g').effects?.some((e) => e.kind === 'anthem')).toBeFalsy();
    const after = evaluateStrike(ctx.s, world, kael, creature(ctx.s, 'g'), 'longsword');
    expect(after.modifier - before.modifier).toBe(1);
    expect(after.averageHit - before.averageHit).toBe(1);
    // Sauvegardes contre la terreur.
    expect(saveParts(world, kael, 'will', 0, false, true).map((p) => p.label)).toContain(
      'Hymne de courage',
    );
    expect(() => applyCombatIntent(ctx, cast('elio', 'courageousAnthem', 1))).toThrow(
      /Une seule composition/,
    );
    // Fin au début du prochain tour du barde.
    expireTimedEffects(ctx, 'elio', 2);
    expect(creature(ctx.s, 'kael').effects?.some((e) => e.kind === 'anthem')).toBe(false);
  });

  it('Composition persistante : réussite 3 rounds (1 point), échec 1 round (point gardé)', () => {
    // DD standard du niveau 3 : 18 ; Représentation +11.
    expect(levelDc(3)).toBe(18);
    const ok = run(s, [10], cast('elio', 'courageousAnthem', 1, { lingering: true }));
    expect(creature(ok.s, 'kael').effects?.find((e) => e.kind === 'anthem')?.endsRound).toBe(4);
    expect(creature(ok.s, 'elio').spellcasting?.focusPoints).toBe(1);
    const ko = run(s, [2], cast('elio', 'courageousAnthem', 1, { lingering: true }));
    expect(creature(ko.s, 'kael').effects?.find((e) => e.kind === 'anthem')?.endsRound).toBe(2);
    expect(creature(ko.s, 'elio').spellcasting?.focusPoints).toBe(2);
    expect(() =>
      run(s, [], cast('elio', 'fear', 2, { targetIds: ['g'], lingering: true })),
    ).toThrow(/Composition persistante/);
  });

  it('Contre-représentation : contre un effet auditif, le meilleur résultat ; une fois par effet', () => {
    const x = state([
      { id: 'elio', templateId: 'renfort-elio-3', pos: P(2, 2) },
      { id: 'kael', templateId: 'renfort-kael-3', pos: P(3, 3) },
      { id: 'lyra', templateId: 'renfort-lyra-3', pos: P(2, 4) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(8, 8) },
    ]);
    // Représentation 15 + 11 = 26 ; Volonté de Kael 5 + 8 = 13 ; DD 25 → réussite.
    const ctx = ctxOf(world, x, scripted([15, 5, 3]));
    const command = spellById('command');
    const g = creature(ctx.s, 'g');
    expect(spellSave(ctx, g, creature(ctx.s, 'kael'), command, 25)).toBe('success');
    // Lyra (même effet) : le test du barde resservit, sans nouveau jet de Représentation.
    expect(spellSave(ctx, g, creature(ctx.s, 'lyra'), command, 25)).toBe('success');
    expect(creature(ctx.s, 'elio').spellcasting?.focusPoints).toBe(1);
    expect(ctx.s.combat?.reactionAvailable['elio']).toBe(false);
    // Terreur n'est ni auditif ni visuel : pas de Contre-représentation.
    const ctx2 = ctxOf(world, x, scripted([5]));
    expect(spellSave(ctx2, g, creature(ctx2.s, 'kael'), spellById('fear'), 20)).toBe('failure');
    expect(creature(ctx2.s, 'elio').spellcasting?.focusPoints).toBe(2);
  });
});

describe('ensorceleur draconique', () => {
  const s = state([
    { id: 'ysolde', templateId: 'renfort-ysolde-3', pos: P(2, 2) },
    { id: 'kael', templateId: 'renfort-kael-3', pos: P(2, 3) },
    { id: 'g1', templateId: 'goblin-warrior', pos: P(5, 2) },
    { id: 'g2', templateId: 'goblin-warrior', pos: P(6, 2) },
    { id: 'g3', templateId: 'goblin-warrior', pos: P(5, 9) },
  ]);

  it('Volée de griffes : deux attaques, comptées pour deux ; tranchant + force ; Peau écailleuse', () => {
    // Rang 2 (niveau 3) : 2d8 tranchant + 2d4 force ; attaque +9 → 24 contre CA 16 : touché.
    const ctx = run(
      s,
      [15, 4, 4, 2, 2, 15, 4, 4, 2, 2],
      cast('ysolde', 'flurryOfClaws', 2, {
        targetIds: ['g1', 'g2'],
      }),
    );
    expect(lost(s, ctx.s, 'g1')).toBe(12);
    expect(lost(s, ctx.s, 'g2')).toBe(12);
    expect(ctx.s.combat?.attacksThisTurn).toBe(2);
    expect(creature(ctx.s, 'ysolde').spellcasting?.focusPoints).toBe(0);
    const ys = creature(ctx.s, 'ysolde');
    expect(defenseParts(world, ys, 'none', []).map((p) => p.label)).toContain('Peau écailleuse');
  });

  it('Volée de griffes : cibles à plus de 10 ft l’une de l’autre refusées', () => {
    const r = resolveSpell(s, world, creature(s, 'ysolde'), 'flurryOfClaws', 2, ['g1', 'g3']);
    expect(r.ok).toBe(false);
  });

  it('Puissance ensorcelée : + rang aux dégâts d’un sort d’emplacement ; emblématique intensifié', () => {
    // Projectile magique, 1 action, rang 1 : 1d4 + 1 (3) + 1 = 5.
    const r1 = run(s, [3], cast('ysolde', 'forceBarrage', 1, { targetIds: ['g1'], rank: 1 }));
    expect(lost(s, r1.s, 'g1')).toBe(5);
    expect(r1.s.log.some((l) => l.text.includes('Puissance ensorcelée'))).toBe(true);
    // Emblématique : au rang 2, + 2.
    const r2 = run(s, [3], cast('ysolde', 'forceBarrage', 1, { targetIds: ['g1'], rank: 2 }));
    expect(lost(s, r2.s, 'g1')).toBe(6);
    const used = creature(r2.s, 'ysolde').spellcasting?.slots.filter((x) => x.used);
    expect(used?.map((x) => x.rank)).toEqual([2]);
    // Terreur n'est pas emblématique : pas au rang 2.
    expect(() => run(s, [10], cast('ysolde', 'fear', 2, { targetIds: ['g1'], rank: 2 }))).toThrow();
  });

  it('magie du sang : Invisibilité (don du sang) sur un allié lui donne la Peau écailleuse', () => {
    const ctx = run(s, [], cast('ysolde', 'invisibility', 2, { targetIds: ['kael'] }));
    const kael = creature(ctx.s, 'kael');
    expect(defenseParts(world, kael, 'none', []).map((p) => p.label)).toContain('Peau écailleuse');
    expect(creature(ctx.s, 'ysolde').effects?.some((e) => e.kind === 'scalyHide')).toBeFalsy();
    // Un sort hors lignage n'en donne pas.
    const other = run(s, [3], cast('ysolde', 'forceBarrage', 1, { targetIds: ['g1'] }));
    expect(creature(other.s, 'ysolde').effects?.some((e) => e.kind === 'scalyHide')).toBeFalsy();
  });
});

describe('renforts du mode survie', () => {
  function configured(seed = 5): GameState {
    const s0 = createSurvivalState(world, { seed, setup: true });
    const spec = defaultHeroSpec();
    const prepared = buildHeroTemplate(spec, 3).spellcasting?.defaultPrepared ?? [];
    return apply(s0, { type: 'configureHero', spec, prepared }, world);
  }

  /** Lance la vague suivante ; `during` agit pendant le combat ; puis tous les ennemis tombent. */
  function winWave(s: GameState, during?: (ctx: Ctx) => void): GameState {
    let x = s;
    if (x.survival?.offer?.length) x = apply(x, { type: 'chooseReward', index: 0 }, world);
    x = launchWave(x, world);
    const ctx = ctxOf(worldFor(world, x), x, createRoller(9));
    during?.(ctx);
    for (const e of ctx.s.creatures.filter((c) => c.side === 'enemy' && !c.dead)) {
      if (ctx.s.combat) ctx.s.combat.reactionAvailable[e.id] = false;
      applyDamage(ctx, e, 300, false);
    }
    checkOutcome(ctx);
    return ctx.s;
  }

  const buy = (s: GameState, itemId: string) =>
    applyIntent(s, { type: 'survivalBuy', itemId }, world);

  it('80 po, au niveau du magicien, joué par le joueur ; deux au plus ; mort, il ne revient pas', () => {
    const s = { ...configured(), money: 30000 };
    const a = apply(s, { type: 'survivalBuy', itemId: 'renfort-elio' }, world);
    expect(a.money).toBe(30000 - COMPANION_PRICE);
    const elio = creature(a, 'elio');
    expect(elio).toMatchObject({ templateId: 'renfort-elio-3', companion: 'elio', side: 'party' });
    expect(elio.npcAlly).toBeFalsy();
    // Sélectionnable comme un héros.
    expect(applyIntent(a, { type: 'select', characterIds: ['elio'] }, world).ok).toBe(true);
    expect(buy(a, 'renfort-elio').ok).toBe(false);
    const b = apply(a, { type: 'survivalBuy', itemId: 'renfort-kael' }, world);
    expect(buy(b, 'renfort-bram').ok).toBe(false);
    creature(b, 'kael').dead = true;
    expect(buy(b, 'renfort-kael').ok).toBe(false);
    expect(buy(b, 'renfort-bram').ok).toBe(true);
  });

  it('à terre à la fin de la vague : relevé à 1 PV ; les autres récupèrent la moitié', () => {
    let s = { ...configured(), money: 30000 };
    s = apply(s, { type: 'survivalBuy', itemId: 'renfort-elio' }, world);
    s = apply(s, { type: 'survivalBuy', itemId: 'renfort-kael' }, world);
    s = winWave(s, (ctx) => {
      const elio = creature(ctx.s, 'elio');
      applyDamage(ctx, elio, elio.hp, false);
      const kael = creature(ctx.s, 'kael');
      applyDamage(ctx, kael, 11, false);
    });
    expect(creature(s, 'elio')).toMatchObject({ hp: 1, dead: false, dying: 0, unconscious: false });
    // 47 PV, 11 perdus : 6 reviennent (la moitié, arrondie en sa faveur).
    expect(creature(s, 'kael').hp).toBe(42);
  });

  it('les renforts montent de niveau avec le magicien', () => {
    let s = { ...configured(), money: 30000 };
    s = apply(s, { type: 'survivalBuy', itemId: 'renfort-elio' }, world);
    for (let i = 0; i < 3; i++) s = winWave(s);
    expect(s.survival?.pendingLevel).toBe(4);
    s = apply(s, { type: 'chooseReward', index: 0 }, world);
    const spec4 = {
      ...(s.survival?.hero ?? defaultHeroSpec()),
      classFeats: [...(s.survival?.hero?.classFeats ?? []), 'widen-spell'],
    };
    const prepared4 = buildHeroTemplate(spec4, 4).spellcasting?.defaultPrepared ?? [];
    s = apply(
      s,
      { type: 'levelUp', choices: { classFeat: 'widen-spell', prepared: prepared4 } },
      world,
    );
    const elio = creature(s, 'elio');
    expect(elio.templateId).toBe('renfort-elio-4');
    expect(elio.hp).toBe(52);
    expect(elio.spellcasting?.slots.filter((x) => x.rank === 2)).toHaveLength(3);
  });

  it('après la vague 2, la récompense « renfort » est un personnage', () => {
    let s = configured();
    for (let i = 0; i < 2; i++) s = winWave(s);
    const offer = s.survival?.offer ?? [];
    const r = offer.findIndex((o) => o.kind === 'reinforcement');
    expect(offer[r]?.id.startsWith('renfort-')).toBe(true);
    const id = offer[r]?.id.slice('renfort-'.length) ?? '';
    s = apply(s, { type: 'chooseReward', index: r }, world);
    expect(creature(s, id).companion).toBe(id);
  });
});
