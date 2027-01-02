/**
 * Rogue Riders : le déroulement d'une poursuite (stages.ts dit lesquelles).
 *
 * Tout ce qui roule bouge au début du round, comme annoncé au round précédent : les manœuvres des
 * chars, puis les obstacles de la route, puis les renforts. Un char sans conducteur quitte la route
 * à la fin du round suivant, avec ceux qui n'ont pas sauté.
 */
import { huntOn, huntRound, huntWatch, loseHunt } from './hunt.ts';
import { enroll } from '../combat/bosses.ts';
import type { Ctx } from '../combat/core.ts';
import {
  adjustDamage,
  applyDamage,
  flies,
  log,
  occupant,
  rollCheck,
  rollDice,
  saveParts,
  setProne,
} from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { basicSaveFactor } from '../combat/spells.ts';
import { CRIER_ID, MIDI_ID, TORCH_ID } from '../data/roadFoes.ts';
import { isPilot, pilotOfTemplate } from '../data/roadPilots.ts';
import { WAGONS } from '../data/wagons.ts';
import { toPos } from '../grid/mapIndex.ts';
import { canAct, distanceFeet } from '../rules/geometry.ts';
import { newCreature } from '../state/initialState.ts';
import { hasVariant } from '../survival/heroes.ts';
import type { Creature, GameState } from '../state/types.ts';
import { braced } from './board.ts';
import { blowUp } from './convoy.ts';
import { call, hurtVehicle, jolt, loseVehicle, retire, shout } from './falls.ts';
import { canPlank, convoyRound, convoyWatch, isCar } from './foeConvoy.ts';
import {
  CONVOY_BOTTOM,
  CONVOY_TOP,
  DECK,
  ROAD_MAP,
  chariotsOf,
  driverOf,
  isWagon,
  laneY,
  lastSlot,
  onConvoy,
  pilotOf,
  ridersOf,
  roomFor,
  slotName,
  slotX,
  slotsOf,
  vehicleAt,
  vehicleCells,
  wagonAtSlot,
} from './layout.ts';
import { FRIGHT_HURT } from './mood.ts';
import { SPEEDS, atSpeed, impactDice, shiftSpeed, speedOf } from './speed.ts';
import { moraleWatch, oursAboard } from './morale.ts';
import { hasCard, hasFind } from './owned.ts';
import { buggyWatch } from './buggy.ts';
import { steedWatch } from './steed.ts';
import { carryCharge, isRidden, planRider, ridersWatch } from './riders.ts';
import { fireGun, planGun } from './guns.ts';
import { isNight, nightRound } from './night.ts';
import { isParked, sceneBeat, sceneGoesOn, sceneRound, sceneWatch } from './scene.ts';
import { bridgeAt, pursuitOf } from './stages.ts';
import { BATTERY, LAST_RIDE } from './stages.ts';
import type { Arrival, Pursuit } from './stages.ts';
import { actOf, thinned } from './journey.ts';
import { MAX_DEGREE } from '../data/degrees.ts';
import { CAPTAIN, ELITES } from '../data/elites.ts';
import type {
  ChariotKind,
  Manoeuvre,
  RoadLane,
  RoadSide,
  RoadVehicle,
  WagonKind,
} from './types.ts';
import { moveVehicle, roadMoved } from './vehicles.ts';

export const FOE_GROUP = 'poursuite';
const ARCH_DC = 18;
const LANCER = 'zenith-lancier';

const TORCH_NAMES = [
  'Juillet',
  'Cigale',
  'Soufre',
  'Aurore',
  'Lampion',
  'Étoupe',
  'Midinette',
  'Tison',
  'Paille',
  'Aubaine',
  'Suie',
  'Zénobie',
];

/** Où s'installe l'équipage, en cases depuis le coin du char : conducteur, puis les autres. */
const SEATS: Readonly<Record<ChariotKind, readonly (readonly [number, number])[]>> = {
  char: [
    [0, 0],
    [2, 1],
    [2, 0],
    [3, 1],
  ],
  lourd: [
    [0, 1],
    [3, 1],
    [2, 2],
    [1, 0],
    [4, 2],
    [3, 0],
  ],
  // Monseigneur est en chaire.
  chaire: [
    [0, 1],
    [2, 1],
    [3, 0],
    [4, 2],
    [4, 1],
    [1, 0],
  ],
  fourgon: [],
  // Le conducteur, puis les servants du mangonneau.
  batterie: [
    [0, 1],
    [3, 1],
    [2, 2],
    [4, 0],
  ],
  guepe: [],
  // Le cavalier en selle, puis son cheval ; le pilote de la moto, puis son passager.
  cheval: [
    [1, 0],
    [0, 0],
  ],
  sidecar: [
    [1, 0],
    [1, 1],
  ],
};

const CHARIOT_HP: Readonly<Record<ChariotKind, number>> = {
  char: 30,
  lourd: 60,
  chaire: 80,
  fourgon: 60,
  batterie: 45,
  guepe: 40,
  cheval: 26,
  sidecar: 25,
};
/** Bélier : dégâts au wagon, et DD pour rester debout. */
const RAM: Readonly<Record<ChariotKind, { count: number; dc: number }>> = {
  char: { count: 3, dc: 15 },
  lourd: { count: 4, dc: 18 },
  chaire: { count: 4, dc: 18 },
  fourgon: { count: 4, dc: 18 },
  batterie: { count: 4, dc: 18 },
  guepe: { count: 3, dc: 15 },
  // Trop légers : ils n'essaient pas.
  cheval: { count: 0, dc: 0 },
  sidecar: { count: 0, dc: 0 },
};

