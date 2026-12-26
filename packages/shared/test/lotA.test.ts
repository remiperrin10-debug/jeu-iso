/** Renforts du lot A : Aldis, Aubin, Orme et Zélie (26/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  SHIELDS,
  applyIntent,
  attackFor,
  attacksOf,
  challengerTemplates,
  companionTemplateId,
  createSurvivalState,
  dosesLeft,
  evaluateStrike,
  etchProblem,
  flurryBlocked,
  runeById,
  itemById,
  planNextAction,
  seedState,
  splashOf,
  splashed,
  templateOf,
} from '../src/index.ts';
import type { GameState, Intent, World } from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature } from './helpers/combat.ts';

const world: World = arenaWorld(30, 12);
const id = (who: string, level: number) => companionTemplateId(who, level);

/** « moi » d'abord, puis des alliés (kael) et des gobelins solides aux cases données. */
function scene(
  templateId: string,
  foes: [number, number][],
  allies: [number, number][] = [],
): GameState {
  const s = combatState(world, [
    { id: 'moi', templateId, pos: P(5, 5) },
    ...allies.map(([x, y], i) => ({ id: `a${i + 1}`, templateId: id('kael', 3), pos: P(x, y) })),
    ...foes.map(([x, y], i) => ({ id: `g${i + 1}`, templateId: 'goblin-warrior', pos: P(x, y) })),
  ]);
  for (const c of s.creatures) if (c.side === 'enemy') c.hp = 500;
  return s;
}

/** Rejoue l'intention avec d'autres dés jusqu'à ce que le résultat convienne. */
function until(s: GameState, intent: Intent, ok: (after: GameState) => boolean): GameState {
  for (let n = 1; n < 400; n++) {
    const after = apply({ ...s, rng: seedState(n) }, intent, world);
    if (ok(after)) return after;
  }
  throw new Error('aucun tirage ne convient');
}
const said = (s: GameState, re: RegExp): number => s.log.filter((l) => re.test(l.text)).length;

describe('fiches du lot A', () => {
  it('points de vie, défenses et attaques aux niveaux 3, 5 et 10', () => {
    const t = (who: string, n: number) => world.templates[id(who, n)]!;
    // Aldis : 10 + (10 + 3) × 3 + Robustesse 3 ; Rempart du harnois : +3 en Réflexes.
    expect(t('aldis', 3).hpMax).toBe(52);
    expect(t('aldis', 3).reflex).toBe(3 + 2 + 3);
    expect(t('aldis', 7).abilities.shieldWarden).toBe(true);
    // Aubin : 25 ft, +10 ft au niveau 3 ; coups experts au niveau 5.
    expect(t('aubin', 3).speedFeet).toBe(35);
    expect(t('aubin', 5).attacks[0]?.bonus).toBe(4 + 5 + 4);
    // Orme : liste primale, trois emplacements de rang 1 et deux de rang 2 au niveau 3.
    expect(t('orme', 3).spellcasting?.slotsByRank).toEqual([3, 2]);
    // Zélie : bombes modérées (+1, deux dés) au niveau 3 ; sa fiole attend le niveau 4.
    expect(t('zelie', 3).attacks[0]).toMatchObject({ bonus: 3 + 5 + 1, striking: 1 });
    expect(t('zelie', 3).attacks[3]).toMatchObject({ bonus: 3 + 5 });
    expect(t('zelie', 4).attacks[3]).toMatchObject({ bonus: 3 + 6 + 1, striking: 1 });
  });

  it('les quatre s’engagent chez le marchand', () => {
    for (const who of ['aldis', 'aubin', 'orme', 'zelie']) {
      const s = createSurvivalState(world, { seed: 3 });
      s.money = 100000;
      const after = apply(s, { type: 'survivalBuy', itemId: `renfort-${who}` }, world);
      expect(creature(after, who).hp).toBeGreaterThan(20);
      for (const i of creature(after, who).inventory) expect(itemById(i.itemId).name).toBeTruthy();
    }
  });
});

