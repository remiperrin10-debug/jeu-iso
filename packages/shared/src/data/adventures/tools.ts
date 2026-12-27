/** De quoi écrire une aventure sans se répéter. */
import type { FootFx } from '../foot.ts';
import type { Adventure, EventOption, Moment } from '../roadEvents.ts';

export type Tales = Readonly<Record<string, Adventure>>;

type Extra = Omit<EventOption, 'id' | 'name' | 'ok'>;
export const o = (
  id: string,
  name: string,
  text: string,
  fx: Omit<FootFx, 'text'> = {},
  extra: Extra = {},
): EventOption => ({ id, name, ok: { text, ...fx }, ...extra });

/** Un jet : la compétence, le DD, et ce qui arrive si on le rate. */
export const roll = (
  skill: NonNullable<EventOption['check']>['skill'],
  dc: number,
  text: string,
  fx: Omit<FootFx, 'text'> = {},
): Pick<EventOption, 'check' | 'ko'> => ({ check: { skill, dc }, ko: { text, ...fx } });

export const say = (text: string, ...options: EventOption[]): Moment => ({ text, options });

/** Blessures courantes. */
export const hurt = (count: number, sides = 6): { harm: { count: number; sides: number } } => ({
  harm: { count, sides },
});