const NIGHT_NOTES: Readonly<Record<number, string>> = {
  3: 'Un Gardien éteint se hisse à bord.',
  4: 'Un Porteur de noir arrive : tant qu’il est debout, la nuit va plus vite.',
  6: 'Un autre Gardien éteint.',
};

/** Ce que la route réserve au round `round`, ou null. */
export function roadBeat(s: GameState, round: number): string | null {
  if (isParked(s)) return sceneBeat(s, round);
  const due = pending(s).filter((a) => a.round === round);
  const p = pursuitOf(s);
  if (p.arches.includes(round))
    return 'Arche basse : qui est debout en hauteur sera fauché (couchez-vous, ou descendez).';
  const side = bridgeAt(s, round);
  if (side) {
    const at = side === 'north' ? 'nord' : 'sud';
    return `Pont étroit : plus de bande au ${at}. Tout char resté au ${at} s’écrase.`;
  }
  if (p.dark && round <= p.rounds) return NIGHT_NOTES[round] ?? null;
  if (round === p.rounds + 1) return `En vue : ${p.goal}. Vous êtes passés.`;
  return due.map((a) => a.notice ?? `${a.name} en vue.`)[0] ?? null;
}

/** Degré 2 : un mangonneau de plus chez les Cavaliers. */
const GUNS_DEGREE = 2;
/** Une poursuite menée par les Cavaliers. */
export const isZenith = (p: Pursuit): boolean =>
  !p.scene &&
  !p.dark &&
  !p.convoy &&
  p.arrivals.some(
    (a) => !a.extra && (a.crew.includes('zenith-cavalier') || a.crew.includes(LANCER)),
  );

/** Tout ce qui viendra dans cette poursuite, avec ce qu'une élite ou un degré y ajoute. */
export function arrivalsOf(s: GameState): readonly Arrival[] {
  const road = s.road;
  const p = pursuitOf(s);
  if (!road || p.scene || p.dark) return p.arrivals;
  const more: Arrival[] = [];
  const act = actOf(road.trip);
  if (road.elite === 'horloger' || (isZenith(p) && (road.degree ?? 0) >= GUNS_DEGREE && act >= 2))
    more.push(BATTERY);
  if ((road.degree ?? 0) >= MAX_DEGREE && p.id === 'avant') more.push(LAST_RIDE);
  // Les renforts se suivent de plus près : une poursuite ne traîne pas. Pas dans
  // les plus faciles, par où l'on commence.
  return [...p.arrivals, ...more]
    .map((a) => ({ ...a, crew: thinned(s, a.crew) }))
    .map((a) => (!p.convoy && p.danger > 1 && a.round > 2 ? { ...a, round: a.round - 1 } : a))
    .sort((a, b) => a.round - b.round);
}

/** Un chef est annoncé : tant qu'il n'est pas venu, la route vide ne suffit pas pour gagner. */
const LATE_CHIEF = /^(zenith-midi|montalbe-aine|gracie-manque|chene-pere|grumeau-gros)/;
const chiefsToCome = (s: GameState): Arrival[] =>
  pending(s).filter((a) => a.crew.some((id) => LATE_CHIEF.test(id)));

function pending(s: GameState): Arrival[] {
  const road = s.road;
  return arrivalsOf(s).filter((a) => !road?.arrived.includes(a.id) && (!a.extra || !!road?.extra));
}

/** La route est vide : on a gagné, sauf si un chef annoncé doit encore venir. */
export const moreToCome = (s: GameState): boolean =>
  s.road?.walk || s.road?.yielded
    ? false
    : huntOn(s)
      ? true
      : isParked(s)
        ? sceneGoesOn(s)
        : isNight(s) || (pursuitOf(s).convoy ? pending(s).length > 0 : chiefsToCome(s).length > 0);

export const foesOnRoad = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) =>
      c.side === 'enemy' &&
      c.group === FOE_GROUP &&
      !c.mount &&
      !c.dead &&
      !c.leftBehind &&
      !c.broken &&
      c.hp > 0,
  );

/** Une place libre sur la bande lointaine, la plus proche de celle qu'on voulait. */
export function berth(
  s: GameState,
  v: RoadVehicle,
  side: RoadSide,
  slot: number,
  lanes: readonly RoadLane[] = ['far'],
): { side: RoadSide; lane: RoadLane; slot: number } | null {
  const kind = v.kind as ChariotKind;
  const slots = slotsOf(s)
    .map((_, i) => i)
    .filter((i) => i > 0)
    .sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot) || b - a);
  for (const lane of lanes)
    for (const i of slots)
      if (roomFor(s, v, slotX(s, i), laneY(kind, side, lane))) return { side, lane, slot: i };
  return null;
}

/** Ils suivent vos progrès : leurs aînés au niveau 5 (6 pour les Cavaliers), quand ils existent. */
function toughen(s: GameState, id: string): string {
  const level = s.survival?.level ?? 3;
  if (id === 'zenith-cavalier') return level >= 6 ? `${id}-elite` : id;
  return level >= 5 ? `${id}-elite` : id;
}

