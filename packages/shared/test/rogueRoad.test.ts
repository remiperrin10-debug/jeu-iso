/** Rogue Riders, lot 1 : véhicules, chutes, rênes, Mèches, obstacles (27/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  BENCH_X,
  FOE_GROUP,
  MIDI_ID,
  ROADSIDE,
  ROAD_MAP,
  SLOTS,
  BOARD_DC,
  applyDamage,
  applyIntent,
  archSoon,
  pursuitOf,
  awaitsOrder,
  chariotsOf,
  FERRAILLE_PRICE,
  createRoadState,
  driveProblem,
  evaluateStrike,
  fuseCells,
  fuseOf,
  hookInReach,
  hopPlan,
  kitSpec,
  leapTargets,
  newCreature,
  orderForecast,
  orderQuality,
  pilotProblem,
  pilotOf,
  planNextAction,
  pushPath,
  roadRound,
  seedState,
  swept,
  vehicleAt,
  wagonsOf,
  weaveDc,
  witnessesOf,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, RoadVehicle, World } from '../src/index.ts';
import { P, apply, arenaWorld, creature } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);

/** À la veille du départ, avec Bram et Aldis. */
function crewed(seed = 5): GameState {
  // « La Route de Midi », la poursuite du lot 1 : la deuxième d'une partie.
  let s = createRoadState(world, { seed, stage: 1 });
  s = apply(s, { type: 'configureHero', spec: kitSpec('ost'), prepared: [] }, world);
  return apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
}
function chase(seed = 5): GameState {
  const s = apply(crewed(seed), { type: 'roadDepart' }, world);
  return apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
}
const char = (s: GameState, id: string): RoadVehicle => {
  const v = s.road?.vehicles.find((x) => x.id === id);
  if (!v) throw new Error(`pas de véhicule ${id}`);
  return v;
};
/** C'est à `id` de jouer, avec trois actions. */
function turnOf(s: GameState, id: string): GameState {
  if (!s.combat) throw new Error('pas de combat');
  Object.assign(s.combat, { activeId: id, actionsLeft: 3, attacksThisTurn: 0, turnFresh: true });
  return s;
}
function ctxOf(s: GameState, die = 10): Ctx {
  return { s, world: worldFor(world, s), dice: constantRoller(die), events: [] };
}
/** Joue le début du round `round`. */
function round(s: GameState, n: number, die = 10): Ctx {
  if (s.combat) s.combat.round = n;
  if (s.road) s.road.order = { round: n - 1, by: 'garde-1', kind: 'steady' };
  const ctx = ctxOf(s, die);
  roadRound(ctx);
  return ctx;
}
const attackId = (s: GameState, c: Creature): string =>
  worldFor(world, s).templates[c.templateId]?.attacks[0]?.weaponId ?? '';
const hero = (s: GameState): Creature => creature(s, s.survival?.heroId ?? '');

describe('le convoi', () => {
  it('ses wagons sont des morceaux de carte posés sur le vide', () => {
    const s = crewed();
    const index = worldFor(world, s).maps[ROAD_MAP];
    expect(index?.cellAt(9, 9, 0)?.walkable).toBe(true);
    expect(index?.cellAt(9, 6, 0)?.walkable).toBe(false);
    // La route seule, elle, n'a pas de wagon ; et une composition ne se fait pas deux fois.
    expect(world.maps[ROAD_MAP]?.cellAt(9, 9, 0)?.walkable).toBe(false);
    expect(worldFor(world, structuredClone(s)).maps[ROAD_MAP]).toBe(index);
    expect(worldFor(worldFor(world, s), s).maps[ROAD_MAP]).toBe(index);
  });
  it('on va de Grand-Mère à la Tour à pied', () => {
    const s = crewed();
    const r = applyIntent(
      s,
      { type: 'move', characterId: 'bram', path: [creature(s, 'bram').pos] },
      world,
    );
    expect(r.ok).toBe(false);
    expect(wagonsOf(s).map((w) => w.kind)).toEqual(['plateau', 'dortoir', 'tour']);
    expect(creature(s, 'garde-1').pos.x).toBe(BENCH_X);
  });
  it('quatre Riders, ou un Rider inconnu : refusé', () => {
    const s = crewed();
    const four = { type: 'roadCrew' as const, companions: ['bram', 'aldis', 'kael', 'lyra'] };
    expect(applyIntent(s, four, world).ok).toBe(false);
    expect(applyIntent(s, { type: 'roadCrew', companions: ['isaure'] }, world).ok).toBe(false);
    const one = apply(s, { type: 'roadCrew', companions: ['kael'] }, world);
    expect(one.creatures.flatMap((c) => c.companion ?? [])).toEqual(['kael']);
  });
  it('on bâtit sur les wagons, pas de fosse', () => {
    const s = crewed();
    const before = s.survival?.works?.points ?? 0;
    const built = apply(s, { type: 'buildWork', kind: 'barricade', pos: P(12, 9) }, world);
    expect(built.survival?.works?.points).toBe(before - 1);
    expect(applyIntent(s, { type: 'buildWork', kind: 'pit', pos: P(12, 9) }, world).ok).toBe(false);
  });
});

