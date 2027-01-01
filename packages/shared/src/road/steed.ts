/**
 * Rogue Riders : Tocsin, le cheval de Garance (demande de Rémi, 28/12/2026). Il trotte derrière le
 * convoi ; en poursuite, elle saute en selle et se faufile entre les chars, là où la Guêpe ne passe
 * pas. Il n'a pas de tour : chaque ordre coûte une action à sa cavalière (Player Core, Donner un
 * ordre à un animal). Lancé au galop, le prochain coup de lance du tour touche et frappe plus fort,
 * comme la Charge du cavalier et le trait jouter, simplifiés.
 */
import { hasTrait } from '../survival/heroes.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log, setProne } from '../combat/core.ts';
import { toPos } from '../grid/mapIndex.ts';
import { canAct } from '../rules/geometry.ts';
import { newCreature } from '../state/initialState.ts';
import type { Abilities } from '../data/templates.ts';
import type { Creature, GameState } from '../state/types.ts';
import { call } from './falls.ts';
import { freeDeck } from './halt.ts';
import {
  CONVOY_BOTTOM,
  CONVOY_TOP,
  ROAD_MAP,
  chariotsOf,
  driverOf,
  isWagon,
  laneY,
  lastSlot,
  ridersOf,
  roomFor,
  slotX,
  steedOf,
  vehicleAt,
  wagonAtSlot,
} from './layout.ts';
import { isNight } from './night.ts';
import { bridgeAt } from './stages.ts';
import type { SteerChoice, SteerTo } from './buggy.ts';
import type { RoadLane, RoadSide, RoadVehicle, SteerOrder } from './types.ts';
import { moveVehicle, roadMoved } from './vehicles.ts';

export const STEED = { id: 'tocsin', name: 'Tocsin', template: 'tocsin' } as const;
export const RIDER_COMPANION = 'garance';
/** Places parcourues au galop, d'une action. */
export const steedReach = (s: GameState): number => (hasTrait(s, 'foulees') ? 4 : 3);
export const STEED_COST: Readonly<Record<Exclude<SteerOrder, 'ram'>, number>> = {
  launch: 1,
  slide: 1,
  lane: 1,
  cross: 1,
  dock: 1,
};

/** Ses dons d'archétype : lus sur sa fiche de la partie (survival/paths.ts). */
const riderAbilities = (s: GameState, c: Creature): Abilities =>
  s.customTemplates?.[c.templateId]?.abilities ?? {};
/** Monture impressionnante : Tocsin avance une fois par tour sans qu'on le lui demande. */
export const steedFree = (s: GameState, c: Creature): boolean =>
  !!riderAbilities(s, c).steedFree && !!s.combat && c.steedMoved !== s.combat.round;
/** Ce que coûte cet ordre, à l'instant. */
export const steedCost = (s: GameState, c: Creature, order: SteerOrder): number =>
  order === 'ram' || (order !== 'launch' && steedFree(s, c)) ? 0 : STEED_COST[order];

/** Elle est Capitaine depuis janvier 2027 ; les parties d'avant l'ont encore comme Rider. */
export const hasSteed = (c: Pick<Creature, 'companion' | 'rider'>): boolean =>
  !!c.rider || c.companion === RIDER_COMPANION;

const other = (side: RoadSide): RoadSide => (side === 'north' ? 'south' : 'north');
const LANES: readonly RoadLane[] = ['near', 'far'];

/** Une place libre à hauteur de ce wagon, contre le convoi, ou entre les chars. */
function spotAt(
  s: GameState,
  v: Pick<RoadVehicle, 'id'>,
  side: RoadSide,
  slot: number,
  lanes: readonly RoadLane[] = LANES,
): { side: RoadSide; lane: RoadLane; slot: number; x: number; y: number } | null {
  const x = slotX(s, slot);
  const probe = { ...v, kind: 'cheval', x: 0, y: 0 } as RoadVehicle;
  for (const lane of lanes) {
    const y = laneY('cheval', side, lane);
    if (roomFor(s, probe, x, y)) return { side, lane, slot, x, y };
  }
  return null;
}

function mountSpot(s: GameState, c: Creature, side: RoadSide): ReturnType<typeof spotAt> {
  const w = vehicleAt(s, c.pos);
  if (!w || !isWagon(w)) return null;
  for (let i = 1; i <= lastSlot(s); i++)
    if (wagonAtSlot(s, i) === w) return spotAt(s, STEED, side, i);
  return null;
}

