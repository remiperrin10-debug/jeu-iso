/** Rogue Riders : ce que l'on a gagné en chemin (cartes et objets uniques), lu là où cela agit. */
import type { RoadCardId } from '../data/roadCards.ts';
import type { FindId } from '../data/roadFinds.ts';
import type { GameState } from '../state/types.ts';

export const hasCard = (s: GameState, id: RoadCardId): boolean => !!s.road?.cards?.includes(id);
export const hasFind = (s: GameState, id: FindId): boolean =>
  !!s.road?.finds?.includes(id) || (id === 'masque' && !!s.road?.flags?.includes('masque'));
