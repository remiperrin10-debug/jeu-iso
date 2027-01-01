/** Rogue Riders, lot C : la carte à indices, et les aventures pas à pas. */
import { describe, expect, it } from 'vitest';
import {
  ACTS,
  ROAD_EVENTS,
  ROAD_LANDS,
  ROAD_OMENS,
  SCOUT_DC,
  actOf,
  ahead,
  createRoadState,
  endEvent,
  foresee,
  haltProblem,
  isFight,
  kitSpec,
  momentDc,
  momentOf,
  signsShown,
  speakersOf,
  stepOn,
  tryEvent,
  truthOf,
  worldFor,
} from '../src/index.ts';
import type { Ctx, GameState, Trip, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const trip = (s: GameState): Trip => {
  const t = road(s).trip;
  if (!t) throw new Error('pas de carte');
  return t;
};
const ctxOf = (s: GameState, die = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die),
  events: [],
});
const fresh = (seed = 5): GameState => {
  let s = createRoadState(world, { seed });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
/** Dans cette aventure, à ce moment-là. */
const inside = (id: string, at: 'avant' | 'coeur' | 'apres'): GameState => {
  const s = fresh();
  road(s).step = 'event';
  road(s).event = { id, at };
  return s;
};

describe('La carte à indices', () => {
  it('chaque lieu proche a une phrase, deux ou trois indices, des traces et un danger', () => {
    for (let seed = 1; seed <= 25; seed++) {
      for (const x of ahead(trip(fresh(seed)))) {
        expect(ROAD_LANDS[x.land!]).toBeTruthy();
        expect(x.omen).toBeTruthy();
        expect(x.trace).toBeTruthy();
        expect(x.danger).toBeGreaterThanOrEqual(0);
        expect(x.danger).toBeLessThanOrEqual(3);
        expect(x.signs!.length).toBeGreaterThanOrEqual(1);
        expect(x.signs!.length).toBeLessThanOrEqual(3);
        expect(x.signs!.filter((k) => k.lie).length).toBeLessThanOrEqual(1);
        for (const k of x.signs!) expect(truthOf(x).includes(k.id)).toBe(!k.lie);
      }
    }
  });

  it('un combat annoncé n’est pas certain, et le danger se trompe parfois', () => {
    let calm = 0;
    let loud = 0;
    let quiet = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const t = trip(fresh(seed));
      calm += t.stops.filter((x) => x.kind === 'lieu').length;
      for (const x of ahead(t)) {
        if (isFight(x)) loud += x.danger ?? 0;
        else quiet += x.danger ?? 0;
        if (!isFight(x) && (x.danger ?? 0) > 0) calm++;
      }
    }
    expect(calm).toBeGreaterThan(60);
    expect(loud).toBeGreaterThan(quiet * 2);
  });

  it('observer l’horizon, une fois par halte : plus d’indice faux ; très bien, on sait tout', () => {
    const s = fresh();
    const x = ahead(trip(s))[0]!;
    x.signs = [{ id: 'or', lie: true }, { id: 'combat' }];
    expect(signsShown(x)).toHaveLength(2);
    expect(haltProblem(s, { do: 'scout' })).toBeNull();
    const who = speakersOf(s)[0]!;
    for (const c of s.creatures) c.heroPoints = 0;
    const seen: (number | undefined)[] = [];
    for (let rng = 1; rng < 80; rng++) {
      const g = apply(
        { ...structuredClone(s), rng: rng * 7919 },
        { type: 'roadHalt', act: { do: 'scout', who: who.id } },
        world,
      );
      seen.push(ahead(trip(g))[0]?.clear);
      expect(haltProblem(g, { do: 'scout' })).toMatch(/d’ici/);
      if (ahead(trip(g))[0]?.clear) expect(signsShown(ahead(trip(g))[0]!)).toEqual(['combat']);
    }
    expect(new Set(seen)).toEqual(new Set([undefined, 1, 2]));
    expect(SCOUT_DC).toBe(18);
  });

  it('la cartographe voit une étape de plus, et trie toute seule', () => {
    const s = fresh();
    road(s).passengers = ['cartographe'];
    foresee(ctxOf(s));
    const t = trip(s);
    expect(ahead(t).every((x) => x.clear === 1)).toBe(true);
    expect(t.stops.some((x) => x.leg === 2 && x.signs && x.clear === 1)).toBe(true);
  });

  it('chaque poursuite et chaque rencontre a sa phrase', () => {
    for (const act of [1, 2, 3] as const)
      for (const id of [...ACTS[act].fights, ...ACTS[act].sites].flat())
        expect(ROAD_OMENS[id], id).toBeTruthy();
    expect(actOf(trip(fresh()))).toBe(1);
  });
});