describe('l’offre de Monseigneur Midi', () => {
  const offer = (seed = 5): GameState => apply(crewed(seed), { type: 'roadDepart' }, world);
  it('accepter : la Tour reste derrière, personne n’est perdu, pas de combat', () => {
    const s = apply(offer(), { type: 'roadAnswer', answer: 'accept' }, world);
    expect(s.combat).toBeNull();
    expect(wagonsOf(s).map((w) => w.kind)).toEqual(['plateau', 'dortoir']);
    expect(s.road).toMatchObject({ step: 'halt', paid: true });
    for (const c of s.creatures)
      if (!c.structure)
        expect(worldFor(world, s).maps[ROAD_MAP]?.cellAtPos(c.pos)?.walkable).toBe(true);
  });
  it('marchander : moins cher, ou un char de plus', () => {
    const seen = { cheap: false, extra: false };
    for (let n = 1; n < 40; n++) {
      let s = apply(
        { ...offer(), rng: seedState(n) },
        { type: 'roadAnswer', answer: 'bargain' },
        world,
      );
      if (s.road?.fate) s = apply(s, { type: 'roadFate', reroll: false }, world);
      if (s.road?.parley.price === 'ferraille') {
        seen.cheap = true;
        const paid = apply(s, { type: 'roadAnswer', answer: 'accept' }, world);
        expect(paid.survival?.works?.points).toBe(
          Math.max(0, (s.survival?.works?.points ?? 0) - FERRAILLE_PRICE),
        );
        expect(wagonsOf(paid)).toHaveLength(3);
      } else {
        seen.extra = true;
        expect(s.road?.extra).toBe(true);
      }
      expect(applyIntent(s, { type: 'roadAnswer', answer: 'bargain' }, world).ok).toBe(false);
    }
    expect(seen).toEqual({ cheap: true, extra: true });
  });
  it('parler aux fidèles : il s’en souvient, réussi ou non', () => {
    let s = apply(offer(), { type: 'roadAnswer', answer: 'faithful' }, world);
    if (s.road?.fate) s = apply(s, { type: 'roadFate', reroll: false }, world);
    expect(s.road?.grudge).toBe(true);
    const f = apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
    expect(f.road?.zeal).toBe(1);
  });
});

