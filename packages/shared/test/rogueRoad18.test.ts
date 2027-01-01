/** Rogue Riders, demandes du 01/01/2027, lot 1 : équipe, déblocages, charge, runes et revente. */
import { describe, expect, it } from 'vitest';
import {
  BASIC_RUNES,
  FIRST_CAPTAINS,
  FIRST_RIDERS,
  KITS,
  NEXT_CAPTAINS,
  NO_PROGRESS,
  ROAD_KITS,
  afterVictory,
  ahead,
  applyIntent,
  companionSpec,
  createRoadState,
  crewWith,
  evaluateStrike,
  foesOnRoad,
  goalCaptain,
  goalDegree,
  goodProblem,
  haltProblem,
  hornProblem,
  itemById,
  kitSpec,
  openCaptains,
  progressOf,
  riderGender,
  roadRecruits,
  sellable,
  unmixed,
  worldFor,
} from '../src/index.ts';
import type { GameState, KitId, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';

const world: World = arenaWorld(5, 5);
const crew = (kit: KitId, riders?: readonly string[]): GameState => {
  let s = createRoadState(world, { seed: 5, calm: true });
  s = apply(s, { type: 'roadSetup', degree: 0, ...(riders ? { riders } : {}) }, world);
  return apply(s, { type: 'configureHero', spec: kitSpec(kit), prepared: [] }, world);
};

describe('L’équipe de départ', () => {
  it('six Riders, trois de chaque', () => {
    expect(FIRST_RIDERS.filter((id) => riderGender(id) === 'm')).toHaveLength(3);
    expect(FIRST_RIDERS.filter((id) => riderGender(id) === 'f')).toHaveLength(3);
    expect([...roadRecruits(crew('garance', FIRST_RIDERS))].sort()).toEqual(
      [...FIRST_RIDERS].sort(),
    );
  });
  it('jamais trois du même genre, ni au clic, ni par le moteur', () => {
    expect(unmixed('tropiqueur', ['lucien', 'orme'])).toBe(true);
    expect(unmixed('tropiqueur', ['lucien', 'ysolde'])).toBe(false);
    expect(unmixed('tropiqueur', ['ysolde', 'zelie'])).toBe(false);
    // Le premier est du même genre que le Capitaine : les autres de ce genre se ferment.
    expect(crewWith('tropiqueur', ['lucien'], 'orme', 2)).toBeNull();
    expect(crewWith('tropiqueur', ['lucien'], 'ysolde', 2)).toEqual(['lucien', 'ysolde']);
    // Complet : celui qui part est celui qui laisse une équipe mixte.
    expect(crewWith('tropiqueur', ['ysolde', 'lucien'], 'orme', 2)).toEqual(['ysolde', 'orme']);
    const s = crew('tropiqueur');
    const bad = applyIntent(s, { type: 'roadCrew', companions: ['lucien', 'orme'] }, world);
    expect(bad.ok).toBe(false);
    apply(s, { type: 'roadCrew', companions: ['lucien', 'zelie'] }, world);
  });
  it('Lucien : humain, sans la chance des halfelins', () => {
    const t = world.templates['renfort-lucien-3'];
    const sora = world.templates['renfort-sora-3'];
    expect(companionSpec('lucien').summary).toMatch(/Humain/);
    expect(t?.abilities.halflingLuck).toBeUndefined();
    expect(t?.hpMax).toBe((sora?.hpMax ?? 0) + 2);
  });
});

describe('Ce qui s’ouvre', () => {
  it('une victoire, puis une victoire avec celui qu’elle a ouvert, au degré le plus haut', () => {
    let p = NO_PROGRESS;
    expect(openCaptains(p)).toEqual(FIRST_CAPTAINS);
    expect(FIRST_CAPTAINS).toEqual(['tropiqueur']);
    p = afterVictory(p, { degree: 0, kit: 'tropiqueur' });
    expect(openCaptains(p)).toContain('garance');
    expect([goalCaptain(p), goalDegree(p)]).toEqual(['garance', 1]);
    // Pas lui, ou pas ce degré : rien de plus.
    expect(afterVictory(p, { degree: 1, kit: 'tropiqueur' }).opened).toBe(1);
    expect(afterVictory(p, { degree: 0, kit: 'garance' }).opened).toBe(1);
    p = afterVictory(p, { degree: 1, kit: 'garance' });
    expect(p.opened).toBe(2);
  });
  it('refait depuis les parties du compte', () => {
    const run = (won: boolean, degree: number, kit: string | null, act = 3) => ({
      won,
      degree,
      kit,
      act,
    });
    expect(progressOf([])).toEqual(NO_PROGRESS);
    expect(progressOf([run(false, 0, 'garance', 2)])).toMatchObject({ opened: 0, bosses: [1] });
    expect(progressOf([run(true, 0, 'tropiqueur'), run(true, 1, 'garance')])).toMatchObject({
      opened: 2,
      degree: 1,
    });
  });
  it('chaque Capitaine a sa place', () => {
    const all = [...FIRST_CAPTAINS, ...NEXT_CAPTAINS];
    expect(new Set(all).size).toBe(all.length);
    for (const k of [...KITS, ...ROAD_KITS]) expect(all).toContain(k.id);
  });
});

describe('Garance sonne la charge', () => {
  it('une fois par combat, gratuite au premier round, +1 aux coups', () => {
    let s = crew('garance');
    s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
    s = structuredClone(apply(s, { type: 'roadDepart' }, world));
    const to = s.road?.trip && ahead(s.road.trip)[0];
    if (!to) throw new Error();
    Object.assign(to, { kind: 'chasse', pursuit: 'meute' });
    delete to.foot;
    delete to.event;
    s = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
    if (s.road?.step === 'offer') s = apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
    if (s.road?.step === 'salvo') s = apply(s, { type: 'roadSalvo' }, world);
    s = structuredClone(s);
    const hero = s.survival?.heroId ?? '';
    if (!s.combat) throw new Error();
    Object.assign(s.combat, { activeId: hero, actionsLeft: 1, round: 1 });
    const foe = foesOnRoad(s)[0]?.id;
    expect(hornProblem(s)).toBeNull();
    const hit = (g: GameState): number =>
      evaluateStrike(
        g,
        worldFor(world, g),
        g.creatures.find((c) => c.id === hero)!,
        g.creatures.find((c) => c.id === foe)!,
        'lance',
      ).modifierParts.reduce((n, p) => n + p.value, 0);
    const before = hit(s);
    s = apply(s, { type: 'horn', creatureId: hero }, world);
    expect(s.combat?.actionsLeft).toBe(1);
    expect(hit(s)).toBe(before + 1);
    expect(hornProblem(s)).toMatch(/Déjà/);
  });
});

describe('Chez le marchand', () => {
  const shop = (): GameState => {
    let s = crew('garance');
    s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
    s = structuredClone(apply(s, { type: 'roadDepart' }, world));
    if (!s.road) throw new Error();
    s.road.market = { wagons: [], recruits: [], pilots: [], goods: [], cards: [] };
    s.money = 100_000;
    return s;
  };
  it('les runes de base sont toujours en vente', () => {
    const s = shop();
    for (const id of BASIC_RUNES) expect(goodProblem(s, world, id)).toBeNull();
  });
  it('il reprend à la moitié du prix, sauf ce que l’on tient et les armes de base', () => {
    const s = shop();
    const bram = s.creatures.find((c) => c.companion === 'bram')!;
    bram.inventory.push({ itemId: 'rapier', qty: 1 }, { itemId: 'longbow', qty: 1 });
    const ids = sellable(bram).map((x) => x.id);
    expect(ids).toContain('rapier');
    expect(ids).not.toContain('longbow');
    for (const id of bram.held) expect(ids).not.toContain(id);
    const act = { do: 'sell', item: 'rapier', who: bram.id } as const;
    expect(haltProblem(s, act, world)).toBeNull();
    const after = apply(s, { type: 'roadHalt', act }, world);
    expect(after.money - s.money).toBe(Math.floor(itemById('rapier').price / 200) * 100);
    expect(after.creatures.find((c) => c.companion === 'bram')?.inventory).not.toContainEqual({
      itemId: 'rapier',
      qty: 1,
    });
  });
});
