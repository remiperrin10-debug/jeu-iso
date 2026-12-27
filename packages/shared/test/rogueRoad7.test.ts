/** Rogue Road, lot 7 : trois actes, trois boss, affaiblis, Sourdine et Treize (27/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  ACTS,
  FINALE,
  GHOST_FX,
  HERO_ROADS,
  KITS,
  LEGS,
  MODULES,
  PURSUITS,
  ROAD_EVENTS,
  ROAD_KITS,
  VOICES,
  WORN_SHARE,
  ahead,
  blazeDice,
  carsOf,
  chiefOf,
  closeAct,
  convoyCars,
  convoyRound,
  convoyWatch,
  createRoadState,
  createRoller,
  die,
  drawTrip,
  driveProblem,
  eventProblem,
  evaluateStrike,
  ghostFrom,
  heroPointsOf,
  kitSpec,
  liftFallen,
  loseVehicle,
  maxHpOf,
  meets,
  midiMemory,
  moduleOn,
  nextAct,
  planNextAction,
  possibleEvents,
  pursuitOf,
  pursuitWon,
  swept,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, KitId, Stop, Trip, World } from '../src/index.ts';
import { applyDamage } from '../src/combat/core.ts';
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
const ctxOf = (s: GameState, die20 = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die20),
  events: [],
});
const fresh = (kit: KitId = 'ost', seed = 5): GameState => {
  let s = createRoadState(world, { seed, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec(kit), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
/** Devant ce boss (ou cette poursuite), au bout de l'acte. */
function facing(pursuit: string, s = fresh(), kind: Stop['kind'] = 'col'): GameState {
  const to = ahead(trip(s))[0] as Stop;
  Object.assign(to, { kind, pursuit });
  delete to.foot;
  let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  if (road(g).step === 'offer') g = apply(g, { type: 'roadAnswer', answer: 'refuse' }, world);
  return structuredClone(g);
}
const heroOf = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.id === s.survival?.heroId);
  if (!c) throw new Error('pas de héros');
  return c;
};
const mate = (s: GameState, id = 'bram'): Creature => {
  const c = s.creatures.find((x) => x.companion === id);
  if (!c) throw new Error('pas de recrue');
  return c;
};
const beastOf = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.id === s.survival?.heartId);
  if (!c) throw new Error('pas de bête');
  return c;
};

