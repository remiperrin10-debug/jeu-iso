/**
 * Mécanismes d'une carte (L'Escalier des Rois) : la boule de pierre et le lustre. Un défenseur
 * voisin les déclenche en 2 actions, une fois par vague ; leurs cases sont fixes (fiche de la
 * carte) et tout le monde y est touché. Réflexes de base, à terre sur un échec pour la boule.
 * Chiffres : choix du jeu, ceux de l'huile bouillante (4d6, DD 18).
 */
import type { Pos } from '../grid/types.ts';
import type { MapLever } from '../maps/survivalMaps.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
import { basicSaveFactor } from './spells.ts';
import type { Ctx } from './core.ts';
import {
  adjustDamage,
  applyDamage,
  canOpenDoors,
  countToll,
  fail,
  log,
  rollCheck,
  saveParts,
  setProne,
} from './core.ts';

const PULLED = 'tiré';

export function leverReady(work: Creature): boolean {
  return !(work.unloaded ?? []).includes(PULLED);
}

/** La fiche du mécanisme posé sous cet identifiant. */
export function leverOf(s: GameState, work: Creature): MapLever | undefined {
  if (work.structure !== 'lever') return undefined;
  return survivalMapOf(s).levers?.find((x) => x.id === work.id);
}

/** Mécanisme à portée de main. */
export function leverInReach(s: GameState, c: Creature): Creature | undefined {
  return s.creatures.find(
    (b) =>
      b.structure === 'lever' && !b.dead && b.mapId === c.mapId && distanceFeet(b.pos, c.pos) <= 5,
  );
}

/** Tous ceux que ce mécanisme toucherait maintenant, vus ou non. */
export function leverHits(s: GameState, lever: MapLever): Creature[] {
  const mapId = survivalMapOf(s).id;
  return s.creatures.filter(
    (c) =>
      c.mapId === mapId &&
      !c.dead &&
      !c.structure &&
      lever.cells.some(([x, y]) => x === c.pos.x && y === c.pos.y),
  );
}

export function leverCells(lever: MapLever): Pos[] {
  return lever.cells.map(([x, y]): Pos => ({ x, y, layer: 0 }));
}

/** Raison de refuser, avant de payer les actions. */
export function checkLever(ctx: Ctx, c: Creature, id: string): { work: Creature; lever: MapLever } {
  const work = ctx.s.creatures.find((x) => x.id === id);
  const lever = work && leverOf(ctx.s, work);
  if (!work || !lever) fail('invalid_target', 'Pas de mécanisme ici.');
  if (work.mapId !== c.mapId || distanceFeet(work.pos, c.pos) > 5)
    fail('out_of_range', 'Il faut être à côté du mécanisme.');
  if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains.`);
  if (!leverReady(work)) fail('not_allowed', 'Déjà servi : il est remonté après la vague.');
  return { work, lever };
}

export function pullLever(ctx: Ctx, c: Creature, work: Creature, lever: MapLever): void {
  work.unloaded = [PULLED];
  const { count, sides, type } = lever.dice;
  const hit = leverHits(ctx.s, lever);
  ctx.events.push({
    type: 'bossZone',
    creatureId: work.id,
    name: lever.name,
    damage: type,
    cells: leverCells(lever),
  });
  const total = ctx.dice.dice(count, sides).reduce((n, x) => n + x, 0);
  log(
    ctx,
    'damage',
    `${c.name} actionne ${lever.the} : ${count}d${sides} = ${total} ${type === 'fire' ? 'de feu' : 'contondants'}${hit.length ? '' : ', personne n’est touché'}.`,
  );
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  for (const x of hit) {
    const degree = rollCheck(ctx, x, saveParts(ctx.world, x, 'reflex'), lever.dc, {
      label: lever.name,
      sourceId: work.id,
    });
    const amount = Math.floor(total * basicSaveFactor(degree));
    if (amount > 0)
      countToll(ctx, 'lever', x, () =>
        applyDamage(ctx, x, adjustDamage(ctx, x, amount, type), degree === 'critFailure'),
      );
    if (lever.prone && !x.dead && x.hp > 0 && (degree === 'failure' || degree === 'critFailure'))
      setProne(ctx, x, lever.name);
  }
  ctx.quietDamage = quiet;
}
