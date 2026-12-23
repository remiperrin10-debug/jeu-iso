/**
 * Côtés attaqués (mode survie) : une flèche rouge sur chaque arrivée, tournée vers le cœur, avec
 * son nom. On les voit avant la vague, puis pendant ses deux premiers rounds.
 */
import type Phaser from 'phaser';
import type { MapIndex } from '@jeu-iso/shared';
import { gridToScreen } from '@jeu-iso/shared';
import { FONT_TITLE } from './skin.ts';

const DEPTH = 2_050_000;
const RED = 0xe2452f;

export interface Arrival {
  x: number;
  y: number;
  name: string;
}

export class Arrivals {
  private readonly scene: Phaser.Scene;
  private items: Phaser.GameObjects.Container[] = [];
  private key = '';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  show(index: MapIndex, arrivals: readonly Arrival[], heart: readonly [number, number]): void {
    const key = `${index.def.id}|${arrivals.map((a) => `${a.x},${a.y}`).join('|')}`;
    if (key === this.key) return;
    this.clear();
    this.key = key;
    const at = (x: number, y: number): { x: number; y: number } =>
      gridToScreen(x, y, index.cellAt(x, y, 0)?.z ?? 0);
    const goal = at(heart[0], heart[1]);
    for (const a of arrivals) {
      const p = at(a.x, a.y);
      const angle = Math.atan2(goal.y - p.y, goal.x - p.x);
      const g = this.scene.add.graphics();
      // Trois chevrons couchés sur le sol (écrasés de moitié, comme les cases).
      for (let i = 0; i < 3; i++) {
        const d = i * 24;
        const tip = { x: Math.cos(angle) * (d + 26), y: Math.sin(angle) * (d + 26) };
        const wing = (s: number): { x: number; y: number } => ({
          x: Math.cos(angle) * d + Math.cos(angle + (s * Math.PI) / 2) * 30,
          y: Math.sin(angle) * d + Math.sin(angle + (s * Math.PI) / 2) * 17,
        });
        const [l, r] = [wing(1), wing(-1)];
        for (const [w, color, alpha] of [
          [13, 0x1a0805, 0.75],
          [8, RED, 0.55 + i * 0.2],
        ] as const)
          g.lineStyle(w, color, alpha).strokePoints([l, tip, r], false);
      }
      const label = this.scene.add
        .text(0, -44, a.name, {
          fontFamily: FONT_TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#ffb6a6',
          stroke: '#1a0805',
          strokeThickness: 5,
        })
        .setOrigin(0.5);
      const box = this.scene.add.container(p.x, p.y, [g, label]).setDepth(DEPTH);
      this.scene.tweens.add({
        targets: g,
        x: Math.cos(angle) * 12,
        y: Math.sin(angle) * 12,
        duration: 620,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.items.push(box);
    }
  }

  clear(): void {
    this.key = '';
    for (const c of this.items) {
      for (const o of c.list) this.scene.tweens.killTweensOf(o);
      c.destroy();
    }
    this.items = [];
  }
}
