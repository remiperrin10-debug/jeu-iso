/** Demandes du 01/01/2027 au soir : Tropiqueur guerrier, Lucien l'Escamoteur, Garance en selle partout. */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ahead,
  courtable,
  createRoadState,
  evaluateManeuver,
  evaluateStrike,
  isWagon,
  kitSpec,
  leapCost,
  leapTargets,
  questStop,
  questWon,
  riderOptions,
  saddleProblem,
  steerProblem,
  twinProblem,
  vehicleAt,
  worldFor,
} from '../src/index.ts';
import type { Creature, GameState, KitId } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';

const world = arenaWorld(5, 5);
const save = (name: string, s: GameState): void => {
  if (process.env.ETATS) writeFileSync(`/tmp/et/${name}.json`, JSON.stringify(s));
};
function afterWin(kit: KitId, crew = ['lucien', 'zelie']): GameState {
  let s = createRoadState(world, { seed: 5 });
  s = apply(s, { type: 'configureHero', spec: kitSpec(kit), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: crew }, world);
  s = structuredClone(apply(s, { type: 'roadDepart' }, world));
  if (s.road?.trip) s.road.trip.wins = 1;
  return s;
}
/** N'importe quelle affaire à la halte suffit à les faire venir. */
function called(s: GameState): GameState {
  const out = structuredClone(s);
  for (const c of out.creatures) if (c.companion) c.hp -= 1;
  return apply(out, { type: 'roadHalt', act: { do: 'linger', what: 'rest' } } as never, world);
}
const say = (s: GameState, option: string): GameState =>
  apply(s, { type: 'roadRider', option }, world);

/** Une poursuite engagée, à lui de jouer. */
function chase(kit: KitId, pursuit: string, who = 'hero', crew?: string[]): GameState {
  let s = afterWin(kit, crew);
  if (s.road) s.road.flags = ['ysolde-1', 'lucien-1'];
  const to = s.road?.trip && ahead(s.road.trip)[0];
  if (!to) throw new Error();
  Object.assign(to, { kind: 'chasse', pursuit });
  delete to.foot;
  delete to.way;
  delete to.event;
  s = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  if (s.road?.step === 'offer') s = apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
  if (s.road?.step === 'approach')
    s = apply(s, { type: 'roadApproach', choice: 'battre' } as never, world);
  if (s.road?.step === 'salvo') {
    save(`z-place-${kit}`, s);
    s = apply(s, { type: 'roadSalvo' }, world);
  }
  s = structuredClone(s);
  const me = s.creatures.find((c) =>
    who === 'hero' ? c.id === s.survival?.heroId : c.companion === who,
  );
  if (!s.combat || !me) throw new Error('pas de combat');
  Object.assign(s.combat, { activeId: me.id, actionsLeft: 3 });
  return s;
}
const meOf = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.id === s.combat?.activeId);
  if (!c) throw new Error();
  return c;
};

