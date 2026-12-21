import type Phaser from 'phaser';
import type { Cell, MapIndex } from '@jeu-iso/shared';
import { LEVEL_PX, depthOf, gridToScreen } from '@jeu-iso/shared';
import { cellColor } from '../config.ts';
import { TilePainter, hasTerrain, materialOf } from './art.ts';
import { DECK_THICKNESS, TEX, blockOriginY } from './textures.ts';

/** Une case affichée : son image et ce qu'il faut pour les tests de recouvrement. */
export interface TileRecord {
  cell: Cell;
  depth: number;
  /** Centre écran du losange supérieur. */
  cx: number;
  cy: number;
  /** Hauteur des faces latérales dessinées sous le losange, en pixels. */
  facePx: number;
  image: Phaser.GameObjects.Image;
  /** Couleur de la case en pleine lumière (le brouillard l'assombrit). */
  tint: number;
}

/**
 * Hauteur de faces à dessiner sous une case de sol : jusqu'à la plus basse des deux cases
 * placées devant elle à l'écran ((x+1, y) et (x, y+1)), ou jusqu'au niveau 0 en bord de carte.
 */
function faceLevels(index: MapIndex, cell: Cell): number {
  const front = [index.cellAt(cell.x + 1, cell.y, 0), index.cellAt(cell.x, cell.y + 1, 0)];
  const lowest = Math.min(...front.map((c) => c?.z ?? 0));
  return Math.max(0, cell.z - lowest);
}

/** Affichage d'une carte : un bloc par case, trié en profondeur. */
export class MapView {
  readonly index: MapIndex;
  readonly records: TileRecord[] = [];
  private readonly byKey: (TileRecord | undefined)[];
  private readonly painter: TilePainter | null;

  constructor(scene: Phaser.Scene, index: MapIndex) {
    this.index = index;
    this.painter = hasTerrain(scene) ? new TilePainter(scene, index.def.id) : null;
    this.byKey = new Array<TileRecord | undefined>(index.size).fill(undefined);
    for (const cell of index.def.cells) {
      const { x: cx, y: cy } = gridToScreen(cell.x, cell.y, cell.z);
      let key: string;
      let facePx: number;
      if (cell.layer === 1) {
        key = TEX.deck;
        facePx = DECK_THICKNESS;
      } else {
        const levels = faceLevels(index, cell);
        key = cell.stairs ? TEX.stairs(levels) : TEX.block(levels);
        facePx = levels * LEVEL_PX;
      }
      const depth = depthOf(cell.x, cell.y, cell.z, false);
      const painted = this.painter?.tile(cell, facePx);
      const tint = painted ? materialOf(cell).tint : cellColor(cell);
      const image = (
        painted
          ? scene.add.image(cx, cy, painted.key, painted.frame).setScale(0.5)
          : scene.add.image(cx, cy, key)
      )
        .setOrigin(0.5, blockOriginY(facePx))
        .setTint(tint)
        .setDepth(depth);
      const record: TileRecord = { cell, depth, cx, cy, facePx, image, tint };
      this.records.push(record);
      this.byKey[index.keyOf(cell)] = record;
    }
    this.painter?.finish();
  }

  recordAt(x: number, y: number, layer: 0 | 1): TileRecord | undefined {
    const cell = this.index.cellAt(x, y, layer);
    return cell ? this.byKey[this.index.keyOf(cell)] : undefined;
  }

  /** Centre écran de la carte, pour cadrer la caméra. */
  center(): { x: number; y: number } {
    const { width, height } = this.index.def;
    return gridToScreen((width - 1) / 2, (height - 1) / 2, 0);
  }

  destroy(): void {
    for (const r of this.records) r.image.destroy();
    this.records.length = 0;
    this.painter?.destroy();
  }
}
