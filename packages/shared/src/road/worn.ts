/**
 * Rogue Riders, lot 7 : tomber à 0 PV ne supprime plus un Rider. Qui tombe s'affaiblit (un
 * cinquième de ses PV maximum, trois fois au plus) et prend −1 à tout par chute, sans limite
 * (data/wornOut.ts), Capitaine compris. Seule la défaite du boss de l'acte l'efface (Rémi, 28/12/2026).
 */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { WORN_MOST, WORN_SHARE, maxHpOf } from '../combat/conditions.ts';
import { wornPenalty } from '../data/wornOut.ts';
import type { Creature, GameState } from '../state/types.ts';
import { hasKit } from '../survival/heroes.ts';
import { freeDeck } from './halt.ts';
import { ROAD_MAP } from './layout.ts';
import { hasCard } from './owned.ts';

/** Le Capitaine et ses Riders. */
export const crewOf = (s: GameState): Creature[] =>
  s.creatures.filter((c) => (c.id === s.survival?.heroId || !!c.companion) && !c.structure);

/** Tomber, c'est le métier de Tropiqueur : une chute ne lui coûte que la moitié. */
const wornStep = (s: GameState, c: Creature): number =>
  (c.id === s.survival?.heroId && hasKit(s, 'tropiqueur') ? 0.5 : 1) *
  (hasCard(s, 'personne') ? 0.5 : 1);

/** « −20 % de PV maximum, −1 à tout ». */
export function wornText(c: Creature): string {
  const n = wornPenalty(c);
  return `−${Math.round(100 * WORN_SHARE * (c.worn ?? 0))} % de PV maximum${n > 0 ? `, −${n} à tout` : ''}`;
}

/** Le combat est fini : on relève ceux qui sont tombés. `afoot` : ils se relèvent sur place. */
export function liftFallen(ctx: Ctx, afoot = false): string[] {
  const s = ctx.s;
  const names: string[] = [];
  for (const c of crewOf(s)) {
    const down = !!c.downed || (c.dead && !!c.companion);
    delete c.downed;
    if (!down) continue;
    const before = c.worn ?? 0;
    const step = wornStep(s, c);
    // Relevé puis retombé dans le même combat : chaque chute compte.
    const lost = step * Math.max(1, c.fell ?? 1);
    delete c.fell;
    // Avant le PV : une vieille sauvegarde n'a pas encore de compte de chutes.
    c.falls = (c.falls ?? c.worn ?? 0) + lost;
    c.worn = Math.min(WORN_MOST * step, before + lost);
    names.push(c.name);
    const max = maxHpOf(ctx.world, c);
    if (c.dead || c.unconscious) {
      c.dead = false;
      c.unconscious = false;
      c.dying = 0;
      c.wounded = 0;
      c.prone = false;
      c.effects = [];
      c.afflictions = [];
      c.persistent = [];
      delete c.leftBehind;
      c.hp = Math.max(1, Math.ceil(max / 4));
      if (
        !afoot ||
        s.creatures.some(
          (o) =>
            o !== c && !o.dead && o.mapId === c.mapId && o.pos.x === c.pos.x && o.pos.y === c.pos.y,
        )
      ) {
        const spot = afoot ? undefined : freeDeck(ctx, { x: 10, y: 9, layer: 0 });
        if (spot) {
          c.mapId = ROAD_MAP;
          c.pos = spot;
        }
      }
    }
    c.hp = Math.min(c.hp, max);
    log(
      ctx,
      'info',
      `${c.name} se relève, affaibli : ${wornText(c)}, jusqu’à la défaite du boss de l’acte.`,
    );
  }
  return names;
}

/** Le boss est vaincu : tout le monde s'en remet. Seulement passé : rien ne s'efface. */
export function mendCrew(ctx: Ctx, won: boolean): void {
  if (!won) return;
  for (const c of crewOf(ctx.s)) {
    delete c.worn;
    delete c.falls;
  }
}