describe('Aldis, championne', () => {
  it('Bouclier béni à partir du niveau 3', () => {
    expect(SHIELDS[world.templates[id('aldis', 3)]!.shieldId!]).toMatchObject({
      hardness: 8,
      hp: 64,
    });
    expect(SHIELDS[world.templates[id('aldis', 10)]!.shieldId!]).toMatchObject({
      hardness: 8,
      hp: 84,
    });
  });

  it('Avancée défensive : bouclier levé, une action Marcher et une Frappe pour 2 actions', () => {
    const s = scene(id('aldis', 3), [[8, 5]]);
    const go = (path: [number, number][]): Intent => ({
      type: 'suddenCharge',
      shield: true,
      creatureId: 'moi',
      targetId: 'g1',
      weaponId: 'warhammer',
      path: path.map(([x, y]) => P(x, y)),
    });
    const after = apply(
      s,
      go([
        [5, 5],
        [6, 5],
        [7, 5],
      ]),
      world,
    );
    expect(creature(after, 'moi')).toMatchObject({ shieldRaised: true, pos: { x: 7, y: 5 } });
    expect(after.combat).toMatchObject({
      actionsLeft: 1,
      flourishUsed: true,
      attacksThisTurn: 1,
    });
    // Une seule action Marcher : plus loin, c'est refusé.
    const far = scene(id('aldis', 3), [[15, 5]]);
    const steps = Array.from({ length: 10 }, (_, i): [number, number] => [5 + i, 5]);
    expect(applyIntent(far, go(steps), world).ok).toBe(false);
  });

  it('Imposition des mains : 6 PV par rang et +2 à la CA pour un autre', () => {
    const s = scene(id('aldis', 3), [[12, 5]], [[6, 5]]);
    creature(s, 'a1').hp = 10;
    const ac = (x: GameState) =>
      evaluateStrike(x, world, creature(x, 'g1'), creature(x, 'a1'), 'dogslicer').dc;
    const before = ac(s);
    const after = apply(
      s,
      {
        type: 'castSpell',
        creatureId: 'moi',
        spellId: 'layOnHands',
        actions: 1,
        targetIds: ['a1'],
      },
      world,
    );
    // Niveau 3 : rang 2.
    expect(creature(after, 'a1').hp).toBe(22);
    expect(ac(after)).toBe(before + 2);
    expect(after.combat?.actionsLeft).toBe(2);
  });

  it('Gardien au bouclier : son bouclier levé couvre un allié voisin', () => {
    const s = scene(id('aldis', 6), [[7, 5]], [[6, 5]]);
    creature(s, 'moi').shieldRaised = true;
    creature(s, 'moi').reactions = {
      ...creature(s, 'moi').reactions,
      reactiveStrike: false,
    };
    s.combat!.activeId = 'g1';
    creature(s, 'a1').hp = 40;
    const after = until(
      s,
      { type: 'strike', creatureId: 'g1', targetId: 'a1', weaponId: 'dogslicer' },
      (x) => said(x, /couvre a1/) > 0,
    );
    expect(after.combat?.reactionAvailable.moi).toBe(false);
    // Niveau 5 : pas encore.
    const young = scene(id('aldis', 5), [[7, 5]], [[6, 5]]);
    creature(young, 'moi').shieldRaised = true;
    young.combat!.activeId = 'g1';
    for (let n = 1; n < 40; n++)
      expect(
        said(
          apply(
            { ...young, rng: seedState(n) },
            { type: 'strike', creatureId: 'g1', targetId: 'a1', weaponId: 'dogslicer' },
            world,
          ),
          /couvre a1/,
        ),
      ).toBe(0);
  });
});

describe('en Challenger, rien ne soigne', () => {
  const hard = challengerTemplates(world);

  it('Aldis : Boucliers spirituels, +1 à la CA et 1d4 d’esprit à qui frappe un allié', () => {
    const own: World = { ...world, templates: { ...world.templates, ...hard } };
    const s = scene(id('aldis', 3), [[7, 5]], [[6, 5]]);
    expect(own.templates[id('aldis', 3)]?.spellcasting?.focus?.spells).toEqual(['spiritShields']);
    const ac = (x: GameState) =>
      evaluateStrike(x, own, creature(x, 'g1'), creature(x, 'a1'), 'dogslicer').dc;
    const before = ac(s);
    const after = apply(
      s,
      { type: 'castSpell', creatureId: 'moi', spellId: 'spiritShields', actions: 1 },
      own,
    );
    expect(creature(after, 'moi').shieldRaised).toBe(true);
    expect(ac(after)).toBe(before + 1);
    after.combat!.activeId = 'g1';
    const hit = apply(
      after,
      { type: 'strike', creatureId: 'g1', targetId: 'a1', weaponId: 'dogslicer' },
      own,
    );
    expect(said(hit, /Boucliers spirituels de moi : [1-4] à g1/)).toBe(1);
    // Hors de l'aura (15 ft), plus rien.
    creature(after, 'moi').pos = P(20, 5);
    expect(ac(after)).toBe(before);
  });

  it('Orme : aucune Guérison préparée, tous ses emplacements remplis', () => {
    for (let level = 3; level <= 10; level++) {
      const sc = hard[id('orme', level)]?.spellcasting;
      expect(sc?.defaultPrepared).not.toContain('heal');
      expect(sc?.defaultPrepared).toHaveLength(sc!.slotsByRank.reduce((a, b) => a + b, 0));
    }
  });
});

