/**
 * Demandes du 02/01/2027, lot 5 : la vitesse du convoi, « Se rapprocher », et la traque, où c'est nous
 * qui chassons.
 */
import { describe, expect, it } from 'vitest';
import {
  ACTS,
  HUNTS,
  PURSUITS,
  ahead,
  applyIntent,
  atSpeed,
  chariotsOf,
  createRoadState,
  createRoller,
  drawTrip,
  driveProblem,
  driverOf,
  foesOnRoad,
  haste,
  huntOn,
  huntText,
  huntWatch,
  impactDice,
  kitSpec,
  moreToCome,
  orderForecast,
  pilotOf,
  preyOf,
  pursuitWon,
  ridersOf,
  roadRound,
  speedOf,
  speedText,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, RoadVehicle, Stop, World } from '../src/index.ts';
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
  const trip = road(s).trip;
  if (!trip) throw new Error('pas de carte');
  const to = ahead(trip)[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit });
  delete to.foot;
  delete to.way;
  delete to.elite;
  let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  if (road(g).step === 'offer') g = apply(g, { type: 'roadAnswer', answer: 'refuse' }, world);
  return structuredClone(g);
}
const pilot = (s: GameState): Creature => {
  const c = pilotOf(s);
  if (!c) throw new Error('pas de pilote');
  return c;
};
/** Au pilote, avec trois actions, et aucun ordre donné. */
const reins = (s: GameState): GameState => {
  if (!s.combat) throw new Error('pas de combat');
  s.combat.activeId = pilot(s).id;
  s.combat.actionsLeft = 3;
  delete road(s).order;
  return s;
};
const next = (s: GameState, die = 10): void => {
  if (s.combat) s.combat.round++;
  roadRound(ctxOf(s, die));
};
const clear = (s: GameState): void => {
  for (const c of s.creatures) if (c.side === 'enemy') Object.assign(c, { dead: true, hp: 0 });
};
/** La proie vient d'arriver à hauteur. */
const abreast = (): { s: GameState; v: RoadVehicle } => {
  const s = facing('recette');
  const hunt = road(s).hunt;
  if (!hunt) throw new Error('pas de traque');
  hunt.gap = 1;
  road(s).speed = 3;
  next(s);
  const v = preyOf(s);
  if (!v) throw new Error('pas de proie');
  return { s, v };
};
describe('La vitesse', () => {
  it('part à bonne allure ; galoper monte d’un cran, freiner en descend d’un', () => {
    let s = reins(facing('ornieres'));
    expect(speedOf(s)).toBe(2);
    expect(speedText(2)).toBe('');
    s = structuredClone(
      apply(s, { type: 'drive', creatureId: pilot(s).id, order: 'gallop' }, world),
    );
    expect(speedOf(s)).toBe(3);
    s = apply(reins(s), { type: 'drive', creatureId: pilot(s).id, order: 'brake' }, world);
    expect(speedOf(s)).toBe(2);
  });

  it('plus on va vite, plus les DD et les chocs montent ; et inversement', () => {
    const s = facing('ornieres');
    const at = (n: 0 | 1 | 2 | 3 | 4): readonly [number, number] => {
      road(s).speed = n;
      return [atSpeed(s, 15), impactDice(s, 3)];
    };
    expect([0, 1, 2, 3, 4].map((n) => at(n as 0))).toEqual([
      [11, 1],
      [13, 2],
      [15, 3],
      [17, 4],
      [19, 5],
    ]);
    expect(impactDice({ road: { ...road(s), speed: 0 } }, 1)).toBe(1);
  });

  it('repart de la croisière à chaque poursuite, et ne compte pas à l’arrêt', () => {
    const s = facing('ornieres');
    road(s).speed = 4;
    expect(haste(s)).toBe(2);
    pursuitWon(ctxOf(s));
    expect(speedOf(s)).toBe(2);
    expect(haste(s)).toBe(0);
  });
});

describe('Se rapprocher', () => {
  const far = (): { s: GameState; v: RoadVehicle } => {
    const s = facing('ornieres');
    const v = chariotsOf(s).find((x) => x.lane === 'far' && !x.hooked);
    if (!v) throw new Error('pas de char au large');
    v.plan = { kind: 'hold' };
    return { s: reins(s), v };
  };
  it('colle le convoi à un char qui roule au large', () => {
    const { s, v } = far();
    const side = v.side ?? 'north';
    const before = v.hp;
    const g = apply(s, { type: 'drive', creatureId: pilot(s).id, order: 'close', side }, world);
    const after = chariotsOf(g).find((x) => x.id === v.id);
    expect(after?.lane).toBe('near');
    expect(after?.hp).toBe(before);
  });
  it('s’il venait aussi, c’est le choc, et il est annoncé', () => {
    const { s, v } = far();
    const side = v.side ?? 'north';
    v.plan = { kind: 'close' };
    const before = v.hp;
    expect(JSON.stringify(orderForecast(s, pilot(s), 'close', side))).toContain('choc');
    const g = apply(s, { type: 'drive', creatureId: pilot(s).id, order: 'close', side }, world);
    expect(chariotsOf(g).find((x) => x.id === v.id)?.hp ?? 0).toBeLessThan(before);
  });
  it('refusé quand il n’y a personne de ce côté', () => {
    const { s } = far();
    clear(s);
    road(s).vehicles = road(s).vehicles.filter((v) => !chariotsOf(s).includes(v));
    expect(driveProblem(s, pilot(s), 'close', 'north')).toContain('Aucun char');
  });
});

