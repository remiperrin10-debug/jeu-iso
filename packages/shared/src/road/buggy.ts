/**
 * Rogue Riders, lot 8 : la Guêpe, votre char à vous. Arrimée au convoi, on la met à la route en plein
 * combat ; un héros ou une recrue la conduit, deux autres peuvent sauter dessus. Son conducteur la
 * mène à son tour ; sans lui, elle quitte la route.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log, rollCheck, rollDice } from '../combat/core.ts';
import { eventBonus } from '../survival/shop.ts';
import { canAct } from '../rules/geometry.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { call, hurtVehicle, jolt } from './falls.ts';
import { isCar } from './foeConvoy.ts';
import { freeDeck } from './halt.ts';
import {
  CONVOY_BOTTOM,
  CONVOY_TOP,
  ROAD_MAP,
  buggyOf,
  chariotsOf,
  driverOf,
  isWagon,
  laneY,
  lastSlot,
  ridersOf,
  roomFor,
  slotX,
  vehicleAt,
  vehicleSize,
  wagonAtSlot,
} from './layout.ts';
import { isNight } from './night.ts';
import { berth } from './pursuit.ts';
import { hasSteed, steedCost, rideSteed, steedChoices, steedProblem } from './steed.ts';
import { bridgeAt } from './stages.ts';
import type { RoadLane, RoadSide, RoadVehicle, SteerOrder } from './types.ts';
import { moveVehicle, roadMoved } from './vehicles.ts';

export const BUGGY = { name: 'La Guêpe', cost: 5, hp: 40, seats: 3 };
export const STEER_COST: Readonly<Record<SteerOrder, number>> = {
  launch: 1,
  slide: 1,
  lane: 1,
  cross: 2,
  ram: 2,
  dock: 1,
};
/** Ce qu'un ordre coûte à ce conducteur-là. */
export const steerCost = (s: GameState, c: Creature, order: SteerOrder): number =>
  hasSteed(c) && order !== 'ram' ? steedCost(s, c, order) : STEER_COST[order];
/** Places qu'elle remonte ou perd d'un coup. */
export const BUGGY_REACH = 2;

export const ramDc = (s: GameState): number => ((s.survival?.level ?? 3) >= 5 ? 20 : 18);

/** Sa façon de conduire : ce qui lui réussit le mieux. */
export function steerSkill(world: World, c: Creature): { label: string; bonus: number } {
  return (
    [
      { label: 'Acrobaties', bonus: eventBonus(world, c, 'acrobatics') },
      { label: 'Athlétisme', bonus: eventBonus(world, c, 'athletics') },
      { label: 'Nature', bonus: eventBonus(world, c, 'nature') },
    ] as const
  ).reduce((a, b) => (b.bonus > a.bonus ? b : a));
}

/** Où la Guêpe toucherait la route, à hauteur du wagon où il se tient. */
function launchSpot(
  s: GameState,
  c: Creature,
  side: RoadSide,
): { slot: number; x: number; y: number } | null {
  const w = vehicleAt(s, c.pos);
  if (!w || !isWagon(w)) return null;
  const y = laneY('guepe', side, 'near');
  const probe = { id: 'guepe', kind: 'guepe', x: 0, y } as RoadVehicle;
  for (let i = 1; i <= lastSlot(s); i++) {
    if (wagonAtSlot(s, i) !== w) continue;
    const x = slotX(s, i);
    if (roomFor(s, probe, x, y)) return { slot: i, x, y };
  }
  return null;
}

export interface SteerTo {
  side?: RoadSide;
  slot?: number;
  /** Tocsin : la bande où finir son galop (absente : la même). */
  lane?: RoadLane;
  vehicleId?: string;
}

/** Chars qu'elle peut percuter d'où elle est. */
export function ramTargets(s: GameState): RoadVehicle[] {
  const own = buggyOf(s);
  if (!own) return [];
  return chariotsOf(s).filter((v) => {
    if (v.side !== own.side || isCar(v)) return false;
    const gap = Math.abs((v.slot ?? 0) - (own.slot ?? 0));
    return v.lane === own.lane ? gap === 1 : gap === 0;
  });
}

