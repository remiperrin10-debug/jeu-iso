/**
 * Demandes du 02/01/2027, lot 2 : le char déjà accroché, la route vide, la fuite, la reddition, le
 * conducteur qui tombe.
 */
import { describe, expect, it } from 'vitest';
import {
  CRIER_ID,
  MIDI_ID,
  TORCH_ID,
  ahead,
  atBorder,
  cellsLeft,
  chariotsOf,
  checkOutcome,
  createRoadState,
  driverOf,
  foesOnRoad,
  kitSpec,
  moraleWatch,
  moreToCome,
  nerveOf,
  onConvoy,
  ransom,
  ridersOf,
  roadRound,
  roadWatch,
  showMercy,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, Stop, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const ctxOf = (s: GameState, die20 = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die20),
  events: [],
});
function facing(pursuit: string, calm = true): GameState {
  let s = createRoadState(world, { seed: 5, calm });
  s = apply(s, { type: 'configureHero', spec: kitSpec('tropiqueur'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['orme', 'ysolde'] }, world);
  s = structuredClone(apply(s, { type: 'roadDepart' }, world));
  const to = ahead(road(s).trip as NonNullable<GameState['road']>['trip'] & object)[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit });
  delete to.foot;
  delete to.way;
  let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  if (road(g).step === 'offer') g = apply(g, { type: 'roadAnswer', answer: 'refuse' }, world);
  return structuredClone(g);
}
const foes = (s: GameState): Creature[] =>
  s.creatures.filter((c) => c.side === 'enemy' && !c.mount);
const fell = (c: Creature): void => void Object.assign(c, { dead: true, hp: 0 });

describe('Le premier char', () => {
  it('est déjà accroché quand on se place, et le placement le dit', () => {
    const s = facing('ornieres', false);
    expect(road(s).step).toBe('salvo');
    const near = chariotsOf(s).filter((v) => v.hooked);
    expect(near).toHaveLength(1);
    expect(near[0]).toMatchObject({ lane: 'near' });
    expect(ridersOf(s, near[0]!).length).toBeGreaterThan(1);
    expect(s.log.some((l) => l.text.includes('déjà accroché'))).toBe(true);
  });
});

describe('La route vide', () => {
  it('on gagne, même si un autre char devait venir', () => {
    const s = facing('ornieres');
    for (const c of foes(s)) fell(c);
    expect(foesOnRoad(s)).toHaveLength(0);
    expect(moreToCome(s)).toBe(false);
    checkOutcome(ctxOf(s));
    expect(s.combat).toBeNull();
    expect(road(s).step).toBe('halt');
  });
  it('sauf si un chef annoncé n’est pas encore là : il presse le pas', () => {
    const s = facing('midi');
    for (const c of foes(s)) fell(c);
    expect(moreToCome(s)).toBe(true);
    if (s.combat) s.combat.round = 2;
    roadRound(ctxOf(s));
    expect(s.creatures.some((c) => c.templateId === MIDI_ID)).toBe(true);
  });
});

describe('Le conducteur tombe', () => {
  it('le char part de travers, et s’en va au tour suivant avec qui est resté dessus', () => {
    const s = facing('ornieres');
    const v = chariotsOf(s)[0]!;
    fell(driverOf(s, v)!);
    roadWatch(ctxOf(s, 1));
    expect(v.leaving).toBe((s.combat?.round ?? 0) + 2);
    // Un 1 : personne à bord ne reste debout.
    expect(ridersOf(s, v).every((c) => c.prone)).toBe(true);
  });
  it('accroché, il tient tant que son équipage se bat', () => {
    const s = facing('ornieres');
    const v = chariotsOf(s)[0]!;
    v.hooked = true;
    fell(driverOf(s, v)!);
    roadWatch(ctxOf(s, 20));
    expect(v.leaving).toBeUndefined();
    expect(v.loose).toBe(true);
    for (const c of ridersOf(s, v)) fell(c);
    roadWatch(ctxOf(s, 20));
    expect(v.leaving).toBeDefined();
  });
});

describe('Ceux qui craquent', () => {
  it('chacun selon sa nature', () => {
    const s = facing('ornieres');
    const ctx = ctxOf(s);
    const as = (templateId: string): Creature => ({ ...foes(s)[0]!, templateId });
    expect(nerveOf(ctx, as('zenith-cavalier'))).toEqual({ flee: true, yields: true });
    for (const id of [TORCH_ID, CRIER_ID, MIDI_ID, 'eteint'])
      expect(nerveOf(ctx, as(id)), id).toEqual({ flee: false, yields: false });
    expect(nerveOf(ctx, as('bete-sables'))).toEqual({ flee: true, yields: false });
  });
  it('la moitié à terre : un jet raté, et l’on fuit sur son char, ou l’on se rend à votre bord', () => {
    const s = facing('ornieres');
    const list = foes(s);
    const [a, b] = chariotsOf(s);
    for (const c of ridersOf(s, a!)) fell(c);
    const aboard = ridersOf(s, b!).find((c) => c.id !== b!.driverId)!;
    const deck = s.creatures.find((c) => c.companion === 'orme')!;
    aboard.pos = { ...deck.pos, x: deck.pos.x + 1 };
    expect(onConvoy(aboard.pos)).toBe(true);
    // Un 20 : ils tiennent ; et l'on ne leur redemande pas pour la même raison.
    moraleWatch(ctxOf(s, 20));
    expect(list.some((c) => c.broken)).toBe(false);
    moraleWatch(ctxOf(s, 1));
    expect(list.some((c) => c.broken)).toBe(false);
    for (const c of list) delete c.nerve;
    moraleWatch(ctxOf(s, 1));
    expect(aboard.broken).toBe('yield');
    expect(driverOf(s, b!)?.broken).toBe('flee');
    expect(b!.fled).toBe(true);
    expect(foesOnRoad(s)).toHaveLength(0);
    checkOutcome(ctxOf(s));
    expect(road(s).mercy?.who.map((x) => x.name)).toEqual([aboard.name]);
    expect(road(s).won).toMatchObject({ gave: 1 });
  });
  it('un seul choix pour tous : la faction s’en souvient, le prisonnier se rend contre rançon', () => {
    const who = [{ name: 'Cavalier 1', templateId: 'zenith-cavalier' }];
    const start = (): GameState => {
      const s = facing('ornieres');
      road(s).mercy = { who: [...who] };
      return s;
    };
    const kill = start();
    showMercy(ctxOf(kill), 'kill');
    expect(road(kill).rep?.cavaliers).toBe(-2);
    const free = start();
    showMercy(ctxOf(free), 'free');
    expect(road(free).rep?.cavaliers).toBe(1);
    const rob = start();
    const cash = rob.money;
    showMercy(ctxOf(rob), 'rob');
    expect(rob.money).toBeGreaterThan(cash);
    const take = start();
    showMercy(ctxOf(take), 'take');
    expect(road(take).captives).toEqual(who);
    expect(cellsLeft(take)).toBe(0);
    const before = take.money;
    ransom(ctxOf(take), 0);
    expect(take.money).toBeGreaterThan(before);
    expect(road(take).captives).toEqual([]);
  });
  it('à pied, on disparaît au bord de la carte', () => {
    const index = worldFor(world, facing('ornieres')).maps['pied-convoi'] ?? world.maps.exterieur;
    if (!index) return;
    const cells = index.def.cells.filter((c) => c.walkable);
    expect(cells.some((c) => atBorder(index, c))).toBe(true);
    expect(cells.every((c) => atBorder(index, c))).toBe(false);
  });
});
