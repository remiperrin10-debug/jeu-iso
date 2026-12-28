/**
 * Rogue Riders, lot 7 : un convoi ennemi à votre hauteur (data/convoys.ts). Ses wagons sont des
 * modules : pris ou brisés, ils n'aident plus personne. Quand le chef tombe, les autres se rendent.
 */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { enroll } from '../combat/bosses.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { CHIEF_CUSTOMS, CHIEF_GHOST, CUSTOMS, GHOST_FX, LEGEND, MODULES } from '../data/convoys.ts';
import type { ConvoyCar, GhostConvoy, ModuleFx } from '../data/convoys.ts';
import { HUSK_BRUTE, HUSK_ID, MIDI_ID } from '../data/roadFoes.ts';
import { companionTemplateId } from '../data/pregens.ts';
import { WAGONS } from '../data/wagons.ts';
import { toPos } from '../grid/mapIndex.ts';
import { canAct } from '../rules/geometry.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState } from '../state/types.ts';
import { call, shout } from './falls.ts';
import {
  CONVOY_BOTTOM,
  CONVOY_TOP,
  ROADSIDE,
  ROAD_MAP,
  laneY,
  plankCells,
  ridersOf,
  slotsOf,
  vehicleCells,
  wagonAtSlot,
} from './layout.ts';
import { pursuitOf } from './stages.ts';
import type { RoadVehicle, WagonKind } from './types.ts';
import { moveVehicle, roadMoved } from './vehicles.ts';

/** Même groupe que les chars de la poursuite. */
const FOE_GROUP = 'poursuite';
const CAR_HP = 60;
const CAR_W = 7;
/** Où se tient l'équipage d'un fourgon. */
const SEATS: readonly (readonly [number, number])[] = [
  [2, 0],
  [4, 2],
  [3, 1],
  [6, 1],
  [1, 1],
  [5, 2],
];

export const isCar = (v: Pick<RoadVehicle, 'kind'>): boolean => v.kind === 'fourgon';
export const carsOf = (s: Pick<GameState, 'road'>): RoadVehicle[] =>
  (s.road?.vehicles ?? []).filter(isCar).sort((a, b) => a.x - b.x);

/** Ce module aide-t-il encore les siens ? */
export const helps = (v: RoadVehicle): boolean =>
  !!v.module && !v.taken && v.hp > 0 && v.leaving === undefined;
export const moduleCount = (s: Pick<GameState, 'road'>, fx: ModuleFx): number =>
  s.road?.step === 'chase' ? carsOf(s).filter((v) => v.module === fx && helps(v)).length : 0;
export const moduleOn = (s: Pick<GameState, 'road'>, fx: ModuleFx): boolean =>
  moduleCount(s, fx) > 0;

/** Le chef, s'il est encore là. */
export const chiefOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.chief && !c.dead && !c.leftBehind);

export const ghostOf = (s: GameState): GhostConvoy => s.road?.ghost ?? LEGEND;

/** Les wagons du convoi de cette poursuite, en tête d'abord. */
export function convoyCars(s: GameState): ConvoyCar[] {
  const which = pursuitOf(s).convoy;
  if (which === 'douane') return [...CUSTOMS];
  if (which !== 'avant') return [];
  const g = ghostOf(s);
  const level = Math.max(3, Math.min(6, s.survival?.level ?? 6));
  const mates = g.recruits.slice(0, 2).map((r) => companionTemplateId(r.id, level));
  // Quatre wagons au plus : les siens, ou des plateaux nus.
  const kinds = [...g.wagons.slice(0, 4)];
  while (kinds.length < 3) kinds.push('plateau');
  return kinds.map((kind, i) => {
    const last = i === kinds.length - 1;
    const mate = mates[i];
    return {
      name: `${WAGONS[kind].name}, de l’autre côté`,
      fx: GHOST_FX[kind],
      ...(last ? { sealed: true } : {}),
      // Votre baliste, de l'autre côté.
      ...(kind === 'tour' ? { gun: true } : {}),
      crew: last
        ? [CHIEF_GHOST, HUSK_BRUTE]
        : [mate ?? HUSK_BRUTE, HUSK_ID, HUSK_ID, ...(i === 1 ? [HUSK_BRUTE] : [])],
    };
  });
}

