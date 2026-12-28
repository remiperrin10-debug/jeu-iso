/** Rogue Riders, lot C : les aventures, par histoire. La clé est l'identifiant de l'événement. */
import { HERO_WALKS } from './heroes.ts';
import { SINGLE_WALKS } from './singles.ts';
import { TALE_WALKS } from './tales.ts';
import type { Tales } from './tools.ts';

export const ADVENTURES: Tales = { ...TALE_WALKS, ...SINGLE_WALKS, ...HERO_WALKS };