describe('les chars', () => {
  it('annoncent leur manœuvre et la font au round suivant, avec leur équipage', () => {
    const s = chase();
    const v = char(s, 'char-1');
    expect(v.plan).toEqual({ kind: 'close' });
    const crew = s.creatures.filter((c) => vehicleAt(s, c.pos) === v);
    const before = crew.map((c) => c.pos.y);
    round(s, 2);
    expect(v.lane).toBe('near');
    expect(crew.map((c) => c.pos.y)).toEqual(before.map((y) => y + 4));
  });
  it('collé : on saute d’un bord à l’autre par-dessus le vide', () => {
    const s = chase();
    round(s, 2);
    const w = worldFor(world, s);
    const me = Object.assign(creature(s, 'bram'), { pos: P(24, 8) });
    turnOf(s, 'bram');
    const near = leapTargets(s, w, me).filter((c) => c.y === 6);
    expect(near.length).toBeGreaterThan(0);
    // Course et bond en une décision.
    Object.assign(me, { pos: P(21, 10) });
    const hop = hopPlan(s, w, me, P(23, 6));
    expect(hop?.actions).toBe(2);
    expect(hopPlan(s, w, me, P(9, 9))).toBeNull();
  });
  it('sans conducteur : il quitte la route à la fin du round suivant, avec ceux qui restent', () => {
    const s = chase();
    round(s, 2);
    creature(s, char(s, 'char-1').driverId ?? '').hp = 0;
    creature(s, char(s, 'char-1').driverId ?? '').dead = true;
    const left = s.creatures.filter(
      (c) => !c.dead && vehicleAt(s, c.pos)?.id === 'char-1' && c.side === 'enemy',
    );
    expect(left.length).toBeGreaterThan(0);
    // Le round en cours s'achève, le suivant passe.
    const after = apply(turnOf(s, 'bram'), { type: 'endTurn', creatureId: 'bram' }, world);
    expect(char(after, 'char-1').leaving).toBe(4);
    round(after, 3);
    expect(char(after, 'char-1')).toBeDefined();
    round(after, 4);
    expect(after.road?.vehicles.some((v) => v.id === 'char-1')).toBe(false);
    for (const c of left) expect(creature(after, c.id).dead).toBe(true);
  });
  it('le pont étroit : un char resté au sud s’écrase', () => {
    const s = chase();
    round(s, 2);
    const v = char(s, 'char-2');
    expect(v.side).toBe('south');
    if (s.combat) s.combat.round = 6;
    v.plan = { kind: 'hold' };
    round(s, 7);
    expect(s.road?.vehicles.some((x) => x.id === 'char-2')).toBe(false);
  });
  it('l’arche fauche qui est debout sur la Tour, pas qui est couché', () => {
    const s = chase();
    const me = Object.assign(creature(s, 'bram'), { pos: P(23, 9), hp: 55, tempHp: 0 });
    const other = Object.assign(creature(s, 'aldis'), { pos: P(24, 9), prone: true, tempHp: 0 });
    const hp = other.hp;
    round(s, 4, 3);
    expect(me.hp).toBeLessThan(55);
    expect(me.prone).toBe(true);
    expect(other.hp).toBe(hp);
  });
  it('le wagon de queue brisé se décroche au bout d’un round, avec sa baliste', () => {
    const s = chase();
    round(s, 2);
    const v = char(s, 'char-1');
    v.plan = { kind: 'ram' };
    char(s, 'tour').hp = 1;
    round(s, 3);
    expect(char(s, 'tour').hp).toBe(0);
    expect(char(s, 'tour').leaving).toBe(5);
    Object.assign(creature(s, 'bram'), { pos: P(9, 9) });
    round(s, 4);
    round(s, 5);
    expect(wagonsOf(s).map((w) => w.kind)).toEqual(['plateau', 'dortoir']);
    expect(s.creatures.some((c) => c.id === 'baliste-tour')).toBe(false);
  });
  it('au onzième round, le col est passé : une halte', () => {
    const s = chase();
    const c = s.combat;
    if (!c) throw new Error();
    c.round = 10;
    const last = c.order[c.order.length - 1] ?? '';
    const after = apply(turnOf(s, last), { type: 'endTurn', creatureId: last }, world);
    expect(after.combat).toBeNull();
    expect(after.survival?.phase).toBe('prep');
    expect(after.road?.step).toBe('halt');
    expect(after.creatures.some((x) => x.side === 'enemy')).toBe(false);
  });
});

