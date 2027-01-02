/** Rogue Riders, lot 6 : factions, événements en chemin, histoires qui se suivent (27/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  FACTIONS,
  FACTION_IDS,
  PURSUITS,
  ROAD_EVENTS,
  TALES,
  WAGONS,
  ahead,
  aidFor,
  applyFx,
  applyIntent,
  climbers,
  createRoadState,
  eventProblem,
  fxLines,
  grudgeFoes,
  kitSpec,
  meets,
  momentOf,
  possibleEvents,
  guardProblem,
  offerGold,
  repairHp,
  speakersOf,
  tryEvent,
  wagonPrice,
  wagonsOf,
  worldFor,
  pursuitOf,
} from '../src/index.ts';
import type { Ctx, FactionId, GameState, Stop, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const ctxOf = (s: GameState, die = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die),
  events: [],
});
const fresh = (seed = 5, calm = true): GameState => {
  let s = createRoadState(world, { seed, calm });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
/** Devant cet événement, avec tout ce qu'il faut pour chaque choix. */
function facing(id: string): GameState {
  const s = fresh();
  const r = road(s);
  r.event = { id, at: 'coeur' };
  r.step = 'event';
  if (r.trip) r.trip.lead = 9;
  if (s.survival?.works) s.survival.works = { ...s.survival.works, points: 30 };
  return s;
}
const points = (s: GameState): number => s.survival?.works?.points ?? 0;
/** En route vers la première étape, transformée. */
function heading(s: GameState, look: Partial<Stop>): GameState {
  const trip = road(s).trip;
  const to = trip ? ahead(trip)[0] : undefined;
  if (!to) throw new Error('pas de carte');
  delete to.pursuit;
  delete to.foot;
  delete to.way;
  Object.assign(to, look);
  return apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
}
const chase = (s: GameState, id: string): GameState => {
  const p = PURSUITS.find((x) => x.id === id);
  return heading(s, { kind: p?.scene ? 'arret' : 'chasse', pursuit: id });
};

describe('Les événements, tels qu’ils sont écrits', () => {
  it('une quarantaine, sans doublon, avec des choix distincts', () => {
    expect(ROAD_EVENTS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(ROAD_EVENTS.map((e) => e.id)).size).toBe(ROAD_EVENTS.length);
    for (const e of ROAD_EVENTS) {
      expect(e.options.length, e.id).toBeGreaterThanOrEqual(2);
      expect(new Set(e.options.map((o) => o.id)).size, e.id).toBe(e.options.length);
      for (const o of e.options) if (o.check) expect(o.ko, `${e.id}/${o.id}`).toBeDefined();
    }
  });

  it('on n’est jamais coincé, même sans une pièce et la nuit sur les talons', () => {
    for (const e of ROAD_EVENTS)
      for (const at of ['avant', 'coeur', 'apres'] as const) {
        if (at !== 'coeur' && !(at === 'avant' ? e.walk?.before : e.walk?.after)) continue;
        const s = facing(e.id);
        const r = road(s);
        r.event = { id: e.id, at };
        s.money = 0;
        if (r.trip) r.trip.lead = 1;
        if (s.survival?.works) s.survival.works = { ...s.survival.works, points: 0 };
        expect(
          momentOf(s)?.options.some((o) => !eventProblem(s, o)),
          `${e.id}/${at}`,
        ).toBe(true);
      }
  });

  it('chaque histoire a son début, et chaque suite peut être atteinte', () => {
    const set = new Set(
      ROAD_EVENTS.flatMap((e) =>
        e.options.flatMap((o) => [o.ok.flag, o.ko?.flag].filter((f) => f !== undefined)),
      ),
    );
    for (const e of ROAD_EVENTS) if (e.needs?.flag) expect(set.has(e.needs.flag), e.id).toBe(true);
    for (const tale of Object.keys(TALES)) {
      const list = ROAD_EVENTS.filter((e) => e.tale === tale);
      expect(list.length, tale).toBeGreaterThanOrEqual(3);
      expect(
        list.some((e) => !e.needs?.flag),
        tale,
      ).toBe(true);
    }
  });

  it('tous les effets s’appliquent, réussis ou ratés', () => {
    for (const e of ROAD_EVENTS)
      for (const o of e.options)
        for (const fx of [o.ok, o.ko]) {
          if (!fx) continue;
          const s = facing(e.id);
          const who = speakersOf(s)[0];
          if (!who) throw new Error();
          applyFx(ctxOf(s, 1), road(s), fx, who);
          expect(who.hp, e.id).toBeGreaterThan(0);
          expect(road(s).trip?.lead ?? 0, e.id).toBeGreaterThan(0);
        }
  });
});

