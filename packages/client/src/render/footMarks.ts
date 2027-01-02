/** Rogue Riders, à pied : le désert autour de la carte, et la case de chaque endroit repéré. */
import type Phaser from 'phaser';
import type { GameState } from '@jeu-iso/shared';
import { gridToScreen, isFound, spotsOf } from '@jeu-iso/shared';
import { RoadGround } from './roadGround.ts';
import type { Act, Plot } from './roadGround.ts';

const DEPTH = 1_900_000;

export class FootMarks {
  private readonly scene: Phaser.Scene;
  private readonly sand: RoadGround;
  private readonly rings: Phaser.GameObjects.Graphics;

  /** `plot` : l'emprise de la carte, où le désert s'arrête. */
  constructor(scene: Phaser.Scene, plot: Plot, act: Act) {
    this.scene = scene;
    // Le désert continue autour de la carte : le même sol peint que sur la Route.
    this.sand = new RoadGround(scene, plot);
    this.sand.setAct(act);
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

  /** Les nuages passent, le vent souffle. */
  update(deltaMs: number): void {
    this.sand.update(0, deltaMs);
  }

  destroy(): void {
    this.sand.destroy();
    this.rings.destroy();
  }
}