describe('tomber sur la route', () => {
  it('un ennemi est éliminé, un garde est perdu', () => {
    const s = chase();
    const foe = s.creatures.find((c) => c.group === FOE_GROUP);
    if (!foe) throw new Error();
    swept(ctxOf(s), foe);
    expect(foe.dead).toBe(true);
    const guard = creature(s, 'garde-2');
    swept(ctxOf(s), guard);
    expect(guard.dead).toBe(true);
    expect(s.road?.tally.thrown).toBe(1);
  });
  it('un héros dépense un point pour revenir à l’arrière, à terre', () => {
    const s = chase();
    const me = hero(s);
    expect(me.heroPoints ?? 1).toBe(1);
    swept(ctxOf(s), me);
    expect(me.heroPoints).toBe(0);
    expect(me.prone).toBe(true);
    expect(vehicleAt(s, me.pos)?.id).toBe('tour');
  });
  it('inconscient, il ne se rattrape à rien : pas de point dépensé', () => {
    const s = chase();
    const me = hero(s);
    applyDamage(ctxOf(s), me, 999, false);
    expect(me).toMatchObject({ hp: 0, unconscious: true });
    swept(ctxOf(s), me);
    expect(me.heroPoints ?? 1).toBe(1);
    expect(me.leftBehind).toBe(true);
    expect(me.dead).toBe(false);
  });
  it('à 0 PV, le Capitaine est inconscient et stable : ni mourant, ni mort', () => {
    const s = chase();
    const me = hero(s);
    applyDamage(ctxOf(s), me, 999, true);
    expect(me).toMatchObject({ hp: 0, unconscious: true, dying: 0, dead: false, fell: 1 });
    // Frappé à terre, même d'un coup critique, il ne se rapproche pas de la mort.
    for (let n = 0; n < 6; n++) applyDamage(ctxOf(s), me, 30, true);
    expect(me).toMatchObject({ hp: 0, dying: 0, dead: false, wounded: 0 });
  });
  it('l’arche se crie un round avant, avec ceux qui sont en hauteur', () => {
    const s = chase();
    if (!s.combat) throw new Error();
    const at = pursuitOf(s).arches[0];
    if (at === undefined) throw new Error('pas d’arche à la première poursuite');
    s.combat.round = at - 1;
    if (s.road) s.road.order = { round: at - 2, by: 'garde-1', kind: 'steady' };
    expect(archSoon(s)).toBe(true);
    const ctx = ctxOf(s);
    roadRound(ctx);
    const said = ctx.events.flatMap((e) => (e.type === 'roadCall' ? [e.text] : []));
    expect(said.some((t) => /^Arche basse au prochain round/.test(t))).toBe(true);
    s.combat.round = at - 2;
    expect(archSoon(s)).toBe(false);
  });
  it('sans point, il manque le combat et le rattrape ensuite', () => {
    const s = chase();
    const me = creature(s, 'bram');
    me.heroPoints = 0;
    swept(ctxOf(s), me);
    expect(me.leftBehind).toBe(true);
    expect(me.mapId).toBe(ROADSIDE);
    expect(me.dead).toBe(false);
    if (s.combat) s.combat.round = 10;
    const last = s.combat?.order.at(-1) ?? '';
    const after = apply(turnOf(s, last), { type: 'endTurn', creatureId: last }, world);
    expect(creature(after, 'bram').mapId).toBe(ROAD_MAP);
    expect(creature(after, 'bram').leftBehind).toBeUndefined();
  });
  it('pousser depuis le bord du convoi, c’est pousser dans le vide', () => {
    const s = chase();
    const w = worldFor(world, s);
    const me = Object.assign(creature(s, 'bram'), { pos: P(9, 9) });
    const foe = Object.assign(creature(s, 'char-1-2'), { pos: P(9, 8) });
    expect(pushPath(s, w, me, foe, 5).over).toBe(true);
    expect(pushPath(s, w, foe, me, 5).over).toBe(false);
  });
});