describe('Les trois actes', () => {
  it('chacun a sept étapes, son boss, et des poursuites qui existent', () => {
    for (const act of [1, 2, 3] as const) {
      const def = ACTS[act];
      for (const id of [def.boss, ...def.fights.flat(), ...def.sites.flat()])
        expect(
          PURSUITS.some((p) => p.id === id),
          id,
        ).toBe(true);
      for (let seed = 1; seed < 25; seed++) {
        const t = drawTrip(createRoller(seed), act);
        expect(new Set(t.stops.map((x) => x.leg)).size).toBe(LEGS);
        expect(t.stops.at(-1)?.pursuit).toBe(def.boss);
        // Personne n'est dans une impasse, et l'on ne descend pas là où il n'y a rien.
        for (const x of t.stops) {
          if (x.kind !== 'col') expect(x.next.length).toBeGreaterThan(0);
          if (x.kind === 'pied') expect(x.foot).toBeDefined();
          if (x.kind === 'chasse' || x.kind === 'arret') expect(x.pursuit).toBeDefined();
        }
      }
    }
  });

  it('au Miroir, une seule piste au troisième tronçon : Midi vous a trouvés', () => {
    const t = drawTrip(createRoller(3), 2);
    const leg = t.stops.filter((x) => x.leg === 3);
    expect(leg.map((x) => x.pursuit)).toEqual(['midi']);
  });

  it('l’entracte repose tout le monde, et l’on n’entre pas trop jeune', () => {
    const s = fresh();
    heroOf(s).hp = 3;
    mate(s).worn = 2;
    nextAct(ctxOf(s), true);
    expect(trip(s).act).toBe(2);
    expect(trip(s).lead).toBe(9);
    expect(heroOf(s).hp).toBe(maxHpOf(worldFor(world, s), heroOf(s)));
    expect(mate(s).worn).toBeUndefined();
    expect(road(s).market).toBeDefined();
    expect(s.survival?.pendingLevel).toBe(4);
  });

  it('chef vaincu : un trophée, puis l’acte suivant', () => {
    const s = facing('douane');
    const chief = chiefOf(s);
    if (!chief) throw new Error();
    const ctx = ctxOf(s);
    die(ctx, chief);
    convoyWatch(ctx);
    expect(road(s).trophy).toBe(true);
    expect(s.creatures.filter((c) => c.side === 'enemy' && !c.dead && !c.leftBehind)).toEqual([]);
    pursuitWon(ctx);
    expect(road(s).event?.id).toBe('trophee-1');
    const works = s.survival?.works?.points ?? 0;
    s.combat = null;
    let g = apply(s, { type: 'roadEvent', option: 'caisse' }, world);
    expect((g.survival?.works?.points ?? 0) - works).toBe(14);
    g = apply(g, { type: 'roadEvent' }, world);
    expect(trip(g).act).toBe(2);
    expect(road(g).site?.kind).toBe('entracte');
  });

  it('le bout de la Route : une fin toujours possible, les autres se méritent', () => {
    const s = fresh('vesper');
    trip(s).act = 3;
    closeAct(ctxOf(s), false);
    expect(road(s).event?.id).toBe(FINALE);
    const end = ROAD_EVENTS.find((e) => e.id === FINALE);
    if (!end) throw new Error();
    const open = (g: GameState): string[] =>
      end.options.filter((o) => meets(g, o.needs) && !eventProblem(g, o)).map((o) => o.id);
    road(s).fuel = 0;
    expect(open(s)).toEqual(['regarder']);
    road(s).flags = ['dieu-2'];
    road(s).rep = { eteints: 2 };
    road(s).fuel = 9;
    expect(open(s)).toEqual(['regarder', 'pousser', 'feu', 'ouvrir']);
    let g = apply(s, { type: 'roadEvent', option: 'pousser' }, world);
    g = apply(g, { type: 'roadEvent' }, world);
    expect(road(g).step).toBe('over');
    expect(road(g).report?.ending?.name).toBe('Le jour repart');
    expect(road(g).report?.ending?.hero).toBe(HERO_ROADS.vesper.last);
    expect(g.survival?.victory).toBe(true);
  });
});

