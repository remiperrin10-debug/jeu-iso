/** Rogue Riders, demandes du 28/12/2026 (12 h 49) : chaque chute à 0 PV coûte −1 à tout. */
import { describe, expect, it } from 'vitest';
import {
  attacksOf,
  classDc,
  createRoadState,
  defenseParts,
  eventBonus,
  evaluateBallista,
  evaluateStrike,
  kitSpec,
  liftFallen,
  maxHpOf,
  mendFall,
  mendGold,
  nextAct,
  perceptionDc,
  saveParts,
  spellDc,
  stealthDc,
  sum,
  wornPenalty,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const ctxOf = (s: GameState): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(10),
  events: [],
});
const fresh = (): GameState => {
  let s = createRoadState(world, { seed: 5, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec('treize'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'elio'] }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
const who = (s: GameState, name: string): Creature => {
  const c = s.creatures.find((x) => x.name === name);
  if (!c) throw new Error(`pas de ${name}`);
  return c;
};
const fall = (s: GameState, c: Creature, times = 1): void => {
  for (let i = 0; i < times; i++) {
    c.downed = true;
    liftFallen(ctxOf(s));
  }
};
/** Tout ce qui doit baisser d'un point par chute. */
const figures = (s: GameState, c: Creature): Record<string, number> => {
  const w = worldFor(world, s);
  const foe = who(s, 'Treize');
  const out: Record<string, number> = {
    ca: sum(defenseParts(w, c, 'none', [])),
    vigueur: sum(saveParts(w, c, 'fortitude')),
    reflexes: sum(saveParts(w, c, 'reflex')),
    volonte: sum(saveParts(w, c, 'will')),
    perception: perceptionDc(w, c),
    discretion: stealthDc(w, c),
    classe: classDc(w, c),
    baliste: evaluateBallista(s, w, c, c, foe).modifier,
  };
  if (c.spellcasting) out.sorts = spellDc(w, c);
  for (const k of [
    'athletics',
    'nature',
    'arcana',
    'diplomacy',
    'intimidation',
    'medicine',
  ] as const)
    out[k] = eventBonus(w, c, k);
  for (const a of attacksOf(w, c))
    out[a.weaponId] = evaluateStrike(s, w, c, foe, a.weaponId).modifier;
  return out;
};

describe('Un Rider tombé à 0 PV', () => {
  it.each(['Bram', 'Elio'])('%s : −1 à tout par chute, et cela se cumule', (name) => {
    const s = fresh();
    const c = who(s, name);
    const before = figures(s, c);
    expect(Object.keys(before).length).toBeGreaterThan(14);
    fall(s, c);
    for (const [k, v] of Object.entries(figures(s, c)))
      expect([k, v]).toEqual([k, (before[k] ?? 0) - 1]);
    fall(s, c, 3);
    for (const [k, v] of Object.entries(figures(s, c)))
      expect([k, v]).toEqual([k, (before[k] ?? 0) - 4]);
  });

  it('le détail du jet montre les chutes à part', () => {
    const s = fresh();
    const c = who(s, 'Bram');
    const ac = defenseParts(worldFor(world, s), c, 'none', [])[0]?.value;
    fall(s, c, 2);
    const parts = defenseParts(worldFor(world, s), c, 'none', []);
    expect(parts[0]?.value).toBe(ac);
    expect(parts[1]).toMatchObject({ value: -2 });
    expect(parts[1]?.label).toMatch(/chutes/);
  });

  it('les dégâts et les PV ne prennent pas ce malus', () => {
    const s = fresh();
    const c = who(s, 'Bram');
    const w = worldFor(world, s);
    const hit = attacksOf(w, c).map((a) => a.damageBonus);
    const max = maxHpOf(w, c);
    fall(s, c);
    expect(attacksOf(w, c).map((a) => a.damageBonus)).toEqual(hit);
    expect(maxHpOf(w, c)).toBe(Math.floor(max * 0.8));
  });

  it('seul un soigneur le remet, chute par chute : le boss vaincu ne rend rien', () => {
    const s = fresh();
    fall(s, who(s, 'Bram'), 2);
    nextAct(ctxOf(s), false);
    expect(wornPenalty(who(s, 'Bram'))).toBe(2);
    nextAct(ctxOf(s), true);
    expect(wornPenalty(who(s, 'Bram'))).toBe(2);
    expect(s.road?.market?.stalls).toContain('soigneur');
    s.money = 100 * 100;
    const cost = 100 * mendGold(s);
    mendFall(ctxOf(s), 'bram');
    expect(wornPenalty(who(s, 'Bram'))).toBe(1);
    expect(s.money).toBe(10000 - cost);
    mendFall(ctxOf(s), 'bram');
    expect(who(s, 'Bram').worn).toBeUndefined();
  });

  it('le Capitaine aussi, et chaque chute du même combat compte', () => {
    const s = fresh();
    const c = who(s, 'Treize');
    const w = worldFor(world, s);
    const ac = sum(defenseParts(w, c, 'none', []));
    fall(s, c);
    expect(c.worn).toBe(1);
    expect(sum(defenseParts(w, c, 'none', []))).toBe(ac - 1);
    c.fell = 2;
    fall(s, c);
    expect(wornPenalty(c)).toBe(3);
    expect(c.fell).toBeUndefined();
  });
});