describe('les rênes', () => {
  it('il faut être au siège, et un seul ordre par round', () => {
    const s = chase();
    const me = hero(s);
    expect(driveProblem(turnOf(s, me.id), me, 'steady')).toBeNull();
    const held = apply(s, { type: 'drive', creatureId: me.id, order: 'steady' }, world);
    expect(driveProblem(held, hero(held), 'steady')).toMatch(/tient déjà/);
    // Le Cocher qui tient n'empêche pas un vrai ordre.
    expect(driveProblem(held, hero(held), 'brake')).toBeNull();
    me.pos = P(9, 9);
    expect(driveProblem(s, me, 'brake')).toMatch(/siège/);
  });
  it('personne aux rênes : −4 à tous, et reprendre les rênes la calme', () => {
    const s = chase();
    if (s.combat) s.combat.round = 2;
    if (s.road) delete s.road.order;
    roadRound(ctxOf(s));
    expect(s.road?.pace).toBe('bolt');
    const w = worldFor(world, s);
    const me = Object.assign(creature(s, 'bram'), { pos: P(9, 9) });
    const foe = Object.assign(creature(s, 'char-1-2'), { pos: P(9, 8) });
    turnOf(s, 'bram');
    const parts = evaluateStrike(s, w, me, foe, 'greataxe').modifierParts;
    expect(parts.find((p) => /emballe/.test(p.label))?.value).toBe(-4);
    turnOf(s, hero(s).id);
    const calm = apply(s, { type: 'drive', creatureId: hero(s).id, order: 'steady' }, world);
    expect(calm.road?.pace).toBe('steady');
  });
  it('freiner : les chars filent devant et gardent leur manœuvre', () => {
    const base = turnOf(chase(), '');
    const me = hero(base);
    turnOf(base, me.id);
    let done = false;
    for (let n = 1; n < 60 && !done; n++) {
      const s = apply(
        { ...base, rng: seedState(n) },
        { type: 'drive', creatureId: me.id, order: 'brake' },
        world,
      );
      if (s.road?.pace === 'bolt' || char(s, 'char-1').slot === 3) continue;
      done = true;
      expect(char(s, 'char-1').x).toBe(SLOTS[char(s, 'char-1').slot ?? 0]);
      expect(char(s, 'char-1').plan).toEqual({ kind: 'close' });
      expect(s.combat?.actionsLeft).toBe(2);
    }
    expect(done).toBe(true);
  });
  it('une embardée arrache les grappins ; on peut aussi les trancher', () => {
    const s = chase();
    round(s, 2);
    char(s, 'char-1').hooked = true;
    // La place au large, libre.
    if (s.road) s.road.vehicles = s.road.vehicles.filter((v) => v.id !== 'lourd-1');
    s.creatures = s.creatures.filter((c) => !c.id.startsWith('lourd-1'));
    const me = Object.assign(creature(s, 'bram'), { pos: P(23, 8) });
    expect(hookInReach(s, me)?.id).toBe('char-1');
    const cut = apply(
      turnOf(s, 'bram'),
      { type: 'cutHook', creatureId: 'bram', vehicleId: 'char-1' },
      world,
    );
    expect(char(cut, 'char-1').hooked).toBeUndefined();
    const h = hero(s);
    const base = turnOf(s, h.id);
    let hit = false;
    for (let n = 1; n < 80 && !hit; n++) {
      const x = apply(
        { ...base, rng: seedState(n) },
        { type: 'drive', creatureId: h.id, order: 'swerve', side: 'north' },
        world,
      );
      const v = x.road?.vehicles.find((k) => k.id === 'char-1');
      if (x.road?.pace !== 'rough' || !v) continue;
      hit = true;
      expect(v.hooked).toBeUndefined();
      expect(v.lane).toBe('far');
      expect(v.hp).toBeLessThan(v.hpMax);
    }
    expect(hit).toBe(true);
  });
  it('un héros aux rênes donne des ordres normaux, sans jet', () => {
    const s = chase();
    expect(orderQuality(s, creature(s, 'bram'), 'brake').grade).toBe('normal');
    expect(orderQuality(s, creature(s, 'garde-1'), 'swerve').grade).toBe('normal');
  });
});

