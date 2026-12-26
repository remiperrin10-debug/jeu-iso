/**
 * Côtés d'arrivée d'une vague. Ils sont tirés dès la fin de la vague précédente : les défenseurs
 * voient venir l'ennemi, la carte les montre par des flèches et ils peuvent s'y préparer.
 */
import type { Ctx } from '../combat/core.ts';
import { WAVE_SPAWNS } from '../maps/fortMap.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import type { GameState, World } from '../state/types.ts';
import { withRunDice } from './daily.ts';
import { chosenThreat, cursedDef, runWaveDef } from './threats.ts';

/** Ordre des côtés d'arrivée de cette vague, tiré au hasard, sans doublon. */
export function drawSides(ctx: Ctx, wave: number): string[] {
  const hidden = survivalMapOf(ctx.s).passage;
  const left = WAVE_SPAWNS.filter((x) => x !== hidden?.spawn || wave >= hidden.wave) as string[];
  const out: string[] = [];
  return withRunDice(ctx, `côtés ${wave}`, () => {
    while (left.length > 0) out.push(...left.splice(ctx.dice.die(left.length) - 1, 1));
    // Le passage qui vient de céder sert tout de suite, mais pas seul.
    if (hidden && wave === hidden.wave) {
      out.splice(out.indexOf(hidden.spawn), 1);
      out.splice(1, 0, hidden.spawn);
    }
    return out;
  });
}

/** Tire d'avance les côtés de la prochaine vague : les défenseurs les voient venir. */
export function planSides(ctx: Ctx): void {
  const run = ctx.s.survival;
  if (run) run.nextSides = drawSides(ctx, run.wave + 1);
}

/**
 * Côtés d'arrivée à montrer : ceux de la vague en cours, ou de la prochaine une fois la menace
 * choisie (son nombre de côtés en dépend). Null : pas encore connus.
 */
export function arrivalSides(s: GameState): string[] | null {
  const run = s.survival;
  if (!run) return null;
  if (run.phase === 'fight') return run.sides ?? null;
  if (run.phase !== 'prep' || !run.nextSides) return null;
  if (run.threats?.length && !chosenThreat(run)) return null;
  const def = cursedDef(s, run.wave + 1, runWaveDef(run));
  return run.nextSides.slice(0, def.sides);
}

/** Nom d'un côté vu du cœur : « nord », « sud-est »… */
export function sideName(s: GameState, world: World, spawn: string): string {
  const map = survivalMapOf(s);
  const at = world.maps[map.id]?.def.spawns[spawn];
  if (!at) return '?';
  const dx = at.x - map.heart[0];
  const dy = at.y - map.heart[1];
  const far = Math.max(Math.abs(dx), Math.abs(dy));
  const ns = Math.abs(dy) > far / 2 ? (dy > 0 ? 'sud' : 'nord') : '';
  const ew = Math.abs(dx) > far / 2 ? (dx > 0 ? 'est' : 'ouest') : '';
  return [ns, ew].filter(Boolean).join('-');
}
