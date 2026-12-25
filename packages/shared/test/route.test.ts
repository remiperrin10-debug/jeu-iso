/** Survie : la carte de route (région, brume, provisions, feu, lieux, trésor légendaire). */
import { describe, expect, it } from 'vitest';
import {
  LEGENDS,
  PLACES,
  PLACE_EVENTS,
  PROVISIONS_MAX,
  UNKNOWN_IDS,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  cursedDef,
  defaultHeroSpec,
  destinations,
  drawRegion,
  eventById,
  eventChoiceProblem,
  goldOf,
  itemById,
  newCreature,
  outcomeOf,
  prepareEvent,
  priceOf,
  SHOP,
  spreadFire,
  threatDef,
  travelCosts,
  waveRepelled,
  worldFor,
} from '../src/index.ts';
import type { GameState, LegendId, PlaceKind, Region, RegionPlace } from '../src/index.ts';
import { P, apply, creature, ctxOf, goOut, launchWave, settleAll } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const prepared = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];
const BOSSES_AT: Region['bosses'] = [{ wave: 5, ids: ['a', 'b', 'c'] }];

const region = (seed: number): Region => {
  const dice = createRoller(seed);
  return drawRegion((n) => dice.die(n), ['cor'], BOSSES_AT);
};

/** Run dont la vague `wave` vient d'être repoussée, récompense prise. */
function after(wave: number, seed = 5): GameState {
  const s = apply(
    createSurvivalState(world, { seed, setup: true }),
    { type: 'configureHero', spec: defaultHeroSpec(), prepared },
    world,
  );
  s.survival!.wave = wave;
  const ctx = ctxOf(worldFor(world, s), s, createRoller(seed));
  waveRepelled(ctx, `vague-${wave}`);
  ctx.s.survival!.pendingLevel = null;
  ctx.s.survival!.offer = null;
  return ctx.s;
}

/** La même run, un lieu de ce genre à portée de la base. */
function beside(kind: PlaceKind, wave = 1): { s: GameState; place: number } {
  const s = after(wave);
  const r = s.survival!.region!;
  const place = destinations(r)[0]!;
  r.places[place]!.kind = kind;
  delete r.places[place]!.extra;
  return { s, place };
}

describe('région', () => {
  it('trente lieux reliés, les mêmes sortes partout, un fragment par contrée', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = region(seed);
      expect(r.places).toHaveLength(31);
      const reached = new Set([0]);
      const queue = [0];
      while (queue.length)
        for (const n of r.places[queue.pop()!]!.links)
          if (!reached.has(n)) {
            reached.add(n);
            queue.push(n);
          }
      expect(reached.size).toBe(31);
      const count = (k: PlaceKind): number => r.places.slice(1).filter((p) => p.kind === k).length;
      for (const k of ['autel', 'repaire', 'marchand', 'campement', 'hameau', 'carriere'] as const)
        for (const land of [0, 1, 2])
          expect(r.places.slice(1).filter((p) => p.kind === k && p.land === land)).toHaveLength(1);
      expect([count('forge'), count('tour'), count('bibliotheque')]).toEqual([2, 2, 2]);
      expect([count('caveau'), count('inconnu')]).toEqual([2, 4]);
      const extras = r.places.filter((p) => p.extra);
      expect(
        extras
          .filter((p) => p.extra === 'fragment')
          .map((p) => p.land)
          .sort(),
      ).toEqual([0, 1, 2]);
      const keys = extras.filter((p) => p.extra === 'cle');
      expect(new Set(keys.map((p) => p.land)).size).toBe(2);
      expect(extras.filter((p) => p.extra === 'vivres')).toHaveLength(4);
      for (const p of r.places.filter((x) => x.ring === 1))
        expect(['autel', 'repaire', 'caveau']).not.toContain(p.kind);
      // Lisible : jamais deux lieux l'un sur l'autre, ni hors de la carte.
      for (const p of r.places) {
        expect(p.x).toBeGreaterThan(30);
        expect(p.x).toBeLessThan(970);
        expect(p.y).toBeGreaterThan(25);
        expect(p.y).toBeLessThan(595);
        for (const q of r.places)
          if (q.id > p.id) expect(Math.hypot(p.x - q.x, p.y - q.y), `${seed}`).toBeGreaterThan(52);
      }
    }
  });

  it('on voit les voisins, on entend parler de leurs voisins, le reste est dans la brume', () => {
    const r = region(3);
    const near = r.places[0]!.links;
    expect(near).toHaveLength(6);
    for (const p of r.places.slice(1)) {
      const heard = p.links.some((id) => near.includes(id));
      expect(p.seen).toBe(near.includes(p.id) ? 2 : heard ? 1 : 0);
    }
  });

  it('premier pas gratuit, un second lieu coûte deux provisions par pas', () => {
    const r = region(3);
    expect([...travelCosts(r).values()]).toEqual([0, 0, 0, 0, 0, 0]);
    const [a] = r.places[0]!.links;
    r.at = a!;
    r.places[a!]!.state = 'visited';
    // Repasser par la base : une provision.
    const other = r.places[0]!.links.find((id) => id !== a && !r.places[a!]!.links.includes(id))!;
    expect(travelCosts(r).get(other)).toBe(1);
    r.legs = 1;
    const next = r.places[a!]!.links.find((id) => id !== 0)!;
    expect(travelCosts(r).get(next)).toBe(2);
    expect(travelCosts(r).get(other)).toBe(4);
    r.legs = 2;
    expect(travelCosts(r).size).toBe(0);
  });

  it('le feu est annoncé une vague avant, et il reste toujours où aller', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const dice = createRoller(seed);
      const die = (n: number): number => dice.die(n);
      const r = region(seed);
      r.provisions = 0;
      spreadFire(r, die, 1);
      for (let wave = 2; wave <= 9; wave++) {
        // Une sortie, puis la vague.
        const go = destinations(r);
        expect(go.length).toBeGreaterThan(0);
        r.at = go[die(go.length) - 1]!;
        r.places[r.at]!.state = 'visited';
        const told = r.places.filter((p) => p.doomed && !p.state).map((p) => p.id);
        expect(told.length).toBeLessThanOrEqual(2);
        const burnt = spreadFire(r, die, wave).map((p) => p.id);
        expect(burnt).toEqual(told);
        if (wave < 5) expect(r.places.some((p) => p.doomed && p.extra === 'fragment')).toBe(false);
      }
      expect(r.places.filter((p) => p.state === 'burnt').length).toBeGreaterThan(6);
    }
  });
});