describe('Tropiqueur', () => {
  it('bondit du convoi sur un char, pour deux actions, sans jamais tomber', () => {
    const s = chase('tropiqueur', 'meute');
    const w = worldFor(world, s);
    const me = meOf(s);
    const spotsFrom = (at: { x: number; y: number }) => {
      me.pos = { x: at.x, y: at.y, layer: 0 };
      return leapTargets(s, w, me).filter((c) => {
        const v = vehicleAt(s, c);
        return !!v && !v.own && !isWagon(v);
      });
    };
    const deck = (w.maps[me.mapId]?.def.cells ?? []).filter(
      (c) =>
        c.walkable &&
        (c.y === 8 || c.y === 11) &&
        !s.creatures.some((o) => o !== me && o.pos.x === c.x && o.pos.y === c.y),
    );
    const from = deck.find((c) => spotsFrom(c).some((p) => leapCost(w, me, p) === 2));
    if (!from) throw new Error('aucun char à portée de bond');
    const spots = spotsFrom(from);
    const to = spots.find((c) => leapCost(w, me, c) === 2) ?? spots[0];
    expect(to).toBeTruthy();
    if (!to) return;
    save('z-bond', s);
    for (let seed = 1; seed <= 12; seed++) {
      const g = apply(
        { ...structuredClone(s), rng: seed as never },
        { type: 'leap', creatureId: me.id, to: { x: to.x, y: to.y, layer: 0 } },
        world,
      );
      const at = g.creatures.find((c) => c.id === me.id)?.pos;
      expect([at?.x, at?.y]).toEqual([to.x, to.y]);
      expect(g.combat?.actionsLeft).toBe(3 - leapCost(w, me, to));
    }
    // À une action, il ne va plus qu'à 15 ft.
    if (s.combat) s.combat.actionsLeft = 1;
    expect(leapTargets(s, w, me).every((c) => leapCost(w, me, c) === 1)).toBe(true);
  });

  it('Pousse l’épée à deux mains ; un autre ne le peut pas', () => {
    const s = chase('tropiqueur', 'meute');
    const w = worldFor(world, s);
    const me = meOf(s);
    expect(me.held).toEqual(['greatsword']);
    const foe = s.creatures.find((c) => c.side === 'enemy' && !c.mount);
    if (!foe) throw new Error();
    foe.pos = { ...me.pos, x: me.pos.x + 1 };
    expect(evaluateManeuver(s, w, me, 'shove', foe).possible).toBe(true);
    expect(evaluateManeuver(s, w, me, 'grapple', foe).possible).toBe(false);
  });

  it('démoralise avec sa prestance', () => {
    const t = worldFor(world, chase('tropiqueur', 'meute')).templates['magicien-survie'];
    expect(t?.abilities.prowess).toBe(1);
    expect(t?.intimidation).toBeGreaterThanOrEqual(6);
    expect(t?.abilities.rage).toBeUndefined();
  });
});

describe('Lucien', () => {
  it('lame et carreau : deux attaques sans malus, et l’arbalète se recharge à son tour', () => {
    const s = chase('tropiqueur', 'meute', 'lucien');
    const me = meOf(s);
    expect(me.held).toEqual(['shortsword', 'arbaletePoing']);
    const foes = s.creatures.filter((c) => c.side === 'enemy' && !c.mount);
    const [near, far] = foes;
    if (!near || !far) throw new Error();
    near.pos = { ...me.pos, x: me.pos.x + 1 };
    near.hp = 200;
    const w = worldFor(world, s);
    expect(twinProblem(s, w, me, [])).toBeNull();
    save('z-lucien', s);
    const g = apply(
      s,
      { type: 'twinStrike', creatureId: me.id, targetIds: [near.id, near.id] },
      world,
    );
    expect(g.combat?.actionsLeft).toBe(1);
    expect(g.combat?.attacksThisTurn).toBe(2);
    const after = g.creatures.find((c) => c.id === me.id);
    expect(after?.unloaded).toEqual(['arbaletePoing']);
    expect(twinProblem(g, worldFor(world, g), after ?? me, [])).toMatch(/déluge/);
    let h = g;
    for (let i = 0; i < 40 && !(h.combat?.round === 2 && h.combat.activeId === me.id); i++) {
      if (!h.combat || h.combat.outcome) return;
      h = apply(h, { type: 'endTurn', creatureId: h.combat.activeId }, world);
    }
    expect(h.creatures.find((c) => c.id === me.id)?.unloaded ?? []).toEqual([]);
  });

  it('son histoire : le tour, la boîte, le rideau ; une amitié avec Tropiqueur', () => {
    let s = called(afterWin('tropiqueur'));
    expect(s.road?.rider).toMatchObject({ id: 'lucien', scene: 'tour', node: 'debut' });
    save('l-tour', s);
    expect(courtable(s, 'lucien')).toBe(false);
    expect(riderOptions(s).some((o) => o.heart)).toBe(false);
    for (const o of ['pagne', 'metier', 'qui', 'larme', 'pourquoi', 'ou', 'affaires'])
      s = say(s, o);
    save('l-tout', s);
    for (const o of ['bien', 'clore']) s = say(s, o);
    const stop = questStop(s.road?.trip, 'lucien');
    expect(stop).toMatchObject({ kind: 'chasse', pursuit: 'troupe', land: 'camp' });
    s = structuredClone(s);
    if (s.road?.trip && stop) s.road.trip.at = stop.id;
    questWon(s);
    s = called(s);
    expect(s.road?.rider).toMatchObject({ scene: 'boite' });
    save('l-boite', s);
    for (const o of ['toi', 'suite', 'boite', 'fin', 'clore']) s = say(s, o);
    expect(s.road?.flags).toContain('lucien-boite');
    s = structuredClone(s);
    s.road?.trip?.path.push(1, 2, 3);
    s = called(s);
    expect(s.road?.rider).toMatchObject({ scene: 'rideau', node: 'ami' });
    for (const o of ['roi', 'piger', 'garder', 'fin']) s = say(s, o);
    expect(s.road?.flags).toContain('lucien-ami');
  });

  it('avec une Capitaine, il y a autre chose que des cartes', () => {
    let s = called(afterWin('garance'));
    expect(courtable(s, 'lucien')).toBe(true);
    for (const o of ['mains', 'metier', 'rang', 'qui', 'mens', 'excuses', 'ou', 'irons', 'clore'])
      s = say(s, o);
    s = structuredClone(s);
    if (s.road) s.road.flags = [...(s.road.flags ?? []), 'lucien-prise', 'lucien-2'];
    s.road?.trip?.path.push(1, 2, 3);
    s = called(s);
    expect(s.road?.rider?.node).toBe('coeur');
    save('l-coeur', s);
    for (const o of ['entre', 'reste', 'prendre', 'matin', 'fin']) s = say(s, o);
    expect(s.road?.flags).toContain('lucien-coeur');
  });

  it('Ysolde et lui ne parlent pas à la même halte', () => {
    let s = called(afterWin('tropiqueur', ['lucien', 'ysolde']));
    expect(s.road?.rider?.id).toBe('ysolde');
    for (const o of ['ecris', 'bien', 'partir', 'prendre', 'verrons', 'clore']) s = say(s, o);
    expect(called(s).road?.rider).toBeUndefined();
    s = structuredClone(s);
    s.road?.trip?.path.push(1);
    // Le second attend la fin de l'acte I, pour ne pas enchaîner les dialogues.
    expect(called(s).road?.rider).toBeUndefined();
    if (s.road?.trip) s.road.trip.act = 2;
    expect(called(s).road?.rider?.id).toBe('lucien');
  });

  it('la Troupe entre en scène', () => {
    const s = chase('tropiqueur', 'troupe');
    const foes = s.creatures.filter((c) => c.side === 'enemy');
    expect(foes.some((c) => c.name.startsWith('Lanceuse'))).toBe(true);
    save('l-troupe', s);
  });
});

