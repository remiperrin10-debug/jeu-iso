/**
 * Brume au fond du ravin (carte des ponts) : des nappes bleutées qui dérivent. Sans elle, le vide,
 * la nuit et l'inconnu avaient la même couleur.
 */
import type Phaser from 'phaser';
import { depthOf, gridToScreen } from '@jeu-iso/shared';
import type { MapView } from './mapView.ts';

const KEY = 'brume-ravin';
const W = 192;
const H = 88;

function texture(scene: Phaser.Scene): void {
  if (scene.textures.exists(KEY)) return;
  const t = scene.textures.createCanvas(KEY, W, H);
  const c = t?.getContext();
  if (!t || !c) return;
  c.scale(1, H / W);
  const g = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
  g.addColorStop(0, 'rgba(150,190,214,0.85)');
  g.addColorStop(0.55, 'rgba(120,164,192,0.35)');
  g.addColorStop(1, 'rgba(100,140,170,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, W);
  t.refresh();
}

/** Nappes au milieu du ravin, sans toucher ses bords ni ses ponts ; à détruire avec la carte. */
export function chasmMist(scene: Phaser.Scene, map: MapView): Phaser.GameObjects.Image[] {
  const index = map.index;
  const open = (x: number, y: number): boolean =>
    index.cellAt(x, y, 0)?.decor === 'chasm' && !index.cellAt(x, y, 1);
  const cells = map.records
    .map((r) => r.cell)
    .filter((c) => {
      if (c.decor !== 'chasm' || (c.x + c.y) % 2 !== 0) return false;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) if (!open(c.x + dx, c.y + dy)) return false;
      return true;
    });
  if (cells.length === 0) return [];
  texture(scene);
  return cells.map((c) => {
    const p = gridToScreen(c.x, c.y, c.z);
    const n = (c.x * 31 + c.y * 17) % 10;
    const img = scene.add
      .image(p.x, p.y, KEY)
      // Au-dessus des cases du ravin qu'elle couvre, derrière la berge de devant.
      .setDepth(depthOf(c.x + 1, c.y + 1, c.z, true))
      .setAlpha(0.34 + n * 0.02)
      .setScale(1 + n * 0.02);
    scene.tweens.add({
      targets: img,
      x: p.x + (n % 2 ? 18 : -18),
      alpha: 0.14 + n * 0.015,
      duration: 3800 + n * 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    return img;
  });
}