/** Un char et son équipage entrent en scène. */
export function bringIn(ctx: Ctx, a: Arrival): Creature[] {
  const s = ctx.s;
  const road = s.road;
  if (!road) return [];
  road.arrived = [...road.arrived, a.id];
  const v: RoadVehicle = {
    id: a.id,
    kind: a.kind,
    name: a.name,
    x: 0,
    y: 0,
    hp: CHARIOT_HP[a.kind],
    hpMax: CHARIOT_HP[a.kind],
    ...(a.kind === 'batterie' ? { gun: 'ready' as const } : {}),
  };
  const other: RoadSide = a.side === 'north' ? 'south' : 'north';
  const closed = bridgeAt(s, s.combat?.round ?? 0);
  const slot = Math.max(1, lastSlot(s) - a.rear);
  // Un cavalier arrive au galop, déjà contre le convoi.
  const lanes: readonly RoadLane[] = isRidden(v) ? ['near', 'far'] : ['far'];
  const at =
    (a.side === closed ? null : berth(s, v, a.side, slot, lanes)) ??
    (other === closed ? null : berth(s, v, other, slot, lanes));
  if (!at) return [];
  Object.assign(v, at, { x: slotX(s, at.slot), y: laneY(a.kind, at.side, at.lane) });
  road.vehicles = [...road.vehicles, v];
  roadMoved(ctx);
  const crew: Creature[] = [];
  a.crew
    .map((id) => (ctx.world.templates[toughen(s, id)] ? toughen(s, id) : id))
    .forEach((templateId, i) => {
      const t = ctx.world.templates[templateId];
      const seat = SEATS[a.kind][i];
      if (!t || !seat) return;
      const n = s.creatures.filter((c) => c.templateId === templateId).length + 1;
      const alone = templateId === MIDI_ID || templateId === CRIER_ID;
      // Une Mèche a un nom : Monseigneur les dit tous à midi.
      const called =
        templateId === TORCH_ID ? TORCH_NAMES[(road.torches ?? 0) % TORCH_NAMES.length] : undefined;
      if (called) road.torches = (road.torches ?? 0) + 1;
      const c = newCreature(
        t,
        `${a.id}-${i + 1}`,
        alone ? t.name : `${t.name} ${called ?? n}`,
        ROAD_MAP,
        { x: v.x + seat[0], y: v.y + seat[1], layer: 0 },
        FOE_GROUP,
      );
      c.side = 'enemy';
      if (a.kind === 'cheval' && i === 1) {
        c.mount = true;
        v.mountId = c.id;
        v.hpMax = v.hp = c.hp;
      }
      if (road.vows?.includes('effroi')) c.frightened = 2;
      c.role = templateId.startsWith(LANCER) ? 'hunter' : 'breaker';
      if (templateId === MIDI_ID) c.role = 'hunter';
      if (road.elite === 'cadence') c.tempHp = 8;
      // D'un degré à l'autre, il s'enhardit.
      if (templateId === MIDI_ID && road.degree) {
        const more = Math.round(t.hpMax * 0.1 * road.degree);
        c.bonusHp = (c.bonusHp ?? 0) + more;
        c.hp += more;
        if (road.degree >= 3) c.edge = { label: 'résolu', attack: 1 };
      }
      // Monseigneur se mesure à toute l'équipe : moitié de PV en plus par recrue.
      if (templateId === MIDI_ID) {
        const more = Math.round(
          t.hpMax * 0.25 * s.creatures.filter((x) => !!x.companion && !x.dead).length,
        );
        c.bonusHp = (c.bonusHp ?? 0) + more;
        c.hp += more;
        if (
          road.trip &&
          pursuitOf(s).id === 'miroir' &&
          !road.paid &&
          road.flags?.includes('midi-non')
        )
          c.tempHp = 20;
      }
      // Le Miroir : c'est son rendez-vous, et il ira jusqu'au bout.
      if (templateId === MIDI_ID && road.trip && pursuitOf(s).id === 'miroir') c.chief = true;
      if (i === 0) v.driverId = c.id;
      s.creatures.push(c);
      crew.push(c);
      if (s.combat && !c.mount) enroll(ctx, c);
    });
  ctx.events.push({ type: 'vehicleJoined', vehicleId: v.id, riders: crew.map((c) => c.id) });
  log(
    ctx,
    'turn',
    `${v.name} rejoint la poursuite : ${crew
      .filter((c) => !c.mount)
      .map((c) => c.name)
      .join(', ')}.`,
  );
  return crew;
}

/** Avant l'abordage, le premier char est déjà là, grappins en place : on se place en le sachant. */
export function hookFirst(ctx: Ctx): RoadVehicle | undefined {
  const s = ctx.s;
  for (const v of chariotsOf(s)) {
    const { side, slot } = v;
    if ((v.kind !== 'char' && v.kind !== 'lourd') || !side || slot === undefined) continue;
    const open = slotsOf(s)
      .map((_, i) => i)
      .filter((i) => {
        const w = wagonAtSlot(s, i);
        return i > 0 && !!w && !WAGONS[w.kind as WagonKind].walled;
      })
      .sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot));
    const at = open.find((i) =>
      roomFor(s, v, slotX(s, i), laneY(v.kind as ChariotKind, side, 'near')),
    );
    if (at === undefined) continue;
    Object.assign(v, { lane: 'near', slot: at });
    moveVehicle(ctx, v, slotX(s, at), laneY(v.kind as ChariotKind, side, 'near'));
    v.hooked = true;
    roadMoved(ctx);
    return v;
  }
  return undefined;
}