describe('sortie', () => {
  it('un événement en chemin, puis le lieu, puis la vague', () => {
    const { s, place } = beside('campement');
    let t = apply(s, { type: 'travel', place }, world);
    expect(PLACE_EVENTS.map((e) => e.id)).not.toContain(t.survival!.eventId);
    const road = eventById(t.survival!.eventId!)!;
    t = apply(t, { type: 'chooseEvent', index: road.choices.length - 1 }, world);
    expect(t.survival!.eventNote!.title).toBe(road.title);
    expect(t.survival!.eventId).toBe('lieu-campement');
    t = apply(t, { type: 'chooseEvent', index: 2 }, world);
    expect(t.survival!.eventId).toBeNull();
    expect(t.survival!.scars!.map((x) => x.id)).toEqual(expect.arrayContaining(['inspire']));
    expect(applyIntent(t, { type: 'nextWave' }, world).ok).toBe(true);
  });

  it('un second lieu change la prochaine vague, sans nouvel événement en chemin', () => {
    let s = goOut(after(1), world);
    const r = s.survival!.region!;
    r.provisions = 6;
    const next = destinations(r)[0]!;
    const cost = travelCosts(r).get(next)!;
    const { threat } = r.places[next]!;
    r.places[next]!.kind = 'forge';
    delete r.places[next]!.extra;
    s = apply(s, { type: 'travel', place: next }, world);
    expect(s.survival!.eventId).toBe('lieu-forge');
    expect(s.survival!.region!.provisions).toBe(6 - cost);
    expect(s.survival!.threats).toEqual([threat]);
    s = settleAll(s, world);
    expect(destinations(s.survival!.region!)).toEqual([]);
    expect(launchWave(s, world).survival!.threat).toEqual(threat);
  });

  it('un lieu de la brume, atteint par des ruines, a lui aussi sa menace', () => {
    const s = after(1);
    const r = s.survival!.region!;
    const outer = (p: RegionPlace): boolean => p.links.some((id) => r.places[id]!.ring === 2);
    const ruin = r.places.find((p) => p.id > 0 && p.ring === 1 && outer(p))!;
    ruin.state = 'burnt';
    const next = ruin.links.map((id) => r.places[id]!).find((p) => p.ring === 2)!;
    expect(next.seen).toBe(1);
    r.provisions = 6;
    const t = apply(s, { type: 'travel', place: next.id }, world);
    expect(t.survival!.threats).toHaveLength(1);
    expect(t.survival!.region!.places[next.id]!.seen).toBe(2);
  });

  it('refus : lieu trop loin, combat, événement en cours', () => {
    const s = after(1);
    const far = s.survival!.region!.places.find((p) => p.ring === 3)!.id;
    expect(applyIntent(s, { type: 'travel', place: far }, world).ok).toBe(false);
    expect(applyIntent(s, { type: 'travel', place: 0 }, world).ok).toBe(false);
    const [a, b] = destinations(s.survival!.region!);
    const t = apply(s, { type: 'travel', place: a! }, world);
    expect(applyIntent(t, { type: 'travel', place: b! }, world).ok).toBe(false);
  });

  it('autel : un pacte à prendre ou à refuser', () => {
    const { s, place } = beside('autel');
    let t = apply(s, { type: 'travel', place }, world);
    const road = eventById(t.survival!.eventId!)!;
    t = apply(t, { type: 'chooseEvent', index: road.choices.length - 1 }, world);
    expect(t.survival!.eventId).toBeNull();
    expect(t.survival!.pactOffer).toHaveLength(3);
    expect(applyIntent(t, { type: 'nextWave' }, world).ok).toBe(false);
    t = apply(t, { type: 'choosePact', index: 0 }, world);
    expect(t.survival!.pacts).toHaveLength(1);
  });

  it('une provision par vague, six au plus ; la clé et les vivres se ramassent', () => {
    const { s, place } = beside('forge');
    s.survival!.region!.places[place]!.extra = 'cle';
    let t = goOut(s, world, place);
    expect(t.survival!.region!.keys).toBe(1);
    const ctx = ctxOf(worldFor(world, t), t, createRoller(1));
    ctx.s.survival!.region!.provisions = 5;
    ctx.s.survival!.wave = 2;
    waveRepelled(ctx, 'vague-2');
    waveRepelled(ctx, 'vague-2');
    expect(ctx.s.survival!.region!.provisions).toBe(PROVISIONS_MAX);
    t = beside('forge').s;
    t.survival!.region!.places[place]!.extra = 'vivres';
    const had = t.survival!.region!.provisions;
    expect(goOut(t, world, place).survival!.region!.provisions).toBeGreaterThanOrEqual(had + 2);
  });

  it('la région se renouvelle après la dixième vague, provisions et clés gardées', () => {
    const s = after(9);
    s.survival!.endless = true;
    s.survival!.wave = 10;
    Object.assign(s.survival!.region!, { provisions: 5, keys: 2 });
    const ctx = ctxOf(worldFor(world, s), s, createRoller(1));
    waveRepelled(ctx, 'vague-10');
    const r = ctx.s.survival!.region!;
    expect(r).toMatchObject({ at: 0, provisions: 5, keys: 2, fragments: 0 });
    expect(r.bosses.map((b) => b.wave)).toEqual([15, 20]);
  });
});

