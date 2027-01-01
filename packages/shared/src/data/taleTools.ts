/** Petites aides pour écrire les histoires des Riders (data/rider*.ts). */
import type { RiderLine, RiderNode, RiderOption } from './riderTales.ts';

/** Ce que l'on voit ; ce que dit le Rider ; ce que dit quelqu'un d'autre. */
export const sees = (text: string): RiderLine => ({ text });
export const says = (text: string): RiderLine => ({ who: 'rider', text });
export const they = (text: string): RiderLine => ({ who: 'guest', text });

export const node = (lines: readonly RiderLine[], options: readonly RiderOption[]): RiderNode => ({
  lines,
  options,
});
/** Une réponse ; sans `to`, la conversation s'arrête là. */
export const say = (
  id: string,
  name: string,
  to?: string,
  more: Omit<RiderOption, 'id' | 'name' | 'to'> = {},
): RiderOption => ({ id, name, ...(to ? { to } : {}), ...more });
