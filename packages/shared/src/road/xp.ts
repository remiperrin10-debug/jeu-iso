/**
 * Rogue Riders : l'expérience (demande de Rémi, 01/01/2027). Commune à l'équipe, 1000 par niveau comme
 * dans Pathfinder 2e. Une route donne à peu près le rythme d'avant (un niveau tous les trois combats) :
 * les combats en font l'essentiel, les aventures le reste. Valeurs du jeu, pas celles du GM Core.
 */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import type { EventRoll } from '../state/types.ts';
import { drawLevelTraits } from '../survival/heroRun.ts';
import { throwDegree } from './fate.ts';

export const XP_PER_LEVEL = 1000;
export const MAX_ROAD_LEVEL = 6;

const WIN_XP: Readonly<Record<number, number>> = { 0: 200, 1: 270, 2: 320, 3: 360, 4: 400 };
export const winXp = (danger: number, boss: boolean, elite: boolean): number =>
  boss ? 450 : (WIN_XP[Math.max(0, Math.min(4, danger))] ?? 300) + (elite ? 80 : 0);

const TRY_XP = { critSuccess: 70, success: 45, failure: 20, critFailure: 10 } as const;
/** Une tentative : même ratée, on a appris quelque chose. Sans jet, au cœur d'une histoire : un peu. */
export const tryXp = (roll: EventRoll | undefined, heart: boolean): number =>
  roll ? TRY_XP[throwDegree(roll)] : heart ? 25 : 0;

/** Rend la ligne à afficher, ou null si plus rien ne sert. */
export function gainXp(ctx: Ctx, amount: number, why: string): [string, boolean] | null {
  const road = ctx.s.road;
  const run = ctx.s.survival;
  if (!road || !run || amount <= 0) return null;
  const level = run.pendingLevel ?? run.level ?? 3;
  if (level >= MAX_ROAD_LEVEL) return null;
  road.xp = (road.xp ?? 0) + amount;
  ctx.events.push({ type: 'xp', amount, why });
  log(ctx, 'info', `+${amount} XP : ${why}.`);
  if (road.xp >= XP_PER_LEVEL && !run.pendingLevel) {
    road.xp -= XP_PER_LEVEL;
    run.pendingLevel = level + 1;
    drawLevelTraits(ctx);
  }
  return [`+${amount} XP`, true];
}
