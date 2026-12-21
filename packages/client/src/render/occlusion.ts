import type { MapView, TileRecord } from './mapView.ts';

/** Points du corps d'un pion testés, relatifs à ses pieds (en pixels écran). */
const BODY_SAMPLES: readonly { dx: number; dy: number }[] = [
  { dx: 0, dy: -10 },
  { dx: 0, dy: -22 },
  { dx: 0, dy: -36 },
  { dx: -8, dy: -22 },
  { dx: 8, dy: -22 },
];

/**
 * Le point (px, py) est-il recouvert par le bloc de cette case ?
 * La silhouette d'un bloc est son losange supérieur prolongé vers le bas par ses faces :
 * un hexagone convexe.
 */
export function blockContains(r: TileRecord, px: number, py: number): boolean {
  const ax = Math.abs(px - r.cx) / 32;
  if (ax > 1) return false;
  const reach = 16 * (1 - ax);
  return py >= r.cy - reach && py <= r.cy + r.facePx + reach;
}

export interface Cover {
  depth: number;
  feet: { x: number; y: number };
  covers(px: number, py: number): boolean;
}

/**
 * Un pion est masqué si un bloc dessiné après lui (profondeur plus grande) recouvre son corps.
 * Seules les cases situées devant lui à l'écran peuvent le faire : on les parcourt.
 */
export function isOccluded(
  view: MapView,
  feet: { x: number; y: number },
  depth: number,
  gx: number,
  gy: number,
  /** Habillage : ouvrages peints (palissade, portes…), plus hauts que leur case. */
  works: readonly Cover[] = [],
): boolean {
  for (const w of works)
    if (w.depth > depth && Math.abs(w.feet.x - feet.x) < 48)
      for (const s of BODY_SAMPLES) if (w.covers(feet.x + s.dx, feet.y + s.dy)) return true;
  for (let i = 0; i <= 4; i++) {
    for (let j = 0; j <= 4; j++) {
      for (const layer of [0, 1] as const) {
        const r = view.recordAt(gx + i, gy + j, layer);
        if (!r || r.depth <= depth) continue;
        for (const s of BODY_SAMPLES) {
          if (blockContains(r, feet.x + s.dx, feet.y + s.dy)) return true;
        }
      }
    }
  }
  return false;
}
