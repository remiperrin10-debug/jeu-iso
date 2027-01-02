/**
 * Rogue Riders : la traque (demande de Rémi, 02/01/2027). Cette fois, c'est nous qui poursuivons. Un
 * véhicule file devant avec ce que l'on veut ; son escorte se laisse glisser jusqu'à nous. En croisière,
 * l'écart ne bouge pas ; grand train, on gagne une longueur par round ; à tombeau ouvert, deux. À
 * zéro, il est à hauteur : on s'en rapproche, on monte à bord, et son conducteur lâche les rênes.
 */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
import { call } from './falls.ts';
import { chariotsOf, driverOf, ridersOf } from './layout.ts';
import { bringIn } from './pursuit.ts';
import { haste } from './speed.ts';
import { pursuitOf } from './stages.ts';
import type { RoadVehicle } from './types.ts';

const lengths = (n: number): string => `${n} longueur${n > 1 ? 's' : ''}`;

/** La proie, quand elle est à hauteur. */
export const preyOf = (s: GameState): RoadVehicle | undefined =>
  chariotsOf(s).find((v) => !!v.prey);
/** Ceux des vôtres qui sont montés dessus. */
const boarders = (s: GameState, v: RoadVehicle): Creature[] =>
  ridersOf(s, v).filter((c) => c.side === 'party' && !c.structure && canAct(c));

/** La traque dure encore : ni prise, ni perdue. */
export const huntOn = (s: GameState): boolean => {
  const h = s.road?.hunt;
  return !!h && !h.taken && !h.gone;
};

export function startHunt(ctx: Ctx): void {
  const road = ctx.s.road;
  const { hunt } = pursuitOf(ctx.s);
  if (!road) return;
  delete road.hunt;
  if (hunt) road.hunt = { gap: hunt.gap };
}

/** Longueurs gagnées au prochain round, à cette allure (négatif : perdues). Plus d'escorte : une de mieux. */
export const closing = (s: GameState, by = 0): number =>
  haste(s) + by + (chariotsOf(s).some((v) => v.leaving === undefined) ? 0 : 1);

/** Ce que l'allure choisie fera de l'écart, au prochain round ; `by` : crans d'allure en plus ou en moins. */
export function huntForecast(s: GameState, by: number): string | null {
  const gap = s.road?.hunt?.gap ?? 0;
  const { hunt } = pursuitOf(s);
  if (!hunt || !huntOn(s) || preyOf(s)) return null;
  const then = Math.max(0, Math.min(hunt.gap + 2, gap - closing(s, by)));
  return then === 0 ? 'La proie sera à hauteur' : `La proie sera à ${lengths(then)}`;
}

/** Le bandeau : où elle est, et ce qu'il faut faire. */
export function huntText(s: GameState): { short: string; text: string } | null {
  const h = s.road?.hunt;
  const { hunt } = pursuitOf(s);
  if (!h || !hunt || !huntOn(s)) return null;
  const v = preyOf(s);
  if (v)
    return v.leaving !== undefined
      ? { short: 'va verser', text: 'Montez à bord maintenant, ou elle est perdue.' }
      : {
          short: 'à hauteur',
          text: 'Rapprochez-vous, montez à bord et mettez son conducteur hors de combat. S’il tombe sans personne des vôtres à bord, le char verse.',
        };
  const by = closing(s);
  return {
    short: `${lengths(h.gap)} devant`,
    text:
      by > 0
        ? `À cette allure, vous gagnez ${lengths(by)} par round.`
        : by < 0
          ? `À cette allure, elle prend ${lengths(-by)} par round.`
          : 'À cette allure, l’écart ne bouge pas : galopez.',
  };
}

/** Au début du round : l'écart change, et la proie finit par être à hauteur. */
export function huntRound(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const { hunt } = pursuitOf(s);
  if (!road?.hunt || !hunt || !huntOn(s) || preyOf(s)) return;
  const gap = Math.max(0, Math.min(hunt.gap + 2, road.hunt.gap - closing(s)));
  const moved = gap - road.hunt.gap;
  road.hunt = { ...road.hunt, gap };
  if (gap > 0) {
    log(
      ctx,
      'info',
      moved < 0
        ? `On gagne du terrain : ${hunt.prey.name} est à ${lengths(gap)}.`
        : moved > 0
          ? `${hunt.prey.name} s’éloigne : ${lengths(gap)}.`
          : `${hunt.prey.name} garde ses ${lengths(gap)} d’avance. Il faut aller plus vite.`,
    );
    return;
  }
  const crew = bringIn(ctx, { ...hunt.prey, round: s.combat?.round ?? 1 });
  const v = s.road?.vehicles.find((x) => x.id === hunt.prey.id);
  if (!v || crew.length === 0) {
    // Pas de place sur la route : il reste juste devant.
    road.hunt = { ...road.hunt, gap: 1 };
    return;
  }
  v.prey = true;
  v.plan = { kind: 'hold' };
  call(ctx, `${v.name} est à hauteur ! Rapprochez-vous, et montez à bord.`, 'good');
}

/** Après chaque action : à qui sont les rênes ? */
export function huntWatch(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const v = preyOf(s);
  if (!road?.hunt || !v || !huntOn(s) || driverOf(s, v)) return;
  if (boarders(s, v).length === 0) return;
  road.hunt = { ...road.hunt, taken: true };
  road.passed = true;
  call(ctx, `${v.name} est à vous !`, 'good');
}

/** Trop tard : elle est passée, ou versée au fossé sans personne des vôtres à bord. */
export function loseHunt(ctx: Ctx, why: string): void {
  const road = ctx.s.road;
  if (!road?.hunt || !huntOn(ctx.s)) return;
  road.hunt = { ...road.hunt, gone: true };
  road.passed = true;
  call(ctx, why, 'bad');
}