/** Pourquoi c'est impossible, ou null. */
export function steerProblem(
  s: GameState,
  c: Creature,
  order: SteerOrder,
  to: SteerTo = {},
): string | null {
  if (hasSteed(c)) return steedProblem(s, c, order, to);
  const road = s.road;
  if (!road?.buggy || road.step !== 'chase' || road.scene || !s.combat) return 'Pas de Guêpe.';
  if (c.prone) return `${c.name} est à terre.`;
  const cost = STEER_COST[order];
  if (s.combat.actionsLeft < cost) return `Il faut ${cost} action${cost > 1 ? 's' : ''}.`;
  const own = buggyOf(s);
  if (order === 'launch') {
    if (own) return 'Elle roule déjà.';
    if (isNight(s)) return 'Pas de char dehors, la nuit.';
    if (!to.side) return 'De quel côté ?';
    if (bridgeAt(s, s.combat.round + 1) === to.side) return 'Le pont étroit arrive de ce côté.';
    if (c.npcAlly || c.structure) return 'Il lui faut le Capitaine ou un Rider.';
    return launchSpot(s, c, to.side) ? null : 'Pas de place de ce côté, à hauteur de ce wagon.';
  }
  if (!own) return 'Elle est encore arrimée.';
  if (own.driverId !== c.id || vehicleAt(s, c.pos) !== own) return 'Seul son conducteur la mène.';
  const { side, lane, slot } = own;
  if (!side || !lane || slot === undefined) return 'Elle ne répond plus.';
  if (own.hp <= 0) return 'Elle se disloque : sautez !';
  switch (order) {
    case 'slide': {
      if (to.slot === undefined || to.slot === slot) return 'Vers où ?';
      if (to.slot < 0 || to.slot > lastSlot(s) || Math.abs(to.slot - slot) > BUGGY_REACH)
        return 'Trop loin.';
      return roomFor(s, own, slotX(s, to.slot), own.y) ? null : 'La place est prise.';
    }
    case 'lane':
      return roomFor(s, own, own.x, laneY('guepe', side, lane === 'near' ? 'far' : 'near'))
        ? null
        : 'La place est prise.';
    case 'cross': {
      const other: RoadSide = side === 'north' ? 'south' : 'north';
      if (bridgeAt(s, s.combat.round + 1) === other)
        return 'Le pont étroit arrive de l’autre côté.';
      return berth(s, own, other, slot, ['near', 'far']) ? null : 'Pas de place de l’autre côté.';
    }
    case 'ram':
      return ramTargets(s).some((v) => !to.vehicleId || v.id === to.vehicleId)
        ? null
        : 'Aucun char contre elle : il faut être à sa hauteur, ou juste devant ou derrière.';
    case 'dock':
      return lane === 'near' ? null : 'Il faut d’abord se coller au convoi.';
  }
}

/** Un ordre possible, et où il la mène : ce que l'on clique sur la route. */
export interface SteerChoice {
  order: SteerOrder;
  to: SteerTo;
  /** Coin de l'endroit où elle serait (ou du char visé). */
  at: { x: number; y: number };
  why: string | null;
}

/** Tout ce que ce conducteur peut lui demander, à sa place sur la route. */
export function steerChoices(s: GameState, c: Creature): SteerChoice[] {
  if (hasSteed(c)) return steedChoices(s, c);
  const own = buggyOf(s);
  const out: SteerChoice[] = [];
  const add = (order: SteerOrder, at: { x: number; y: number } | null, to: SteerTo = {}): void => {
    if (at) out.push({ order, to, at: { x: at.x, y: at.y }, why: steerProblem(s, c, order, to) });
  };
  if (!own) {
    for (const side of ['north', 'south'] as const) add('launch', launchSpot(s, c, side), { side });
    return out;
  }
  const { side, lane, slot } = own;
  if (!side || !lane || slot === undefined) return out;
  for (let d = -BUGGY_REACH; d <= BUGGY_REACH; d++)
    if (d && slot + d >= 0 && slot + d <= lastSlot(s))
      add('slide', { x: slotX(s, slot + d), y: own.y }, { slot: slot + d });
  add('lane', { x: own.x, y: laneY('guepe', side, lane === 'near' ? 'far' : 'near') });
  const over = berth(s, own, side === 'north' ? 'south' : 'north', slot, ['near', 'far']);
  if (over) add('cross', { x: slotX(s, over.slot), y: laneY('guepe', over.side, over.lane) });
  for (const v of ramTargets(s)) add('ram', v, { vehicleId: v.id });
  add('dock', { x: own.x, y: side === 'north' ? CONVOY_TOP : CONVOY_BOTTOM - 1 });
  return out;
}

export function steer(ctx: Ctx, c: Creature, order: SteerOrder, to: SteerTo = {}): void {
  if (hasSteed(c)) return rideSteed(ctx, c, order, to);
  const s = ctx.s;
  const road = s.road;
  const why = steerProblem(s, c, order, to);
  if (why || !road?.buggy || !s.combat) fail('not_allowed', why ?? 'Pas de Guêpe.');
  s.combat.actionsLeft -= STEER_COST[order];
  if (order === 'launch') return launchBuggy(ctx, c, to.side ?? 'north');
  const own = buggyOf(s);
  if (!own?.side || !own.lane || own.slot === undefined) return;
  switch (order) {
    case 'slide':
      own.slot = to.slot ?? own.slot;
      moveVehicle(ctx, own, slotX(s, own.slot), own.y);
      log(ctx, 'info', `${c.name} fait filer la Guêpe.`);
      return;
    case 'lane':
      own.lane = own.lane === 'near' ? 'far' : 'near';
      moveVehicle(ctx, own, own.x, laneY('guepe', own.side, own.lane));
      log(
        ctx,
        'info',
        own.lane === 'near' ? 'La Guêpe se colle au convoi.' : 'La Guêpe prend le large.',
      );
      return;
    case 'cross': {
      const at = berth(s, own, own.side === 'north' ? 'south' : 'north', own.slot, ['near', 'far']);
      if (!at) return;
      Object.assign(own, at);
      moveVehicle(ctx, own, slotX(s, at.slot), laneY('guepe', at.side, at.lane));
      log(ctx, 'info', 'La Guêpe passe derrière le convoi, et ressort de l’autre côté.');
      return;
    }
    case 'ram':
      return ram(ctx, c, own, to.vehicleId);
    case 'dock':
      return dock(ctx, own);
  }
}

