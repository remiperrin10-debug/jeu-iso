/**
 * Rogue Riders : des barbelés autour d'un wagon (demande de Rémi, 28/12/2026). Ils blessent qui saute
 * par-dessus son flanc, dans les deux sens : l'ennemi qui monte à bord, et les vôtres qui en
 * partent. Un tremplin passe au-dessus, un filin et des planches aussi. Dés et DD : choix du jeu.
 */
import type { Ctx } from '../combat/core.ts';
import { adjustDamage, applyDamage, log, rollCheck, rollDice, saveParts } from '../combat/core.ts';
import { basicSaveFactor } from '../combat/spells.ts';
import { WAGONS } from '../data/wagons.ts';
import type { Creature, GameState } from '../state/types.ts';
import { isWagon, onConvoy, vehicleAt } from './layout.ts';
import type { RoadVehicle, WagonKind } from './types.ts';

export const SPIKES = {
  name: 'Barbelés',
  cost: 2,
  text: 'Des pieux et du fil autour du wagon : qui saute par-dessus, pour monter ou pour descendre, prend 2d6 perforants (Réflexes de base DD 17). Les vôtres aussi. Le tremplin, le filin et les planches passent sans dommage.',
} as const;
export const SPIKE_DICE = 2;
export const SPIKE_DC = 17;

export function spikesProblem(s: GameState, id: string): string | null {
  const v = s.road?.vehicles.find((x) => x.id === id);
  if (!v || !isWagon(v)) return 'Wagon inconnu.';
  if (WAGONS[v.kind as WagonKind].walled) return 'Ses parois arrêtent déjà les sauteurs.';
  if (v.spikes) return 'Déjà entouré de barbelés.';
  return (s.survival?.works?.points ?? 0) < SPIKES.cost
    ? `Il faut ${SPIKES.cost} ferraille.`
    : null;
}

type XY = { x: number; y: number };
/** Le wagon barbelé dont ce saut franchit le flanc. */
export function spikedLeap(s: GameState, from: XY, to: XY): RoadVehicle | undefined {
  if (!s.road || s.road.step !== 'chase' || onConvoy(from) === onConvoy(to)) return undefined;
  const v = vehicleAt(s, onConvoy(from) ? from : to);
  return v?.spikes && isWagon(v) ? v : undefined;
}

/** Il a sauté par-dessus : on compte les accrocs. */
export function tearOn(ctx: Ctx, c: Creature, v: RoadVehicle): void {
  const roll = rollDice(ctx, SPIKE_DICE, 6);
  const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), SPIKE_DC, {
    label: 'Réflexes contre les barbelés',
  });
  const amount = Math.floor(roll.total * basicSaveFactor(degree));
  log(
    ctx,
    'damage',
    amount > 0
      ? `Les barbelés ${WAGONS[v.kind as WagonKind].of} accrochent ${c.name} : ${roll.text} = ${roll.total}.`
      : `${c.name} passe les barbelés sans une égratignure.`,
  );
  if (amount > 0)
    applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'piercing'), degree === 'critFailure');
}