describe('lieux', () => {
  it('chaque sorte de lieu a son événement, avec un dernier choix toujours possible', () => {
    for (const kind of Object.keys(PLACES) as PlaceKind[])
      if (kind !== 'autel' && kind !== 'inconnu')
        expect(eventById(`lieu-${kind}`), kind).toBeDefined();
    expect(UNKNOWN_IDS).toHaveLength(6);
    for (const e of PLACE_EVENTS) {
      const last = e.choices.at(-1)!;
      expect(last.cost ?? last.check ?? last.calm, e.id).toBeUndefined();
      for (const c of e.choices) {
        if (c.check) expect(c.failure, `${e.id} ${c.label}`).toBeDefined();
        for (const o of [c.success, c.failure, c.crit]) if (o?.item) itemById(o.item.id);
      }
    }
  });

  it('chaque choix s’applique, réussi ou raté', () => {
    for (const e of PLACE_EVENTS)
      e.choices.forEach((c, i) => {
        const seen = new Set<string>();
        for (let seed = 1; seed <= 1 || (c.check && seed <= 90 && seen.size < 2); seed++) {
          const s = after(3, 8);
          const w = worldFor(world, s);
          s.creatures.push({
            ...newCreature(world.templates['renfort-kael-3']!, 'kael', 'Kael', 'fortin', P(1, 1)),
            side: 'party',
            companion: 'kael',
          });
          const ctx = ctxOf(w, s, createRoller(seed));
          Object.assign(ctx.s.survival!.region!, { keys: 1, provisions: 3 });
          ctx.s.survival!.works!.points = 20;
          ctx.s.money = 50000;
          prepareEvent(ctx, e.id);
          ctx.s.rng = createRoller(seed).state;
          expect(eventChoiceProblem(ctx.s, c), `${e.id} ${c.label}`).toBeNull();
          let t = apply(ctx.s, { type: 'chooseEvent', index: i }, world);
          if (t.survival!.eventRoll) t = apply(t, { type: 'settleEvent', reroll: false }, world);
          if (c.stay) {
            expect(t.survival!.eventId).toBe(e.id);
            continue;
          }
          const note = t.survival!.eventNote!;
          const o = note.roll ? outcomeOf(c, note.roll.faces[note.roll.natural - 1]!) : c.success;
          expect(note.text).toBe(o.text);
          seen.add(note.text);
          const [a, b] = [ctx.s.survival!.region!, t.survival!.region!];
          expect(b.keys).toBe(a.keys + (o.key ?? 0) - (c.cost?.keys ?? 0));
          expect(b.provisions).toBe(a.provisions + (o.provisions ?? 0) - (c.cost?.provisions ?? 0));
          expect(t.survival!.relics ?? []).toHaveLength(o.relic ? 1 : 0);
          if (o.voucher) {
            const kael = SHOP.find((x) => x.id === 'renfort-lyra')!;
            expect(priceOf(t, kael)).toBe(priceOf(ctx.s, kael) / 2);
          }
          if (o.reveal)
            expect(b.places.filter((p) => p.seen === 2).length).toBeGreaterThan(
              a.places.filter((p) => p.seen === 2).length,
            );
        }
        if (c.check) expect(seen.size, `${e.id} ${c.label}`).toBeGreaterThan(1);
      });
  }, 120_000);

  it('marchand : on achète plusieurs articles, chacun une fois, puis on repart', () => {
    const s = after(3);
    const ctx = ctxOf(worldFor(world, s), s, createRoller(2));
    prepareEvent(ctx, 'lieu-marchand');
    ctx.s.money = 100000;
    const wares = ctx.s.survival!.eventGifts!.wares!;
    expect(wares).toHaveLength(3);
    expect(wares[0]!.reward.kind).toBe('relic');
    let t = apply(ctx.s, { type: 'chooseEvent', index: 0 }, world);
    expect(t.money).toBe(100000 - wares[0]!.price);
    expect(t.survival!.relics).toEqual([wares[0]!.reward.id]);
    expect(applyIntent(t, { type: 'chooseEvent', index: 0 }, world).ok).toBe(false);
    t = apply(t, { type: 'chooseEvent', index: 1 }, world);
    expect(t.money).toBe(100000 - wares[0]!.price - wares[1]!.price);
    t.money = 0;
    expect(applyIntent(t, { type: 'chooseEvent', index: 2 }, world).ok).toBe(false);
    expect(apply(t, { type: 'chooseEvent', index: 3 }, world).survival!.eventId).toBeNull();
  });

  it('Challenger : pas de vrai repos au campement', () => {
    const s = after(2);
    const [sleep] = eventById('lieu-campement')!.choices;
    expect(eventChoiceProblem(s, sleep!)).toBeNull();
    s.survival!.settings = { light: 'night', ruined: false, fog: false, challenger: true };
    expect(eventChoiceProblem(s, sleep!)).not.toBeNull();
  });
});

