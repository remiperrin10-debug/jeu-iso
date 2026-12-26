/** Deuxième moitié de la run : malédictions, pièce de maître, objets chers (26/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  CURSES,
  MASTERWORKS,
  WAVE_COUNT,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  cursedDef,
  defaultHeroSpec,
  flies,
  gamePrice,
  itemById,
  maxCompanions,
  maxGuards,
  maxRelics,
  prizePrice,
  rollPrize,
  scoreFactor,
  strikingOf,
  waveDef,
  waveRepelled,
  workPointsPerWave,
  worldFor,
} from '../src/index.ts';
import type { GameState, Prize } from '../src/index.ts';
import { apply, ctxOf, launchWave } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const prepared = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];

function repel(s: GameState, wave: number): GameState {
  const t = structuredClone(s);
  t.combat = null;
  t.survival!.wave = wave;
  const ctx = ctxOf(worldFor(world, t), t, createRoller(3));
  waveRepelled(ctx, `vague-${wave}`);
  return ctx.s;
}

/** Après la victoire de la 10e, entré dans la deuxième moitié ; tout est choisi. */
function second(prize?: Prize): GameState {
  const s = apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    { type: 'configureHero', spec: defaultHeroSpec(), prepared },
    world,
  );
  const t = apply(repel(s, WAVE_COUNT), { type: 'continueRun' }, world);
  Object.assign(t.survival!, { offer: null, relicOffer: null, pendingLevel: null });
  if (prize) t.survival!.prize = prize;
  t.money = 200_000;
  return t;
}
const mageOf = (s: GameState) => s.creatures.find((c) => c.id === s.survival!.heroId)!;

describe('malédictions', () => {
  it('dès la vague 11 : trois au choix, obligatoires, et le score grimpe', () => {
    const s = second();
    expect(s.survival!.curseOffer ?? []).toHaveLength(0);
    const t = repel(s, 11);
    expect(new Set(t.survival!.curseOffer)).toHaveProperty('size', 3);
    Object.assign(t.survival!, { offer: null, relicOffer: null, pendingLevel: null });
    const blocked = applyIntent(t, { type: 'nextWave' }, world);
    expect(blocked.ok ? '' : blocked.message).toMatch(/malédiction/);
    const id = t.survival!.curseOffer![1]!;
    const u = apply(t, { type: 'chooseCurse', index: 1 }, world);
    expect(u.survival).toMatchObject({ curses: [id], curseOffer: null });
    expect(scoreFactor(u.survival!)).toBeCloseTo(1 + CURSES.find((c) => c.id === id)!.score / 100);
  });

  it('se cumulent et pèsent sur la vague', () => {
    const s = second();
    const calm = launchWave(s, world);
    s.survival!.curses = [
      'sang',
      'sang',
      'cuir',
      'instinct',
      'griffes',
      'hate',
      'colosse',
      'veille',
    ];
    const hp = mageOf(s).hp;
    const cursed = launchWave(s, world);
    const foes = (x: GameState) =>
      x.creatures.filter((c) => c.side === 'enemy' && !world.templates[c.templateId]?.engine);
    const [a, b] = [foes(calm), foes(cursed)];
    expect(b).toHaveLength(a.length);
    const extra = b.map((c, i) => c.tempHp - a[i]!.tempHp).sort((x, y) => x - y);
    expect(extra[0]).toBe(10);
    expect(extra.at(-1)).toBe(50);
    expect(b[0]!.edge).toMatchObject({ attack: 1, ac: 1, damage: 2 });
    expect(b[0]!.speedFeet - a[0]!.speedFeet).toBe(5);
    expect(mageOf(cursed).hp).toBe(hp - 5);
    s.survival!.curses = ['nuee', 'nuee', 'rouille'];
    const def = waveDef(5);
    const more = cursedDef(s, 12, def).budget;
    const pieces = workPointsPerWave(s);
    s.survival!.curses = [];
    expect(more / cursedDef(s, 12, def).budget).toBeCloseTo(1.21, 1);
    expect(workPointsPerWave(s) - pieces).toBe(2);
  });

  it('multiplient l’XP des ennemis abattus ensuite', () => {
    const gain = (curses: string[]): number => {
      const s = second();
      s.survival!.curses = curses;
      const t = launchWave(s, world);
      const before = t.survival!.xp;
      return repel(t, 11).survival!.xp - before;
    };
    const plain = gain([]);
    expect(plain).toBeGreaterThan(0);
    expect(gain(['cuir', 'plomb', 'instinct']) / plain).toBeCloseTo(1.6, 1);
  });
});

