import type Phaser from 'phaser';
import type { Cell, MapIndex, Pos } from '@jeu-iso/shared';
import { depthOf, formatMoveCost, gridToScreen } from '@jeu-iso/shared';
import { COLORS } from '../config.ts';
import { TEX } from './textures.ts';
import { FONT_TEXT } from './skin.ts';

const PREVIEW_DEPTH = 2_000_000;

/** Case survolée (F5) et prévisualisation du chemin et de son coût (F7). */
export class PathPreview {
  private readonly hover: Phaser.GameObjects.Image;
  /** Case de la créature visée, au-dessus du décor : visible même derrière un mur. */
  private readonly mark: Phaser.GameObjects.Image;
  private pulse: Phaser.Tweens.Tween | null = null;
  private readonly scene: Phaser.Scene;
  private readonly line: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.hover = scene.add.image(0, 0, TEX.hover).setVisible(false);
    this.mark = scene.add
      .image(0, 0, TEX.hover)
      .setVisible(false)
      .setDepth(PREVIEW_DEPTH - 1);
    this.line = scene.add.graphics().setDepth(PREVIEW_DEPTH);
    this.label = scene.add
      .text(0, 0, '', {
        fontFamily: FONT_TEXT,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: 'rgba(0,0,0,0.7)',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(PREVIEW_DEPTH + 1)
      .setVisible(false);
  }

  /**
   * Case réelle de la créature visée (rien : plus de cible). Elle remplace la case sous la souris,
   * qui tombe souvent à côté quand on pointe le corps. `blink` : visée depuis son portrait.
   */
  showTarget(cell: Cell | undefined, hostile: boolean, blink = false): void {
    if (!cell) {
      this.mark.setVisible(false);
      this.pulse?.remove();
      this.pulse = null;
      return;
    }
    const s = gridToScreen(cell.x, cell.y, cell.z);
    this.mark
      .setPosition(s.x, s.y)
      .setTint(hostile ? COLORS.targetFoe : COLORS.targetAlly)
      .setVisible(true);
    this.hover.setVisible(false);
    if (blink && !this.pulse)
      this.pulse = this.scene.tweens.add({
        targets: this.mark,
        alpha: { from: 1, to: 0.25 },
        duration: 330,
        yoyo: true,
        repeat: -1,
      });
    else if (!blink) {
      this.pulse?.remove();
      this.pulse = null;
      this.mark.setAlpha(1);
    }
  }

  /** Surligne la case survolée, en rouge si elle est inaccessible. */
  showHover(cell: Cell | undefined, accessible: boolean): void {
    if (this.mark.visible) return;
    if (!cell) {
      this.hover.setVisible(false);
      return;
    }
    const s = gridToScreen(cell.x, cell.y, cell.z);
    this.hover
      .setPosition(s.x, s.y)
      .setDepth(depthOf(cell.x, cell.y, cell.z, false) + 1)
      .setTint(accessible ? COLORS.hover : COLORS.hoverBad)
      .setVisible(true);
  }

  showPath(index: MapIndex, path: Pos[], costFeet: number, strides: number, zoom: number): void {
    this.line.clear();
    const pts = path.map((p) => gridToScreen(p.x, p.y, index.cellAtPos(p)?.z ?? 0));
    if (pts.length < 2) {
      this.hideLabel();
      return;
    }
    this.line.lineStyle(4, 0x000000, 0.35);
    this.line.strokePoints(pts, false);
    this.line.lineStyle(2.5, COLORS.path, 0.95);
    this.line.strokePoints(pts, false);
    this.line.fillStyle(COLORS.path, 1);
    for (const p of pts.slice(1, -1)) this.line.fillEllipse(p.x, p.y, 7, 4);
    const end = pts[pts.length - 1];
    if (end) {
      this.line.lineStyle(2.5, COLORS.path, 1);
      this.line.strokeEllipse(end.x, end.y, 26, 13);
      this.showLabel(formatMoveCost(costFeet, strides), end.x, end.y - 46, zoom);
    }
  }

  showInaccessible(cell: Cell, zoom: number, text = 'Inaccessible'): void {
    this.line.clear();
    const s = gridToScreen(cell.x, cell.y, cell.z);
    this.showLabel(text, s.x, s.y - 20, zoom);
  }

  clear(): void {
    this.line.clear();
    this.hideLabel();
  }

  private showLabel(text: string, x: number, y: number, zoom: number): void {
    this.label
      .setText(text)
      .setPosition(x, y)
      .setScale(1 / zoom)
      .setVisible(true);
  }

  private hideLabel(): void {
    this.label.setVisible(false);
  }
}