describe('le pilote', () => {
  it('ouvre chaque round et attend un ordre', () => {
    const s = chase();
    expect(s.combat?.order[0]).toBe('garde-1');
    expect(s.combat?.activeId).toBe('garde-1');
    expect(awaitsOrder(s)?.name).toBe('Cocher');
    const held = apply(s, { type: 'drive', creatureId: 'garde-1', order: 'steady' }, world);
    expect(awaitsOrder(held)).toBeNull();
    // Il garde le reste de son tour, que l'ordinateur joue.
    expect(held.combat?.activeId).toBe('garde-1');
    expect(held.combat?.actionsLeft).toBe(2);
    round(held, 2);
    expect(held.combat?.order[0]).toBe('garde-1');
  });
  it('tenir droit : +1 aux attaques des nôtres, sur le convoi seulement', () => {
    const s = turnOf(chase(), 'bram');
    round(s, 2);
    const me = Object.assign(creature(s, 'bram'), { pos: P(9, 9) });
    const foe = Object.assign(creature(s, 'char-1-2'), { pos: P(9, 8) });
    if (!s.road) throw new Error();
    const mod = (): number => evaluateStrike(s, worldFor(world, s), me, foe, 'greataxe').modifier;
    const base = mod();
    s.road.order = { round: 2, by: 'garde-1', kind: 'steady' };
    expect(mod()).toBe(base + 1);
    s.road.order = { round: 2, by: 'garde-1', kind: 'weave' };
    expect(mod()).toBe(base);
  });
  it('louvoyer : sauter d’un bord à l’autre demande un jet, et la route prend qui le rate', () => {
    const s = chase();
    round(s, 2);
    round(s, 3);
    const v = chariotsOf(s).find((x) => x.lane === 'near');
    if (!v || !s.road) throw new Error();
    const foe = s.creatures.find(
      (c) => c.side === 'enemy' && c.id !== v.driverId && vehicleAt(s, c.pos)?.id === v.id,
    );
    if (!foe) throw new Error();
    foe.pos = P(foe.pos.x, v.side === 'north' ? v.y + 1 : v.y);
    turnOf(s, foe.id);
    const to = leapTargets(s, worldFor(world, s), foe).find((c) => c.y >= 8 && c.y <= 11);
    if (!to) throw new Error();
    const jump = (x: GameState): GameState =>
      apply(x, { type: 'leap', creatureId: foe.id, to: P(to.x, to.y) }, world);
    expect(creature(jump(s), foe.id).pos).toMatchObject({ x: to.x, y: to.y });
    s.road.weaving = 3;
    const ends = new Set<string>();
    for (let n = 1; n < 120; n++) {
      const x = jump({ ...s, rng: seedState(n) });
      const c = x.creatures.find((k) => k.id === foe.id);
      const text = x.log.map((l) => l.text).join(' ');
      expect(text).toContain(`DD ${BOARD_DC}`);
      ends.add(!c || c.dead ? 'route' : c.pos.y === to.y ? 'passé' : 'bord');
    }
    expect([...ends].sort()).toEqual(['bord', 'passé', 'route']);
  });
  it('l’aperçu d’un coup de frein dit où les chars finissent', () => {
    const s = chase();
    round(s, 2);
    turnOf(s, 'garde-1');
    const seen = orderForecast(s, creature(s, 'garde-1'), 'brake').moves;
    expect(seen.length).toBeGreaterThan(0);
    for (let n = 1; n < 60; n++) {
      const x = apply(
        { ...s, rng: seedState(n) },
        { type: 'drive', creatureId: 'garde-1', order: 'brake' },
        world,
      );
      // Plus de jet : l'ordre fait toujours ce que l'aperçu annonçait.
      for (const m of seen) expect(char(x, m.id).x).toBe(m.x);
    }
  });
  it('tombé, un garde court aux rênes et attend des ordres à son tour', () => {
    let s = chase();
    const pilot = creature(s, 'garde-1');
    swept(ctxOf(s), pilot);
    expect(pilotOf(s)).toBeUndefined();
    const servant = creature(s, 'garde-2');
    servant.pos = P(9, 10);
    turnOf(s, 'garde-2');
    const run = planNextAction(s, worldFor(world, s));
    expect(run.type).toBe('stride');
    s = apply(s, run, world);
    expect(creature(s, 'garde-2').pos.x).toBe(BENCH_X);
    expect(awaitsOrder(s)?.id).toBe('garde-2');
    // L'ordre donné, il reste au siège au lieu de retourner à la baliste.
    s = apply(s, { type: 'drive', creatureId: 'garde-2', order: 'steady' }, world);
    for (let n = 0; n < 5 && s.combat?.activeId === 'garde-2'; n++)
      s = apply(s, planNextAction(s, worldFor(world, s)), world);
    expect(creature(s, 'garde-2').pos.x).toBe(BENCH_X);
  });
});