export function steedProblem(
  s: GameState,
  c: Creature,
  order: SteerOrder,
  to: SteerTo = {},
): string | null {
  const road = s.road;
  if (!road || road.step !== 'chase' || road.scene || !s.combat) return 'Pas de poursuite.';
  if (order === 'ram') return 'Un cheval ne percute pas un char.';
  if (c.prone) return `${c.name} est à terre.`;
  const cost = steedCost(s, c, order);
  if (s.combat.actionsLeft < cost) return `Il faut ${cost} action${cost > 1 ? 's' : ''}.`;
  const own = steedOf(s);
  if (order === 'launch') {
    if (own) return 'Tocsin est déjà lancé.';
    if (road.steedDown) return 'Tocsin est tombé : il lui faut une halte.';
    if (isNight(s)) return 'Tocsin n’entre pas dans le noir.';
    if (!to.side) return 'De quel côté ?';
    if (bridgeAt(s, s.combat.round + 1) === to.side) return 'Le pont étroit arrive de ce côté.';
    return mountSpot(s, c, to.side) ? null : 'Pas de place de ce côté, à hauteur de ce wagon.';
  }
  if (!own) return 'Tocsin suit le convoi.';
  if (own.driverId !== c.id || vehicleAt(s, c.pos) !== own) return `${c.name} n’est pas en selle.`;
  const { side, lane, slot } = own;
  if (!side || !lane || slot === undefined) return 'Tocsin ne répond plus.';
  switch (order) {
    case 'slide':
      if (to.slot === undefined || to.slot === slot) return 'Vers où ?';
      if (to.slot < 0 || to.slot > lastSlot(s) || Math.abs(to.slot - slot) > steedReach(s))
        return 'Trop loin.';
      return spotAt(s, own, side, to.slot, [to.lane ?? lane]) ? null : 'La place est prise.';
    case 'lane':
      return spotAt(s, own, side, slot, [lane === 'near' ? 'far' : 'near'])
        ? null
        : 'La place est prise.';
    case 'cross':
      if (bridgeAt(s, s.combat.round + 1) === other(side))
        return 'Le pont étroit arrive de l’autre côté.';
      return spotAt(s, own, other(side), slot) ? null : 'Pas de place de l’autre côté.';
    case 'dock':
      return lane === 'near' ? null : 'Il faut d’abord se coller au convoi.';
  }
}

export function steedChoices(s: GameState, c: Creature): SteerChoice[] {
  const own = steedOf(s);
  const out: SteerChoice[] = [];
  const add = (order: SteerOrder, at: { x: number; y: number } | null, to: SteerTo = {}): void => {
    if (at) out.push({ order, to, at: { x: at.x, y: at.y }, why: steedProblem(s, c, order, to) });
  };
  if (!own) {
    for (const side of ['north', 'south'] as const) add('launch', mountSpot(s, c, side), { side });
    return out;
  }
  const { side, lane, slot } = own;
  if (!side || !lane || slot === undefined) return out;
  const reach = steedReach(s);
  for (let d = -reach; d <= reach; d++)
    if (d && slot + d >= 0 && slot + d <= lastSlot(s)) {
      const to = slot + d;
      add('slide', { x: slotX(s, to), y: own.y }, { slot: to });
      // Là où il y a un char, l'autre bande aussi : d'un galop, on finit contre lui.
      if (chariotsOf(s).some((v) => v.side === side && v.slot === to)) {
        const aside = lane === 'near' ? 'far' : 'near';
        add(
          'slide',
          { x: slotX(s, to), y: laneY('cheval', side, aside) },
          { slot: to, lane: aside },
        );
      }
    }
  add('lane', { x: own.x, y: laneY('cheval', side, lane === 'near' ? 'far' : 'near') });
  add('cross', spotAt(s, own, other(side), slot));
  add('dock', { x: own.x, y: side === 'north' ? CONVOY_TOP : CONVOY_BOTTOM });
  return out;
}