describe('En chemin', () => {
  it('une aventure attend en chemin, puis le combat de la piste', () => {
    {
      const s = heading(fresh(3, false), {
        kind: 'chasse',
        pursuit: 'meute',
        way: { kind: 'lieu', land: 'piste', event: 'puits-sec' },
      });
      expect(road(s).step).toBe('event');
      let on = s;
      let clicks = 0;
      let choices = 0;
      while (road(on).step === 'event' && clicks++ < 20) {
        const now = momentOf(on);
        const o = now?.options.find((x) => !eventProblem(on, x));
        if (road(on).event?.note || now?.options.length === 0) {
          on = apply(on, { type: 'roadEvent' }, world);
          continue;
        }
        if (!o) throw new Error();
        expect(applyIntent(on, { type: 'roadEvent' }, world).ok).toBe(false);
        on = apply(on, { type: 'roadEvent', option: o.id }, world);
        if (road(on).fate) on = apply(on, { type: 'roadFate', reroll: false }, world);
        choices++;
        expect(road(on).event?.note?.text).toBeTruthy();
        expect(applyIntent(on, { type: 'roadEvent', option: o.id }, world).ok).toBe(false);
      }
      expect(choices).toBeGreaterThanOrEqual(2);
      expect(clicks).toBeLessThanOrEqual(9);
      expect(road(on).tales).toHaveLength(1);
      expect(['salvo', 'halt']).toContain(road(on).step);
      expect(road(on).event).toBeUndefined();
      // Quelqu'un demande à monter : on répond, puis on repart au combat.
      if (road(on).step === 'halt')
        on = apply(on, { type: 'roadHalt', act: { do: 'leave' } }, world);
      expect(road(on).step).toBe('salvo');
      expect(pursuitOf(on).id).toBe('meute');
    }
  });

  it('jamais deux fois le même, et la suite vient après le début', () => {
    const s = facing('jumeau-1');
    expect(possibleEvents(s).some((e) => e.id === 'jumeau-2')).toBe(false);
    tryEvent(ctxOf(s), 'ignorer');
    const next = possibleEvents(s).map((e) => e.id);
    expect(next).not.toContain('jumeau-1');
    expect(next).toContain('jumeau-2');
  });

  it('un wagon ou un passager ouvre des choix de plus', () => {
    const s = facing('puits-sec');
    const o = ROAD_EVENTS.find((e) => e.id === 'puits-sec')?.options.find(
      (x) => x.id === 'citerne',
    );
    if (!o) throw new Error();
    const has = wagonsOf(s).some((w) => w.kind === 'citerne');
    expect(meets(s, o.needs)).toBe(has);
    road(s).vehicles = road(s).vehicles.map((v) => (v.kind === 'citerne' ? { ...v, hp: 0 } : v));
    expect(meets(s, o.needs)).toBe(false);
    expect(eventProblem(s, o)).not.toBeNull();
  });

  it('un wagon d’occasion rejoint le convoi à moitié de ses PV', () => {
    const s = facing('huit-2');
    const n = wagonsOf(s).length;
    tryEvent(ctxOf(s, 1), 'rendre');
    expect(wagonsOf(s)).toHaveLength(n + 1);
    const w = wagonsOf(s).at(-1);
    expect(w?.hp).toBe(Math.ceil((w?.hpMax ?? 0) / 2));
  });

  it('un ennemi de plus au prochain combat, une seule fois', () => {
    const s = fresh();
    road(s).trouble = true;
    const plain = chase(fresh(), 'pillards');
    const g = chase(s, 'pillards');
    expect(grudgeFoes(g)).toBe(grudgeFoes(plain) + 1);
    const foes = (x: GameState): number => x.creatures.filter((c) => c.side === 'enemy').length;
    const a = apply(plain, { type: 'roadApproach', choice: 'battre' }, world);
    const b = apply(g, { type: 'roadApproach', choice: 'battre' }, world);
    expect(foes(b)).toBe(foes(a) + 1);
    expect(road(b).trouble).toBeUndefined();
  });

  it('chaque effet est écrit, la suite d’une histoire aussi', () => {
    expect(fxLines({ text: '', also: ['eteints', -1], guard: true })).toEqual([
      ['Éteints −1', false],
      ['Un garde', true],
    ]);
    expect(fxLines({ text: '', flag: 'huit-1' })).toEqual([['L’histoire continue', true]]);
    expect(fxLines({ text: '', flag: 'huit-3' })).toEqual([]);
  });
});

