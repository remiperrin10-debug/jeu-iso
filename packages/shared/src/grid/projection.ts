import { LEVEL_PX, TILE_H, TILE_W, Z_MAX } from '../constants.ts';
import type { MapIndex } from './mapIndex.ts';
import type { Cell } from './types.ts';

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Centre à l'écran du losange supérieur de la case (x, y) à la hauteur z. */
export function gridToScreen(x: number, y: number, z: number): ScreenPoint {
  return {
    x: ((x - y) * TILE_W) / 2,
    y: ((x + y) * TILE_H) / 2 - z * levelPx(),
  };
}

/** Conversion inverse, en coordonnées de grille fractionnaires, pour une hauteur z supposée. */
export function screenToGrid(sx: number, sy: number, z: number): { x: number; y: number } {
  const a = sx / (TILE_W / 2);
  const b = (sy + z * levelPx()) / (TILE_H / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/**
 * Vue de la carte : en relief, ou à plat (« vue tactique ») pour que rien ne cache rien. À plat, la
 * hauteur ne décale plus les cases ; là où un étage couvre un sol où l'on marche, on montre l'un ou
 * l'autre. Affichage seulement : règles, vision et couverture ignorent ce réglage.
 */
export type MapViewMode = 'relief' | 'sol' | 'etage';

let viewMode: MapViewMode = 'relief';

export function setMapViewMode(mode: MapViewMode): void {
  viewMode = mode;
}

export const mapViewMode = (): MapViewMode => viewMode;

/** Décalage à l'écran d'un niveau de hauteur. */
const levelPx = (): number => (viewMode === 'relief' ? LEVEL_PX : 0);

/** À plat : les cases de ce point, celle que l'on montre d'abord. */
function flatStack(index: MapIndex, sx: number, sy: number): Cell[] {
  const { x, y } = screenToCellCoords(sx, sy, 0);
  const [deck, ground] = [index.cellAt(x, y, 1), index.cellAt(x, y, 0)];
  const below = viewMode === 'sol' && ground?.walkable;
  return (below ? [ground, deck] : [deck, ground]).filter((c) => c !== undefined);
}

/** Case dont le losange, à la hauteur z, contient le point écran (sx, sy). */
export function screenToCellCoords(sx: number, sy: number, z: number): { x: number; y: number } {
  const g = screenToGrid(sx, sy, z);
  return { x: Math.round(g.x), y: Math.round(g.y) };
}

/** Profondeur de tri : depth = (x + y) × 100 + z × 10 + (personnage ? 5 : 0). */
export function depthOf(x: number, y: number, z: number, isCharacter: boolean): number {
  return (x + y) * 100 + z * 10 + (isCharacter ? 5 : 0);
}

/**
 * Case visible sous un point écran. On teste d'abord les hauteurs les plus élevées
 * (et la couche pont avant le sol), pour qu'un clic sur une terrasse ou un pont
 * sélectionne bien la case visible et non celle qu'elle cache.
 */
export function pickCell(index: MapIndex, sx: number, sy: number): Cell | undefined {
  if (viewMode !== 'relief') return flatStack(index, sx, sy)[0];
  for (let z = Z_MAX; z >= 0; z--) {
    const { x, y } = screenToCellCoords(sx, sy, z);
    const top = index.cellAt(x, y, 1);
    if (top && top.z === z) return top;
    const ground = index.cellAt(x, y, 0);
    if (ground && ground.z === z) return ground;
  }
  return undefined;
}

/** Toutes les cases dessinées sous ce point, de la plus haute à la plus basse. */
export function cellsUnder(index: MapIndex, sx: number, sy: number): Cell[] {
  if (viewMode !== 'relief') return flatStack(index, sx, sy);
  const out: Cell[] = [];
  for (let z = Z_MAX; z >= 0; z--) {
    const { x, y } = screenToCellCoords(sx, sy, z);
    for (const layer of [1, 0] as const) {
      const c = index.cellAt(x, y, layer);
      if (c && c.z === z) out.push(c);
    }
  }
  return out;
}

/**
 * Case que veut dire un clic au sol : la case visible, ou le sol praticable dessiné sous elle quand
 * c'est le haut d'un mur ou d'un décor (couloirs cachés derrière un mur).
 */
export function pickGround(index: MapIndex, sx: number, sy: number): Cell | undefined {
  const top = pickCell(index, sx, sy);
  if (!top || top.walkable) return top;
  return cellsUnder(index, sx, sy).find((c) => c.walkable) ?? top;
}