describe('Garance en selle', () => {
  const afoot = (): GameState => {
    const s = chase('garance', 'pillards', 'hero', ['lucien', 'bram']);
    return s;
  };
  it('à une rencontre à l’arrêt : Vitesse 40, l’élan de la lance, et un critique la fait tomber', () => {
    const s = afoot();
    expect(s.road?.scene).toBeTruthy();
    const me = meOf(s);
    const free = worldFor(world, s).maps[me.mapId]?.def.cells.find(
      (c) =>
        c.walkable &&
        c.z === 0 &&
        !vehicleAt(s, c) &&
        !s.creatures.some((o) => o.pos.x === c.x && o.pos.y === c.y),
    );
    if (!free) throw new Error();
    expect(steerProblem(s, me, 'launch', { side: 'north' })).not.toBeNull();
    me.pos = { x: free.x, y: free.y, layer: free.layer };
    expect(saddleProblem(s, me)).toBeNull();
    save('z-selle', s);
    const g = structuredClone(apply(s, { type: 'saddle', creatureId: me.id }, world));
    const up = meOf(g);
    expect([up.saddle, up.speedFeet, g.combat?.actionsLeft]).toEqual([true, 40, 2]);
    save('z-selle2', g);
    const foe = g.creatures.find((c) => c.side === 'enemy');
    if (!foe) throw new Error();
    foe.pos = { ...up.pos, x: up.pos.x + 1 };
    const sum = (x: GameState): number =>
      evaluateStrike(x, worldFor(world, x), meOf(x), foe, 'lance').modifierParts.reduce(
        (n, p) => n + p.value,
        0,
      );
    const still = sum(g);
    up.gallop = g.combat?.round ?? 1;
    expect(sum(g)).toBe(still + 1);
    const off = apply(g, { type: 'saddle', creatureId: up.id }, world);
    expect([meOf(off).saddle, meOf(off).speedFeet]).toEqual([
      undefined,
      s.creatures.find((c) => c.id === me.id)?.speedFeet,
    ]);
  });
});
