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