/** L'élite a un capitaine : le premier combattant de la première ligne. */
export function crownCaptain(ctx: Ctx, crew: readonly Creature[]): Creature | undefined {
  const s = ctx.s;
  const id = s.road?.elite;
  if (!id) return undefined;
  const def = ELITES[id];
  const drivers = new Set(chariotsOf(s).map((v) => v.driverId));
  const c = [...crew]
    .filter((x) => !drivers.has(x.id) && !x.mount && x.templateId !== TORCH_ID)
    .sort((a, b) => b.hp - a.hp)[0];
  if (!c) return undefined;
  const proud = id === 'plein-sud';
  const more = CAPTAIN.hp * (proud ? 2 : 1);
  c.name = def.name;
  c.bonusHp = (c.bonusHp ?? 0) + more;
  c.hp += more;
  c.edge = {
    label: 'capitaine',
    attack: CAPTAIN.attack,
    damage: CAPTAIN.damage * (proud ? 2 : 1),
    ...(proud ? { ac: 1 } : {}),
  };
  return c;
}

/** Ce que ce char fera au prochain round. */
export function planChariot(s: GameState, v: RoadVehicle): Manoeuvre | undefined {
  const kind = v.kind as ChariotKind;
  const { side, lane, slot } = v;
  const round = s.combat?.round ?? 0;
  if (isCar(v)) return planCar(s, v);
  if (!side || !lane || slot === undefined || v.leaving !== undefined || !driverOf(s, v))
    return undefined;
  if (v.hooked) return { kind: 'haul' };
  if (bridgeAt(s, round + 1) === side && !v.line) return { kind: 'merge' };
  if (v.line) return { kind: 'hold' };
  // La proie ne cherche qu'à s'écarter.
  if (v.prey) return { kind: lane === 'near' ? 'drift' : 'hold' };
  if (isRidden(v)) return planRider(s, v);
  const gun = planGun(s, v);
  if (gun) return gun;
  // On n'aborde pas un wagon à parois pleines ; la Citerne d'abord. Plus de wagon : Grand-Mère.
  const open = slotsOf(s).flatMap((_, i) => {
    const w = wagonAtSlot(s, i);
    return w && !w.cut && !WAGONS[w.kind as WagonKind].walled ? [{ i, w }] : [];
  });
  const water = open.filter((o) => o.w.kind === 'citerne');
  const goals = open.length > 0 ? open.map((o) => o.i) : [0];
  const clear = (i: number, l: RoadLane): boolean =>
    roomFor(s, v, slotX(s, i), laneY(kind, side, l));
  const toward = (l: RoadLane): number | null => {
    const thirst = (i: number): number => (water.some((o) => o.i === i) ? 0 : 1);
    const near = [...goals].sort(
      (a, b) => thirst(a) - thirst(b) || Math.abs(a - slot) - Math.abs(b - slot),
    );
    const goal = near.find((i) => (i === slot || clear(i, l)) && clear(i, 'near'));
    return goal ?? null;
  };
  // La Chaire reste au loin jusqu'au dernier assaut.
  if (kind === 'chaire' && round < (v.id === LAST_RIDE.id ? 6 : pursuitOf(s).pulpit)) {
    const watch = Math.max(1, lastSlot(s) - 2);
    return slot !== watch && clear(slot + Math.sign(watch - slot), 'far')
      ? { kind: 'slide', slot: slot + Math.sign(watch - slot) }
      : { kind: 'hold' };
  }
  const step = 2;
  if (lane === 'far') {
    const goal = toward('far');
    if (goal === null) return { kind: 'hold' };
    if (goal === slot) return clear(slot, 'near') ? { kind: 'close' } : { kind: 'hold' };
    const next = slot + Math.sign(goal - slot) * Math.min(step, Math.abs(goal - slot));
    return clear(next, 'far') ? { kind: 'slide', slot: next } : { kind: 'hold' };
  }
  if (!goals.includes(slot)) {
    const goal = toward('near');
    if (goal === null || goal === slot) return { kind: 'drift' };
    const next = slot + Math.sign(goal - slot) * Math.min(step, Math.abs(goal - slot));
    return clear(next, 'near') ? { kind: 'slide', slot: next } : { kind: 'drift' };
  }
  const boarders = ridersOf(s, v).filter((c) => c.id !== v.driverId && canAct(c)).length;
  if (kind !== 'char' && slot > 0) return boarders > 0 ? { kind: 'hook' } : { kind: 'ram' };
  return boarders > 0 ? { kind: 'hold' } : { kind: 'ram' };
}

/** Un fourgon se colle au convoi, jette ses planches, et n'en bouge plus. */
function planCar(s: GameState, v: RoadVehicle): Manoeuvre | undefined {
  if (v.leaving !== undefined) return undefined;
  if (v.lane === 'far') return { kind: 'close' };
  return !v.hooked && !v.taken && canPlank(s, v) ? { kind: 'hook' } : { kind: 'hold' };
}

export function planChariots(ctx: Ctx): void {
  const road = ctx.s.road;
  if (!road) return;
  for (const v of chariotsOf(ctx.s)) {
    const plan = planChariot(ctx.s, v);
    if (plan) v.plan = plan;
    else delete v.plan;
  }
}

