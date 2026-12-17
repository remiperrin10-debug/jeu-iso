import type Phaser from 'phaser';
import type { MapIndex, Pos } from '@jeu-iso/shared';
import { depthOf, gridToScreen } from '@jeu-iso/shared';
import { TEX } from './textures.ts';

/**
 * Cases teintées d'une seule couleur : zone d'un sort (aperçu), zones persistantes (Graisse),
 * cases d'arrivée d'un Bond. Même dessin que la portée de déplacement.
 */
export class TileOverlay {
  private readonly scene: Phaser.Scene;
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly depthOffset: number;

  constructor(scene: Phaser.Scene, depthOffset = 0.5) {
    this.scene = scene;
    this.depthOffset = depthOffset;
  }

  show(index: MapIndex, cells: readonly Pos[], color: number, alpha = 0.45): void {
    this.clear();
    let i = 0;
    for (const p of cells) {
      const cell = index.cellAtPos(p);
      if (!cell) continue;
      let img = this.pool[i];
      if (!img) {
        img = this.scene.add.image(0, 0, TEX.hover);
        this.pool.push(img);
      }
      i += 1;
      const s = gridToScreen(cell.x, cell.y, cell.z);
      img
        .setPosition(s.x, s.y)
        .setDepth(depthOf(cell.x, cell.y, cell.z, false) + this.depthOffset)
        .setTint(color)
        .setAlpha(alpha)
        .setVisible(true);
    }
  }

  clear(): void {
    for (const img of this.pool) img.setVisible(false);
  }
}
