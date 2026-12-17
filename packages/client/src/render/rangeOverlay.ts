import type Phaser from 'phaser';
import type { Cell, MapIndex } from '@jeu-iso/shared';
import { depthOf, gridToScreen } from '@jeu-iso/shared';
import { TEX } from './textures.ts';

/** Couleurs des cases atteignables en 1, 2 et 3 actions Marcher. */
export const RANGE_COLORS = [0x4ea8ff, 0xffd84a, 0xff9a3c] as const;

/**
 * Portée de déplacement (C6) : un losange teinté par case atteignable, dessiné juste au-dessus
 * de sa case pour que les blocs placés devant le recouvrent correctement.
 */
export class RangeOverlay {
  private readonly scene: Phaser.Scene;
  private readonly pool: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  show(index: MapIndex, cells: { cell: Cell; strides: number }[]): void {
    this.clear();
    cells.forEach(({ cell, strides }, i) => {
      let img = this.pool[i];
      if (!img) {
        img = this.scene.add.image(0, 0, TEX.hover);
        this.pool.push(img);
      }
      const s = gridToScreen(cell.x, cell.y, cell.z);
      img
        .setPosition(s.x, s.y)
        .setDepth(depthOf(cell.x, cell.y, cell.z, false) + 0.5)
        .setTint(RANGE_COLORS[Math.min(2, strides - 1)] ?? RANGE_COLORS[2])
        .setAlpha(0.42)
        .setVisible(true);
    });
    void index;
  }

  clear(): void {
    for (const img of this.pool) img.setVisible(false);
  }
}
