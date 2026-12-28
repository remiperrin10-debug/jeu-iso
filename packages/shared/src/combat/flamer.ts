/**
 * Rogue Riders : le lance-flammes monté sur un wagon (demande de Rémi, 28/12/2026). Il se sert comme
 * la baliste, un tir par round, mais souffle un cône : tout ce qui s'y trouve brûle, les vôtres
 * compris. Portée, dés et DD sont des choix du jeu.
 */
import { hurtVehicle } from '../road/falls.ts';
import { ROAD_MAP, chariotsOf, vehicleCells } from '../road/layout.ts';
import type { RoadVehicle } from '../road/types.ts';
import { coneColumns, inColumns } from '../rules/areas.ts';
import type { Column } from '../rules/areas.ts';
import { coverBetween, distanceFeet } from '../rules/geometry.ts';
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
import { engineProblem, spendEngine } from './siege.ts';
import { basicSaveFactor } from './spells.ts';

export const FLAMER_FEET = 25;
const veteran = (s: GameState): boolean => (s.survival?.level ?? 3) >= 5;
export const flamerDice = (s: GameState): number => (veteran(s) ? 4 : 3);
/** 15 + niveau de l'équipe : 18 au niveau 3 (Rémi, 28/12/2026). */
export const flamerDc = (s: GameState): number => 15 + (s.survival?.level ?? 3);

/** Lance-flammes debout à portée de main. */
export const flamerInReach = (s: GameState, c: Creature): Creature | undefined =>
  s.creatures.find(
    (b) =>
      b.structure === 'flamer' && !b.dead && b.mapId === c.mapId && distanceFeet(b.pos, c.pos) <= 5,
  );

export interface FlameEvaluation {
  possible: boolean;
  reason?: string;
  cells: Column[];
  hit: Creature[];
  chars: RoadVehicle[];
}

export function evaluateFlamer(
  s: GameState,
  world: World,
  b: Creature,
  point: Pos,
): FlameEvaluation {
  const cells = coneColumns(b.pos, point, FLAMER_FEET);
  const hit = s.creatures.filter(
    (c) =>
      c.mapId === b.mapId &&
      !c.dead &&
      !c.structure &&
      inColumns(cells, c.pos) &&
      coverBetween(s, world, b, c) !== 'blocked',
  );
  const chars =
    b.mapId === ROAD_MAP
      ? chariotsOf(s).filter((v) =>
          vehicleCells(v).some((k) => cells.some((q) => q.x === k.x && q.y === k.y)),
        )
      : [];
  const reason =
    engineProblem(s, b, 'Le lance-flammes') ??
    (cells.length === 0 ? 'Choisissez une direction.' : undefined);
  return { possible: !reason, ...(reason ? { reason } : {}), cells, hit, chars };
}

/** Raison de refuser, avant de payer les actions. */
export function checkFlamer(
  ctx: Ctx,
  c: Creature,
  intent: Extract<Intent, { type: 'fireFlamer' }>,
): Creature {
  const b = ctx.s.creatures.find((x) => x.id === intent.engineId && x.structure === 'flamer');
  if (!b || b.dead) fail('invalid_target', 'Pas de lance-flammes.');
  if (b.mapId !== c.mapId || distanceFeet(b.pos, c.pos) > 5)
    fail('out_of_range', 'Il faut être à côté du lance-flammes.');
  if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains.`);
  const ev = evaluateFlamer(ctx.s, ctx.world, b, intent.point);
  if (!ev.possible) fail('invalid_target', ev.reason ?? 'Impossible.');
  return b;
}

/** Le jet part : Réflexes de base pour tous ceux du cône ; la caisse des chars prend aussi feu. */
export function fireFlamer(ctx: Ctx, c: Creature, b: Creature, point: Pos): void {
  const s = ctx.s;
  const { cells, hit, chars } = evaluateFlamer(s, ctx.world, b, point);
  spendEngine(ctx, b);
  ctx.events.push({
    type: 'bossZone',
    creatureId: b.id,
    name: 'Lance-flammes',
    damage: 'fire',
    cells: cells.map((k): Pos => ({ x: k.x, y: k.y, layer: 0 })),
  });
  const roll = rollDice(ctx, flamerDice(s), 6);
  log(
    ctx,
    'damage',
    `${c.name} ouvre le lance-flammes : ${roll.text} = ${roll.total} de feu${hit.length + chars.length ? '' : ', dans le vide'}.`,
  );
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  for (const x of hit) {
    const degree = rollCheck(ctx, x, saveParts(ctx.world, x, 'reflex'), flamerDc(s), {
      label: 'Réflexes contre le lance-flammes',
      sourceId: b.id,
    });
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, x, adjustDamage(ctx, x, amount, 'fire'), degree === 'critFailure');
  }
  ctx.quietDamage = quiet ?? false;
  for (const v of chars) hurtVehicle(ctx, v, roll.total, 'Le lance-flammes', true);
}
