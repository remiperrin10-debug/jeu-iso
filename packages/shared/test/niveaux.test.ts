/** Niveaux 6 à 10 : magicien, renforts, trolls et géants, boss du mode sans fin. */
import { describe, expect, it } from 'vitest';
import {
  BOSSES,
  FEATS,
  HEART_PER_LEVEL,
  LEVEL_UPS,
  THREAT_THEMES,
  applyCombatIntent,
  applyDamage,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  creatureXp,
  defaultHeroSpec,
  endTurn,
  evaluateStrike,
  featChoices,
  heroSpecProblem,
  heartUpgrades,
  maxHpOf,
  planNextAction,
  rollCheck,
  saveParts,
  slotsAtLevel,
  themeFits,
  threatDef,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, HeroSpec } from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world = createWorld(buildTestMaps());
const arena = arenaWorld();

/** Le magicien par défaut avec tous ses dons jusqu'au niveau 10. */
const HIGH: HeroSpec = {
  ...defaultHeroSpec(),
  ancestryFeats: ['nimble-elf', 'elf-step', 'otherworldly-magic'],
  innateCantrip: 'light',
  classFeats: [
    'reach-spell',
    'widen-spell',
    'energy-ablation',
    'quickened-casting',
    'overwhelming-energy',
  ],
  generalFeats: ['toughness', 'fleet'],
};

describe('magicien des niveaux 6 à 10', () => {
  it('emplacements, incantation experte, Vigueur experte, attributs', () => {
    expect([5, 6, 7, 8, 9, 10].map(slotsAtLevel)).toEqual([
      [3, 3, 2],
      [3, 3, 3],
      [3, 3, 3, 2],
      [3, 3, 3, 3],
      [3, 3, 3, 3, 2],
      [3, 3, 3, 3, 3],
    ]);
    expect(heroSpecProblem(HIGH, 10)).toBeNull();
    const at = (l: number) => buildHeroTemplate(HIGH, l);
    // Attaque : niveau + 2 (entraîné) ou + 4 (expert) + Intelligence.
    expect(at(6).spellcasting!.attack).toBe(6 + 2 + 4);
    expect(at(7).spellcasting!.attack).toBe(7 + 4 + 4);
    expect(at(10).spellcasting!.dc).toBe(10 + 10 + 4 + 5);
    expect(at(9).fortitude - at(8).fortitude).toBe(3);
    expect(at(10).attributes).toMatchObject({ int: 5, dex: 4, con: 3, wis: 4 });
  });

  it('chaque ascendance a de quoi choisir à chaque niveau', () => {
    for (const ancestry of ['elf', 'human', 'goblin', 'orc'] as const) {
      const ids = featChoices('ancestry', 9, ancestry).filter((f) => !f.repeatable);
      const again = featChoices('ancestry', 9, ancestry).some((f) => f.repeatable);
      expect(ids.length >= 3 || again).toBe(true);
    }
    expect(featChoices('class', 10, 'elf').length).toBeGreaterThanOrEqual(6);
    expect(FEATS['quickened-casting']!.level).toBe(10);
  });

  it('un niveau toutes les trois vagues après la dixième ; le cœur grandit avec lui', () => {
    expect(LEVEL_UPS).toMatchObject({ 12: 6, 15: 7, 18: 8, 21: 9, 24: 10 });
    const s0 = createSurvivalState(world, { seed: 5, setup: true });
    const spec = defaultHeroSpec();
    let s = apply(
      s0,
      {
        type: 'configureHero',
        spec,
        prepared: buildHeroTemplate(spec, 3).spellcasting!.defaultPrepared,
      },
      world,
    );
    s = structuredClone(s);
    s.survival!.hero = {
      ...HIGH,
      ancestryFeats: HIGH.ancestryFeats.filter((f) => f !== 'elf-step'),
      classFeats: ['reach-spell', 'widen-spell'],
      generalFeats: ['toughness'],
    };
    s.survival!.level = 5;
    s.survival!.pendingLevel = 6;
    const next = {
      ...s.survival!.hero,
      classFeats: ['reach-spell', 'widen-spell', 'counterspell'],
    };
    const heart = creature(s, s.survival!.heartId);
    const before = maxHpOf(world, heart);
    s = apply(
      s,
      {
        type: 'levelUp',
        choices: {
          classFeat: 'counterspell',
          prepared: buildHeroTemplate(next, 6).spellcasting!.defaultPrepared,
        },
      },
      world,
    );
    expect(s.survival!.level).toBe(6);
    expect(maxHpOf(world, creature(s, s.survival!.heartId))).toBe(before + HEART_PER_LEVEL);
    expect(heartUpgrades(s)).toBe(0);
  });
});