describe('Un convoi ennemi', () => {
  it('quatre fourgons au sud, qu’on parcourt à pied une fois attelés', () => {
    const s = facing('douane');
    const cars = carsOf(s);
    expect(cars).toHaveLength(4);
    expect(cars.every((v) => v.side === 'south')).toBe(true);
    for (let i = 1; i < cars.length; i++) expect((cars[i]?.x ?? 0) - (cars[i - 1]?.x ?? 0)).toBe(7);
    expect(chiefOf(s)?.templateId).toBe('puits-directrice');
  });

  it('un module aide tous les siens tant qu’il tient ; pris, plus personne', () => {
    const s = facing('douane');
    const w = worldFor(world, s);
    const foe = s.creatures.find((c) => c.templateId === 'puits-arbaletrier');
    const hero = heroOf(s);
    if (!foe) throw new Error();
    const parts = (): string[] =>
      evaluateStrike(s, w, foe, hero, 'crossbow').modifierParts.map((p) => p.label);
    expect(parts()).toContain('viseurs');
    const car = carsOf(s).find((v) => v.module === 'attack');
    if (!car) throw new Error();
    // Vidé de ses gens, et l'un des nôtres dessus.
    for (const c of s.creatures)
      if (c.side === 'enemy' && c.pos.x >= car.x && c.pos.x < car.x + 7 && c.pos.y >= car.y)
        c.pos = { x: c.pos.x + 7, y: c.pos.y, layer: 0 };
    hero.pos = { x: car.x + 3, y: car.y + 1, layer: 0 };
    convoyWatch(ctxOf(s));
    expect(car.taken).toBe(true);
    expect(moduleOn(s, 'attack')).toBe(false);
    expect(parts()).not.toContain('viseurs');
  });

  it('l’infirmerie soigne à chaque round ; un fourgon perdu, les suivants se rattellent', () => {
    const s = facing('douane');
    const chief = chiefOf(s);
    if (!chief) throw new Error();
    chief.hp -= 20;
    const before = chief.hp;
    convoyRound(ctxOf(s), 2);
    expect(chief.hp).toBe(before + 5);
    const [a, b] = carsOf(s);
    if (!a || !b) throw new Error();
    const x = a.x;
    loseVehicle(ctxOf(s), a, 'se perd');
    expect(carsOf(s)).toHaveLength(3);
    expect(carsOf(s)[0]?.x).toBe(x);
  });

  it('le convoi d’avant est celui de la dernière défaite', () => {
    const s = fresh('grisk');
    expect(ghostFrom(s)).toBeNull();
    road(s).report = { result: 'lost', text: '', midi: '' };
    const ghost = ghostFrom(s);
    expect(ghost).toMatchObject({ hero: 'Grisk', wagons: ['plateau', 'dortoir', 'tour'] });
    expect(ghost?.recruits.map((r) => r.id)).toEqual(['bram', 'aldis']);
    const g = fresh();
    if (ghost) road(g).ghost = ghost;
    const f = facing('avant', g);
    expect(chiefOf(f)?.name).toBe('Grisk, de l’autre côté');
    expect(f.creatures.some((c) => c.side === 'enemy' && c.name.startsWith('Bram'))).toBe(true);
    expect(convoyCars(f).map((c) => c.fx)).toEqual([
      GHOST_FX.plateau,
      GHOST_FX.dortoir,
      GHOST_FX.tour,
    ]);
  });

  it('sans défaite, c’est le convoi de la légende, et ses prières privent d’héroïsme', () => {
    const f = facing('avant');
    expect(chiefOf(f)?.name).toMatch(/Cocher d’avant/);
    expect(moduleOn(f, 'doom')).toBe(true);
    const hero = heroOf(f);
    hero.heroPoints = 3;
    swept(ctxOf(f), hero);
    // Trois points, et aucun ne sert.
    expect(heroPointsOf(hero)).toBe(3);
    expect(hero.leftBehind).toBe(true);
  });

  it('chaque module dit son effet', () => {
    for (const fx of Object.values(GHOST_FX)) expect(MODULES[fx].effect).toBeTruthy();
  });
});

describe('Le rendez-vous du Miroir', () => {
  it('Midi se souvient, et chaque souvenir compte', () => {
    const s = fresh();
    expect(midiMemory(s)).toEqual([]);
    road(s).paid = true;
    road(s).rep = { cavaliers: 1 };
    road(s).total = {
      seen: [],
      unseen: ['a', 'b', 'c'],
      thrown: 0,
      lost: [],
      wagons: [],
      chariots: 9,
    };
    expect(midiMemory(s).map((m) => m.id)).toEqual(['paid', 'liked', 'chariots', 'unseen']);
    trip(s).act = 2;
    const f = facing('miroir', s);
    expect(road(f).extra).toBe(true);
    expect(road(f).zeal).toBe(3);
    expect(road(f).arrived).toContain('char-3');
  });

  it('le payer fait passer l’acte, sans trophée', () => {
    const s = fresh();
    trip(s).act = 2;
    const to = ahead(trip(s))[0] as Stop;
    Object.assign(to, { kind: 'col', pursuit: 'miroir' });
    let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
    expect(road(g).step).toBe('offer');
    g = apply(g, { type: 'roadAnswer', answer: 'accept' }, world);
    expect(road(g).step).toBe('halt');
    expect(trip(g).act).toBe(3);
    expect(road(g).vehicles).toHaveLength(1);
  });
});