describe('recruter un pilote', () => {
  const led = (pilot: string): GameState => {
    let s = apply(crewed(), { type: 'roadPilot', pilot }, world);
    s = apply(s, { type: 'roadDepart' }, world);
    return apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
  };
  it('il se paie en or, et changer d’avis le rend', () => {
    const s = crewed();
    const start = s.money;
    const vet = apply(s, { type: 'roadPilot', pilot: 'cocher-aguerri' }, world);
    expect(vet.money).toBe(start - 3000);
    expect(creature(vet, 'garde-1')).toMatchObject({ name: 'Cocher aguerri', hp: 45 });
    expect(creature(vet, 'garde-1').pos.x).toBe(BENCH_X);
    const rixe = apply(vet, { type: 'roadPilot', pilot: 'cocher-rixe' }, world);
    expect(rixe.money).toBe(start - 1500);
    expect(apply(rixe, { type: 'roadPilot', pilot: 'cocher' }, world).money).toBe(start);
    s.money = 0;
    expect(pilotProblem(s, 'cocher-rixe')).toMatch(/or/);
    expect(applyIntent(s, { type: 'roadPilot', pilot: 'cocher-rixe' }, world).ok).toBe(false);
    expect(applyIntent(chase(), { type: 'roadPilot', pilot: 'cocher-rixe' }, world).ok).toBe(false);
  });
  it('chacun ouvre le round et a ses facilités', () => {
    const grades = (id: string): string[] => {
      const s = led(id);
      const me = pilotOf(s);
      if (!me) throw new Error(id);
      expect(awaitsOrder(s)?.templateId).toBe(id);
      return (['weave', 'brake', 'gallop', 'swerve'] as const).map(
        (k) => orderQuality(s, me, k).grade,
      );
    };
    expect(grades('cocher')).toEqual(['normal', 'normal', 'normal', 'normal']);
    expect(grades('cocher-aguerri')).toEqual(['normal', 'normal', 'normal', 'normal']);
    expect(grades('cocher-rixe')).toEqual(['normal', 'normal', 'normal', 'strong']);
    expect(grades('cocher-sillon')).toEqual(['normal', 'normal', 'weak', 'weak']);
    expect(grades('cocher-murmure')).toEqual(['normal', 'strong', 'strong', 'normal']);
    expect(grades('cocher-anguille')).toEqual(['strong', 'weak', 'normal', 'normal']);
    // Murmure la lance sans la secouer : pas de −2 aux attaques.
    const s = led('cocher-murmure');
    const off = apply(s, { type: 'drive', creatureId: 'garde-1', order: 'gallop' }, world);
    expect(off.road?.pace).toBe('steady');
  });
  it('Vieux Sillon : +1 à la CA quand il tient droit, et un galop faible', () => {
    const s = led('cocher-sillon');
    const foe = Object.assign(creature(s, 'char-1-2'), { pos: P(9, 8) });
    const me = Object.assign(creature(s, 'bram'), { pos: P(9, 9) });
    const dc = (): number => evaluateStrike(s, worldFor(world, s), foe, me, attackId(s, foe)).dc;
    const before = dc();
    if (s.road) s.road.order = { round: 1, by: 'garde-1', kind: 'steady' };
    expect(dc()).toBe(before + 1);
    if (s.road) delete s.road.order;
    // Un ordre faible n'emporte qu'un char.
    const before2 = new Map(chariotsOf(s).map((v) => [v.id, v.slot]));
    const x = apply(s, { type: 'drive', creatureId: 'garde-1', order: 'gallop' }, world);
    expect(x.road?.order?.grade).toBe('weak');
    expect(chariotsOf(x).filter((v) => before2.get(v.id) !== v.slot).length).toBeLessThanOrEqual(1);
  });
  it('Anguille : les sauts passent au DD 22, et répéter ne coûte rien', () => {
    const s = led('cocher-anguille');
    const me = creature(s, 'garde-1');
    if (!s.road || !s.combat) throw new Error();
    const x = apply(s, { type: 'drive', creatureId: 'garde-1', order: 'weave' }, world);
    expect(weaveDc(x)).toBe(22);
    if (!x.combat) throw new Error();
    x.combat.round = 2;
    expect(orderQuality(x, me, 'weave').grade).toBe('strong');
  });
});

