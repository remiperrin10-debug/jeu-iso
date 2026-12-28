/** Rogue Riders, à pied : le désert autour de la carte, et la case de chaque endroit repéré. */
import type Phaser from 'phaser';
import type { GameState } from '@jeu-iso/shared';
import { gridToScreen, isFound, spotsOf } from '@jeu-iso/shared';

const DEPTH = 1_900_000;
const SAND = -6_000_000;

/** Tirage stable (0 à 1) : le même désert à chaque visite. */
function noise(i: number, k: number): number {
  const n = Math.sin(i * 91.7 + k * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export class FootMarks {
  private readonly scene: Phaser.Scene;
  private readonly sand: Phaser.GameObjects.Graphics;
  private readonly rings: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    // Le désert continue autour de la carte.
    this.sand = scene.add.graphics().setDepth(SAND);
    const far = [
      gridToScreen(-60, -60, 0),
      gridToScreen(90, -60, 0),
      gridToScreen(90, 90, 0),
      gridToScreen(-60, 90, 0),
    ];
    this.sand.fillStyle(0x6a4430, 1).fillPoints(far, true);
    for (let i = 0; i < 260; i++) {
      const p = gridToScreen(-50 + noise(i, 1) * 130, -50 + noise(i, 2) * 130, 0);
      this.sand
        .fillStyle(i % 3 ? 0x7d5238 : 0x55352a, 0.5)
        .fillEllipse(p.x, p.y, 60 + noise(i, 3) * 200, 16 + noise(i, 4) * 40);
    }
    this.rings = scene.add.graphics().setDepth(DEPTH);
  }

  sync(state: GameState): void {
    const walk = state.road?.walk;
    const g = this.rings.clear();
    if (!walk) return;
    spotsOf(walk.id).forEach((p, i) => {
      const done = walk.done.includes(i);
      if (done || state.combat || !isFound(walk, i)) return;
      const ring = [
        gridToScreen(p.x - 0.5, p.y - 0.5, 0),
        gridToScreen(p.x + 0.5, p.y - 0.5, 0),
        gridToScreen(p.x + 0.5, p.y + 0.5, 0),
        gridToScreen(p.x - 0.5, p.y + 0.5, 0),
      ];
      g.lineStyle(4, 0xffe2a0, 0.95).strokePoints(ring, true, true);
    });
  }

  destroy(): void {
    this.sand.destroy();
    this.rings.destroy();
  }
}