describe('Aubin, moine', () => {
  const flurry: Intent = { type: 'flurryOfBlows', creatureId: 'moi', targetId: 'g1' };

  it('Déluge de coups : deux Frappes pour une action, une fois par tour', () => {
    const s = apply(scene(id('aubin', 3), [[6, 5]]), flurry, world);
    expect(s.combat).toMatchObject({ actionsLeft: 2, attacksThisTurn: 2, flourishUsed: true });
    expect(flurryBlocked(s, world, creature(s, 'moi'))).toMatch(/par tour/);
    expect(applyIntent(s, flurry, world).ok).toBe(false);
  });

  it('un seul étourdissement possible par Déluge, si les coups blessent', () => {
    const s = scene(id('aubin', 3), [[6, 5]]);
    const after = until(s, flurry, (x) => (creature(x, 'g1').stunned ?? 0) > 0);
    expect(creature(after, 'g1').hp).toBeLessThan(500);
    expect(said(after, /Vigueur contre les Coups étourdissants/)).toBeLessThanOrEqual(1);
  });

  it('ses bandelettes se gravent comme une arme', () => {
    const s = scene(id('aubin', 3), [[6, 5]]);
    const me = creature(s, 'moi');
    expect(etchProblem(me, runeById('rune-frappe')!, 'bandelettes')).toBeNull();
    const plain = evaluateStrike(s, world, me, creature(s, 'g1'), 'bandelettes').averageHit;
    me.runes = { weapons: { bandelettes: { potency: 1, striking: 1, property: [] } } };
    const ev = evaluateStrike(s, world, me, creature(s, 'g1'), 'bandelettes');
    expect(ev.averageHit).toBe(plain + 3.5);
  });

  it('Posture du tigre : griffes 1d8 au lieu de poings 1d6, et pas de 10 ft', () => {
    let s = scene(id('aubin', 3), [[6, 5]]);
    const ev = (x: GameState) =>
      evaluateStrike(x, world, creature(x, 'moi'), creature(x, 'g1'), 'bandelettes');
    expect(ev(s).weapon).toMatchObject({ name: 'Poings', die: 6, damageType: 'bludgeoning' });
    s = apply(s, { type: 'stance', creatureId: 'moi' }, world);
    expect(ev(s).weapon).toMatchObject({ name: 'Griffes du tigre', die: 8 });
    s = apply(s, { type: 'step', creatureId: 'moi', to: P(5, 6) }, world);
    s = apply(s, { type: 'step', creatureId: 'moi', to: P(5, 7) }, world);
    expect(s.combat?.actionsLeft).toBe(1);
  });

  it('Entaille du tigre (niveau 6) : il faut la posture ; deux dés de plus, cible repoussée', () => {
    let s = scene(id('aubin', 6), [[6, 5]]);
    const slash: Intent = { type: 'tigerSlash', creatureId: 'moi', targetId: 'g1' };
    expect(applyIntent(s, slash, world).ok).toBe(false);
    s = apply(s, { type: 'stance', creatureId: 'moi' }, world);
    const after = until(s, slash, (x) => creature(x, 'g1').pos.x === 7);
    expect(after.combat?.actionsLeft).toBe(0);
    expect(creature(after, 'g1').hp).toBeLessThan(500);
  });

  it('Dévier un projectile : +4 à la CA contre un tir, une réaction', () => {
    const s = scene(id('aubin', 4), [[10, 5]]);
    s.combat!.activeId = 'g1';
    creature(s, 'g1').held = ['shortbow'];
    const shot: Intent = {
      type: 'strike',
      creatureId: 'g1',
      targetId: 'moi',
      weaponId: 'shortbow',
    };
    const after = until(s, shot, (x) => said(x, /Dévier un projectile/) > 0);
    expect(after.combat?.reactionAvailable.moi).toBe(false);
  });
});

