/**
 * Demandes du 01/01/2027, 20 h 19 : Traverser et Repositionner ; dons de compétence et archétypes de
 * Tropiqueur et de Garance ; histoires de Maëlys, Orme, Valère et Zélie.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  PATH_FEATS,
  RIDER_GIFTS,
  RIDER_TALES,
  ahead,
  assuredTotal,
  buildHeroTemplate,
  courtable,
  createRoadState,
  evaluateManeuver,
  kitSpec,
  leapCost,
  pathChoices,
  questStop,
  questWon,
  repositionCells,
  riderNode,
  riderOptions,
  stanceProblem,
  tumbleCheck,
  tumbleOptions,
  worldFor,
} from '../src/index.ts';
import type { Creature, GameState, Intent, KitId, RiderId } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';

const world = arenaWorld(5, 5);
const save = (name: string, s: GameState): void => {
  if (process.env.ETATS) writeFileSync(`/tmp/et/${name}.json`, JSON.stringify(s));
};
const ok = (s: GameState, i: Intent): GameState => apply(s, i, world);

function afterWin(kit: KitId, crew: string[]): GameState {
  let s = createRoadState(world, { seed: 5 });
  s = ok(s, { type: 'configureHero', spec: kitSpec(kit), prepared: [] });
  s = ok(s, { type: 'roadCrew', companions: crew });
  s = structuredClone(ok(s, { type: 'roadDepart' }));
  if (s.road?.trip) s.road.trip.wins = 1;
  return s;
}
function called(s: GameState): GameState {
  const out = structuredClone(s);
  for (const c of out.creatures) if (c.companion) c.hp -= 1;
  return ok(out, { type: 'roadHalt', act: { do: 'linger', what: 'rest' } } as never);
}
/** Le Capitaine au niveau voulu, avec ces dons. */
function leveled(s: GameState, level: number, paths: string[]): GameState {
  const out = structuredClone(s);
  const run = out.survival;
  if (!run?.hero) throw new Error();
  run.hero = { ...run.hero, paths };
  run.level = level;
  const hero = out.creatures.find((c) => c.id === run.heroId);
  const t = buildHeroTemplate(run.hero, level);
  out.customTemplates = { ...out.customTemplates, [t.id]: t };
  if (hero) hero.hp = t.hpMax;
  return out;
}
function chase(kit: KitId, pursuit: string, crew: string[], paths: string[] = []): GameState {
  let s = leveled(afterWin(kit, crew), paths.length > 1 ? 6 : 4, paths);
  if (s.road) s.road.flags = Object.keys(RIDER_TALES).map((id) => `${id}-1`);
  const to = s.road?.trip && ahead(s.road.trip)[0];
  if (!to) throw new Error();
  Object.assign(to, { kind: 'chasse', pursuit });
  delete to.foot;
  delete to.event;
  s = ok(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } });
  if (s.road?.step === 'offer') s = ok(s, { type: 'roadAnswer', answer: 'refuse' });
  if (s.road?.step === 'approach') s = ok(s, { type: 'roadApproach', choice: 'battre' } as never);
  if (s.road?.step === 'salvo') s = ok(s, { type: 'roadSalvo' });
  s = structuredClone(s);
  const me = s.creatures.find((c) => c.id === s.survival?.heroId);
  if (!s.combat || !me) throw new Error('pas de combat');
  Object.assign(s.combat, { activeId: me.id, actionsLeft: 3 });
  return s;
}
const meOf = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.id === s.combat?.activeId);
  if (!c) throw new Error();
  return c;
};
const at = (s: GameState, id: string): Creature => {
  const c = s.creatures.find((x) => x.id === id);
  if (!c) throw new Error(id);
  return c;
};
/** Un ennemi posé sur le Plateau, à côté du Capitaine ; les autres s'éloignent. */
function facing(s: GameState): { s: GameState; foe: Creature } {
  const out = structuredClone(s);
  const me = meOf(out);
  const foe = out.creatures.find((c) => c.side === 'enemy' && !c.mount && !c.structure);
  if (!foe) throw new Error();
  me.pos = { ...me.pos, x: 14, y: 10 };
  foe.pos = { ...me.pos, x: 15, y: 10 };
  foe.hp = 200;
  return { s: out, foe };
}
/** Rejoue avec d'autres dés jusqu'à ce que `want` soit vrai. */
function until(s: GameState, i: Intent, want: (x: GameState) => boolean): GameState {
  for (let n = 1; n < 200; n++) {
    const t = structuredClone(s);
    t.rng = (t.rng + n * 7919) >>> 0;
    const out = ok(t, i);
    if (want(out)) return out;
  }
  throw new Error('jamais');
}

