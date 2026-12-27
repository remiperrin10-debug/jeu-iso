/**
 * Rogue Road : aux rênes de Grand-Mère, et sur les wagons.
 *
 * Conduire (GM Core p. 212) : un jet de Nature contre le DD de la bête, 1 ou 2 actions. Ici la bête
 * tient seule son allure tant qu'une main est sur les rênes : « tenir » ne demande pas de jet. Choix
 * du jeu : on peut aussi la mener à la force des bras (Athlétisme) ou à la voix (Intimidation), à
 * un DD plus haut de 2 ; chacun prend ce qui lui réussit le mieux.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log, rollCheck, rollDice } from '../combat/core.ts';
import { eventBonus } from '../survival/shop.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { call, hurtVehicle, jolt } from './falls.ts';
import {
  LAST_SLOT,
  ROAD_MAP,
  SLOTS,
  chariotsOf,
  laneY,
  onBench,
  onConvoy,
  plankCells,
  ridersOf,
  roomFor,
} from './layout.ts';
import { onEdge, unhook } from './pursuit.ts';
import type { ChariotKind, RoadOrder, RoadSide, RoadVehicle } from './types.ts';
import { moveVehicle } from './vehicles.ts';

/** DD d’un défi de niveau 3, celui de Grand-Mère. */
export const DRIVE_DC = 18;

export const ORDERS: Readonly<
  Record<RoadOrder, { name: string; cost: number; fuel: number; text: string }>
> = {
  steady: {
    name: 'Tenir les rênes',
    cost: 1,
    fuel: 0,
    text: 'Grand-Mère garde son allure. Pas de jet. Si personne ne tient les rênes pendant un round, elle s’emballe : −4 aux attaques de tous.',
  },
  brake: {
    name: 'Freiner',
    cost: 1,
    fuel: 0,
    text: 'Les chars qui ne sont pas accrochés sont emportés une position plus loin vers l’avant (deux sur un succès critique), et leur manœuvre est perdue.',
  },
  gallop: {
    name: 'Lancer au galop',
    cost: 2,
    fuel: 1,
    text: 'Les chars qui ne sont pas accrochés perdent une position (deux sur un succès critique), et leur manœuvre est perdue. −2 aux attaques de tous jusqu’à la fin du round.',
  },
  swerve: {
    name: 'Faire une embardée',
    cost: 2,
    fuel: 0,
    text: 'Le convoi heurte les chars proches de ce côté : 4d8 au char, les grappins s’arrachent, chacun à bord fait Réflexes ou tombe à terre (sur la route, au bord, en cas d’échec critique). Sur le convoi : Réflexes DD 13, ou à terre. −2 aux attaques de tous jusqu’à la fin du round.',
  },
};

export interface DriveSkill {
  label: string;
  bonus: number;
  dc: number;
}

/** La meilleure façon de mener la bête, pour ce conducteur. */
export function driveSkill(world: World, c: Creature): DriveSkill {
  const ways: DriveSkill[] = [
    { label: 'Nature', bonus: eventBonus(world, c, 'nature'), dc: DRIVE_DC },
    { label: 'Athlétisme', bonus: eventBonus(world, c, 'athletics'), dc: DRIVE_DC + 2 },
    { label: 'Intimidation', bonus: eventBonus(world, c, 'intimidation'), dc: DRIVE_DC + 2 },
  ];
  return ways.reduce((a, b) => (b.bonus - b.dc > a.bonus - a.dc ? b : a));
}

/** Pourquoi cet ordre est impossible, ou null. */
export function driveProblem(
  s: GameState,
  c: Creature,
  order: RoadOrder,
  side?: RoadSide,
): string | null {
  const road = s.road;
  if (!road || road.step !== 'chase' || !s.combat) return 'Pas de rênes à tenir.';
  if (!onBench(c.pos) || c.mapId !== ROAD_MAP)
    return 'Il faut être au siège des rênes, juste derrière Grand-Mère.';
  if (c.prone) return `${c.name} est à terre.`;
  const now = road.order?.round === s.combat.round ? road.order : undefined;
  if (now && (now.kind !== 'steady' || order === 'steady'))
    return now.kind === 'steady'
      ? 'Quelqu’un tient déjà les rênes ce round-ci.'
      : 'Grand-Mère a déjà reçu un ordre ce round-ci.';
  const def = ORDERS[order];
  if (road.fuel < def.fuel) return 'Plus de braise.';
  if (s.combat.actionsLeft < def.cost)
    return `Il faut ${def.cost} action${def.cost > 1 ? 's' : ''}.`;
  if (order === 'swerve') {
    if (!side) return 'De quel côté ?';
    if (!chariotsOf(s).some((v) => v.side === side && v.lane === 'near'))
      return `Aucun char collé au ${side === 'north' ? 'nord' : 'sud'}.`;
  }
  if ((order === 'brake' || order === 'gallop') && !chariotsOf(s).some((v) => !v.hooked))
    return 'Aucun char à distancer.';
  return null;
}