describe('renforts des niveaux 7 à 10', () => {
  const t = (id: string) => world.templates[id]!;
  it('maîtrises de classe', () => {
    expect(t('renfort-kael-7').abilities).toMatchObject({ weaponSpecialization: 3 });
    expect(t('renfort-bram-7').abilities).toMatchObject({ rageDamage: 7 });
    expect(t('renfort-sora-9').abilities.saveUpgrades).toEqual(['reflex', 'fortitude']);
    expect(t('renfort-elio-7').spellcasting!.dc - t('renfort-elio-6').spellcasting!.dc).toBe(3);
    expect(t('renfort-ysolde-10').spellcasting!.slotsByRank).toEqual([4, 4, 4, 4, 4]);
    // Autant de sorts préparés que d'emplacements.
    for (const l of [6, 7, 8, 9, 10]) {
      const sc = t(`renfort-isaure-${l}`).spellcasting!;
      expect(sc.defaultPrepared).toHaveLength(sc.slotsByRank.reduce((a, b) => a + b, 0));
    }
  });

  it('une réussite devient critique quand la classe le dit', () => {
    const s = combatState(arena, [{ id: 'lyra', templateId: 'renfort-lyra-7', pos: P(2, 2) }]);
    const c = creature(s, 'lyra');
    const roll = (save: 'reflex' | 'will') =>
      rollCheck(ctxOf(arena, s, scripted([10])), c, saveParts(arena, c, save), 20, {
        label: 'essai',
      });
    expect(roll('reflex')).toBe('critSuccess');
    expect(roll('will')).toBe('success');
  });
});

describe('trolls et géants', () => {
  const fight = (foe: string): { s: GameState; ctx: Ctx; c: Creature } => {
    const s = combatState(arena, [
      { id: 'kael', templateId: 'kael', pos: P(2, 2) },
      { id: 'monstre', templateId: foe, pos: P(3, 2) },
    ]);
    creature(s, 'monstre').side = 'enemy';
    const ctx: Ctx = { ...ctxOf(arena, s, createRoller(3)), s };
    return { s, ctx, c: creature(s, 'monstre') };
  };

  it('le troll se régénère, sauf après le feu ou l’électricité', () => {
    const { s, ctx, c } = fight('troll');
    applyDamage(ctx, c, 60, false, 0, 'slashing');
    expect(c.hp).toBe(65);
    s.combat!.activeId = 'kael';
    s.combat!.order = ['kael', 'monstre'];
    endTurn(ctx);
    expect(c.hp).toBe(85);
    // Le feu : faiblesse 10, et plus de régénération au tour suivant.
    applyDamage(ctx, c, 5, false, 0, 'fire');
    expect(c.hp).toBe(70);
    expect(c.regenOff).toBe(true);
    endTurn(ctx);
    expect(c.regenOff).toBeUndefined();
  });

  it('tombé à 0 PV, il s’effondre à 1 PV une fois ; brûlé, il meurt', () => {
    const a = fight('troll');
    applyDamage(a.ctx, a.c, 500, false, 0, 'slashing');
    expect(a.c).toMatchObject({ hp: 1, prone: true, dead: false });
    applyDamage(a.ctx, a.c, 5, false, 0, 'slashing');
    expect(a.c.dead).toBe(true);
    const b = fight('troll');
    applyDamage(b.ctx, b.c, 500, false, 0, 'fire');
    expect(b.c.dead).toBe(true);
  });

  it('le géant du givre souffle sur qui est près de lui', () => {
    const { s } = fight('frost-giant');
    s.combat!.activeId = 'monstre';
    s.combat!.actionsLeft = 3;
    expect(planNextAction(s, arena).type).toBe('breath');
  });

  it('XP : le double tous les deux niveaux au-delà de +4', () => {
    expect([7, 8, 9, 10, 11].map((l) => creatureXp(l, 3))).toEqual([160, 240, 320, 480, 640]);
  });
});

