/**
 * Mesure du déplacement sur grille — Pathfinder 2e Remaster (Player Core, chapitre 8,
 * « Movement » : Grid Movement, Diagonal Movement, Difficult Terrain).
 * Référence : https://2e.aonprd.com (Rules → Movement).
 *
 * Ce module ne dépend que des types de la grille : il sera réutilisé tel quel en combat (lot 2).
 */
import { CELL_FEET } from '../constants.ts';
import type { Cell, Pos, Terrain } from '../grid/types.ts';

/**
 * Parité des diagonales : 0 = la prochaine diagonale coûte 5 ft, 1 = elle coûte 10 ft.
 * Le décompte court sur tout le trajet (la 1re compte 5 ft, la 2e 10 ft, puis alternance).
 */
export type DiagonalParity = 0 | 1;

/** Surcoût par case entrée. Il n'est pas majoré en diagonale. */
export const TERRAIN_EXTRA_FEET: Readonly<Record<Terrain, number>> = {
  normal: 0,
  difficult: 5,
  greaterDifficult: 10,
};

export interface StepCost {
  feet: number;
  parity: DiagonalParity;
}

/** Coût d'un pas vers une case de terrain `terrain`, et parité après ce pas. */
export function stepCost(diagonal: boolean, parity: DiagonalParity, terrain: Terrain): StepCost {
  const extra = TERRAIN_EXTRA_FEET[terrain];
  if (!diagonal) return { feet: CELL_FEET + extra, parity };
  if (parity === 0) return { feet: CELL_FEET + extra, parity: 1 };
  return { feet: 2 * CELL_FEET + extra, parity: 0 };
}

/** Coût de n diagonales consécutives en terrain normal : 5, 15, 20, 30, 35… */
export function diagonalsCost(n: number): number {
  return CELL_FEET * (n + Math.floor(n / 2));
}

/**
 * Coût total d'un trajet donné par la suite de ses cases, case de départ comprise.
 * Le terrain compté est celui de chaque case entrée.
 */
export function pathCostFeet(cells: readonly Cell[]): number {
  return pathCost(cells, 0).feet;
}

/**
 * Coût d'un trajet en partant d'une parité donnée, et parité à l'arrivée.
 * En combat, le décompte des diagonales court sur tous les déplacements du tour.
 */
export function pathCost(cells: readonly Cell[], startParity: DiagonalParity): StepCost {
  let parity: DiagonalParity = startParity;
  let total = 0;
  for (let i = 1; i < cells.length; i++) {
    const prev = cells[i - 1];
    const cur = cells[i];
    if (!prev || !cur) continue;
    const diagonal = prev.x !== cur.x && prev.y !== cur.y;
    const step = stepCost(diagonal, parity, cur.terrain);
    total += step.feet;
    parity = step.parity;
  }
  return { feet: total, parity };
}

/** Lot 12 : coût d'un vol : le terrain difficile du sol ne compte pas. */
export function flyPathCost(cells: readonly Cell[], startParity: DiagonalParity): StepCost {
  return pathCost(
    cells.map((c) => ({ ...c, terrain: 'normal' as const })),
    startParity,
  );
}

/** Nombre d'actions Marcher (Stride) nécessaires : ceil(coût / vitesse). */
export function stridesNeeded(costFeet: number, speedFeet: number): number {
  if (costFeet <= 0) return 0;
  if (speedFeet <= 0) throw new Error('La vitesse doit être strictement positive.');
  return Math.ceil(costFeet / speedFeet);
}

/**
 * Heuristique de l'A*, qui tient compte de la parité : coût exact sur terrain dégagé,
 * donc admissible et cohérente.
 * h = 5 × (max(dx, dy) + floor((min(dx, dy) + p) / 2)), p = 1 si la prochaine diagonale coûte 10 ft.
 * (La formule sans p du cahier des charges est admissible mais pas cohérente.)
 */
export function movementHeuristic(from: Pos, to: Pos, parity: DiagonalParity): number {
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  return CELL_FEET * (Math.max(dx, dy) + Math.floor((Math.min(dx, dy) + parity) / 2));
}

/** Texte de coût affiché au joueur, par exemple « 35 ft · 2 actions Marcher ». */
export function formatMoveCost(costFeet: number, strides: number): string {
  const actions = strides > 1 ? 'actions' : 'action';
  return `${costFeet} ft · ${strides} ${actions} Marcher`;
}
