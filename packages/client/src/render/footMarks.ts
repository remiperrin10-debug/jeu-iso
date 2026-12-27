/** Rogue Road, à pied : le numéro de chaque endroit à voir, au-dessus de lui, et sa case entourée. */
import type Phaser from 'phaser';
import type { FootId, GameState } from '@jeu-iso/shared';
import { gridToScreen, spotsOf } from '@jeu-iso/shared';
import { FONT_TITLE } from './skin.ts';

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
  private readonly names: Phaser.GameObjects.Text[] = [];

  constructor(scene: Phaser.Scene, id: FootId) {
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
    // Un numéro, le même que dans la liste : des noms se chevaucheraient.
    spotsOf(id).forEach((p, i) => {
      const at = gridToScreen(p.x, p.y, 0);
      this.names.push(
        scene.add
          .text(at.x, at.y - 84, String(i + 1), {
            fontFamily: FONT_TITLE,
            fontSize: '30px',
            fontStyle: 'bold',
            color: '#ffe2a0',
            stroke: '#1a100a',
            strokeThickness: 7,
          })
          .setOrigin(0.5, 1)
          .setDepth(DEPTH + 1),
      );
    });
  }

  sync(state: GameState): void {
    const walk = state.road?.walk;
    const g = this.rings.clear();
    const zoom = this.scene.cameras.main.zoom;
    if (!walk) return;
    spotsOf(walk.id).forEach((p, i) => {
      const done = walk.done.includes(i);
      this.names[i]?.setVisible(!done && !state.combat).setScale(1 / zoom);
      if (done || state.combat) return;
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
    for (const t of this.names) t.destroy();
  }
}
