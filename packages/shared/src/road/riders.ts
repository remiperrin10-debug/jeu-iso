/**
 * Rogue Riders : ceux qui montent (demande de Rémi, 28/12/2026). Un cavalier et son cheval, ou une moto
 * et son sidecar, sont de tout petits chars : ils annoncent leur manœuvre et la jouent au début du
 * round suivant. Ils longent le convoi au galop, frappent au passage, puis sautent à bord ; le
 * passager d'un sidecar tire à l'arc.
 *
 * Le combat monté du Player Core, simplifié : la monture agit avec son cavalier et n'a pas de tour ;
 * on vise l'un ou l'autre. Le cheval abattu, son cavalier saute ou tombe sur la route. DD, places et
 * dé de charge sont des choix du jeu.
 */
import type { Ctx } from '../combat/core.ts';
import {
  applyDamage,
  die,
  evaluateStrike,
  log,
  occupant,
  performStrike,
  rollCheck,
  saveParts,
} from '../combat/core.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { canAct, distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
import { call, loseVehicle, swept } from './falls.ts';
import {
  CONVOY_BOTTOM,
  CONVOY_TOP,
  ROAD_MAP,
  driverOf,
  laneY,
  lastSlot,
  onConvoy,
  ridersOf,
  roomFor,
  slotX,
  vehicleAt,
  wagonAtSlot,
} from './layout.ts';
import type { ChariotKind, Manoeuvre, RoadLane, RoadVehicle } from './types.ts';
import { moveVehicle } from './vehicles.ts';

export const LANCE = 'lance-cavalier';
/** Sauter de selle quand le cheval tombe. */
export const UNHORSED_DC = 17;
const LEAP_CLEAR = 20;
/** Places parcourues d'une charge. */
export const CHARGE_REACH = 2;

export const isRidden = (v: Pick<RoadVehicle, 'kind'>): boolean =>
  v.kind === 'cheval' || v.kind === 'sidecar';

/** Les deux rangées de ce bord du convoi : ce qu'une lance atteint en passant. */
export const railRows = (side: RoadVehicle['side']): readonly [number, number] =>
  side === 'north' ? [CONVOY_TOP, CONVOY_TOP + 1] : [CONVOY_BOTTOM - 1, CONVOY_BOTTOM];

/** Ceux qu'une charge de `from` à `to` peut toucher : un char collé là fait rempart. */
function onRail(s: GameState, v: RoadVehicle, from: number, to: number): Creature[] {
  const rows = railRows(v.side);
  const [a, b] = [Math.min(from, to), Math.max(from, to) + 1];
  const y = laneY(v.kind as ChariotKind, v.side ?? 'north', 'near');
  return s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      c.mapId === ROAD_MAP &&
      !c.dead &&
      c.hp > 0 &&
      !c.structure &&
      rows.includes(c.pos.y) &&
      c.pos.x >= a &&
      c.pos.x <= b &&
      roomFor(s, v, c.pos.x, y),
  );
}

/** Ce qu'un cavalier fera au prochain round. */
export function planRider(s: GameState, v: RoadVehicle): Manoeuvre {
  const kind = v.kind as ChariotKind;
  const { side = 'north', lane, slot = 1 } = v;
  const clear = (i: number, l: RoadLane): boolean =>
    i >= 0 && i <= lastSlot(s) && roomFor(s, v, slotX(s, i), laneY(kind, side, l));
  const slots = Array.from({ length: lastSlot(s) }, (_, i) => i + 1).filter((i) =>
    wagonAtSlot(s, i),
  );
  const near = [...slots].sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot));
  if (lane === 'far') {
    if (wagonAtSlot(s, slot) && clear(slot, 'near')) return { kind: 'close' };
    const goal = near.find((i) => i !== slot && clear(i, 'near') && clear(i, 'far'));
    if (goal === undefined) return { kind: 'hold' };
    const next = slot + Math.sign(goal - slot) * Math.min(CHARGE_REACH, Math.abs(goal - slot));
    return clear(next, 'far') ? { kind: 'slide', slot: next } : { kind: 'hold' };
  }
  // Collé au convoi : il galope là où il y a quelqu'un à embrocher.
  const best = slots
    .filter((i) => i !== slot && Math.abs(i - slot) <= CHARGE_REACH && clear(i, 'near'))
    .map((i) => ({ i, n: onRail(s, v, v.x, slotX(s, i)).length }))
    .sort((a, b) => b.n - a.n || Math.abs(b.i - slot) - Math.abs(a.i - slot))[0];
  return best ? { kind: 'charge', slot: best.i } : { kind: 'hold' };
}