describe('Les aventures', () => {
  const walks = ROAD_EVENTS.filter((e) => e.walk);

  it('soixante-douze, toutes attachées à un paysage, en huit clics au plus', () => {
    expect(walks).toHaveLength(72);
    expect(ROAD_EVENTS.filter((e) => !e.fixed && !e.walk)).toEqual([]);
    for (const e of walks) {
      const w = e.walk!;
      expect(w.at.length, e.id).toBeGreaterThanOrEqual(1);
      expect(w.beats.length, e.id).toBeGreaterThanOrEqual(1);
      expect(w.before.options.length, e.id).toBeGreaterThanOrEqual(2);
      expect(w.beats.length + 4 + (w.after ? 2 : 0), e.id).toBeLessThanOrEqual(8);
      const main = [...(w.more ?? []), ...e.options].map((o) => o.id);
      for (const list of [
        w.before.options.map((o) => o.id),
        main,
        w.after?.options.map((o) => o.id) ?? [],
      ])
        expect(new Set(list).size, e.id).toBe(list.length);
      for (const from of w.after?.from ?? [])
        expect(main, `${e.id} ${from}`).toContain(from.replace(/[+-]$/, ''));
      for (const o of [...w.before.options, ...(w.after?.options ?? [])])
        if (o.check) expect(o.ko, `${e.id}/${o.id}`).toBeDefined();
      // Ce que l'on remarque sert.
      const marks = w.before.options.flatMap((o) => o.ok.mark ?? []);
      for (const m of marks)
        expect(
          w.more?.some((o) => o.needs?.mark === m),
          e.id,
        ).toBe(true);
    }
  });

  it('ce que l’on apprend en venant facilite la suite, ou ouvre un choix', () => {
    const s = inside('puits-sec', 'avant');
    const bas = ROAD_EVENTS.find((e) => e.id === 'puits-sec')!.options.find((o) => o.id === 'bas')!;
    const dc = momentDc(s, bas);
    tryEvent(ctxOf(s), 'pierre');
    expect(road(s).event?.next).toBe('coeur');
    stepOn(ctxOf(s));
    expect(road(s).event?.at).toBe('coeur');
    expect(momentDc(s, bas)).toBe(dc - 3);
    expect(road(s).event?.marks).toBeUndefined();
    const t = inside('puits-sec', 'avant');
    tryEvent(ctxOf(t), 'piece');
    stepOn(ctxOf(t));
    const more = momentOf(t)?.options.find((o) => o.id === 'monnaie');
    expect(more).toBeDefined();
    const who = speakersOf(t)[0]!;
    endEvent(ctxOf(t), 'monnaie', who);
    expect(road(t).event?.note?.lines.length).toBeGreaterThan(0);
  });

  it('on ne pousse plus loin que depuis certains choix, et le temps se paie', () => {
    const s = inside('noces', 'coeur');
    tryEvent(ctxOf(s, 20), 'temoin');
    expect(road(s).event?.next).toBe('apres');
    const t = inside('noces', 'coeur');
    tryEvent(ctxOf(t), 'buffet');
    expect(road(t).event?.next).toBeUndefined();
    expect(stepOn(ctxOf(t))).toBe(false);
    const u = inside('pendu', 'avant');
    const lead = trip(u).lead;
    tryEvent(ctxOf(u), 'attendre');
    expect(trip(u).lead).toBe(lead - 1);
  });
});