describe('pièce de maître', () => {
  it('une par vague, jamais avant la deuxième moitié ; mise de côté, elle reste', () => {
    const early = apply(
      createSurvivalState(world, { seed: 5, setup: true }),
      { type: 'configureHero', spec: defaultHeroSpec(), prepared },
      world,
    );
    expect(repel(early, 3).survival!.prize ?? null).toBeNull();
    const s = second();
    expect(s.survival!.prize).toBeTruthy();
    const kept = apply(s, { type: 'keepPrize', keep: true }, world);
    const id = kept.survival!.prize!.id;
    expect(repel(kept, 11).survival!.prize).toMatchObject({ id });
    // Le genre déjà tiré ne ressort pas : il compte comme vu.
    const seen = new Set<string>([s.survival!.prize!.kind]);
    for (let i = 1; i < 60; i++) {
      const t = structuredClone(s);
      t.survival!.wave = 15;
      const ctx = ctxOf(worldFor(world, t), t, createRoller(i));
      rollPrize(ctx);
      const p = ctx.s.survival!.prize!;
      expect(p.id).not.toBe(id);
      expect(p.price).toBeGreaterThanOrEqual(9000);
      seen.add(p.kind);
    }
    expect([...seen].sort()).toEqual(['crew', 'item', 'relic', 'work']);
  });

  it('objets chers : prix, vol, dés de la rune supérieure', () => {
    // GM Core : 1 065 po (niveau 12), 3 440 po (niveau 14) ; le quart, puis le dixième.
    expect(gamePrice(12, 1065)).toBe(26_625);
    expect(gamePrice(14, 3440)).toBe(34_400);
    const s = second({ kind: 'item', id: 'sandales-ailees', qty: 1, price: 21_250 });
    const t = apply(s, { type: 'buyPrize' }, world);
    expect(t.money).toBe(200_000 - prizePrice(s, s.survival!.prize!));
    expect(t.survival!.prize).toBeNull();
    let f = launchWave(t, world);
    const mage = mageOf(f);
    f.combat = { ...f.combat!, activeId: mage.id, actionsLeft: 3 };
    f = apply(f, { type: 'activateItem', creatureId: mage.id, itemId: 'sandales-ailees' }, world);
    expect(flies(worldFor(world, f), mageOf(f))).toBe(true);
    expect(f.combat!.actionsLeft).toBe(1);
    mage.runes = { weapons: { staff: { potency: 1, striking: 2, property: [] } } };
    expect(strikingOf(mage, 'staff', { weaponId: 'staff', bonus: 0, damageBonus: 0 })).toBe(2);
    expect(itemById('baguette-mur-feu').price).toBe(17_500);
  });

  it('relique au maximum : l’échange d’abord, sinon rien n’est payé', () => {
    const s = second({ kind: 'relic', id: 'braise', qty: 1, price: 12_000 });
    s.survival!.relics = ['orage', 'crane', 'miroir', 'ronces', 'macon', 'pierre'].slice(
      0,
      maxRelics(s),
    );
    const no = applyIntent(s, { type: 'buyPrize' }, world);
    expect(no.ok ? '' : no.message).toMatch(/échange/);
    const t = apply(s, { type: 'buyPrize', drop: 'orage' }, world);
    expect(t.survival!.relics).toContain('braise');
    expect(t.survival!.relics).not.toContain('orage');
    expect(t.survival!.relics).toHaveLength(maxRelics(s));
  });

  it('troisième renfort, et ouvrages uniques', () => {
    const s = second({ kind: 'crew', id: 'place', qty: 1, price: 15_000 });
    const before = maxCompanions(s);
    const t = apply(s, { type: 'buyPrize' }, world);
    expect(maxCompanions(t)).toBe(before + 1);
    expect(t.survival!.voucher).toBe(true);
    const guards = maxGuards(t);
    const pieces = workPointsPerWave(t);
    t.survival!.upgrades = MASTERWORKS.map((x) => x.id);
    expect(maxGuards(t)).toBe(guards + 3);
    expect(workPointsPerWave(t)).toBe(pieces + 5);
    const f = launchWave(t, world);
    expect(f.creatures.find((c) => c.id === f.survival!.heartId)!.tempHp).toBe(40);
    expect(mageOf(f).tempHp).toBe(12);
  });
});
