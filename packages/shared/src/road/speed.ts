/**
 * Rogue Riders : la vitesse du convoi (demande de Rémi, 02/01/2027). Cinq allures ; galoper en prend une,
 * freiner en rend une, et Grand-Mère blessée prend peur et accélère. Plus on va vite, plus les jets de
 * la route sont durs (sauts, secousses, bord à rattraper, arche, filin) et plus les chocs font mal ; et
 * inversement. Cela vaut pour tout le monde. Inventions du jeu.
 */
import type { Ctx } from '../combat/core.ts';
import type { GameState } from '../state/types.ts';

export type Speed = 0 | 1 | 2 | 3 | 4;
export const CRUISE: Speed = 2;
/** DD en plus, et dés de dégâts en plus, par allure au-dessus de la croisière. */
export const SPEED_DC = 2;
export const SPEED_DICE = 1;

export const SPEEDS: readonly { name: string; short: string }[] = [
  { name: 'au pas', short: 'Au pas' },
  { name: 'au trot', short: 'Au trot' },
  { name: 'à bonne allure', short: 'Bonne allure' },
  { name: 'grand train', short: 'Grand train' },
  { name: 'à tombeau ouvert', short: 'Tombeau ouvert' },
];

type Rolling = Pick<GameState, 'road'>;
export const speedOf = (s: Rolling): Speed => s.road?.speed ?? CRUISE;
/** De −2 à +2 ; 0 à l'arrêt, ou à pied. */
export const haste = (s: Rolling): number =>
  s.road?.step !== 'chase' || s.road.scene || s.road.walk ? 0 : speedOf(s) - CRUISE;

/** Un DD de la route, à cette allure. */
export const atSpeed = (s: Rolling, dc: number): number => dc + SPEED_DC * haste(s);
/** Des dés d'impact, à cette allure : toujours un au moins. */
export const impactDice = (s: Rolling, count: number): number =>
  Math.max(1, count + SPEED_DICE * haste(s));

const clamp = (n: number): Speed => Math.max(0, Math.min(4, n)) as Speed;
export const speedAfter = (s: Rolling, by: number): Speed => clamp(speedOf(s) + by);
/** Change l'allure ; vrai si elle a changé. */
export function shiftSpeed(ctx: Ctx, by: number): boolean {
  const road = ctx.s.road;
  if (!road) return false;
  const next = speedAfter(ctx.s, by);
  if (next === speedOf(ctx.s)) return false;
  road.speed = next;
  return true;
}

const signed = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
/** « DD de la route +2, chocs +1 dé » ; vide en croisière. */
export function speedText(n: Speed): string {
  const k = n - CRUISE;
  if (k === 0) return '';
  const dice = Math.abs(k) * SPEED_DICE;
  return `DD de la route ${signed(k * SPEED_DC)}, chocs ${signed(k * SPEED_DICE)} dé${dice > 1 ? 's' : ''}`;
}