/** « se colle au convoi à hauteur de la Tour ». */
export function manoeuvreText(s: GameState, v: RoadVehicle): string {
  const place = slotName(s, v.slot ?? 0);
  if (v.leaving !== undefined) {
    const left = v.leaving - (s.combat?.round ?? 0);
    return left <= 1
      ? 'quitte la route à la fin de ce round'
      : 'quitte la route à la fin du prochain round';
  }
  const p = v.plan;
  if (v.prey && p?.kind === 'hold') return 'la proie : montez à bord';
  switch (p?.kind) {
    case 'slide':
      return `glisse à hauteur ${slotName(s, p.slot)}`;
    case 'charge':
      return `va charger le long du convoi, jusqu’à hauteur ${slotName(s, p.slot)}`;
    case 'close':
      return `se colle au convoi, à hauteur ${place}`;
    case 'drift':
      return 's’écarte';
    case 'merge':
      return `passe au ${v.side === 'north' ? 'sud' : 'nord'} avant le pont`;
    case 'ram':
      return `va heurter le convoi, à hauteur ${place}`;
    case 'hook':
      return `va jeter ses planches, à hauteur ${place}`;
    case 'haul':
      return `tire sur le wagon, à hauteur ${place}`;
    case 'fire':
      return 'va tirer : le pot à braise tombera dans la zone rouge';
    case 'load':
      return 'recharge son mangonneau';
    default:
      return v.line ? 'tenu par votre filin' : 'garde sa place';
  }
}

/** Tout ce qui se tient sur un wagon (ou sur Grand-Mère), à hauteur de ce char. */
function facing(s: GameState, v: RoadVehicle): { wagon?: RoadVehicle; people: Creature[] } {
  const wagon = v.slot === undefined ? undefined : wagonAtSlot(s, v.slot);
  if (wagon) return { wagon, people: ridersOf(s, wagon) };
  return {
    people: s.creatures.filter(
      (c) => c.mapId === ROAD_MAP && !c.dead && onConvoy(c.pos) && !vehicleAt(s, c.pos),
    ),
  };
}

/** Au bord du convoi, du côté de ce char. */
export const onEdge =
  (side: RoadSide | undefined) =>
  (c: Creature): boolean =>
    onConvoy(c.pos) && c.pos.y === (side === 'north' ? CONVOY_TOP : CONVOY_BOTTOM);

function strikeConvoy(ctx: Ctx, v: RoadVehicle, count: number, what: string): void {
  const s = ctx.s;
  const roll = rollDice(ctx, count, 8);
  const { wagon } = facing(s, v);
  if (wagon) hurtVehicle(ctx, wagon, roll.total, what);
  else if (v.slot === 0) {
    const beast = s.creatures.find((c) => c.id === s.survival?.heartId && !c.dead);
    if (beast) {
      log(ctx, 'damage', `${what} : ${roll.text} = ${roll.total} contre ${beast.name}.`);
      applyDamage(ctx, beast, roll.total, false, 0, 'bludgeoning');
    }
  }
}

function carryOut(ctx: Ctx, v: RoadVehicle): void {
  const s = ctx.s;
  const kind = v.kind as ChariotKind;
  const { plan, side, lane, slot } = v;
  const car = isCar(v);
  if (!plan || !side || !lane || slot === undefined || !(car || driverOf(s, v))) return;
  const go = (to: { side?: RoadSide; lane?: RoadLane; slot?: number }): boolean => {
    const next = { side, lane, slot, ...to };
    const x = car ? v.x : slotX(s, next.slot);
    const y = laneY(kind, next.side, next.lane);
    if (!roomFor(s, v, x, y)) return false;
    // La place d'abord : la carte se compose avec le côté des planches.
    Object.assign(v, next);
    moveVehicle(ctx, v, x, y);
    return true;
  };
  switch (plan.kind) {
    case 'slide':
      go({ slot: plan.slot });
      return;
    case 'charge':
      carryCharge(ctx, v, plan.slot);
      return;
    case 'close':
      if (go({ lane: 'near' })) log(ctx, 'info', `${v.name} se colle au convoi.`);
      return;
    case 'drift':
      go({ lane: 'far' });
      return;
    case 'merge': {
      const other: RoadSide = side === 'north' ? 'south' : 'north';
      const at = berth(s, v, other, slot, ['far', 'near']);
      if (at && go(at)) log(ctx, 'info', `${v.name} se rabat de l’autre côté.`);
      return;
    }
    case 'ram': {
      const ram = RAM[kind];
      const dice = impactDice(s, ram.count);
      log(ctx, 'info', `${v.name} heurte le convoi !`);
      strikeConvoy(ctx, v, dice, `Le bélier de ${v.name}`);
      jolt(ctx, facing(s, v).people, ram.dc, 'Secousse', onEdge(side));
      hurtVehicle(ctx, v, rollDice(ctx, dice, 8).total, 'Le choc en retour');
      return;
    }
    case 'hook': {
      // Freiner ou galoper a pu l'amener devant des parois pleines, ou devant Grand-Mère.
      const w = wagonAtSlot(s, slot);
      if (!w || (!car && WAGONS[w.kind as WagonKind].walled)) {
        log(ctx, 'info', `${v.name} jette ses planches dans le vide.`);
        return;
      }
      v.hooked = true;
      roadMoved(ctx);
      call(ctx, `${v.name} jette ses planches et ses grappins.`, 'bad');
      return;
    }
    case 'haul':
      strikeConvoy(ctx, v, 3, `Les grappins de ${v.name}`);
      return;
    case 'fire':
      fireGun(ctx, v, plan.at);
      return;
    case 'load':
    case 'hold':
  }
}