export function rideSteed(ctx: Ctx, c: Creature, order: SteerOrder, to: SteerTo = {}): void {
  const s = ctx.s;
  const road = s.road;
  const why = steedProblem(s, c, order, to);
  if (why || !road || !s.combat || order === 'ram') fail('not_allowed', why ?? 'Impossible.');
  const cost = steedCost(s, c, order);
  s.combat.actionsLeft -= cost;
  if (cost === 0) c.steedMoved = s.combat.round;
  if (order === 'launch') return mountUp(ctx, c, to.side ?? 'north');
  const own = steedOf(s);
  if (!own?.side || !own.lane || own.slot === undefined) return;
  switch (order) {
    case 'slide':
      own.slot = to.slot ?? own.slot;
      own.lane = to.lane ?? own.lane;
      c.gallop = s.combat.round;
      moveVehicle(ctx, own, slotX(s, own.slot), laneY('cheval', own.side, own.lane));
      log(ctx, 'info', `${c.name} éperonne Tocsin : au galop, lance baissée.`);
      return;
    case 'lane':
      own.lane = own.lane === 'near' ? 'far' : 'near';
      moveVehicle(ctx, own, own.x, laneY('cheval', own.side, own.lane));
      log(
        ctx,
        'info',
        own.lane === 'near' ? 'Tocsin serre le convoi.' : 'Tocsin se glisse entre les chars.',
      );
      return;
    case 'cross': {
      const at = spotAt(s, own, other(own.side), own.slot);
      if (!at) return;
      Object.assign(own, { side: at.side, lane: at.lane });
      moveVehicle(ctx, own, at.x, at.y);
      log(ctx, 'info', 'Tocsin passe derrière le convoi, et ressort de l’autre côté.');
      return;
    }
    case 'dock':
      return dismount(ctx, own, `${c.name} remonte à bord, Tocsin suit au trot.`);
  }
}

function mountUp(ctx: Ctx, c: Creature, side: RoadSide): void {
  const s = ctx.s;
  const road = s.road;
  const at = mountSpot(s, c, side);
  const t = ctx.world.templates[STEED.template];
  if (!road || !at || !t) return;
  const horse = newCreature(
    t,
    STEED.id,
    STEED.name,
    ROAD_MAP,
    { x: at.x, y: at.y, layer: 0 },
    'fortin',
  );
  horse.side = 'party';
  horse.mount = true;
  horse.helper = true;
  // Un compagnon grandit avec sa cavalière : 8 PV et 1 de CA par niveau.
  const more = Math.max(0, (s.survival?.level ?? 3) - 3);
  const extra =
    8 * more + (hasTrait(s, 'caparacon') ? 15 : 0) + (riderAbilities(s, c).steedHp ?? 0);
  if (extra > 0) {
    horse.bonusHp = extra;
    horse.hp += extra;
  }
  if (more > 0) {
    horse.edge = { label: 'niveau', ac: more, save: more };
  }
  road.vehicles = [
    ...road.vehicles,
    {
      id: STEED.id,
      kind: 'cheval',
      name: STEED.name,
      own: true,
      hp: horse.hp,
      hpMax: horse.hp,
      ...at,
      driverId: c.id,
      mountId: horse.id,
    },
  ];
  s.creatures = [...s.creatures.filter((x) => x.id !== STEED.id), horse];
  roadMoved(ctx);
  const from = toPos(c.pos);
  c.pos = { x: at.x + 1, y: at.y, layer: 0 };
  ctx.events.push({ type: 'vehicleJoined', vehicleId: STEED.id, riders: [c.id, horse.id] });
  ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, c.pos] });
  call(ctx, `${c.name} saute en selle !`, 'good');
}

/** Tocsin reprend sa place derrière le convoi ; qui est encore dessus remonte à bord. */
function dismount(ctx: Ctx, own: RoadVehicle, text: string): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  for (const c of ridersOf(s, own)) {
    if (c.mount) continue;
    const y = own.side === 'north' ? CONVOY_TOP : CONVOY_BOTTOM;
    const spot = freeDeck(ctx, { x: own.x + 1, y, layer: 0 });
    if (!spot) continue;
    const from = toPos(c.pos);
    c.pos = spot;
    ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, spot] });
    if (!canAct(c)) setProne(ctx, c, 'glisse de selle');
  }
  road.vehicles = road.vehicles.filter((v) => v.id !== own.id);
  s.creatures = s.creatures.filter((c) => c.id !== own.mountId);
  roadMoved(ctx);
  log(ctx, 'info', text);
}

/** Après chaque action : sans cavalière valide, il la ramène, ou rentre seul. */
export function steedWatch(ctx: Ctx): void {
  const s = ctx.s;
  const own = steedOf(s);
  if (!own) return;
  const rider = driverOf(s, own);
  if (rider && canAct(rider)) return;
  const fallen = ridersOf(s, own).find((c) => !c.mount);
  dismount(
    ctx,
    own,
    fallen ? `Tocsin ramène ${fallen.name} au convoi.` : 'Tocsin rentre seul au convoi.',
  );
}