/** La charge annoncée : il passe devant sa proie, frappe, et finit sa course. */
export function carryCharge(ctx: Ctx, v: RoadVehicle, slot: number): void {
  const s = ctx.s;
  const kind = v.kind as ChariotKind;
  const goal = slotX(s, slot);
  const { x: start, side = 'north', lane = 'near' } = v;
  const y = laneY(kind, side, lane);
  if (!roomFor(s, v, goal, y)) {
    log(ctx, 'info', `${v.name} : la voie est bouchée, la charge tourne court.`);
    return;
  }
  const rider = driverOf(s, v);
  v.passes = (v.passes ?? 0) + 1;
  // Au passage : le moins gardé de ceux qui se tiennent au bord.
  const prey = lane === 'near' && rider && canAct(rider) ? onRail(s, v, start, goal) : [];
  const target = [...prey].sort(
    (a, b) => Number(!!a.npcAlly) - Number(!!b.npcAlly) || a.hp - b.hp,
  )[0];
  v.slot = slot;
  if (target && rider) {
    const [lo, hi] = [Math.min(start, goal), Math.max(start, goal)];
    // Il rase les planches.
    moveVehicle(ctx, v, Math.max(lo, Math.min(hi, target.pos.x)), y + (side === 'north' ? 1 : -1));
    if (evaluateStrike(s, ctx.world, rider, target, LANCE, { reaction: true }).possible) {
      call(ctx, `${rider.name} charge ${target.name}, lance baissée !`, 'bad');
      performStrike(ctx, rider, target, LANCE, { reaction: true, extraDice: 1 });
    }
  } else log(ctx, 'info', `${v.name} longe le convoi au galop.`);
  if (s.road?.vehicles.includes(v)) moveVehicle(ctx, v, goal, y);
}

export const horseOf = (s: GameState, v: RoadVehicle): Creature | undefined =>
  v.mountId ? s.creatures.find((c) => c.id === v.mountId) : undefined;

/** Un coup porté au véhicule tout entier : un cheval n'a pas de caisse, il le prend lui-même. */
export function hurtHorse(ctx: Ctx, v: RoadVehicle, amount: number, by: string): boolean {
  const horse = horseOf(ctx.s, v);
  if (!horse) return false;
  if (!horse.dead) {
    log(ctx, 'damage', `${by} : ${horse.name} encaisse.`);
    applyDamage(ctx, horse, amount, false);
  }
  return true;
}

/** Où un cavalier jeté de sa selle peut se recevoir : le convoi, ou un char voisin. */
function landing(ctx: Ctx, c: Creature, from: Pos): Pos | undefined {
  const s = ctx.s;
  const cells = ctx.world.maps[ROAD_MAP]?.def.cells ?? [];
  const free = cells
    .filter((k) => {
      const on = vehicleAt(s, k);
      return (
        k.walkable &&
        !!on &&
        !isRidden(on) &&
        on.leaving === undefined &&
        distanceFeet(from, toPos(k)) <= LEAP_CLEAR &&
        !occupant(s, ROAD_MAP, k, c.id)
      );
    })
    .sort(
      (a, b) =>
        // Chez les siens d'abord.
        Number(onConvoy(a) !== (c.side === 'party')) -
          Number(onConvoy(b) !== (c.side === 'party')) ||
        distanceFeet(from, toPos(a)) - distanceFeet(from, toPos(b)),
    )[0];
  return free && toPos(free);
}

/** Après chaque action : cheval abattu, cavalier à terre ; pilote tombé, le passager prend sa place. */
export function ridersWatch(ctx: Ctx): void {
  const s = ctx.s;
  for (const v of [...(s.road?.vehicles ?? [])]) {
    if (!isRidden(v)) continue;
    if (v.kind === 'sidecar') {
      if (driverOf(s, v)) continue;
      const next = ridersOf(s, v).find((c) => c.side === 'enemy' && canAct(c));
      if (!next || v.leaving !== undefined) continue;
      v.driverId = next.id;
      log(ctx, 'info', `${next.name} attrape le guidon.`);
      continue;
    }
    const horse = horseOf(s, v);
    if (horse && !horse.dead && horse.hp > 0) {
      v.hp = horse.hp;
      continue;
    }
    if (horse) {
      horse.fallen = true;
      horse.unconscious = true;
    }
    v.hp = 1;
    call(ctx, `${horse?.name ?? 'Le cheval'} s’effondre !`, v.own ? 'bad' : 'good');
    for (const c of ridersOf(s, v)) if (!c.structure && !c.mount) unhorse(ctx, c);
    loseVehicle(ctx, v, 'reste dans la poussière');
  }
}

function unhorse(ctx: Ctx, c: Creature): void {
  const from = toPos(c.pos);
  const to = canAct(c) ? landing(ctx, c, from) : undefined;
  if (!to) return swept(ctx, c);
  const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex', 0, true), UNHORSED_DC, {
    label: 'Sauter de selle',
  });
  if (degree !== 'success' && degree !== 'critSuccess') return swept(ctx, c);
  c.pos = to;
  ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, to] });
  log(
    ctx,
    'info',
    `${c.name} saute de selle et se reçoit ${onConvoy(to) ? 'sur le convoi' : 'sur le char voisin'}.`,
  );
}

/** Le véhicule s'en va : son cheval aussi, sans compter parmi ceux que la route a pris. */
export function dismissHorse(ctx: Ctx, horse: Creature): void {
  if (horse.dead) return;
  ctx.events.push({
    type: 'fell',
    creatureId: horse.id,
    from: toPos(horse.pos),
    to: null,
    away: 'fled',
  });
  horse.hp = 0;
  if (horse.side === 'enemy') die(ctx, horse);
  horse.dead = true;
  horse.fallen = true;
}