describe('Traverser', () => {
  it('passe de l’autre côté si le jet réussit, s’arrête devant sinon', () => {
    const { s, foe } = facing(chase('tropiqueur', 'meute', ['ysolde', 'zelie']));
    // En terrain dégagé, on le contourne : rien à proposer. Deux voisins, et il faut passer dedans.
    expect(tumbleOptions(s, worldFor(world, s), meOf(s))).toEqual([]);
    const wall = s.creatures.filter((c) => c.side === 'enemy' && c.id !== foe.id);
    for (const [n, y] of [8, 9, 11, 12].entries()) {
      const c = wall[n];
      if (c) c.pos = { ...foe.pos, y };
    }
    const w = worldFor(world, s);
    const me = meOf(s);
    const all = tumbleOptions(s, w, me);
    const over = all.find((o) => o.targetId === foe.id && o.to.x === 16 && o.to.y === 10);
    expect(over).toBeTruthy();
    // 10 ft pour la case de l'ennemi, 5 pour la suivante.
    expect(over?.feet).toBe(15);
    expect(tumbleCheck(s, w, me, foe).success).toBeGreaterThan(0.2);
    save('t-traverser', s);
    const i: Intent = { type: 'tumble', creatureId: me.id, to: { ...foe.pos, x: 16 } };
    const yes = until(s, i, (x) => at(x, me.id).pos.x === 16);
    expect(yes.combat?.actionsLeft).toBe(2);
    const no = until(s, i, (x) => at(x, me.id).pos.x === 14);
    expect(no.combat?.actionsLeft).toBe(2);
  });
  it('personne en face : rien à traverser', () => {
    const s = chase('tropiqueur', 'meute', ['ysolde', 'zelie']);
    for (const c of s.creatures) if (c.side === 'enemy') c.pos = { ...c.pos, x: c.pos.x + 40 };
    expect(tumbleOptions(s, worldFor(world, s), meOf(s))).toEqual([]);
  });
});

describe('Repositionner', () => {
  it('met l’ennemi où l’on veut, à portée de bras, jamais hors du convoi', () => {
    const { s, foe } = facing(chase('garance', 'meute', ['valere', 'zelie']));
    const w = worldFor(world, s);
    const me = meOf(s);
    me.held = [];
    const cells = repositionCells(s, w, me, foe);
    expect(cells.length).toBeGreaterThan(0);
    const index = w.maps[me.mapId];
    for (const x of cells) {
      expect(Math.max(Math.abs(x.to.x - 14), Math.abs(x.to.y - 10))).toBeLessThanOrEqual(1);
      expect(index?.cellAtPos(x.to)?.walkable).toBe(true);
    }
    save('t-repositionner', s);
    const to = cells[0]?.to;
    if (!to) return;
    const i: Intent = {
      type: 'maneuver',
      creatureId: me.id,
      kind: 'reposition',
      targetId: foe.id,
      to,
    };
    const yes = until(s, i, (x) => at(x, foe.id).pos.x === to.x && at(x, foe.id).pos.y === to.y);
    expect(yes.combat?.attacksThisTurn).toBe(1);
  });
  it('il faut une main libre, ou tenir déjà la cible', () => {
    const { s, foe } = facing(chase('tropiqueur', 'meute', ['ysolde', 'zelie']));
    const w = worldFor(world, s);
    expect(evaluateManeuver(s, w, meOf(s), 'reposition', foe).possible).toBe(false);
    expect(evaluateManeuver(s, w, meOf(s), 'shove', foe).possible).toBe(true);
    foe.restraint = {
      kind: 'grabbed',
      by: meOf(s).id,
      dc: 15,
      endsAfterTurnOf: null,
      turnStarted: false,
    };
    expect(evaluateManeuver(s, w, meOf(s), 'reposition', foe).possible).toBe(true);
  });
});

