/**
 * Rogue Riders, lot 8 : se lancer sur les chars ennemis. Un wagon ouvert porte un équipement au plus :
 * un tremplin (on bondit jusqu'à la bande lointaine) ou un harpon à filin (on tient le char, et
 * l'on glisse jusqu'à lui). Prix, portées et DD sont des choix du jeu.
 */
import { atSpeed } from './speed.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log, occupant, rollCheck, setProne } from '../combat/core.ts';
import { WAGONS } from '../data/wagons.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { distanceFeet } from '../rules/geometry.ts';
import { eventBonus } from '../survival/shop.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { boardSkill, isWeaving, weaveDc } from './board.ts';
import { call, fallOffRoad } from './falls.ts';
import { isCar } from './foeConvoy.ts';
import { ROAD_MAP, chariotsOf, isWagon, vehicleAt, vehicleCells } from './layout.ts';
import type { RoadVehicle, WagonGear, WagonKind } from './types.ts';

export const GEAR: Readonly<Record<WagonGear, { name: string; cost: number; text: string }>> = {
  ramp: {
    name: 'Tremplin',
    cost: 2,
    text: 'Depuis ce wagon, 2 actions : bondir jusqu’à 30 ft, sur n’importe quel char, même au large. Acrobaties ou Athlétisme DD 15 : raté, on arrive à terre ; échec critique, on tombe.',
  },
  harpoon: {
    name: 'Harpon à filin',
    cost: 3,
    text: 'Depuis ce wagon, 2 actions : Athlétisme DD 16 contre un char à 60 ft. Touché, il ne manœuvre plus pendant deux rounds, et l’on glisse jusqu’à lui pour 1 action, sans jet.',
  },
  flamer: {
    name: 'Lance-flammes',
    cost: 4,
    text: 'Un engin sur ce wagon. À côté de lui, 1 action : un cône de feu de 25 ft, Réflexes de base, une fois par round, puis 3 actions pour le recharger, à plusieurs si vous voulez. Il brûle aussi la caisse des chars, et les vôtres.',
  },
};
export const RAMP_FEET = 30;
export const RAMP_DC = 15;
export const LINE_FEET = 60;
export const LINE_DC = 16;

/** Pourquoi on ne peut pas monter cet équipement ici, ou null. */
export function gearProblem(s: GameState, id: string, gear: WagonGear): string | null {
  const v = s.road?.vehicles.find((x) => x.id === id);
  if (!v || !isWagon(v)) return 'Wagon inconnu.';
  if (WAGONS[v.kind as WagonKind].walled) return 'Pas entre des parois pleines.';
  if (v.gear) return `Déjà équipé : ${GEAR[v.gear].name.toLowerCase()}.`;
  const { cost } = GEAR[gear];
  return (s.survival?.works?.points ?? 0) < cost ? `Il faut ${cost} ferraille.` : null;
}

/** Le wagon équipé sur lequel il se tient. */
export function gearHere(s: GameState, c: Creature, gear: WagonGear): RoadVehicle | undefined {
  const v = c.mapId === ROAD_MAP ? vehicleAt(s, c.pos) : undefined;
  return v && isWagon(v) && v.gear === gear && v.hp > 0 && s.road?.step === 'chase' && !s.road.scene
    ? v
    : undefined;
}

const landings = (s: GameState, world: World, c: Creature, v: RoadVehicle): Pos[] => {
  const index = world.maps[ROAD_MAP];
  return vehicleCells(v).flatMap((k) => {
    const cell = index?.cellAtPos({ x: k.x, y: k.y, layer: 0 });
    return cell?.walkable && !occupant(s, ROAD_MAP, cell, c.id) ? [toPos(cell)] : [];
  });
};

/** Où l'on peut se lancer d'ici. */
export function launchTargets(
  s: GameState,
  world: World,
  c: Creature,
  how: 'ramp' | 'line',
): Pos[] {
  if (c.prone || c.mapId !== ROAD_MAP) return [];
  if (how === 'ramp') {
    if (!gearHere(s, c, 'ramp')) return [];
    return (s.road?.vehicles ?? [])
      .filter((v) => !isWagon(v))
      .flatMap((v) => landings(s, world, c, v))
      .filter((p) => distanceFeet(c.pos, p) <= RAMP_FEET);
  }
  return chariotsOf(s)
    .filter((v) => v.line && distanceFeet(c.pos, { ...v.line, layer: 0 }) <= 5)
    .flatMap((v) => landings(s, world, c, v));
}

export const launchCost = (how: 'ramp' | 'line'): number => (how === 'ramp' ? 2 : 1);

export function rampSkill(
  s: GameState,
  world: World,
  c: Creature,
): { label: string; bonus: number; dc: number } {
  return {
    ...boardSkill(world, c),
    dc: isWeaving(s) ? Math.max(atSpeed(s, RAMP_DC), weaveDc(s)) : atSpeed(s, RAMP_DC),
  };
}

export function launch(ctx: Ctx, c: Creature, how: 'ramp' | 'line', to: Pos): void {
  const s = ctx.s;
  if (!launchTargets(s, ctx.world, c, how).some((p) => p.x === to.x && p.y === to.y))
    fail('invalid_step', 'On ne peut pas se lancer jusque-là.');
  const from = toPos(c.pos);
  if (how === 'line') {
    c.pos = toPos(to);
    ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, c.pos] });
    log(ctx, 'info', `${c.name} glisse le long du filin.`);
    return;
  }
  const { label, bonus, dc } = rampSkill(s, ctx.world, c);
  const degree = rollCheck(ctx, c, [{ label, value: bonus }], dc, {
    label: 'S’élancer du tremplin',
  });
  if (degree === 'critFailure') {
    log(ctx, 'damage', `${c.name} rate son élan.`);
    fallOffRoad(ctx, c, from);
    return;
  }
  c.pos = toPos(to);
  ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, c.pos] });
  log(ctx, 'info', `${c.name} s’envole du tremplin.`);
  if (degree === 'failure') setProne(ctx, c, 'atterrissage');
}

/** Chars que le harpon peut accrocher d'ici. */
export const lineTargets = (s: GameState, c: Creature): RoadVehicle[] =>
  gearHere(s, c, 'harpoon')
    ? chariotsOf(s).filter(
        (v) =>
          !isCar(v) &&
          !v.line &&
          v.leaving === undefined &&
          vehicleCells(v).some(
            (k) => distanceFeet(c.pos, { x: k.x, y: k.y, layer: 0 }) <= LINE_FEET,
          ),
      )
    : [];

export const lineBonus = (world: World, c: Creature): number => eventBonus(world, c, 'athletics');

export function shootLine(ctx: Ctx, c: Creature, vehicleId: string): void {
  const s = ctx.s;
  const v = lineTargets(s, c).find((x) => x.id === vehicleId);
  if (!v || !s.combat) fail('invalid_target', 'Ce char est hors de portée du harpon.');
  const degree = rollCheck(
    ctx,
    c,
    [{ label: 'Athlétisme', value: lineBonus(ctx.world, c) }],
    atSpeed(s, LINE_DC),
    { label: 'Harpon à filin' },
  );
  if (degree !== 'success' && degree !== 'critSuccess') {
    log(ctx, 'info', `Le harpon de ${c.name} ricoche sur ${v.name}.`);
    return;
  }
  v.line = {
    x: c.pos.x,
    y: c.pos.y,
    until: s.combat.round + (degree === 'critSuccess' ? 3 : 2),
  };
  if (v.plan?.kind !== 'fire') v.plan = { kind: 'hold' };
  call(ctx, `${v.name} est harponné : il ne manœuvre plus.`, 'good');
}