describe('trésor légendaire', () => {
  it('le troisième fragment le donne', () => {
    const { s, place } = beside('forge');
    const r = s.survival!.region!;
    r.places[place]!.extra = 'fragment';
    r.fragments = 1;
    expect(goOut(s, world, place).survival!.legends ?? []).toEqual([]);
    r.fragments = 2;
    expect(goOut(s, world, place).survival!.legends).toEqual([r.treasure]);
  });

  it('chacun fait ce qu’il annonce', () => {
    const with_ = (id: LegendId): GameState => {
      const s = after(2);
      s.survival!.legends = [id];
      return s;
    };
    expect(Object.keys(LEGENDS)).toHaveLength(6);
    const plain = after(2);
    const def = threatDef(3, null);
    expect(cursedDef(with_('cor'), 3, def).budget).toBe(
      Math.round(def.budget * (cursedDef(plain, 3, { ...def, budget: 1e6 }).budget / 1e6) * 0.8),
    );
    expect(goldOf(with_('cassette'), 4)).toBe(goldOf(plain, 4) * 1.5);
    expect(priceOf(with_('cassette'), SHOP[0]!)).toBeLessThan(priceOf(plain, SHOP[0]!));
    const { heroId, heartId } = plain.survival!;
    const crown = launchWave(with_('couronne'), world);
    expect(creature(crown, heroId).tempHp).toBe(10);
    expect(creature(crown, heroId).edge).toMatchObject({ attack: 1 });
    expect(creature(launchWave(with_('egide'), world), heartId).tempHp).toBe(40);
    expect(creature(launchWave(with_('calice'), world), heroId).heroPoints).toBe(3);
    const foes = launchWave(with_('etendard'), world).creatures.filter((c) => c.side === 'enemy');
    expect(foes.some((c) => c.frightened === 2)).toBe(true);
  });
});
