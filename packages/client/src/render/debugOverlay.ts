import type Phaser from 'phaser';
import type { Cell, MapIndex } from '@jeu-iso/shared';
import { gridToScreen } from '@jeu-iso/shared';

const DEBUG_DEPTH = 3_000_000;

/** Code court d'une case pour l'affichage de debug. */
function cellCode(cell: Cell): string {
  let code = cell.layer === 1 ? `P${cell.z}` : `${cell.z}`;
  if (!cell.walkable) code += 'X';
  if (cell.stairs) code += 'E';
  if (cell.terrain === 'difficult') code += 'B';
  if (cell.terrain === 'greaterDifficult') code += 'R';
  if (cell.transitionId !== undefined) code += 'T';
  return code;
}

/**
 * Affichage de debug (touche G) : contour de chaque case et code « hauteur + drapeaux » :
 * P = pont (couche 1), X = bloquée, E = escalier, B = boue (difficile), R = ronces (très difficile),
 * T = transition. Tout est dessiné une fois dans une seule texture, pour rester fluide.
 */
export class DebugOverlay {
  private readonly scene: Phaser.Scene;
  private rt: Phaser.GameObjects.RenderTexture | undefined;
  private mapId: string | undefined;
  private visible = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  toggle(index: MapIndex): void {
    this.visible = !this.visible;
    this.refresh(index);
  }

  /** À appeler après un changement de carte. */
  refresh(index: MapIndex): void {
    if (this.visible && this.mapId !== index.def.id) this.build(index);
    this.rt?.setVisible(this.visible);
  }

  private build(index: MapIndex): void {
    this.rt?.destroy();
    const points = index.def.cells.map((c) => ({ c, s: gridToScreen(c.x, c.y, c.z) }));
    const minX = Math.min(...points.map((p) => p.s.x)) - 40;
    const maxX = Math.max(...points.map((p) => p.s.x)) + 40;
    const minY = Math.min(...points.map((p) => p.s.y)) - 24;
    const maxY = Math.max(...points.map((p) => p.s.y)) + 24;
    const w = Math.ceil(maxX - minX);
    const h = Math.ceil(maxY - minY);

    const rt = this.scene.add.renderTexture(minX, minY, w, h).setOrigin(0, 0).setDepth(DEBUG_DEPTH);
    const g = this.scene.make.graphics({}, false);
    const text = this.scene.make.text(
      {
        style: {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3,
        },
      },
      false,
    );
    text.setOrigin(0.5);

    for (const { c, s } of points) {
      const x = s.x - minX;
      const y = s.y - minY;
      g.lineStyle(1, c.layer === 1 ? 0x66ccff : 0xffffff, 0.45);
      g.strokePoints(
        [
          { x, y: y - 16 },
          { x: x + 32, y },
          { x, y: y + 16 },
          { x: x - 32, y },
        ],
        true,
      );
    }
    rt.draw(g, 0, 0);
    for (const { c, s } of points) {
      text.setText(cellCode(c));
      rt.draw(text, s.x - minX, s.y - minY + (c.layer === 1 ? -6 : 0));
    }
    g.destroy();
    text.destroy();
    this.rt = rt;
    this.mapId = index.def.id;
  }
}
