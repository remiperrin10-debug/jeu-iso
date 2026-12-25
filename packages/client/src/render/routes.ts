/**
 * Trajets probables de chaque arrivée ennemie, en tirets rouges sur le sol, avec une croix sur les
 * ouvrages à forcer. Montré pendant les préparatifs, redessiné à chaque ouvrage posé ou repris.
 */
import type Phaser from 'phaser';
import type { EnemyRoute, MapIndex, Pos } from '@jeu-iso/shared';
import { gridToScreen } from '@jeu-iso/shared';

const DEPTH = 1_990_000;
const RED = 0xff5a3c;
const DARK = 0x1a0805;
/** Longueur d'un tiret et de son vide, en pixels de carte. */
const DASH = 13;
const GAP = 9;

export class Routes {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private key = '';

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(DEPTH);
  }

  show(index: MapIndex, routes: readonly EnemyRoute[]): void {
    const key = `${index.def.id}|${routes.map((r) => r.share + r.path.map((p) => index.keyOf(p)).join()).join('|')}`;
    if (key === this.key) return;
    this.clear();
    this.key = key;
    const at = (p: Pos): { x: number; y: number } =>
      gridToScreen(p.x, p.y, index.cellAtPos(p)?.z ?? 0);
    for (const r of routes) {
      const pts = r.path.map(at);
      // Plus épais là où passe le gros de la troupe.
      const w = 2 + 3 * r.share;
      this.dashes(pts, w + 3, DARK, 0.45);
      this.dashes(pts, w, RED, 0.55 + 0.4 * r.share);
      const end = pts[pts.length - 1];
      const before = pts[pts.length - 2];
      if (end && before) this.head(before, end);
      for (const b of r.breach) {
        const { x, y } = at(b);
        for (const [w, c] of [
          [8, DARK],
          [4, 0xffd36b],
        ] as const)
          this.gfx
            .lineStyle(w, c, 1)
            .lineBetween(x - 12, y - 6, x + 12, y + 6)
            .lineBetween(x - 12, y + 6, x + 12, y - 6);
      }
    }
  }

  private dashes(
    pts: readonly { x: number; y: number }[],
    width: number,
    color: number,
    alpha: number,
  ): void {
    this.gfx.lineStyle(width, color, alpha);
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (!a || !b) continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      let d = 0;
      while (d < len) {
        const phase = run % (DASH + GAP);
        const step = Math.min(len - d, (phase < DASH ? DASH : DASH + GAP) - phase);
        if (phase < DASH) {
          const t0 = d / len;
          const t1 = (d + step) / len;
          this.gfx.lineBetween(
            a.x + (b.x - a.x) * t0,
            a.y + (b.y - a.y) * t0,
            a.x + (b.x - a.x) * t1,
            a.y + (b.y - a.y) * t1,
          );
        }
        d += step;
        run += step;
      }
    }
  }

  private head(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    const wing = (s: number): [number, number] => [
      to.x - Math.cos(a + s * 0.6) * 20,
      to.y - Math.sin(a + s * 0.6) * 14,
    ];
    this.gfx.fillStyle(RED, 0.95).fillTriangle(to.x, to.y, ...wing(1), ...wing(-1));
  }

  clear(): void {
    this.key = '';
    this.gfx.clear();
  }
}