/** Le convoi arrive au sud, bande lointaine, tout attelé. */
export function bringConvoy(ctx: Ctx): Creature[] {
  const s = ctx.s;
  const road = s.road;
  const cars = convoyCars(s);
  if (!road || cars.length === 0) return [];
  const slots = slotsOf(s);
  const x0 = (slots[1] ?? 8) - 1;
  const y = laneY('fourgon', 'south', 'far');
  const ghost = pursuitOf(s).convoy === 'avant' ? ghostOf(s) : undefined;
  const list = cars.map((car, i): RoadVehicle => {
    const x = x0 + i * CAR_W;
    // La place du convoi la plus proche : pour les textes, et pour savoir où jeter les planches.
    const slot = slots.reduce(
      (b, sx, k) => (Math.abs(sx - x) < Math.abs((slots[b] ?? 0) - x) ? k : b),
      0,
    );
    return {
      id: `fourgon-${i + 1}`,
      kind: 'fourgon',
      name: car.name,
      x,
      y,
      hp: CAR_HP,
      hpMax: CAR_HP,
      side: 'south',
      lane: 'far',
      slot,
      ...(car.fx ? { module: car.fx } : {}),
      ...(car.sealed ? { sealed: true } : {}),
      ...(car.gun ? { gun: 'ready' as const } : {}),
    };
  });
  road.vehicles = [...road.vehicles, ...list];
  roadMoved(ctx);
  const out: Creature[] = [];
  cars.forEach((car, i) => {
    const v = list[i];
    if (!v) return;
    car.crew.forEach((id, k) => {
      const elite = (s.survival?.level ?? 3) >= 5 ? ctx.world.templates[`${id}-elite`] : undefined;
      const t = elite ?? ctx.world.templates[id];
      const seat = SEATS[k];
      if (!t || !seat) return;
      const mate = ghost?.recruits.find((r) => id.startsWith(`renfort-${r.id}-`));
      const chief = k === 0 && !!car.sealed;
      const n = s.creatures.filter((c) => c.templateId === t.id).length + 1;
      const c = newCreature(
        t,
        `${v.id}-${k + 1}`,
        chief && ghost
          ? `${ghost.hero}, de l’autre côté`
          : chief
            ? t.name
            : mate
              ? `${mate.name}, de l’autre côté`
              : `${t.name} ${n}`,
        ROAD_MAP,
        { x: v.x + seat[0], y: v.y + seat[1], layer: 0 },
        FOE_GROUP,
      );
      c.side = 'enemy';
      // La Douane défend ses fourgons ; ceux d'avant visent aussi Grand-Mère.
      c.role = ghost && k % 2 ? 'breaker' : 'hunter';
      if (mate) c.frail = true;
      if (chief) {
        c.chief = true;
        c.role = 'hunter';
        // Un chef se mesure à toute l'équipe.
        const more = Math.round(
          t.hpMax * 0.1 * s.creatures.filter((x) => !!x.companion && !x.dead).length,
        );
        c.bonusHp = (c.bonusHp ?? 0) + more;
        c.hp += more;
      }
      if (road.vows?.includes('effroi')) c.frightened = 2;
      s.creatures.push(c);
      out.push(c);
      if (s.combat) enroll(ctx, c);
    });
    ctx.events.push({
      type: 'vehicleJoined',
      vehicleId: v.id,
      riders: out.filter((c) => c.id.startsWith(`${v.id}-`)).map((c) => c.id),
    });
  });
  log(ctx, 'turn', `Un convoi vient à votre hauteur : ${list.map((v) => v.name).join(', ')}.`);
  return out;
}

/** Ses planches trouveraient-elles un plancher en face ? */
export function canPlank(s: GameState, v: RoadVehicle): boolean {
  if (v.sealed || v.slot === undefined) return false;
  const y = v.side === 'north' ? CONVOY_TOP : CONVOY_BOTTOM;
  const floor = (s.road?.vehicles ?? [])
    .filter((w) => w.kind in WAGONS && !w.cut)
    .flatMap(vehicleCells)
    .filter((c) => c.y === y && c.walkable);
  return plankCells({ ...v, hooked: true }).some((p) => floor.some((c) => c.x === p.x));
}

/** Début d'un round : ce que les modules encore debout font pour les leurs. */
export function convoyRound(ctx: Ctx, round: number): void {
  const s = ctx.s;
  const cars = carsOf(s);
  if (cars.length === 0) return;
  const care = 5 * moduleCount(s, 'regen');
  if (care > 0) {
    let n = 0;
    for (const c of s.creatures) {
      if (c.side !== 'enemy' || c.dead || c.structure || c.leftBehind || c.mapId !== ROAD_MAP)
        continue;
      const max = maxHpOf(ctx.world, c);
      if (c.hp >= max || c.hp <= 0) continue;
      const by = Math.min(care, max - c.hp);
      c.hp += by;
      n += 1;
      ctx.events.push({ type: 'healed', creatureId: c.id, amount: by });
    }
    if (n > 0) log(ctx, 'info', `Leur infirmerie rend jusqu’à ${care} PV à ${n} des leurs.`);
  }
  if (round % 2 === 1 || round < 3) return;
  for (const v of cars.filter((x) => x.module === 'swarm' && helps(x))) {
    const t = ctx.world.templates[HUSK_ID];
    const seat = vehicleCells(v).find(
      (k) =>
        k.walkable &&
        !s.creatures.some(
          (c) => !c.dead && c.mapId === ROAD_MAP && c.pos.x === k.x && c.pos.y === k.y,
        ),
    );
    if (!t || !seat) continue;
    const n = s.creatures.filter((c) => c.templateId === t.id).length + 1;
    const c = newCreature(
      t,
      `leve-${round}-${v.id}`,
      `${t.name} ${n}`,
      ROAD_MAP,
      toPos(seat),
      FOE_GROUP,
    );
    c.side = 'enemy';
    c.role = 'breaker';
    s.creatures.push(c);
    enroll(ctx, c);
    ctx.events.push({ type: 'climbed', creatureIds: [c.id] });
    log(ctx, 'turn', `${c.name} se lève dans ${v.name.replace(/^L/, 'l')}.`);
  }
}