describe('vagues du mode sans fin', () => {
  it('au moins quatre genres de menace à chaque vague, et tous les profils existent', () => {
    for (let w = 11; w <= 40; w++)
      expect(THREAT_THEMES.filter((t) => themeFits(t, w)).length).toBeGreaterThanOrEqual(4);
    for (const t of THREAT_THEMES)
      for (const id of [...t.pool, ...(t.fixed ?? [])]) expect(world.templates[id]).toBeDefined();
    for (const b of BOSSES)
      for (const id of [b.templateId, ...b.guards, ...b.pool, ...(b.phase.calls ?? [])])
        expect(world.templates[id]).toBeDefined();
  });

  it('un boss plus fort toutes les cinq vagues, et toujours plus gros ensuite', () => {
    expect(BOSSES.filter((b) => b.wave > 10).map((b) => b.wave)).toEqual([15, 15, 20, 20, 25]);
    expect(threatDef(35, null, 'surtha').budget).toBeGreaterThan(
      threatDef(25, null, 'surtha').budget,
    );
  });
});

describe('dons du magicien (niveaux 9 et 10)', () => {
  /** Magicien de niveau 10 face à un orque, son tour, trois actions. */
  function duel(): { ctx: Ctx; s: GameState; hero: Creature } {
    const w = {
      ...arena,
      templates: { ...arena.templates, 'magicien-survie': buildHeroTemplate(HIGH, 10) },
    };
    const s = combatState(w, [
      { id: 'hero', templateId: 'magicien-survie', pos: P(1, 1) },
      { id: 'orc', templateId: 'troll', pos: P(4, 1) },
    ]);
    s.combat!.activeId = 'hero';
    s.combat!.actionsLeft = 3;
    return { s, hero: creature(s, 'hero'), ctx: { ...ctxOf(w, s, constantRoller(10)), s } };
  }

  it('Incantation accélérée : une action de moins, une fois', () => {
    const { ctx, s, hero } = duel();
    applyCombatIntent(ctx, { type: 'spellshape', creatureId: 'hero', kind: 'quicken' });
    expect(s.combat!.actionsLeft).toBe(3);
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'hero',
      spellId: 'electricArc',
      actions: 2,
      targetIds: ['orc'],
    });
    expect(ctx.s.combat!.actionsLeft).toBe(2);
    expect(hero.quickenedUsed).toBe(true);
    expect(() =>
      applyCombatIntent(ctx, { type: 'spellshape', creatureId: 'hero', kind: 'quicken' }),
    ).toThrow(/déjà/);
  });

  it('Ablation d’énergie : résistance au rang du sort', () => {
    const { ctx, hero } = duel();
    applyCombatIntent(ctx, { type: 'spellshape', creatureId: 'hero', kind: 'ablate' });
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'hero',
      spellId: 'electricArc',
      actions: 2,
      targetIds: ['orc'],
    });
    expect(hero.effects).toContainEqual(
      expect.objectContaining({ kind: 'resistance', damageType: 'electricity', value: 5 }),
    );
  });

  it('Pas elfique : deux pas pour une action', () => {
    const { ctx, s } = duel();
    applyCombatIntent(ctx, { type: 'step', creatureId: 'hero', to: P(1, 2) });
    applyCombatIntent(ctx, { type: 'step', creatureId: 'hero', to: P(1, 3) });
    expect(s.combat!.actionsLeft).toBe(2);
    applyCombatIntent(ctx, { type: 'step', creatureId: 'hero', to: P(1, 2) });
    expect(s.combat!.actionsLeft).toBe(1);
  });

  it('spécialisation martiale : +3 aux dégâts de Kael au niveau 7', () => {
    const s = combatState(arena, [
      { id: 'kael', templateId: 'renfort-kael-7', pos: P(2, 2) },
      { id: 'orc', templateId: 'troll', pos: P(3, 2) },
    ]);
    const low = combatState(arena, [
      { id: 'kael', templateId: 'renfort-kael-6', pos: P(2, 2) },
      { id: 'orc', templateId: 'troll', pos: P(3, 2) },
    ]);
    const avg = (x: GameState) =>
      evaluateStrike(x, arena, creature(x, 'kael'), creature(x, 'orc'), 'longsword').averageHit;
    expect(avg(s) - avg(low)).toBe(3);
  });
});