describe('Affaibli plutôt que perdu', () => {
  it('une recrue tombée se relève avec un cinquième de PV maximum en moins', () => {
    const s = facing('meute', fresh(), 'chasse');
    const bram = mate(s);
    const full = maxHpOf(worldFor(world, s), bram);
    const ctx = ctxOf(s);
    applyDamage(ctx, bram, 999, false);
    expect(bram.dead).toBe(true);
    pursuitWon(ctx);
    expect(bram.dead).toBe(false);
    expect(bram.worn).toBe(1);
    expect(maxHpOf(ctx.world, bram)).toBe(Math.floor(full * (1 - WORN_SHARE)));
    expect(bram.hp).toBeGreaterThan(0);
    expect(road(s).gains?.join()).toMatch(/Affaibli/);
  });

  it('trois fois au plus ; le boss vaincu efface tout, seulement passé en efface une', () => {
    const s = fresh();
    const bram = mate(s);
    for (let i = 0; i < 5; i++) {
      bram.downed = true;
      liftFallen(ctxOf(s));
    }
    expect(bram.worn).toBe(3);
    const lucky = structuredClone(s);
    nextAct(ctxOf(s), false);
    expect(mate(s).worn).toBe(2);
    nextAct(ctxOf(lucky), true);
    expect(mate(lucky).worn).toBeUndefined();
  });

  it('un garde, lui, reste perdu', () => {
    const s = facing('meute', fresh(), 'chasse');
    const guard = s.creatures.find((c) => c.id === 'garde-2');
    if (!guard) throw new Error();
    const ctx = ctxOf(s);
    die(ctx, guard);
    pursuitWon(ctx);
    expect(s.creatures.some((c) => c.id === 'garde-2')).toBe(false);
  });
});

