/**
 * Zones d'effet sur la grille (Player Core, « Areas ») :
 * - cône : part du lanceur dans une des 8 directions ; une case en fait partie si son centre est
 *   à portée (mesure des déplacements) et strictement à moins de 45° de la direction ;
 * - explosion de 5 ft : centrée sur un coin de case, elle couvre les 4 cases qui touchent ce coin.
 *   On la désigne par sa case nord (x, y) : elle couvre (x, y), (x+1, y), (x, y+1), (x+1, y+1) ;
 * - émanation : toutes les cases à portée du lanceur, la sienne comprise.
 * Les zones sont des colonnes (x, y) : toutes les couches d'une colonne sont concernées.
 */
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { distanceFeet } from './geometry.ts';

export interface Column {
  x: number;
  y: number;
}

/** Direction (parmi 8) du lanceur vers une case. */
export function directionTo(from: Column, to: Column): { dx: number; dy: number } | null {
  const vx = to.x - from.x;
  const vy = to.y - from.y;
  if (vx === 0 && vy === 0) return null;
  const angle = Math.atan2(vy, vx);
  const octant = Math.round(angle / (Math.PI / 4));
  const a = octant * (Math.PI / 4);
  return { dx: Math.round(Math.cos(a)), dy: Math.round(Math.sin(a)) };
}

export function coneColumns(origin: Column, toward: Column, rangeFeet: number): Column[] {
  const dir = directionTo(origin, toward);
  if (!dir) return [];
  const len = Math.hypot(dir.dx, dir.dy);
  const reach = Math.ceil(rangeFeet / 5);
  const out: Column[] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (dx === 0 && dy === 0) continue;
      const p = { x: origin.x + dx, y: origin.y + dy };
      if (distanceFeet({ ...origin, layer: 0 }, { ...p, layer: 0 }) > rangeFeet) continue;
      const cos = (dx * dir.dx + dy * dir.dy) / (Math.hypot(dx, dy) * len);
      if (cos > Math.SQRT1_2 + 1e-9) out.push(p);
    }
  }
  return out;
}

export function burstColumns(corner: Column): Column[] {
  return [
    { x: corner.x, y: corner.y },
    { x: corner.x + 1, y: corner.y },
    { x: corner.x, y: corner.y + 1 },
    { x: corner.x + 1, y: corner.y + 1 },
  ];
}

/**
 * Lot 7, étape 3 : explosion de rayon quelconque centrée sur le coin désigné comme
 * `burstColumns` (coin bas-droit de la case nord). Une case en fait partie si la distance du coin
 * à cette case (mesure des déplacements, 5-10-5) ne dépasse pas le rayon.
 */
export function burstRadiusColumns(corner: Column, radiusFeet: number): Column[] {
  const ix = corner.x + 1;
  const iy = corner.y + 1;
  const reach = Math.ceil(radiusFeet / 5);
  const out: Column[] = [];
  for (let y = iy - reach; y < iy + reach; y++) {
    for (let x = ix - reach; x < ix + reach; x++) {
      const a = x >= ix ? x - ix + 1 : ix - x;
      const b = y >= iy ? y - iy + 1 : iy - y;
      const d = 5 * (Math.max(a, b) + Math.floor(Math.min(a, b) / 2));
      if (d <= radiusFeet) out.push({ x, y });
    }
  }
  return out;
}

/**
 * Lot 7, étape 3 : ligne partant du lanceur vers une case : les cases que traverse le segment
 * tracé depuis le centre de la case du lanceur, sur la longueur donnée (sans la case du lanceur).
 */
export function lineColumns(origin: Column, toward: Column, lengthFeet: number): Column[] {
  const vx = toward.x - origin.x;
  const vy = toward.y - origin.y;
  const len = Math.hypot(vx, vy);
  if (len === 0) return [];
  const ux = vx / len;
  const uy = vy / len;
  // Longueur mesurée comme un déplacement : une diagonale vaut 1,5 case en moyenne.
  const diag = Math.min(Math.abs(ux), Math.abs(uy)) / Math.max(Math.abs(ux), Math.abs(uy));
  const cells = (lengthFeet / 5) * (Math.hypot(1, diag) / (1 + diag / 2));
  const out: Column[] = [];
  for (let t = 0.5; t <= cells + 1e-9; t += 0.05) {
    const x = Math.floor(origin.x + 0.5 + ux * t);
    const y = Math.floor(origin.y + 0.5 + uy * t);
    if (x === origin.x && y === origin.y) continue;
    if (!out.some((c) => c.x === x && c.y === y)) out.push({ x, y });
  }
  return out;
}

export function emanationColumns(origin: Column, rangeFeet: number): Column[] {
  const reach = Math.ceil(rangeFeet / 5);
  const out: Column[] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const p = { x: origin.x + dx, y: origin.y + dy };
      if (distanceFeet({ ...origin, layer: 0 }, { ...p, layer: 0 }) <= rangeFeet) out.push(p);
    }
  }
  return out;
}

/** Cases existantes d'une liste de colonnes (toutes couches), pour l'affichage. */
export function columnsToCells(index: MapIndex, cols: Column[]): Pos[] {
  const out: Pos[] = [];
  for (const c of cols)
    for (const cell of index.cellsAt(c.x, c.y))
      out.push({ x: cell.x, y: cell.y, layer: cell.layer });
  return out;
}

export function inColumns(cols: readonly Column[], p: Column): boolean {
  return cols.some((c) => c.x === p.x && c.y === p.y);
}
