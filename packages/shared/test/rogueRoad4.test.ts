/** Rogue Road, lot 4 : les rencontres à l'arrêt (27/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  DECK,
  PURSUITS,
  ROAD_MAP,
  SCENES,
  WORK_DC,
  ahead,
  applyIntent,
  choiceProblem,
  convoyEnd,
  createRoadState,
  driveProblem,
  groundNow,
  isValidStep,
  kitSpec,
  onDeck,
  planNextAction,
  pushPath,
  repOf,
  rollProblem,
  sceneOf,
  shortestPathTree,
  siteAct,
  siteProblem,
  stageOf,
  strandedOf,
  wagonInReach,
  wagonsOf,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, SceneId, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const IDS = Object.keys(SCENES) as SceneId[];
const FIGHT: Readonly<Record<SceneId, string>> = {
  gue: 'tenir',
  defile: 'forcer',
  barrage: 'forcer',
  pillards: 'battre',
  sauvetage: 'aider',
  pillage: 'attaquer',
  veillee: 'passer',
};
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
/** Devant la rencontre. */
function before(id: SceneId, seed = 5): GameState {
  let s = createRoadState(world, { seed, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
  s = apply(s, { type: 'roadDepart' }, world);
  const to = road(s).trip
    ? ahead(road(s).trip as NonNullable<typeof s.road>['trip'] & object)[0]
    : undefined;
  if (!to) throw new Error();
  to.kind = 'arret';
  to.pursuit = id;
  return apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
}
const pick = (s: GameState, choice: string): GameState =>
  apply(s, { type: 'roadApproach', choice }, world);
const fight = (id: SceneId): GameState => pick(before(id), FIGHT[id]);
const who = (s: GameState, id: string): Creature => {
  const c = s.creatures.find((x) => x.id === id || x.companion === id);
  if (!c) throw new Error(`pas de ${id}`);
  return c;
};
const hero = (s: GameState): Creature => who(s, s.survival?.heroId ?? '');
const turnOf = (s: GameState, c: Creature): void => {
  if (!s.combat) throw new Error('pas de combat');
  Object.assign(s.combat, { activeId: c.id, actionsLeft: 3, attacksThisTurn: 0, turnFresh: true });
};

describe('Le terrain autour du convoi', () => {
  it('relie chaque objectif et chaque arrivée au plancher du convoi, à pied', () => {
    for (const id of IDS) {
      const s = before(id);
      const index = worldFor(world, s).maps[ROAD_MAP];
      const ground = groundNow(s);
      if (!index || !ground) throw new Error(id);
      const bench = { x: 6, y: 10, layer: 0 as const };
      const tree = shortestPathTree(index, bench, {});
      const reach = (x: number, y: number): boolean =>
        [-1, 0, 1].some((dx) =>
          [-1, 0, 1].some((dy) =>
            index.cellsAt(x + dx, y + dy).some((c) => Number.isFinite(tree.costTo(c))),
          ),
        );
      for (const p of [...ground.spots, ...ground.folk])
        expect(reach(p.x, p.y), `${id} ${p.x},${p.y}`).toBe(true);
    }
  });

  it('un marchepied par wagon ouvert, et les planchers à leur hauteur', () => {
    const s = before('pillards');
    const index = worldFor(world, s).maps[ROAD_MAP];
    if (!index) throw new Error();
    const steps = index.def.cells.filter((c) => c.stairs && (c.y === 7 || c.y === 12));
    // Le siège, le Plateau et la Tour, de chaque côté ; le Dortoir a des parois.
    expect(steps).toHaveLength(6);
    for (const c of steps) {
      const deck = index.cellAt(c.x, c.y === 7 ? 8 : 11, 0);
      expect(deck?.z).toBe(DECK);
      expect(deck && isValidStep(index, c, deck)).toBe(true);
    }
  });

  it('disparaît avec la rencontre', () => {
    const s = pick({ ...before('pillards') }, 'troc');
    const index = worldFor(world, s).maps[ROAD_MAP];
    expect(road(s).scene).toBeUndefined();
    expect(index?.cellAt(20, 15, 0)?.walkable).toBe(false);
    expect(road(s).step).toBe('halt');
    expect(road(s).site?.kind).toBe('passage');
  });
});

describe('Avant : ce que l’on choisit', () => {
  it('chaque rencontre se refuse ou se contourne, sauf à y mettre le prix', () => {
    for (const id of IDS) {
      const scene = SCENES[id];
      expect(
        scene.choices.some((c) => c.leads === 'pass' && !c.friend),
        id,
      ).toBe(true);
      expect(
        scene.choices.some((c) => c.id === FIGHT[id] && c.leads === 'fight'),
        id,
      ).toBe(true);
      expect(PURSUITS[stageOf(id)]?.scene).toBe(id);
    }
  });

  it('payer coûte ce qui est écrit, et la faction s’en souvient', () => {
    const s = before('gue');
    const had = s.survival?.works?.points ?? 0;
    const g = pick(s, 'don');
    expect(g.survival?.works?.points).toBe(had - 5);
    expect(repOf(g, 'deteles')).toBe(1);
    expect(road(g).trip?.wins).toBe(0);
  });

  it('un ami passe sans payer, un inconnu non', () => {
    const s = before('pillards');
    const friend = SCENES.pillards.choices.find((c) => c.friend);
    if (!friend) throw new Error();
    expect(choiceProblem(s, friend)).toMatch(/Ferrailleurs/);
    road(s).rep = { ferrailleurs: 1 };
    expect(choiceProblem(s, friend)).toBeNull();
  });

  it('une faction fâchée vient plus nombreuse', () => {
    const count = (rep: number): number => {
      const s = before('pillards');
      road(s).rep = { ferrailleurs: rep };
      return pick(s, 'battre').creatures.filter((c) => c.side === 'enemy').length;
    };
    expect(count(-2)).toBe(count(0) + 2);
  });

  it('attaquer un campement laisse une trace', () => {
    expect(repOf(fight('pillage'), 'compagnie')).toBe(-2);
  });
});

describe('À l’arrêt', () => {
  it('pas de rênes, pas d’attelage : la carte et les wagons restent', () => {
    const s = fight('gue');
    expect(driveProblem(s, who(s, 'garde-1'), 'steady')).toMatch(/arrêt/);
    expect(wagonsOf(s)).toHaveLength(3);
    expect(s.combat).not.toBeNull();
  });

  it('pousser quelqu’un du plancher le fait tomber au sol, pas disparaître', () => {
    const s = fight('pillards');
    const me = who(s, 'bram');
    const foe = s.creatures.find((c) => c.side === 'enemy');
    if (!foe) throw new Error();
    me.pos = { x: 11, y: 10, layer: 0 };
    foe.pos = { x: 11, y: 11, layer: 0 };
    s.creatures = s.creatures.filter((c) => c === me || c === foe || c.side === 'party');
    const w = worldFor(world, s);
    expect(pushPath(s, w, me, foe, 5).over).toBe(true);
  });

  it('un Détrousseur vole, puis s’enfuit ; abattu, il rend tout', () => {
    const s = fight('gue');
    const thief = s.creatures.find((c) => c.job === 'thief');
    if (!thief) throw new Error();
    const had = s.survival?.works?.points ?? 0;
    thief.pos = { x: 11, y: 11, layer: 0 };
    turnOf(s, thief);
    let g = apply(s, { type: 'siteAct', creatureId: thief.id, act: 'steal' }, world);
    expect(g.survival?.works?.points).toBe(had - 2);
    const him = who(g, thief.id);
    expect(him.carries).toEqual({ works: 2, fuel: 0 });
    him.hp = 0;
    him.dead = true;
    turnOf(g, who(g, 'bram'));
    g = apply(g, { type: 'dropProne', creatureId: who(g, 'bram').id }, world);
    expect(g.survival?.works?.points).toBe(had);
  });

  it('un Démonteur abîme un wagon depuis le sol', () => {
    const s = fight('pillards');
    const d = s.creatures.find((c) => c.job === 'wrecker');
    if (!d) throw new Error();
    d.pos = { x: 9, y: 12, layer: 0 };
    const w = wagonInReach(s, d.pos);
    expect(w?.kind).toBe('plateau');
    const hp = w?.hp ?? 0;
    siteAct(ctxOf(s, 8), d, 'sabotage');
    expect(w?.hp).toBeLessThan(hp);
  });

  it('l’éboulis se dégage à l’Athlétisme, puis on repart, héros à bord', () => {
    const s = fight('defile');
    const me = who(s, 'bram');
    me.pos = { x: 1, y: 7, layer: 0 };
    expect(siteProblem(s, me, 'work')).toBeNull();
    const need = SCENES.defile.need;
    road(s).scene = { id: 'defile', done: need - 1, gone: [] };
    expect(rollProblem(s)).toMatch(/fermé/);
    turnOf(s, me);
    // Un 10 : Bram (+11) passe le DD.
    expect(10 + 11).toBeGreaterThanOrEqual(WORK_DC);
    siteAct(ctxOf(s, 10), me, 'work');
    const g = apply(s, { type: 'dropProne', creatureId: me.id }, world);
    expect(road(g).scene?.open).toBe(true);
    expect(rollProblem(g)).toBeNull();
    // Bram n'est pas remonté : il reste.
    expect(strandedOf(g).map((c) => c.id)).toEqual([me.id]);
    const over = apply(g, { type: 'rollAway', creatureId: me.id }, world);
    expect(road(over).step).toBe('halt');
    // Lot 7 : il rattrape le convoi, affaibli.
    expect(who(over, 'bram')).toMatchObject({ dead: false, worn: 1 });
    expect(repOf(over, 'deteles')).toBe(-1);
  });

  it('les rescapés courent une fois dégagés, et chacun rapporte', () => {
    const s = fight('sauvetage');
    const folk = s.creatures.filter((c) => c.pinned);
    expect(folk).toHaveLength(3);
    const one = folk[0] as Creature;
    const me = who(s, 'bram');
    me.pos = { x: one.pos.x - 1, y: one.pos.y, layer: 0 };
    turnOf(s, me);
    let g = apply(s, { type: 'siteAct', creatureId: me.id, act: 'free' }, world);
    const run = who(g, one.id);
    expect(run.pinned).toBeUndefined();
    turnOf(g, run);
    const w = worldFor(world, g);
    const plan = planNextAction(g, w);
    expect(plan.type).toBe('stride');
    run.pos = { x: convoyEnd(g) - 1, y: 9, layer: 0 };
    const h = who(g, 'aldis');
    turnOf(g, h);
    g = apply(g, { type: 'dropProne', creatureId: h.id }, world);
    expect(road(g).scene?.done).toBe(1);
    expect(road(g).scene?.open).toBe(true);
  });

  it('un campement endormi se lève à la première caisse prise', () => {
    const s = fight('pillage');
    expect(s.creatures.filter((c) => c.job === 'holder').length).toBeGreaterThan(0);
    const spot = groundNow(s)?.spots[0];
    const me = hero(s);
    if (!spot) throw new Error();
    me.pos = { x: spot.x, y: spot.y - 1, layer: 0 };
    turnOf(s, me);
    const g = apply(s, { type: 'siteAct', creatureId: me.id, act: 'grab' }, world);
    expect(road(g).scene?.alarm).toBe(1);
    expect(g.creatures.some((c) => c.job === 'holder')).toBe(false);
    expect(worldFor(world, g).maps[ROAD_MAP]?.cellAt(spot.x, spot.y, 0)?.walkable).toBe(true);
    expect(rollProblem(g)).toMatch(/à bord/);
    expect(onDeck(g, { x: convoyEnd(g) + 1, y: 9 })).toBe(false);
  });

  it('l’ordinateur joue chacune jusqu’au bout sans se bloquer', () => {
    for (const id of IDS) {
      let s = fight(id);
      let n = 0;
      while (road(s).step === 'chase' && n++ < 5000) {
        const r = applyIntent(s, planNextAction(s, worldFor(world, s)), world);
        if (!r.ok) throw new Error(`${id} : ${r.message}`);
        s = r.state;
      }
      expect(['halt', 'over'], id).toContain(road(s).step);
      if (road(s).step === 'halt') expect(sceneOf(s)).toBeUndefined();
    }
  }, 60000);
});
