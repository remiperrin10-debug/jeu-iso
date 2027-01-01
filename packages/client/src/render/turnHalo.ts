/**
 * Celui qui joue : une lumière qui respire à ses pieds et un chevron au-dessus de lui. Doré pour un
 * personnage du joueur, bleu pour un allié, rouge pour un ennemi.
 */
import Phaser from 'phaser';
import type { CharacterView } from './characterView.ts';

const COLORS = { mine: 0xffd45e, ally: 0x7fc4ff, foe: 0xff5a45 } as const;
export type HaloSide = keyof typeof COLORS;
const KEY = 'halo-tour';

export class TurnHalo {
  private readonly glow: Phaser.GameObjects.Image;
  private readonly mark: Phaser.GameObjects.Graphics;
  private view: CharacterView | null = null;
  private t = 0;
  private born = 0;

  constructor(scene: Phaser.Scene) {
    if (!scene.textures.exists(KEY)) {
      const tex = scene.textures.createCanvas(KEY, 192, 96);
      const ctx = tex?.getContext();
      if (tex && ctx) {
        ctx.setTransform(1, 0, 0, 0.5, 96, 48);
        const g = ctx.createRadialGradient(0, 0, 18, 0, 0, 94);
        g.addColorStop(0, 'rgba(255,255,255,0.1)');
        g.addColorStop(0.42, 'rgba(255,255,255,0.75)');
        g.addColorStop(0.56, 'rgba(255,255,255,0.35)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-96, -96, 192, 192);
        tex.refresh();
      }
    }
    this.glow = scene.add.image(0, 0, KEY).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.mark = scene.add.graphics().setVisible(false).setDepth(2_400_000);
  }

  on(view: CharacterView, side: HaloSide): void {
    this.view = view;
    this.born = this.t;
    const color = COLORS[side];
    this.glow.setTint(color).setVisible(true);
    this.mark
      .clear()
      .fillStyle(0x140c05, 0.9)
      .fillTriangle(-13, -19, 13, -19, 0, 3)
      .fillStyle(color, 1)
      .fillTriangle(-9, -16, 9, -16, 0, -1)
      .setVisible(true);
  }

  off(): void {
    this.view = null;
    this.glow.setVisible(false);
    this.mark.setVisible(false);
  }

  update(deltaMs: number): void {
    const v = this.view;
    if (!v) return;
    if (v.isGone || !v.container.visible) return this.off();
    this.t += deltaMs;
    // L'arrivée : un grand cercle qui se resserre sur lui.
    const k = Math.min(1, (this.t - this.born) / 480);
    const burst = (1 - k) ** 2;
    const beat = Math.sin(this.t / 420);
    this.glow
      .setPosition(v.feet.x, v.feet.y)
      .setDepth(v.depth - 0.2)
      .setScale(0.62 + beat * 0.05 + burst * 1.5)
      .setAlpha(0.72 + beat * 0.16);
    this.mark.setPosition(v.feet.x, v.feet.y - 108 - beat * 4).setAlpha(k);
  }
}
