import type Phaser from 'phaser';
import type { Cell, MapIndex } from '@jeu-iso/shared';
import { LEVEL_PX, SURVIVAL_MAPS, depthOf, gridToScreen } from '@jeu-iso/shared';
import { cellColor } from '../config.ts';
import type { Material } from './art.ts';
import { TilePainter, addDecor, hasTerrain, materialOf } from './art.ts';
import { blockContains } from './occlusion.ts';
import { propOf } from './scenery.ts';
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
  /** Objet de décor posé sur la case (arbre, rocher…), assombri avec elle. */
  prop: Phaser.GameObjects.Image | null;
  /** Haut de mur : liseré clair le long des salles. */
  rims: Phaser.GameObjects.Image[];
  /** Sol d'une salle teintée (crypte) : sa couleur se voit même de mémoire. */
  room: boolean;
}

/** Couleur du liseré des hauts de mur. */
export const RIM_COLOR = 0xc9b98f;

/**
 * Hauteur de faces à dessiner sous une case de sol : jusqu'à la plus basse des deux cases
 * placées devant elle à l'écran ((x+1, y) et (x, y+1)), ou jusqu'au niveau 0 en bord de carte.
 */
function faceLevels(index: MapIndex, cell: Cell): number {
  const front = [index.cellAt(cell.x + 1, cell.y, 0), index.cellAt(cell.x, cell.y + 1, 0)];
  const lowest = Math.min(...front.map((c) => c?.z ?? 0));
  return Math.max(0, cell.z - lowest);
}

/** Voisines dans l'ordre des liserés : (x, y−1), (x+1, y), (x, y+1), (x−1, y). */
const neighbours = (index: MapIndex, c: Cell): (Cell | undefined)[] => [
  index.cellAt(c.x, c.y - 1, 0),
  index.cellAt(c.x + 1, c.y, 0),
  index.cellAt(c.x, c.y + 1, 0),
  index.cellAt(c.x - 1, c.y, 0),
];

/** Crypte : la grande salle, les caveaux et les couloirs n'ont pas la même couleur de dalles. */
function roomTint(mapId: string, cell: Cell, m: Material): Material {
  if (mapId !== 'crypte' || !cell.walkable || SURVIVAL_MAPS.crypte.walls(cell)) return { ...m };
  const vault = (cell.x <= 9 || cell.x >= 26) && (cell.y <= 9 || cell.y >= 26);
  return { ...m, tint: vault ? 0xa3b4c6 : 0xc9a87c };
}

function fade(r: TileRecord, alpha: number): void {
  r.image.setAlpha(alpha);
  r.prop?.setAlpha(alpha);
  for (const x of r.rims) x.setAlpha(alpha * 0.85);
}

const isRoom = (mapId: string, cell: Cell): boolean => mapId === 'crypte' && cell.walkable;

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
    const indoor = index.def.id === 'interieur';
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
      const prop = this.painter ? propOf(index, cell) : null;
      // Un arbre ou un rocher remplace le bloc : on peint le sol à ses pieds.
      const floor = prop?.ground ?? cell;
      const drop = floor === cell ? 0 : (cell.z - floor.z) * LEVEL_PX;
      const floors = neighbours(index, cell).map((c) => !!c?.walkable && c.z < cell.z);
      const wall = cell.decor === 'rock';
      const material = roomTint(index.def.id, cell, materialOf(floor, indoor));
      if (wall && floors.some(Boolean)) material.tint = 0x918a9c;
      const painted = this.painter?.tile(floor, Math.max(0, facePx - drop), material);
      const tint = painted ? material.tint : cellColor(cell);
      const image = (
        painted
          ? scene.add.image(cx, cy + drop, painted.key, painted.frame).setScale(0.5)
          : scene.add.image(cx, cy, key)
      )
        .setOrigin(0.5, blockOriginY(painted ? Math.max(0, facePx - drop) : facePx))
        .setTint(tint)
        .setDepth(depth - (drop > 0 ? 10 * (cell.z - floor.z) : 0));
      const object = prop ? addDecor(scene, prop.id, cx, cy + drop) : null;
      object?.setFlipX(prop?.flip ?? false).setDepth(depth + (prop?.behind ? 1 : 6));
      const record: TileRecord = {
        cell,
        depth,
        cx,
        cy,
        facePx,
        image,
        tint,
        prop: object,
        rims: [],
        room: isRoom(index.def.id, cell),
      };
      if (wall)
        record.rims = floors.flatMap((open, side) =>
          open
            ? [
                scene.add
                  .image(cx, cy, TEX.rim(side))
                  .setTint(RIM_COLOR)
                  .setAlpha(0.85)
                  .setDepth(depth + 0.3),
              ]
            : [],
        );
      this.records.push(record);
      this.byKey[index.keyOf(cell)] = record;
    }
    this.painter?.finish();
  }

  recordAt(x: number, y: number, layer: 0 | 1): TileRecord | undefined {
    const cell = this.index.cellAt(x, y, layer);
    return cell ? this.byKey[this.index.keyOf(cell)] : undefined;
  }

  /**
   * Souris sur un mur qui cache du sol : ce mur devient transparent, on voit la case visée.
   * `cell` : la case de sol visée ; null : tout redevient plein.
   */
  seeThrough(cell: Cell | null, x: number, y: number): void {
    const next: TileRecord[] = [];
    if (cell) {
      const under = depthOf(cell.x, cell.y, cell.z, false);
      for (let i = 0; i <= 4; i++)
        for (let j = 0; j <= 4; j++) {
          const r = this.recordAt(cell.x + i, cell.y + j, 0);
          if (r && !r.cell.walkable && r.depth > under && blockContains(r, x, y)) next.push(r);
        }
    }
    for (const r of this.faded) if (!next.includes(r)) fade(r, 1);
    for (const r of next) fade(r, 0.3);
    this.faded = next;
  }
  private faded: TileRecord[] = [];

  /** Centre écran de la carte, pour cadrer la caméra. */
  center(): { x: number; y: number } {
    const { width, height } = this.index.def;
    return gridToScreen((width - 1) / 2, (height - 1) / 2, 0);
  }

  destroy(): void {
    for (const r of this.records) {
      r.image.destroy();
      r.prop?.destroy();
      for (const x of r.rims) x.destroy();
    }
    this.records.length = 0;
    this.painter?.destroy();
  }
}
