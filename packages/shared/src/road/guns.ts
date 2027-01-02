/**
 * Rogue Riders, lot 8 : l'artillerie. En combat, un char à mangonneau reste au large et annonce, un
 * round d'avance, où tombera son pot à braise. Avant l'abordage, on se place seulement : la salve
 * d'ouverture a été retirée (Rémi, 01/01/2027).
 */
import type { Ctx } from '../combat/core.ts';
import { adjustDamage, applyDamage, log, rollCheck, rollDice, saveParts } from '../combat/core.ts';
import { basicSaveFactor } from '../combat/spells.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
import { hurtVehicle } from './falls.ts';
import { ROAD_MAP, chariotsOf, isWagon, onOurs, ridersOf, vehicleAt, slotName } from './layout.ts';
import type { Manoeuvre, RoadVehicle } from './types.ts';

type At = { x: number; y: number };

const veteran = (s: GameState): boolean => (s.survival?.level ?? 3) >= 5;
/** Pot à braise : dés et DD, selon votre niveau. */
export const potDice = (s: GameState): number => (veteran(s) ? 4 : 3);
export const potDc = (s: GameState): number => (veteran(s) ? 20 : 18);

/** Les neuf cases sous le pot. */
export const potCells = (at: At): At[] =>
  [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: at.x + dx, y: at.y + dy })));

/** Quelqu'un pour servir le mangonneau, en plus du conducteur. */
export const gunnerOf = (s: GameState, v: RoadVehicle): Creature | undefined =>
  ridersOf(s, v).find((c) => c.side === 'enemy' && c.id !== v.driverId && canAct(c));

export const gunReady = (s: GameState, v: RoadVehicle): boolean =>
  v.gun === 'ready' && v.leaving === undefined && !!gunnerOf(s, v);

/** L'endroit où un pot ferait le plus de mal aux vôtres. */
export function bestShot(s: GameState): At | null {
  const ours = s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      !c.dead &&
      !c.structure &&
      c.hp > 0 &&
      c.mapId === ROAD_MAP &&
      onOurs(s, c.pos),
  );
  const worth = (p: At): number =>
    ours.reduce(
      (n, c) =>
        Math.max(Math.abs(c.pos.x - p.x), Math.abs(c.pos.y - p.y)) <= 1
          ? n + (c.npcAlly ? 1 : 2)
          : n,
      0,
    );
  const best = ours
    .map((c) => ({ at: { x: c.pos.x, y: c.pos.y }, n: worth(c.pos) }))
    .sort((a, b) => b.n - a.n || a.at.x - b.at.x || a.at.y - b.at.y)[0];
  return best?.at ?? null;
}

/** Ce que fait un char à mangonneau : tirer, recharger ; hors d'usage, il aborde comme un lourd. */
export function planGun(s: GameState, v: RoadVehicle): Manoeuvre | null {
  if (v.kind !== 'batterie' || !gunReady(s, v)) return null;
  if (v.shot === s.combat?.round) return { kind: 'load' };
  const at = bestShot(s);
  return at ? { kind: 'fire', at } : { kind: 'load' };
}

/** Le pot tombe : Réflexes de base pour tous, et le plancher en dessous. */
export function fireGun(ctx: Ctx, v: RoadVehicle, at: At): void {
  const s = ctx.s;
  if (!gunReady(s, v)) return;
  v.shot = s.combat?.round ?? 0;
  const cells = potCells(at);
  ctx.events.push({ type: 'potShot', vehicleId: v.id, at: { ...at } });
  ctx.events.push({
    type: 'bossZone',
    creatureId: gunnerOf(s, v)?.id ?? '',
    name: 'Pot à braise',
    damage: 'fire',
    cells: cells.map((k) => ({ ...k, layer: 0 as const })),
  });
  const roll = rollDice(ctx, potDice(s), 6);
  const hit = s.creatures.filter(
    (c) =>
      !c.dead &&
      !c.structure &&
      c.mapId === ROAD_MAP &&
      cells.some((k) => k.x === c.pos.x && k.y === c.pos.y),
  );
  log(
    ctx,
    'damage',
    `${v.name} tire. Le pot à braise éclate : ${roll.text} = ${roll.total}${hit.length ? '' : ', personne n’est touché'}.`,
  );
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  for (const c of hit) {
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), potDc(s), {
      label: 'Réflexes contre le pot à braise',
    });
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'fire'), degree === 'critFailure');
  }
  ctx.quietDamage = quiet ?? false;
  const under = vehicleAt(s, at);
  if (under && (isWagon(under) || under.own))
    hurtVehicle(ctx, under, roll.total, 'Le pot à braise', true);
}

/** Vos balistes en état. */
export const ourGuns = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) =>
      c.structure === 'ballista' &&
      c.side === 'party' &&
      !c.dead &&
      c.mapId === ROAD_MAP &&
      c.hp > 0,
  );

/** Avant l'abordage : on place les siens, le Capitaine d'abord. */
export function openPlaces(ctx: Ctx, near?: RoadVehicle): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  road.step = 'salvo';
  s.selectedIds = [s.survival?.heroId ?? ''].filter(Boolean);
  ctx.events.push({ type: 'inSight' });
  log(
    ctx,
    'turn',
    near
      ? `${near.name} est déjà accroché, à hauteur ${slotName(s, near.slot ?? 1)}. Chacun court à sa place.`
      : 'Ils sont encore loin. Chacun court à sa place.',
  );
}

/** Qui va tirer, et où cela tombera. */
export const potTargets = (s: GameState): { from: RoadVehicle; at: At }[] => {
  const list = chariotsOf(s).filter((v) => gunReady(s, v));
  return list.flatMap((v) => (v.plan?.kind === 'fire' ? [{ from: v, at: v.plan.at }] : []));
};
/** Zones rouges : là où des pots vont tomber. */
export const potZones = (s: GameState): At[] => potTargets(s).flatMap(({ at }) => potCells(at));