export function drive(ctx: Ctx, c: Creature, order: RoadOrder, side?: RoadSide): void {
  const s = ctx.s;
  const road = s.road;
  const problem = driveProblem(s, c, order, side);
  if (problem || !road || !s.combat) fail('not_allowed', problem ?? 'Pas de rênes.');
  const def = ORDERS[order];
  s.combat.actionsLeft -= def.cost;
  road.order = { round: s.combat.round, by: c.id, kind: order };
  if (road.pace === 'bolt') {
    road.pace = 'steady';
    call(ctx, `${c.name} reprend les rênes : Grand-Mère se calme.`, 'good');
  }
  if (order === 'steady') {
    log(ctx, 'info', `${c.name} tient les rênes.`);
    return;
  }
  road.fuel -= def.fuel;
  const way = driveSkill(ctx.world, c);
  const degree = rollCheck(ctx, c, [{ label: way.label, value: way.bonus }], way.dc, {
    label: def.name,
  });
  if (degree === 'critFailure') {
    road.pace = 'bolt';
    call(ctx, 'Grand-Mère prend le mors aux dents ! −4 aux attaques de tous.', 'bad');
    return;
  }
  if (degree === 'failure') {
    call(ctx, 'Grand-Mère n’écoute pas.', 'bad');
    return;
  }
  const far = degree === 'critSuccess' ? 2 : 1;
  if (order === 'swerve') {
    road.pace = 'rough';
    swerve(ctx, side ?? 'north');
    return;
  }
  if (order === 'gallop') road.pace = 'rough';
  call(
    ctx,
    order === 'brake'
      ? 'Coup de frein : les chars filent devant !'
      : 'Grand-Mère s’élance : les chars décrochent !',
    'good',
  );
  slip(ctx, order === 'brake' ? -far : far);
}

/** Tous les chars libres glissent de `by` positions (négatif : vers l'avant) et perdent leur élan. */
function slip(ctx: Ctx, by: number): void {
  const s = ctx.s;
  const list = chariotsOf(s)
    .filter((v) => !v.hooked)
    .sort((a, b) => (by > 0 ? b.x - a.x : a.x - b.x));
  for (const v of list) {
    v.plan = { kind: 'hold' };
    for (let k = Math.abs(by); k > 0; k--) {
      const slot = Math.max(0, Math.min(LAST_SLOT, (v.slot ?? 0) + Math.sign(by) * k));
      const y = laneY(v.kind as ChariotKind, v.side ?? 'north', v.lane ?? 'far');
      if (slot === v.slot || !roomFor(s, v, SLOTS[slot] ?? 0, y)) continue;
      v.slot = slot;
      moveVehicle(ctx, v, SLOTS[slot] ?? 0, y);
      break;
    }
  }
}

function swerve(ctx: Ctx, side: RoadSide): void {
  const s = ctx.s;
  call(ctx, `Embardée au ${side === 'north' ? 'nord' : 'sud'} !`, 'good');
  for (const v of chariotsOf(s).filter((x) => x.side === side && x.lane === 'near')) {
    const aboard = ridersOf(s, v);
    unhook(ctx, v);
    v.plan = { kind: 'hold' };
    hurtVehicle(ctx, v, rollDice(ctx, 4, 8).total, 'L’embardée');
    // Le bord opposé au convoi : c'est par là qu'on tombe.
    jolt(ctx, aboard, DRIVE_DC, 'Embardée', (c) => atRim(v, c));
    const y = laneY(v.kind as ChariotKind, side, 'far');
    if (roomFor(s, v, v.x, y)) {
      v.lane = 'far';
      moveVehicle(ctx, v, v.x, y);
    }
  }
  jolt(
    ctx,
    s.creatures.filter((c) => c.mapId === ROAD_MAP && !c.dead && onConvoy(c.pos)),
    13,
    'Embardée',
    onEdge(side === 'north' ? 'south' : 'north'),
  );
}

function atRim(v: RoadVehicle, c: Creature): boolean {
  const outer = v.side === 'north' ? v.y : v.y + (v.kind === 'char' ? 1 : 2);
  return c.pos.y === outer || c.pos.x === v.x || c.pos.x === v.x + (v.kind === 'char' ? 3 : 4);
}

/** Le char accroché dont ce personnage peut trancher les planches. */
export function hookInReach(s: GameState, c: Creature): RoadVehicle | undefined {
  return chariotsOf(s).find(
    (v) =>
      !!v.hooked &&
      c.mapId === ROAD_MAP &&
      onConvoy(c.pos) &&
      plankCells(v).some((p) => distanceFeet(c.pos, { ...p, layer: 0 }) <= 5),
  );
}

export function cutHook(ctx: Ctx, c: Creature, vehicleId: string): void {
  const v = hookInReach(ctx.s, c);
  if (!v || v.id !== vehicleId)
    fail('not_allowed', 'Il faut être sur le convoi, à côté des planches.');
  unhook(ctx, v);
  v.plan = { kind: 'hold' };
  call(ctx, `${c.name} tranche les grappins de ${v.name}.`, 'good');
}