describe('La traque', () => {
  it('se sait avant de partir, et l’élite n’en est jamais une', () => {
    const hunts = PURSUITS.filter((p) => p.hunt);
    expect(hunts.map((p) => p.id).sort()).toEqual([...HUNTS].sort());
    for (const p of hunts) expect(p.summary).toContain('c’est vous qui chassez');
    for (const id of HUNTS)
      expect([1, 2, 3].some((a) => ACTS[a as 1].fights.flat().includes(id))).toBe(true);
    for (const a of [1, 2, 3] as const)
      for (let seed = 1; seed <= 40; seed++)
        for (const x of drawTrip(createRoller(seed), a).stops)
          if (x.elite) expect(HUNTS).not.toContain(x.pursuit);
  });

  it('en croisière l’écart tient ; grand train, on gagne ; au trot, on perd', () => {
    const s = facing('recette');
    expect(road(s).hunt).toEqual({ gap: 3 });
    next(s);
    expect(road(s).hunt?.gap).toBe(3);
    road(s).speed = 3;
    next(s);
    expect(road(s).hunt?.gap).toBe(2);
    road(s).speed = 1;
    next(s);
    expect(road(s).hunt?.gap).toBe(3);
    expect(huntText(s)?.short).toBe('3 longueurs devant');
  });

  it('l’escorte à terre, ce n’est pas fini : il reste la proie', () => {
    const s = facing('recette');
    clear(s);
    expect(foesOnRoad(s)).toHaveLength(0);
    expect(moreToCome(s)).toBe(true);
  });

  it('à zéro, elle roule à hauteur, au large, avec tout son monde', () => {
    const { s, v } = abreast();
    expect(v).toMatchObject({ lane: 'far', prey: true, name: 'Le fourgon de la recette' });
    expect(ridersOf(s, v)).toHaveLength(4);
    expect(huntText(s)?.short).toBe('à hauteur');
  });

  it('un des vôtres à bord et le conducteur hors de combat : elle est à vous, et le cadeau est riche', () => {
    const { s, v } = abreast();
    const mine = s.creatures.find((c) => c.companion);
    const reinsman = driverOf(s, v);
    if (!mine || !reinsman) throw new Error('incomplet');
    Object.assign(reinsman, { dead: true, hp: 0 });
    huntWatch(ctxOf(s));
    expect(huntOn(s)).toBe(true);
    // À la place du conducteur, rênes en main.
    mine.pos = { ...reinsman.pos };
    huntWatch(ctxOf(s));
    expect(road(s).hunt?.taken).toBe(true);
    expect(moreToCome(s)).toBe(false);
    pursuitWon(ctxOf(s));
    expect(road(s).won?.text).toContain('le coffre');
    expect(road(s).won?.prey).toBe(true);
    expect(road(s).market?.gifts?.length).toBeGreaterThan(0);
  });

  it('les rounds passent sans la prendre : elle s’échappe, et l’on n’a pas perdu', () => {
    const s = facing('recette');
    if (s.combat) s.combat.round = 10;
    next(s);
    expect(road(s).hunt).toMatchObject({ gone: true });
    expect(road(s).step).not.toBe('over');
    pursuitWon(ctxOf(s));
    expect(road(s).won?.text).toContain('réclamation');
    expect(road(s).won?.prey).toBe(false);
    expect(road(s).hunt).toBeUndefined();
  });

  it('le char qui verse emporte ce qu’il portait', () => {
    const { s, v } = abreast();
    v.leaving = (s.combat?.round ?? 1) + 1;
    next(s);
    expect(road(s).hunt).toMatchObject({ gone: true });
  });

  it('applyIntent ne laisse pas la traque se finir toute seule', () => {
    const s = facing('recette');
    clear(s);
    const r = applyIntent(s, { type: 'endTurn', creatureId: s.combat?.activeId ?? '' }, world);
    if (r.ok) expect(r.state.combat).toBeTruthy();
  });
});