describe('Orme, druide', () => {
  it('Déferlante de tempête : point de focalisation, et maladroit sur un échec', () => {
    const s = scene(id('orme', 3), [[9, 5]]);
    const surge: Intent = {
      type: 'castSpell',
      creatureId: 'moi',
      spellId: 'tempestSurge',
      actions: 2,
      targetIds: ['g1'],
    };
    const after = until(s, surge, (x) =>
      (creature(x, 'g1').effects ?? []).some((e) => e.kind === 'clumsy' && e.value === 2),
    );
    expect(creature(after, 'g1').hp).toBeLessThan(500);
    expect(after.combat?.actionsLeft).toBe(1);
    after.combat!.actionsLeft = 3;
    expect(applyIntent(after, surge, world).ok).toBe(false);
  });
});

describe('Zélie, alchimiste', () => {
  const lob = (weaponId: string, targetId = 'g1'): Intent => ({
    type: 'strike',
    creatureId: 'moi',
    targetId,
    weaponId,
  });

  it('dix bombes par vague ; la fiole instable reste quand elles sont finies', () => {
    let s = scene(id('zelie', 3), [[8, 5]]);
    expect(dosesLeft(world, creature(s, 'moi'))).toBe(10);
    s = apply(s, lob('bombe-feu'), world);
    s = apply(s, lob('fiole-instable'), world);
    expect(dosesLeft(world, creature(s, 'moi'))).toBe(9);
    creature(s, 'moi').doses = 0;
    expect(attacksOf(world, creature(s, 'moi')).map((a) => a.weaponId)).toEqual([
      expect.stringMatching(/./),
    ]);
    expect(attackFor(world, creature(s, 'moi'), 'fiole-instable')).toBeTruthy();
    expect(applyIntent(s, lob('bombe-givre'), world).ok).toBe(false);
  });

  it('éclaboussure : les voisins aussi, même ratée ; jamais ses alliés', () => {
    const s = scene(id('zelie', 3), [
      [8, 5],
      [9, 5],
    ]);
    const me = creature(s, 'moi');
    const n = splashOf(templateOf(world, me), attackFor(world, me, 'bombe-feu')!);
    expect(n).toBe(2);
    const missed = until(
      s,
      lob('bombe-feu'),
      (x) => creature(x, 'g1').hp === 498 && creature(x, 'g1').persistent.length === 0,
    );
    expect(creature(missed, 'g2').hp).toBe(498);
    const close = scene(id('zelie', 3), [[8, 5]], [[8, 6]]);
    expect(
      splashed(close, world, creature(close, 'moi'), creature(close, 'g1')).map((c) => c.id),
    ).toEqual(['g1']);
  });

  it('feu persistant, prise au dépourvu ou ralentissement selon la bombe', () => {
    const s = scene(id('zelie', 5), [[8, 5]]);
    const effects = (x: GameState) => (creature(x, 'g1').effects ?? []).map((e) => e.kind);
    expect(until(s, lob('bombe-feu'), (x) => creature(x, 'g1').persistent.length > 0)).toBeTruthy();
    expect(until(s, lob('bombe-foudre'), (x) => effects(x).includes('offGuard'))).toBeTruthy();
    const cold = until(s, lob('bombe-givre'), (x) => effects(x).includes('speed'));
    expect(creature(cold, 'g1').effects?.find((e) => e.kind === 'speed')?.value).toBe(-10);
  });
});

describe('l’ordinateur sait les jouer', () => {
  it('moine : posture puis déluge ; druide : déferlante ; alchimiste : bombe ; championne : au contact', () => {
    let s = scene(id('aubin', 4), [[6, 5]]);
    expect(planNextAction(s, world).type).toBe('stance');
    s = apply(s, { type: 'stance', creatureId: 'moi' }, world);
    expect(planNextAction(s, world).type).toBe('flurryOfBlows');
    expect(planNextAction(scene(id('orme', 3), [[9, 5]]), world)).toMatchObject({
      type: 'castSpell',
    });
    expect(planNextAction(scene(id('zelie', 3), [[8, 5]]), world)).toMatchObject({
      type: 'strike',
      weaponId: expect.stringMatching(/bombe|fiole/) as string,
    });
    const hurt = scene(id('aldis', 3), [[12, 5]], [[6, 5]]);
    creature(hurt, 'a1').hp = 5;
    expect(planNextAction(hurt, world)).toMatchObject({ type: 'castSpell', spellId: 'layOnHands' });
    expect(planNextAction(scene(id('aldis', 3), [[6, 5]]), world).type).toBe('strike');
  });
});