/** Décroche un char : qui se tient sur ses planches recule à son bord, ou bascule. */
export function unhook(ctx: Ctx, v: RoadVehicle): void {
  const s = ctx.s;
  if (!v.hooked) return;
  const gap = v.side === 'north' ? CONVOY_TOP - 1 : CONVOY_BOTTOM + 1;
  const on = s.creatures.filter(
    (c) => c.mapId === ROAD_MAP && !c.dead && c.pos.y === gap && vehicleAt(s, c.pos) === v,
  );
  delete v.hooked;
  const index = (): ReturnType<typeof mapNow> => mapNow(ctx);
  roadMoved(ctx);
  for (const c of on) {
    const dy = (v.side === 'north' ? -1 : 1) * (c.side === 'enemy' ? 1 : -1);
    const back = index()
      ?.cellsAt(c.pos.x, gap + dy)
      .find((k) => k.walkable && !occupant(s, ROAD_MAP, k, c.id));
    if (!back) continue;
    const from = toPos(c.pos);
    c.pos = toPos(back);
    ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, c.pos] });
    setProne(ctx, c, 'les planches cèdent');
  }
}

const mapNow = (ctx: Ctx) => ctx.world.maps[ROAD_MAP];

/** L'amélioration qui met ce wagon à l'abri de l'arche. */
const sheltered = (v: RoadVehicle | undefined): boolean => v?.kind === 'tour' && v.up === 'b';

/** Ceux que l'arche fauchera s'ils restent debout : en hauteur, hors d'une tour à créneaux. */
function exposedToArch(ctx: Ctx): Creature[] {
  const s = ctx.s;
  const index = mapNow(ctx);
  return s.creatures.filter(
    (c) =>
      c.mapId === ROAD_MAP &&
      !c.dead &&
      !c.structure &&
      !sheltered(vehicleAt(s, c.pos)) &&
      (index?.cellAtPos(c.pos)?.z ?? 0) >= DECK + 2,
  );
}

function lowArch(ctx: Ctx): void {
  const s = ctx.s;
  const standing = exposedToArch(ctx).filter((c) => !c.prone);
  ctx.events.push({ type: 'roadSight', sight: 'arch' });
  call(
    ctx,
    standing.length > 0 ? 'L’arche basse !' : 'L’arche basse passe au-dessus des têtes.',
    'route',
  );
  if (standing.length === 0) return;
  const roll = rollDice(ctx, impactDice(s, 4), 6);
  for (const c of standing) {
    const degree = rollCheck(
      ctx,
      c,
      [...saveParts(ctx.world, c, 'reflex'), ...braced(s, c)],
      atSpeed(s, ARCH_DC),
      {
        label: 'Réflexes contre l’arche',
      },
    );
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0) applyDamage(ctx, c, amount, degree === 'critFailure', 0, 'bludgeoning');
    if (!c.dead && (degree === 'failure' || degree === 'critFailure')) setProne(ctx, c, 'l’arche');
  }
}

function narrowBridge(ctx: Ctx, side: RoadSide): void {
  const s = ctx.s;
  ctx.events.push({ type: 'roadSight', sight: 'bridge', side });
  call(ctx, `Le pont étroit : la bande ${side === 'north' ? 'nord' : 'sud'} disparaît !`, 'route');
  for (const v of (s.road?.vehicles ?? []).filter((x) => !isWagon(x)))
    if (v.side === side) loseVehicle(ctx, v, 's’écrase contre le parapet');
}

/** Un char qui n'a plus de conducteur secoue ceux qui sont dessus. */
const ADRIFT_DC = 17;

/** L'un des vôtres est encore sur un char qui s'en va : on le dit, en grand. */
function warnAboard(ctx: Ctx, v: RoadVehicle): void {
  const ours = oursAboard(ctx.s, v);
  if (ours.length === 0 || v.own) return;
  const names = ours.map((c) => c.name).join(', ');
  call(
    ctx,
    `${names} ${ours.length > 1 ? 'sont' : 'est'} sur ${v.name} : sautez avant qu’il ne quitte la route, ou c’est la chute !`,
    'bad',
  );
}