function launchBuggy(ctx: Ctx, c: Creature, side: RoadSide): void {
  const s = ctx.s;
  const road = s.road;
  const at = launchSpot(s, c, side);
  if (!road?.buggy || !at) return;
  road.vehicles = [
    ...road.vehicles,
    {
      id: 'guepe',
      kind: 'guepe',
      name: BUGGY.name,
      own: true,
      hp: road.buggy.hp,
      hpMax: road.buggy.hpMax,
      side,
      lane: 'near',
      ...at,
      driverId: c.id,
    },
  ];
  road.buggy.out = true;
  roadMoved(ctx);
  const from = toPos(c.pos);
  c.pos = { x: at.x, y: at.y + (side === 'north' ? 0 : 1), layer: 0 };
  ctx.events.push({ type: 'vehicleJoined', vehicleId: 'guepe', riders: [c.id] });
  ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, c.pos] });
  call(ctx, `${c.name} lance la Guêpe !`, 'good');
}

function ram(ctx: Ctx, c: Creature, own: RoadVehicle, id?: string): void {
  const s = ctx.s;
  const v = ramTargets(s).find((x) => !id || x.id === id);
  if (!v) return;
  const way = steerSkill(ctx.world, c);
  const dc = ramDc(s);
  const degree = rollCheck(ctx, c, [{ label: way.label, value: way.bonus }], dc, {
    label: 'Percuter',
  });
  const good = degree === 'success' || degree === 'critSuccess';
  const back = rollDice(ctx, 2, 8).total;
  if (good) {
    call(ctx, `La Guêpe percute ${v.name} !`, 'good');
    v.plan = { kind: 'hold' };
    const aboard = ridersOf(s, v);
    hurtVehicle(ctx, v, rollDice(ctx, degree === 'critSuccess' ? 6 : 4, 8).total, 'La Guêpe');
    jolt(ctx, aboard, dc, 'Choc', (x) => atRim(v, x));
  } else {
    log(ctx, 'info', `${v.name} s’écarte à temps, et la Guêpe racle.`);
    if (degree === 'critFailure') jolt(ctx, ridersOf(s, own), 15, 'Choc', () => true);
  }
  hurtVehicle(ctx, own, back, 'Le choc en retour');
}

const atRim = (v: RoadVehicle, c: Creature): boolean => {
  const { w, h } = vehicleSize(v.kind);
  return c.pos.x === v.x || c.pos.x === v.x + w - 1 || c.pos.y === v.y || c.pos.y === v.y + h - 1;
};

/** On la hisse : tout le monde remonte, elle retrouve sa place. */
function dock(ctx: Ctx, own: RoadVehicle): void {
  const s = ctx.s;
  const road = s.road;
  if (!road?.buggy) return;
  const aboard = ridersOf(s, own);
  for (const c of aboard) {
    const spot = freeDeck(ctx, { x: own.x + 1, y: own.side === 'north' ? 8 : 11, layer: 0 });
    if (!spot) continue;
    const from = toPos(c.pos);
    c.pos = spot;
    ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, spot] });
  }
  stow(s, own);
  roadMoved(ctx);
  log(ctx, 'info', 'La Guêpe est hissée à bord.');
}

/** Elle rentre avec les coups qu'elle a pris. */
export function stow(s: GameState, own = buggyOf(s)): void {
  const road = s.road;
  if (!road?.buggy || !own) return;
  road.buggy = { hp: Math.max(1, own.hp), hpMax: road.buggy.hpMax };
  road.vehicles = road.vehicles.filter((v) => v.id !== own.id);
}

/** Après chaque action : quelqu'un d'autre reprend les rênes, ou elle s'en va. */
export function buggyWatch(ctx: Ctx): void {
  const s = ctx.s;
  const own = buggyOf(s);
  if (!own || !s.combat || own.hp <= 0) return;
  const now = driverOf(s, own);
  if (now && canAct(now)) {
    delete own.leaving;
    return;
  }
  const next = ridersOf(s, own).find(
    (c) => c.side === 'party' && canAct(c) && !c.npcAlly && !hasSteed(c),
  );
  if (next) {
    own.driverId = next.id;
    delete own.leaving;
    log(ctx, 'info', `${next.name} reprend les rênes de la Guêpe.`);
    return;
  }
  if (own.leaving !== undefined) return;
  own.leaving = s.combat.round + 2;
  call(
    ctx,
    'La Guêpe n’a plus de conducteur : elle quitte la route à la fin du prochain round.',
    'bad',
  );
}

export const buggyAboard = (s: GameState, c: Creature): boolean =>
  c.mapId === ROAD_MAP && !!buggyOf(s) && vehicleAt(s, c.pos) === buggyOf(s);