describe('Les héros sur la Route', () => {
  const ALL = [...KITS, ...ROAD_KITS];

  it('chacun a son passé, son mot de la fin, et deux événements qui se suivent', () => {
    for (const k of ALL) {
      expect(HERO_ROADS[k.id].story.length).toBeGreaterThan(60);
      expect(HERO_ROADS[k.id].last).toBeTruthy();
      const mine = ROAD_EVENTS.filter((e) => e.needs?.kit === k.id);
      expect(mine, k.id).toHaveLength(2);
      const s = fresh(k.id);
      const ids = (): string[] => possibleEvents(s).map((e) => e.id);
      expect(ids()).toContain(`${k.id}-1`);
      road(s).flags = [`origine-${k.id}`];
      expect(ids()).not.toContain(`${k.id}-2`);
      trip(s).act = 3;
      expect(ids()).toContain(`${k.id}-2`);
    }
  });

  it('une carte par pouvoir : identifiants uniques, deux variantes', () => {
    const ids = ALL.flatMap((k) => k.traits.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of ROAD_KITS) expect(k.traits).toHaveLength(8);
  });

  it('Sourdine : vu, il se relève à 1 PV ; seul, il meurt', () => {
    const s = facing('meute', fresh('sourdine'), 'chasse');
    const hero = heroOf(s);
    const foe = s.creatures.find((c) => c.side === 'enemy');
    if (!foe || !s.combat) throw new Error();
    s.combat.activeId = hero.id;
    s.combat.actionsLeft = 3;
    foe.pos = { x: hero.pos.x + 1, y: hero.pos.y, layer: 0 };
    expect(blazeDice(s, 0)).toBe(3);
    expect(blazeDice(s, 42)).toBe(7);
    const seen = apply(s, { type: 'ignite', creatureId: hero.id }, world);
    expect(heroOf(seen).hp).toBe(1);
    expect(heroOf(seen).dead).toBe(false);
    expect(seen.creatures.find((c) => c.id === foe.id)?.hp ?? 0).toBeLessThan(foe.hp);
    for (const c of s.creatures) if (c.companion) c.unconscious = true;
    const alone = apply(s, { type: 'ignite', creatureId: hero.id }, world);
    expect(heroOf(alone).dead).toBe(true);
  });

  it('Sourdine : tombé à 0 PV sous les yeux des siens, il s’allume tout seul, une fois par round', () => {
    const s = facing('meute', fresh('sourdine'), 'chasse');
    const hero = heroOf(s);
    applyDamage(ctxOf(s), hero, 999, false);
    expect(hero.hp).toBe(1);
    applyDamage(ctxOf(s), hero, 999, false);
    expect(hero.hp).toBe(0);
    expect(hero.unconscious).toBe(true);
  });

  it('Treize : un ordre de plus, sans action ni braise, et la moitié des blessures de la bête', () => {
    const s = facing('meute', fresh('treize'), 'chasse');
    const hero = heroOf(s);
    if (!s.combat) throw new Error();
    const beast = beastOf(s);
    const [h0, b0] = [hero.hp + hero.tempHp, beast.hp];
    applyDamage(ctxOf(s), beast, 25, false);
    // Solidité 5 : vingt points passent, partagés en deux.
    expect(b0 - beast.hp).toBe(10);
    expect(h0 - hero.hp - hero.tempHp).toBe(10);
    s.combat.activeId = hero.id;
    s.combat.actionsLeft = 3;
    road(s).fuel = 0;
    road(s).order = { round: s.combat.round, by: 'garde-1', kind: 'weave' };
    expect(driveProblem(s, hero, 'gallop')).toBeNull();
    const g = apply(s, { type: 'drive', creatureId: hero.id, order: 'gallop' }, world);
    expect(g.combat?.actionsLeft).toBe(3);
    expect(road(g).order?.kind).toBe('weave');
    expect(driveProblem(g, heroOf(g), 'brake')).toMatch(/déjà parlé/);
  });

  it('Cendre porte un éclat : Grand-Mère reste à part, et l’éclat brisé ne perd pas la partie', () => {
    const s = facing('meute', fresh('cendre'), 'chasse');
    const ember = s.creatures.find((c) => c.id === s.survival?.emberId);
    if (!ember) throw new Error();
    const [b0, e0] = [beastOf(s).hp, ember.hp + ember.tempHp];
    const hero = heroOf(s);
    const h0 = hero.hp;
    applyDamage(ctxOf(s), hero, 20, false);
    expect(h0 - hero.hp).toBe(10);
    expect(e0 - ember.hp - ember.tempHp).toBe(20);
    expect(beastOf(s).hp).toBe(b0);
    applyDamage(ctxOf(s), ember, 999, false);
    expect(ember.dead).toBe(true);
    const w = worldFor(world, s);
    expect(planNextAction(s, w)).toBeDefined();
    expect(road(s).step).toBe('chase');
  });
});

describe('Ce qui se dit aux haltes', () => {
  it('aucun échange deux fois, et toujours quelque chose au départ', () => {
    const s = fresh();
    expect(road(s).voice).toMatch(/^depart/);
    expect(new Set(VOICES.map((v) => v.id)).size).toBe(VOICES.length);
    for (const v of VOICES) expect(v.lines.length).toBeGreaterThanOrEqual(2);
  });
});

describe('L’ordinateur joue les boss jusqu’au bout', () => {
  for (const id of ['douane', 'miroir', 'avant'])
    it(
      id,
      () => {
        let s = fresh('ost', 11);
        trip(s).act = id === 'douane' ? 1 : id === 'miroir' ? 2 : 3;
        s = facing(id, s);
        let n = 0;
        while (road(s).step === 'chase' && n++ < 4000)
          s = apply(s, planNextAction(s, worldFor(world, s)), world);
        expect(road(s).step).not.toBe('chase');
        expect(pursuitOf(s)).toBeDefined();
      },
      60000,
    );
});