/** Un char vient de perdre son conducteur ; Monseigneur est à bout. Vérifié après chaque action. */
export function roadWatch(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const combat = s.combat;
  if (!road || !combat || combat.outcome) return;
  if (road.walk) return moraleWatch(ctx);
  if (road.step !== 'chase') return;
  if (road.scene) {
    sceneWatch(ctx);
    return moraleWatch(ctx);
  }
  huntWatch(ctx);
  convoyWatch(ctx);
  napkin(ctx);
  if (road.yielded) return;
  ridersWatch(ctx);
  for (const v of chariotsOf(s)) {
    if (isCar(v) || v.leaving !== undefined || driverOf(s, v)) continue;
    delete v.plan;
    // Accroché à un wagon, il tient encore : tant que son équipage se bat.
    if (v.hooked && ridersOf(s, v).some((c) => c.side === 'enemy' && !c.mount && canAct(c))) {
      if (!v.loose)
        call(ctx, `${v.name} n’a plus de conducteur, mais ses grappins tiennent.`, 'route');
      v.loose = true;
      continue;
    }
    delete v.hooked;
    roadMoved(ctx);
    v.leaving = combat.round + 2;
    call(
      ctx,
      v.kind === 'cheval'
        ? `${v.name} : la selle est vide, le cheval s’en ira à la fin du prochain round.`
        : v.kind === 'sidecar'
          ? `${v.name} : plus personne au guidon, elle quitte la route à la fin du prochain round.`
          : `${v.name} n’a plus de conducteur : il part de travers, et quitte la route à la fin du prochain round.`,
      'good',
    );
    if (!isRidden(v)) {
      // Il zigzague : tout le monde à bord se rattrape, ou tombe à terre ; au pire, sur la route.
      jolt(ctx, ridersOf(s, v), ADRIFT_DC, 'Char sans conducteur', () => true);
      warnAboard(ctx, v);
    }
  }
  buggyWatch(ctx);
  steedWatch(ctx);
  moraleWatch(ctx);
  const cocher = s.creatures.find((c) => isPilot(c.templateId) || c.name === 'Cocher');
  if (!road.pilotDown && (!cocher || cocher.dead || cocher.unconscious)) {
    road.pilotDown = true;
    const { name, called } = pilotOfTemplate(road.pilot);
    const who = called === name ? name : `Le${called.slice(2)}`;
    call(ctx, `${who} est hors de combat ! Un garde court aux rênes, s’il en reste un.`, 'bad');
  }
  // Qui a pris les rênes y reste, au lieu de retourner à la baliste.
  const reins = pilotOf(s);
  if (reins) reins.guardOrder = 'hold';
  road.fuses = road.fuses.filter((f) =>
    s.creatures.some((c) => c.id === f.creatureId && canAct(c) && !c.leftBehind),
  );
  const midi = s.creatures.find((c) => c.templateId === MIDI_ID && !c.leftBehind);
  if (!midi || road.midiGone) return;
  if (midi.dead) {
    road.midiGone = true;
    return;
  }
  if (midi.hp > maxHpOf(ctx.world, midi) / 2) return;
  if (midi.chief) return unmask(ctx, midi);
  retire(ctx, midi, 'Il suffit. Je vous reverrai à midi, mon enfant.');
}

/** La nappe de Rosalie : le premier ennemi qui monte à bord, à chaque round, glisse. */
function napkin(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  if (!road || !s.combat || !hasFind(s, 'nappe')) return;
  const aboard = s.creatures.filter(
    (c) => c.side === 'enemy' && !c.dead && !c.structure && c.mapId === ROAD_MAP && onConvoy(c.pos),
  );
  const fresh = aboard.find((c) => !road.climbers?.includes(c.id));
  road.climbers = aboard.map((c) => c.id);
  if (!fresh || road.tripped === s.combat.round || fresh.prone || flies(ctx.world, fresh)) return;
  road.tripped = s.combat.round;
  setProne(ctx, fresh, 'la nappe de Rosalie');
}

/** Le mangonneau de l'Horloger : un pot sur le char le plus chargé. */
function clockShot(ctx: Ctx): void {
  const s = ctx.s;
  const v = chariotsOf(s)
    .filter((x) => x.leaving === undefined)
    .sort((a, b) => ridersOf(s, b).length - ridersOf(s, a).length)[0];
  if (!v) return;
  const roll = rollDice(ctx, 4, 6);
  call(ctx, `Le mangonneau de l’Horloger : un pot éclate sur ${v.name}.`, 'good');
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  for (const c of ridersOf(s, v).filter((x) => x.side === 'enemy' && !x.dead)) {
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), CLOCK_DC, {
      label: 'Réflexes contre le pot',
    });
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0) applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'fire'), false);
  }
  ctx.quietDamage = quiet ?? false;
  hurtVehicle(ctx, v, roll.total, 'Le pot à braise');
}
const CLOCK_DC = 20;

/** Carte « Elle mord ». */
function bite(ctx: Ctx, beast: Creature): void {
  const near = ctx.s.creatures
    .filter(
      (c) =>
        c.side === 'enemy' &&
        !c.dead &&
        c.mapId === ROAD_MAP &&
        distanceFeet(beast.pos, c.pos) <= 5,
    )
    .sort((a, b) => a.hp - b.hp)[0];
  if (!near) return;
  const roll = rollDice(ctx, 2, 8);
  log(ctx, 'damage', `Grand-Mère mord ${near.name} : ${roll.text} = ${roll.total}.`);
  applyDamage(ctx, near, adjustDamage(ctx, near, roll.total, 'piercing'), false);
}

/** Le Miroir : à mi-PV, son masque se brise, et il ne se retire plus. */
function unmask(ctx: Ctx, midi: Creature): void {
  const road = ctx.s.road;
  if (!road || road.unmasked) return;
  road.unmasked = true;
  // Les Mèches voient un homme : plus aucune ne sautera pour lui.
  road.doubt = 99;
  midi.edge = { label: 'à découvert', attack: 1, damage: 4, ac: -2 };
  call(
    ctx,
    'Le masque se brise ! Plus aucune Mèche ne sautera. Lui frappe plus fort, et se couvre moins.',
    'good',
  );
  shout(ctx, midi, 'Ne regardez pas. Ne me regardez pas.');
}