describe('les Mèches', () => {
  function torch(): { s: GameState; c: Creature } {
    const s = chase();
    round(s, 2);
    const t = world.templates['zenith-meche'];
    if (!t) throw new Error();
    const c = newCreature(t, 'meche', 'Mèche', ROAD_MAP, P(22, 6), FOE_GROUP);
    c.side = 'enemy';
    s.creatures.push(c);
    s.combat?.order.push('meche');
    Object.assign(creature(s, 'bram'), { pos: P(23, 8), tempHp: 0 });
    return { s: turnOf(s, 'meche'), c };
  }
  it('s’allume, annonce sa zone, puis saute et explose sous les yeux des siens', () => {
    const { s } = torch();
    const w = worldFor(world, s);
    expect(planNextAction(s, w).type).toBe('lightFuse');
    const lit = apply(s, { type: 'lightFuse', creatureId: 'meche', at: { x: 23, y: 8 } }, world);
    expect(fuseOf(lit, 'meche')).toBeDefined();
    expect(fuseCells(lit).some((k) => k.x === 23 && k.y === 8)).toBe(true);
    turnOf(lit, 'meche');
    expect(planNextAction(lit, worldFor(world, lit)).type).toBe('blaze');
    const wagon = char(lit, 'tour').hp;
    const after = apply(lit, { type: 'blaze', creatureId: 'meche' }, world);
    expect(creature(after, 'meche').dead).toBe(true);
    expect(after.road?.tally.seen).toEqual(['Mèche']);
    expect(after.road?.zeal).toBe((lit.combat?.round ?? 0) + 1);
    expect(char(after, 'tour').hp).toBeLessThan(wagon);
  });
  it('sans témoin, elle hésite et perd son tour', () => {
    const { s } = torch();
    for (const c of s.creatures) if (c.side === 'enemy' && c.id !== 'meche') c.frightened = 1;
    expect(witnessesOf(s, worldFor(world, s), creature(s, 'meche'))).toEqual([]);
    const lit = apply(s, { type: 'lightFuse', creatureId: 'meche', at: { x: 23, y: 8 } }, world);
    const hp = creature(lit, 'bram').hp;
    const after = apply(turnOf(lit, 'meche'), { type: 'blaze', creatureId: 'meche' }, world);
    expect(creature(after, 'meche').dead).toBe(false);
    expect(creature(after, 'meche').frightened).toBeGreaterThan(0);
    expect(creature(after, 'bram').hp).toBe(hp);
    expect(after.road?.tally.unseen).toEqual(['Mèche']);
  });
  it('tuée avant, elle ne saute pas', () => {
    const { s } = torch();
    const lit = apply(s, { type: 'lightFuse', creatureId: 'meche', at: { x: 23, y: 8 } }, world);
    Object.assign(creature(lit, 'meche'), { dead: true, hp: 0 });
    const after = apply(turnOf(lit, 'bram'), { type: 'endTurn', creatureId: 'bram' }, world);
    expect(after.road?.fuses).toEqual([]);
  });
});

describe('une poursuite entière', () => {
  it('se joue jusqu’au bout sans action refusée, et finit toujours', () => {
    for (const seed of [1, 2, 3]) {
      let s = chase(seed);
      let n = 0;
      let midi = false;
      while (s.combat && !s.combat.outcome && n++ < 3000) {
        const plan = planNextAction(s, worldFor(world, s));
        const r = applyIntent(s, plan, world);
        if (!r.ok) throw new Error(`${plan.type} : ${r.message}`);
        s = r.state;
        midi ||= s.creatures.some((c) => c.templateId === MIDI_ID);
        // Personne ne flotte au-dessus de la route.
        const index = worldFor(world, s).maps[ROAD_MAP];
        for (const c of s.creatures)
          if (!c.dead && c.mapId === ROAD_MAP && s.road?.step === 'chase')
            expect(index?.cellAtPos(c.pos)?.walkable).toBe(true);
      }
      expect(['over', 'halt']).toContain(s.road?.step);
      if (s.road?.step === 'over') expect(s.road.report?.midi.length).toBeGreaterThan(20);
      expect(chariotsOf(s).every((v) => v.hp >= 0)).toBe(true);
    }
  }, 60000);
});