/** Deux fourgons pris : la Directrice quitte sa Caisse, et vient. */
const ROUSED = 2;
export const customsRoused = (s: GameState): boolean =>
  carsOf(s).filter((v) => v.taken || v.hp <= 0).length >= ROUSED;

/** Après chaque action : un fourgon de pris, un chef qui tombe. */
export function convoyWatch(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  for (const v of carsOf(s)) {
    if (v.taken || v.leaving !== undefined) continue;
    const aboard = ridersOf(s, v).filter((c) => canAct(c) && !c.structure);
    if (aboard.some((c) => c.side === 'enemy') || !aboard.some((c) => c.side === 'party')) continue;
    v.taken = true;
    const chief = chiefOf(s);
    if (chief?.templateId === CHIEF_CUSTOMS && carsOf(s).filter((x) => x.taken).length === ROUSED)
      shout(ctx, chief, 'Qui a signé la sortie de ce fourgon ? Personne ? J’arrive.');
    const lost = v.module ? MODULES[v.module].effect : undefined;
    call(
      ctx,
      `${v.name} est à vous !${lost ? ` Perdu pour eux : ${lost.toLowerCase()}.` : ''}`,
      'good',
    );
  }
  const led = s.creatures.find((c) => c.chief);
  if (!led || road.yielded || chiefOf(s)) return;
  surrender(ctx, led);
}

/** Le chef est tombé : les autres posent leurs armes. */
export function surrender(ctx: Ctx, chief: Creature): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  road.yielded = true;
  road.trophy = true;
  const rest = s.creatures.filter(
    (c) => c.side === 'enemy' && !c.dead && !c.leftBehind && c.mapId === ROAD_MAP,
  );
  const words =
    chief.templateId === MIDI_ID
      ? 'Midi est tombé. Autour, les chars ralentissent, un à un.'
      : chief.templateId === CHIEF_GHOST
        ? 'Il s’assoit. Les autres s’assoient aussi, à leur place.'
        : 'La Directrice est tombée. Les autres rangent leurs armes, dans l’ordre.';
  call(ctx, words, 'good');
  shout(
    ctx,
    rest.find((c) => canAct(c) && c.templateId !== HUSK_ID),
    chief.templateId === MIDI_ID ? 'Il est quelle heure ?' : 'On se rend.',
  );
  for (const c of rest) {
    ctx.events.push({ type: 'fell', creatureId: c.id, from: toPos(c.pos), to: null });
    c.leftBehind = true;
    c.mapId = ROADSIDE;
  }
  road.fuses = [];
  if (rest.length > 0) log(ctx, 'turn', `Ils se rendent : ${rest.map((c) => c.name).join(', ')}.`);
}

/** Un fourgon a quitté la route : ceux de derrière se rattellent, d'un cran vers l'avant. */
export function closeRanks(ctx: Ctx, gap: RoadVehicle): void {
  const s = ctx.s;
  for (const v of carsOf(s)) {
    if (v.x < gap.x) continue;
    delete v.hooked;
    moveVehicle(ctx, v, v.x - CAR_W, v.y);
    const slots = slotsOf(s);
    v.slot = slots.reduce(
      (b, sx, k) => (Math.abs(sx - v.x) < Math.abs((slots[b] ?? 0) - v.x) ? k : b),
      0,
    );
  }
}

/** Ce wagon est-il en face d'un des vôtres ? (textes) */
export const besideWagon = (s: GameState, v: RoadVehicle): string | undefined =>
  v.slot === undefined ? undefined : wagonAtSlot(s, v.slot)?.name;

/** Partie perdue : ce qu'il en restera, de l'autre côté. Null si elle n'est pas perdue. */
export function ghostFrom(s: GameState): GhostConvoy | null {
  const road = s.road;
  const run = s.survival;
  if (!road?.trip || road.report?.result !== 'lost' || !run?.hero) return null;
  const wagons = road.vehicles
    .filter((v) => v.kind in WAGONS)
    .sort((a, b) => a.x - b.x)
    .map((v) => v.kind as WagonKind);
  return {
    hero: run.hero.name,
    ...(run.hero.kit ? { kit: run.hero.kit } : {}),
    recruits: s.creatures.flatMap((c) =>
      c.companion && c.side === 'party' ? [{ id: c.companion, name: c.name }] : [],
    ),
    wagons: wagons.length > 0 ? wagons : ['plateau'],
  };
}