describe('Dons des Capitaines', () => {
  it('au niveau 4 : un don de compétence et un archétype, obligatoires', () => {
    let s = afterWin('tropiqueur', ['ysolde', 'zelie']);
    if (s.survival) s.survival.pendingLevel = 4;
    save('t-niveau4', s);
    const go = (choices: object): GameState =>
      ok(s, { type: 'levelUp', choices: { prepared: [], ...choices } });
    expect(() => go({})).toThrow(/compétence/);
    expect(() => go({ skillFeat: 'saut-rapide' })).toThrow(/archétype/);
    expect(() => go({ skillFeat: 'medecine-naturelle', pathFeat: 'barbare' })).toThrow();
    expect(() => go({ skillFeat: 'saut-rapide', pathFeat: 'barbare-instinct' })).toThrow();
    s = go({ skillFeat: 'saut-rapide', pathFeat: 'barbare' });
    expect(s.survival?.hero?.paths).toEqual(['saut-rapide', 'barbare']);
    const t = worldFor(world, s).templates[
      s.creatures.find((c) => c.id === s.survival?.heroId)?.templateId ?? ''
    ];
    expect(t?.abilities).toMatchObject({ quickJump: true, rage: true, greatLeap: 30 });
    expect(t?.rageTempHp).toBeGreaterThan(0);
    expect(t?.feats?.some((f) => f.name.startsWith('Dévouement de barbare'))).toBe(true);
  });
  it('un seul archétype, et la suite au niveau 6', () => {
    const own = { kit: 'garance' as const, paths: ['assurance', 'marechale'] };
    expect(pathChoices(own, 6, 'path').map((f) => f.id)).toEqual([
      'marechale-effroi',
      'marechale-cadence',
    ]);
    expect(pathChoices(own, 6, 'skill').map((f) => f.id)).toContain('prestance');
    expect(pathChoices(own, 5, 'path')).toEqual([]);
    expect(pathChoices({ kit: 'ost' }, 4, 'path')).toEqual([]);
  });
  it('chaque don a de quoi être choisi, et il n’y en a que pour eux deux', () => {
    for (const kit of ['tropiqueur', 'garance'] as const) {
      const first = pathChoices({ kit }, 4, 'path');
      expect(first).toHaveLength(3);
      expect(pathChoices({ kit }, 4, 'skill').length).toBeGreaterThanOrEqual(3);
      for (const f of first)
        expect(pathChoices({ kit, paths: [f.id] }, 6, 'path').length, f.id).toBe(2);
    }
    for (const f of PATH_FEATS) expect(f.kits.length).toBeGreaterThan(0);
  });
  it('saut rapide : 30 ft pour une action ; assurance : pas de dé', () => {
    const s = chase('tropiqueur', 'meute', ['ysolde', 'zelie'], ['saut-rapide', 'assurance']);
    const w = worldFor(world, s);
    const me = meOf(s);
    expect(leapCost(w, me, { x: me.pos.x + 6, y: me.pos.y })).toBe(1);
    // 10 + niveau 6 + expert 4.
    expect(assuredTotal(w, me)).toBe(20);
    const f = facing(s);
    const i: Intent = {
      type: 'maneuver',
      creatureId: me.id,
      kind: 'shove',
      targetId: f.foe.id,
      assured: true,
    };
    const one = ok(f.s, i);
    const t = structuredClone(f.s);
    t.rng = (t.rng + 99991) >>> 0;
    expect(at(ok(t, i), f.foe.id).pos).toEqual(at(one, f.foe.id).pos);
  });
  it('cogneur : Déblayer et Coup brutal', () => {
    const { s, foe } = facing(
      chase(
        'tropiqueur',
        'meute',
        ['ysolde', 'zelie'],
        ['assurance', 'cogneur', 'cogneur-deblayer', 'cogneur-brutal'],
      ),
    );
    save('t-cogneur', s);
    const a = ok(s, { type: 'clearTheWay', creatureId: meOf(s).id });
    expect(a.combat?.actionsLeft).toBe(1);
    expect(a.combat?.attacksThisTurn).toBeGreaterThanOrEqual(1);
    const b = ok(s, {
      type: 'viciousSwing',
      creatureId: meOf(s).id,
      targetId: foe.id,
      weaponId: 'greatsword',
    });
    expect(b.combat?.attacksThisTurn).toBe(2);
    expect(b.combat?.actionsLeft).toBe(1);
  });
  it('maréchale : la posture, et la cadence une fois par combat', () => {
    const s = chase(
      'garance',
      'meute',
      ['valere', 'zelie'],
      ['assurance', 'marechale', 'marechale-effroi', 'marechale-cadence'],
    );
    const w = worldFor(world, s);
    const me = meOf(s);
    for (const c of s.creatures) if (c.companion) c.pos = { ...me.pos, y: me.pos.y + 1 };
    save('t-marechale', s);
    expect(stanceProblem(w, me)).toBeNull();
    const on = until(
      s,
      { type: 'stance', creatureId: me.id },
      (x) => !!at(x, me.id).effects?.some((e) => e.kind === 'dreadStance'),
    );
    expect(on.combat?.actionsLeft).toBe(2);
    const c = ok(s, { type: 'cadence', creatureId: me.id });
    expect(
      c.creatures
        .filter((x) => x.companion)
        .every((x) => x.effects?.some((e) => e.kind === 'quickened')),
    ).toBe(true);
    expect(() => ok(c, { type: 'cadence', creatureId: me.id })).toThrow(/Déjà/);
  });
});

