import type { Facing } from './types.ts';

export interface Direction {
  dx: number;
  dy: number;
  facing: Facing;
}

/**
 * Les 8 directions de déplacement. L'index est l'orientation (Facing).
 * 0 = y décroissant (haut-droite à l'écran), puis sens horaire à l'écran.
 */
export const DIRECTIONS: readonly Direction[] = [
  { dx: 0, dy: -1, facing: 0 },
  { dx: 1, dy: -1, facing: 1 },
  { dx: 1, dy: 0, facing: 2 },
  { dx: 1, dy: 1, facing: 3 },
  { dx: 0, dy: 1, facing: 4 },
  { dx: -1, dy: 1, facing: 5 },
  { dx: -1, dy: 0, facing: 6 },
  { dx: -1, dy: -1, facing: 7 },
];

/** Orientation correspondant à un pas (dx, dy) ; undefined si le pas est nul ou trop long. */
export function facingFromStep(dx: number, dy: number): Facing | undefined {
  return DIRECTIONS.find((d) => d.dx === dx && d.dy === dy)?.facing;
}