describe('Les cinq factions', () => {
  const rep = (f: FactionId, n: number, s = fresh()): GameState => {
    road(s).rep = { [f]: n };
    return s;
  };

  it('la Compagnie tient le prix des wagons', () => {
    expect(wagonPrice(rep('compagnie', 1), 'forge')).toBe(WAGONS.forge.cost - 1);
    expect(wagonPrice(fresh(), 'forge')).toBe(WAGONS.forge.cost);
    expect(wagonPrice(rep('compagnie', -3), 'forge')).toBe(WAGONS.forge.cost + 1);
  });

  it('les Dételés baissent le prix des mercenaires, ou volent une pièce', () => {
    const man = { kind: 'man', id: 'garde-archer' } as const;
    expect(offerGold(rep('deteles', 1), man)).toBe(offerGold(fresh(), man) - 5);
    const s = rep('deteles', -2);
    if (s.survival?.works) s.survival.works = { ...s.survival.works, points: 10 };
    expect(points(heading(s, { kind: 'gisement' }))).toBe(9);
  });

  it('les Ferrailleurs réparent mieux', () => {
    expect(repairHp(rep('ferrailleurs', 1))).toBe(repairHp(fresh()) + 5);
  });

  it('les Éteints montent plus ou moins nombreux, la nuit', () => {
    const at = (n: number): number => climbers(rep('eteints', n), 1).length;
    expect(at(1)).toBe(at(0) - 1);
    expect(at(-1)).toBe(at(0) + 1);
  });

  it('les Cavaliers : Midi se contente de braise, ou un char de plus', () => {
    // Le char arrive en cours de poursuite : chaque poursuite de jour en prévoit un.
    for (const p of PURSUITS)
      if (!p.scene && !p.dark)
        expect(
          p.arrivals.some((a) => a.extra),
          p.id,
        ).toBe(true);
    const extra = (n: number): boolean => !!chase(rep('cavaliers', n), 'ornieres').road?.extra;
    expect(extra(-2)).toBe(true);
    expect(extra(-1)).toBe(false);
  });

  it('un allié vient aider dans un combat difficile, une fois, jamais contre les siens', () => {
    const hard = (s: GameState): GameState => chase(s, 'barrage');
    const s = rep('deteles', 2);
    const g = hard(s);
    expect(aidFor(g)).toBe('deteles');
    expect(aidFor(hard(rep('compagnie', 3)))).toBeNull();
    const fight = apply(g, { type: 'roadApproach', choice: 'forcer' }, world);
    const helpers = fight.creatures.filter((c) => c.helper);
    expect(helpers).toHaveLength(FACTIONS.deteles.aid.length);
    expect(helpers.every((c) => c.side === 'party' && c.npcAlly)).toBe(true);
    expect(road(fight).aided).toEqual(['deteles']);
    // Ils ne comptent pas parmi vos gardes.
    expect(guardProblem(fight)).toBe(guardProblem(g));
  });

  it('chaque faction dit ce qu’elle change, et ses alliés existent', () => {
    for (const id of FACTION_IDS) {
      const f = FACTIONS[id];
      for (const t of [f.liked, f.allied, f.disliked, f.hated]) expect(t).toMatch(/\.$/);
      for (const a of f.aid) expect(world.templates[a], a).toBeDefined();
    }
  });
});