/** Joue une conversation jusqu'au bout, en prenant ces réponses, sinon la première. */
function talk(s: GameState, picks: string[]): GameState {
  let out = s;
  for (let n = 0; out.road?.rider && n < 40; n++) {
    const options = riderOptions(out);
    const o = options.find((x) => picks.includes(x.id)) ?? options[0];
    if (!o) throw new Error(`sans réponse : ${out.road.rider.node}`);
    out = ok(out, { type: 'roadRider', option: o.id });
  }
  return out;
}

describe('Les histoires de Maëlys, Orme, Valère et Zélie', () => {
  const COURT: Readonly<Record<string, KitId>> = {
    maelys: 'tropiqueur',
    orme: 'garance',
    valere: 'garance',
    zelie: 'tropiqueur',
  };
  for (const id of ['maelys', 'orme', 'valere', 'zelie'] as const)
    it(`${id} : la confidence, le lieu, la nuit`, () => {
      const kit = COURT[id] ?? 'tropiqueur';
      const tale = RIDER_TALES[id as RiderId];
      // Une équipe mixte, où il est le premier à parler.
      const mate = { maelys: 'valere', orme: 'zelie', valere: 'maelys', zelie: 'orme' }[id];
      let s = afterWin(kit, [id, mate]);
      if (s.road) s.road.flags = [`${mate}-1`];
      s = called(s);
      expect(s.road?.rider).toMatchObject({ id, scene: tale.steps[0], node: 'debut' });
      save(`h-${id}-1`, s);
      expect(courtable(s, id)).toBe(id !== 'zelie');
      s = talk(s, ['belle', 'ecuelle', 'encore', 'garder', 'irons']);
      const stop = questStop(s.road?.trip, id);
      expect(stop?.pursuit).toBe(tale.quest.pursuit);
      s = structuredClone(s);
      if (s.road?.trip && stop) s.road.trip.at = stop.id;
      questWon(s);
      s = called(s);
      expect(s.road?.rider).toMatchObject({ scene: tale.steps[1] });
      save(`h-${id}-2`, s);
      s = talk(s, []);
      expect(s.road?.flags?.some((f) => f in RIDER_GIFTS && f.startsWith(id))).toBe(true);
      s = structuredClone(s);
      if (s.road?.bonds?.[id]) s.road.bonds[id] = { bond: 2, heart: 2, at: 0 };
      s.road?.trip?.path.push(1, 2, 3);
      s = called(s);
      expect(s.road?.rider?.node).toBe(id === 'zelie' ? 'amie' : 'coeur');
      expect(riderNode(s)).toBeTruthy();
      save(`h-${id}-3`, s);
      s = talk(s, ['aussi', 'bal', 'embrasser', 'lis', 'accepte', 'oui']);
      expect(s.road?.flags).toContain(id === 'zelie' ? 'zelie-amie' : `${id}-coeur`);
    });

  it('chaque suite a son effet, et chaque effet sa suite', () => {
    const told = new Set<string>();
    for (const t of Object.values(RIDER_TALES))
      for (const scene of Object.values(t.scenes))
        for (const n of Object.values(scene.nodes))
          for (const o of n.options) if (o.fx?.flag) told.add(o.fx.flag);
    for (const flag of Object.keys(RIDER_GIFTS)) expect(told, flag).toContain(flag);
  });

  it('les quatre poursuites entrent en scène, et les cadeaux servent', () => {
    for (const [p, name] of [
      ['manque', 'Gracié'],
      ['chene', 'Racine'],
      ['montalbe', 'Montalbe'],
      ['grumeau', 'Petit grumeau'],
    ] as const) {
      const s = chase('tropiqueur', p, ['ysolde', 'zelie']);
      expect(
        s.creatures.some((c) => c.side === 'enemy' && c.name.startsWith(name)),
        p,
      ).toBe(true);
      save(`q-${p}`, s);
    }
    let s = afterWin('tropiqueur', ['ysolde', 'zelie']);
    if (s.road)
      s.road.flags = [
        ...Object.keys(RIDER_TALES).map((x) => `${x}-1`),
        'zelie-amie',
        'zelie-verite',
      ];
    const to = s.road?.trip && ahead(s.road.trip)[0];
    if (!to) throw new Error();
    Object.assign(to, { kind: 'chasse', pursuit: 'meute' });
    delete to.foot;
    delete to.event;
    s = ok(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } });
    if (s.road?.step === 'offer') s = ok(s, { type: 'roadAnswer', answer: 'refuse' });
    if (s.road?.step === 'salvo') s = ok(s, { type: 'roadSalvo' });
    expect(s.creatures.find((c) => c.companion === 'zelie')?.tempHp).toBeGreaterThanOrEqual(12);
    expect(s.creatures.filter((c) => c.effects?.some((e) => e.kind === 'dazzled'))).toHaveLength(2);
  });
});
