/**
 * Passage muré d'une carte (L'Escalier des Rois) : annoncé dès le départ, il cède quand la vague qui
 * précède la sienne est repoussée. Les défenseurs ont donc toute l'intendance pour s'y préparer.
 */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import type { GameState } from '../state/types.ts';

/** Ce qu'il faut savoir du passage pendant ces préparatifs, ou null. */
export function passageNote(s: GameState): string | null {
  const run = s.survival;
  const hidden = survivalMapOf(s).passage;
  if (!run || !hidden || run.phase !== 'prep') return null;
  const left = hidden.wave - (run.wave + 1);
  if (left < 0) return null;
  if (left === 0)
    return `Le mur s’est effondré ${hidden.where} : l’ennemi passera aussi par là. Barrez la galerie.`;
  if (left <= 2) return `Le mur se fissure ${hidden.where}. Il cédera à la vague ${hidden.wave}.`;
  return null;
}

/** Après la vague `wave` : le mur tombe si la suivante est la sienne (ou l'a dépassée). */
export function openPassage(ctx: Ctx, next: number): void {
  const hidden = survivalMapOf(ctx.s).passage;
  if (!hidden || next < hidden.wave) return;
  if (!ctx.s.creatures.some((c) => c.structure === 'seal')) return;
  ctx.s.creatures = ctx.s.creatures.filter((c) => c.structure !== 'seal');
  log(ctx, 'turn', `Le mur s’effondre ${hidden.where} : un passage s’ouvre.`);
}
