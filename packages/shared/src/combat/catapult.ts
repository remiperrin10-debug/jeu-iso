/**
 * Rogue Riders : la catapulte d'un wagon (demande de Rémi, 28/12/2026). Un seul tir par combat, parce
 * qu'elle est trop longue à recharger, et chaque munition se paie chez un marchand. Elle passe
 * par-dessus tout, et la munition explose : tout ce qui se trouve dessous brûle, les vôtres compris.
 * Portée, dés et DD sont des choix du jeu.
 */
import { hurtVehicle } from '../road/falls.ts';
import { ROAD_MAP, chariotsOf, vehicleCells, working } from '../road/layout.ts';
import type { RoadVehicle } from '../road/types.ts';
import { burstRadiusColumns, inColumns } from '../rules/areas.ts';
import type { Column } from '../rules/areas.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import type { Pos } from '../grid/types.ts';
import type { Ctx } from './core.ts';
import {
  adjustDamage,
  applyDamage,
  canOpenDoors,
  fail,
  log,
  rollCheck,
  rollDice,
  saveParts,
} from './core.ts';
import { basicSaveFactor } from './spells.ts';

export const CATAPULT_WAGON_COST = 2;
export const CATAPULT_NEAR = 20;
export const CATAPULT_FAR = 150;
/** Marque « a tiré » (champ `unloaded`) : jusqu'au combat suivant. */
const FIRED = 'catapulte';

const veteran = (s: GameState): boolean => (s.survival?.level ?? 3) >= 5;
export const shellDice = (s: GameState): number => (veteran(s) ? 8 : 6);
export const shellDc = (s: GameState): number => (veteran(s) ? 20 : 18);
export const shellRadius = (s: GameState): number =>
  working(s, 'catapulte')?.up === 'a' ? 15 : 10;
export const shellsLeft = (s: Pick<GameState, 'road'>): number => s.road?.shells ?? 0;

/** Catapulte debout à portée de main. */
export const catapultInReach = (s: GameState, c: Creature): Creature | undefined =>
  s.creatures.find(
    (b) =>
      b.structure === 'mangonel' &&
      !b.dead &&
      b.mapId === c.mapId &&
      distanceFeet(b.pos, c.pos) <= 5,
  );

/** Pourquoi elle ne peut pas tirer, ou undefined. */
export function catapultProblem(s: GameState, b: Creature): string | undefined {
  if ((b.unloaded ?? []).includes(FIRED)) return 'La catapulte a déjà tiré dans ce combat.';
  return shellsLeft(s) < 1 ? 'Plus de munition : un marchand en vend.' : undefined;
}

export interface ShellEvaluation {
  possible: boolean;
  reason?: string;
  cells: Column[];
  hit: Creature[];
  chars: RoadVehicle[];
}

export function evaluateCatapult(
  s: GameState,
  world: World,
  b: Creature,
  point: Pos,
): ShellEvaluation {
  const cells = burstRadiusColumns(point, shellRadius(s));
  const hit = s.creatures.filter(
    (c) => c.mapId === b.mapId && !c.dead && !c.structure && inColumns(cells, c.pos),
  );
  const chars =
    b.mapId === ROAD_MAP
      ? chariotsOf(s).filter((v) =>
          vehicleCells(v).some((k) => cells.some((q) => q.x === k.x && q.y === k.y)),
        )
      : [];
  const far = distanceFeet(b.pos, point);
  const reason =
    catapultProblem(s, b) ??
    (far < CATAPULT_NEAR
      ? `Trop près : ${CATAPULT_NEAR} ft de la catapulte au moins.`
      : far > CATAPULT_FAR
        ? `Trop loin : ${CATAPULT_FAR} ft au plus.`
        : undefined);
  return { possible: !reason, ...(reason ? { reason } : {}), cells, hit, chars };
}

/** Raison de refuser, avant de payer les actions. */
export function checkCatapult(
  ctx: Ctx,
  c: Creature,
  intent: Extract<Intent, { type: 'fireCatapult' }>,
): Creature {
  const b = ctx.s.creatures.find((x) => x.id === intent.engineId && x.structure === 'mangonel');
  if (!b || b.dead) fail('invalid_target', 'Pas de catapulte.');
  if (b.mapId !== c.mapId || distanceFeet(b.pos, c.pos) > 5)
    fail('out_of_range', 'Il faut être à côté de la catapulte.');
  if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains.`);
  const ev = evaluateCatapult(ctx.s, ctx.world, b, intent.point);
  if (!ev.possible) fail('invalid_target', ev.reason ?? 'Impossible.');
  return b;
}

/** Le pot part : Réflexes de base pour tous ceux qui sont dessous ; les chars prennent tout. */
export function fireCatapult(ctx: Ctx, c: Creature, b: Creature, point: Pos): void {
  const s = ctx.s;
  const { cells, hit, chars } = evaluateCatapult(s, ctx.world, b, point);
  b.unloaded = [FIRED];
  if (s.road) s.road.shells = Math.max(0, shellsLeft(s) - 1);
  ctx.events.push({
    type: 'bossZone',
    creatureId: b.id,
    name: 'Catapulte',
    damage: 'fire',
    cells: cells.map((k): Pos => ({ x: k.x, y: k.y, layer: 0 })),
  });
  const roll = rollDice(ctx, shellDice(s), 6);
  log(
    ctx,
    'damage',
    `${c.name} tire à la catapulte : ${roll.text} = ${roll.total} de feu${hit.length + chars.length ? '' : ', dans le vide'}.`,
  );
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  for (const x of hit) {
    const degree = rollCheck(ctx, x, saveParts(ctx.world, x, 'reflex'), shellDc(s), {
      label: 'Réflexes contre l’explosion',
      sourceId: b.id,
    });
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, x, adjustDamage(ctx, x, amount, 'fire'), degree === 'critFailure');
  }
  ctx.quietDamage = quiet ?? false;
  for (const v of chars) hurtVehicle(ctx, v, roll.total, 'La catapulte', true);
}