/** Début d'un round : tout ce qui était annoncé arrive, puis on annonce la suite. */
export function roadRound(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const combat = s.combat;
  if (!road || road.step !== 'chase' || !combat) return;
  const round = combat.round;
  // Pour l'écran de victoire : le combat est déjà rangé quand il s'affiche.
  if (s.survival?.tally) s.survival.tally = { ...s.survival.tally, rounds: round };
  if (road.scene) return sceneRound(ctx, round);
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  if (round > pursuitOf(s).rounds) {
    loseHunt(ctx, 'Trop tard : vous le regardez passer.');
    road.passed = true;
    return;
  }
  // Les rênes : personne ne les a tenues au round précédent, elle s'emballe.
  if (road.order?.round !== round - 1) {
    if (road.pace !== 'bolt')
      call(ctx, 'Personne aux rênes : Grand-Mère s’emballe ! −4 aux attaques de tous.', 'bad');
    road.pace = 'bolt';
  } else road.pace = 'steady';
  // Blessée au round précédent, elle prend peur, et accélère.
  if (road.mood && road.mood.until < round) delete road.mood;
  const lost = (road.beastHp ?? beast?.hp ?? 0) - (beast?.hp ?? 0);
  // Avant le 02/01/2027, elle devenait « nerveuse » ; sa peur se lit maintenant dans la vitesse.
  if (lost >= FRIGHT_HURT && shiftSpeed(ctx, 1))
    call(ctx, `Grand-Mère saigne et prend peur : on file ${SPEEDS[speedOf(s)]?.name}.`, 'bad');
  if (beast) road.beastHp = beast.hp;
  if (road.zeal !== undefined && road.zeal < round) delete road.zeal;
  for (const v of road.vehicles.filter((x) => x.rigged && (x.leaving ?? 99) <= round))
    blowUp(ctx, v);
  for (const v of [...road.vehicles])
    if (v.leaving !== undefined && v.leaving <= round && road.vehicles.includes(v)) {
      if (v.prey) loseHunt(ctx, `${v.name} verse au fossé, et tout ce qu’il portait avec.`);
      loseVehicle(ctx, v, v.cut ? 'reste derrière' : 'quitte la route');
    }
  for (const v of chariotsOf(s)) if (v.leaving === round + 1) warnAboard(ctx, v);
  if (isNight(s)) nightRound(ctx, round);
  for (const v of road.vehicles)
    if (v.line && v.line.until <= round) {
      delete v.line;
      log(ctx, 'info', `Le filin casse : ${v.name} est libre.`);
    }
  convoyRound(ctx, round);
  if (beast && !beast.dead && hasVariant(s, 'treize', 'a'))
    beast.hp = Math.min(maxHpOf(ctx.world, beast), beast.hp + 5);
  if (beast && !beast.dead && hasCard(s, 'mord')) bite(ctx, beast);
  if (round === 2 && hasFind(s, 'mangonneau')) clockShot(ctx);
  if (pursuitOf(s).arches.includes(round)) lowArch(ctx);
  for (const v of chariotsOf(s)) carryOut(ctx, v);
  const bridge = bridgeAt(s, round);
  if (bridge) narrowBridge(ctx, bridge);
  // Plus personne sur la route, sauf un chef annoncé : il presse le pas.
  const due = pending(s).filter((a) => a.round <= round);
  const early = pursuitOf(s).convoy ? pending(s) : chiefsToCome(s);
  const empty = foesOnRoad(s).length === 0;
  const next = empty && (due.length === 0 || !pursuitOf(s).convoy) ? early.slice(0, 1) : due;
  for (const a of next) bringIn(ctx, a);
  huntRound(ctx);
  planChariots(ctx);
  const midi = s.creatures.find((c) => c.templateId === MIDI_ID && canAct(c) && !c.leftBehind);
  const words = pursuitOf(s).sermons[round];
  if (words) {
    if (midi) shout(ctx, midi, words);
    else log(ctx, 'info', `Au loin, la voix de Monseigneur Midi : « ${words} »`);
  }
  // Le pilote ouvre le round : on choisit ce qu'il tente en connaissant les manœuvres annoncées.
  const pilot = pilotOf(s);
  if (pilot) combat.order = [pilot.id, ...combat.order.filter((id) => id !== pilot.id)];
  const soon = roadBeat(s, round + 1);
  // L'arche se crie un round à l'avance, en grand (demande de Rémi, 01/01/2027).
  if (archSoon(s, round)) {
    const up = exposedToArch(ctx).filter((c) => c.side === 'party');
    call(
      ctx,
      `Arche basse au prochain round ! ${
        up.length > 0
          ? `En hauteur : ${up.map((c) => c.name).join(', ')}. Couchez-vous, ou descendez.`
          : 'Personne des vôtres en hauteur.'
      }`,
      'bad',
    );
  } else if (soon) call(ctx, `Au prochain round — ${soon}`, 'route');
}

/** Une arche basse passe au round suivant. */
export const archSoon = (s: GameState, round = s.combat?.round ?? 0): boolean =>
  !isParked(s) && pursuitOf(s).arches.includes(round + 1);

/** Case du véhicule la plus proche où se tenir (placement). */
export const deckCells = (v: RoadVehicle): { x: number; y: number }[] =>
  vehicleCells(v).filter((c) => c.walkable);
