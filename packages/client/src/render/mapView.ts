import type Phaser from 'phaser';
import type { Cell, MapIndex } from '@jeu-iso/shared';
import {
  CONVOY_BOTTOM,
  CONVOY_TOP,
  LEVEL_PX,
  ROAD_MAP,
  SURVIVAL_MAPS,
  depthOf,
  gridToScreen,
  mapViewMode,
  canStep,
} from '@jeu-iso/shared';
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

/** Le plancher d'un véhicule : le convoi, ou un char au-dessus du vide. */
const isPlanking = (cell: Cell, front: readonly (Cell | undefined)[]): boolean =>
  (cell.y >= CONVOY_TOP && cell.y <= CONVOY_BOTTOM) || front.some((c) => c?.decor === 'chasm');

/**
 * Hauteur de faces à dessiner sous une case de sol : jusqu'à la plus basse des deux cases
 * placées devant elle à l'écran ((x+1, y) et (x, y+1)), ou jusqu'au niveau 0 en bord de carte.
 */
function faceLevels(index: MapIndex, cell: Cell): number {
  const front = [index.cellAt(cell.x + 1, cell.y, 0), index.cellAt(cell.x, cell.y + 1, 0)];
  const lowest = Math.min(...front.map((c) => c?.z ?? 0));
  // Rogue Riders : le plancher d'un véhicule ne touche pas la route.
  if (index.def.id === ROAD_MAP && lowest === 0 && isPlanking(cell, front))
    return Math.max(0, cell.z - 1);
  return Math.max(0, cell.z - lowest);
}

/** Voisines dans l'ordre des liserés : (x, y−1), (x+1, y), (x, y+1), (x−1, y). */
const neighbours = (index: MapIndex, c: Cell): (Cell | undefined)[] => [
  index.cellAt(c.x, c.y - 1, 0),
  index.cellAt(c.x + 1, c.y, 0),
  index.cellAt(c.x, c.y + 1, 0),
  index.cellAt(c.x - 1, c.y, 0),
];

/** L'Escalier des Rois : salle basse froide, marches de grès, plus chaudes en montant, trône doré. */
function stairTint(cell: Cell, tint: number): number {
  if (!cell.walkable || cell.decor === 'ruin') return tint;
  if (cell.y <= 10 && cell.x >= 11) return 0xffdc9c;
  if (cell.stairs) return cell.z % 2 ? 0xe4dac8 : 0xc6bba8;
  return cell.x <= 8 && cell.y <= 16 ? 0xa3b4c6 : cell.z === 0 ? 0xa9b7ca : 0xf0e8da;
}

/** Crypte : la grande salle, les caveaux et les couloirs n'ont pas la même couleur de dalles. */
function roomTint(mapId: string, cell: Cell, m: Material): Material {
  if (mapId === 'escalier') return { ...m, tint: stairTint(cell, m.tint) };
  // Rogue Riders, à l'arrêt : le sol du désert.
  const desert = mapId === ROAD_MAP || mapId.startsWith('pied-');
  if (desert && cell.z === 0 && cell.decor === undefined)
    return cell.terrain === 'normal'
      ? { top: 'boue', side: 'boue', tint: 0xffdcae }
      : { top: 'boue', side: 'boue', tint: 0xb08d72 };
  if (desert && cell.decor === 'ruin')
    return { top: 'pierre', side: 'pierre', tint: cell.walkable ? 0xe0b083 : 0xb0805c };
  if (mapId !== 'crypte' || !cell.walkable || SURVIVAL_MAPS.crypte.walls(cell)) return { ...m };
  const vault = (cell.x <= 9 || cell.x >= 26) && (cell.y <= 9 || cell.y >= 26);
  return { ...m, tint: vault ? 0xa3b4c6 : 0xc9a87c };
}

function fade(r: TileRecord, alpha: number): void {
  r.image.setAlpha(alpha);
  r.prop?.setAlpha(alpha);
  for (const x of r.rims) x.setAlpha(alpha * 0.85);
}

/** Vue tactique : un mur n'est plus qu'une dalle sombre, à peine surélevée. */
const SLAB = 6;
const WALL_TINT = 0x6f665c;
/** Meurtrières et fenêtres : on tire au travers, cela doit se lire à plat aussi. */
const OPENING_TINT = 0x8fb6d8;
/** Étage montré en transparence au-dessus du sol. */
const GHOST_DECK = 0.14;

const dim = (c: number, k: number): number =>
  (Math.round(((c >> 16) & 255) * k) << 16) |
  (Math.round(((c >> 8) & 255) * k) << 8) |
  Math.round((c & 255) * k);

const isRoom = (mapId: string, cell: Cell): boolean =>
  mapId === ROAD_MAP || (mapId === 'crypte' && cell.walkable);

/** Rogue Riders : la route et le corps de Grand-Mère se dessinent à part (render/roadView.ts). */
const offRoad = (index: MapIndex, cell: Cell): boolean =>
  index.def.id === ROAD_MAP &&
  (cell.decor === 'chasm' || cell.decor === 'rock' || cell.decor === 'bare');

/** Ce qui plie au vent sur une carte (radians) : les herbes beaucoup, les arbres à peine. */
const SWAYS: Readonly<Record<string, number>> = {
  fougeres: 0.07,
  sapin: 0.012,
  chene: 0.014,
  'arbre-mort': 0.008,
  etendard: 0.03,
  buisson: 0.04,
};

/** Affichage d'une carte : un bloc par case, trié en profondeur. */
export class MapView {
  readonly index: MapIndex;
  readonly records: TileRecord[] = [];
  private readonly byKey: (TileRecord | undefined)[];
  private readonly painter: TilePainter | null;
  private flat = false;
  /** Ce qui plie au vent, et les reflets de l'eau. */
  private readonly swaying: { image: Phaser.GameObjects.Image; sway: number; beat: number }[] = [];
  private readonly glints: { image: Phaser.GameObjects.Image; on: TileRecord; beat: number }[] = [];
  private wind = 0;

  constructor(
    scene: Phaser.Scene,
    index: MapIndex,
    /** Pinceau d'une vue précédente de la même carte (véhicules qui bougent) : tuiles gardées. */
    painter?: TilePainter | null,
  ) {
    this.index = index;
    this.painter = painter ?? (hasTerrain(scene) ? new TilePainter(scene, index.def.id) : null);
    this.byKey = new Array<TileRecord | undefined>(index.size).fill(undefined);
    const indoor = index.def.id === 'interieur';
    if (mapViewMode() !== 'relief') {
      this.flat = true;
      this.layFlat(scene, indoor);
      return;
    }
    for (const cell of index.def.cells) {
      if (offRoad(index, cell)) continue;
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
      const sway = prop ? SWAYS[prop.id] : undefined;
      if (object && sway)
        this.swaying.push({ image: object, sway, beat: cell.x * 0.45 + cell.y * 0.3 });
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
      if (painted && material.top === 'eau' && scene.textures.exists('vie-reflet'))
        this.glints.push({
          image: scene.add
            .image(
              cx + ((cell.x * 7 + cell.y * 13) % 24) - 12,
              cy + ((cell.x * 5 + cell.y * 3) % 10) - 5,
              'vie-reflet',
            )
            .setDepth(depth + 0.4)
            .setAlpha(0),
          on: record,
          beat: cell.x * 0.9 + cell.y * 1.7,
        });
    }
    this.painter?.finish();
  }

  /**
   * Le vent dans les plantes, par risées, et les reflets sur l'eau. Seulement de l'affichage : rien
   * ne bouge dans les règles, et une case cachée par le brouillard ne brille pas.
   */
  breathe(deltaMs: number): void {
    this.wind += deltaMs / 1000;
    const t = this.wind;
    const gust = 0.5 + 0.5 * Math.sin(t * 0.41);
    for (const s of this.swaying)
      s.image.setRotation(s.sway * (0.35 + 0.65 * gust) * Math.sin(t * 1.9 + s.beat));
    for (const g of this.glints) {
      const k = Math.max(0, Math.sin(t * 1.1 + g.beat));
      g.image.setAlpha(g.on.image.visible ? 0.5 * k * k * g.on.image.alpha : 0);
    }
  }

  /**
   * Vue tactique : toutes les cases au même niveau. Les murs et les arbres deviennent des dalles
   * sombres, les hauteurs s'éclaircissent, et un trait marque les bords infranchissables.
   */
  private layFlat(scene: Phaser.Scene, indoor: boolean): void {
    const { index } = this;
    const heights = index.def.cells.filter((c) => c.walkable).map((c) => c.z);
    const low = Math.min(...heights);
    const span = Math.max(1, Math.max(...heights) - low);
    for (const cell of index.def.cells) {
      if (offRoad(index, cell)) continue;
      const { x: cx, y: cy } = gridToScreen(cell.x, cell.y, cell.z);
      // Sur la route, l'eau est dans une cuve : un bloc plein.
      const empty =
        cell.decor === 'chasm' ||
        (cell.decor === 'water' && !cell.walkable && index.def.id !== ROAD_MAP);
      const block = !cell.walkable && !empty && cell.npcId === undefined;
      const facePx = block ? SLAB : 0;
      const depth = depthOf(cell.x, cell.y, cell.z, false);
      const material = roomTint(index.def.id, cell, materialOf(cell, indoor));
      const painted = this.painter?.tile(cell, facePx, material);
      const base = painted ? material.tint : cellColor(cell);
      const tint =
        cell.opening !== undefined
          ? OPENING_TINT
          : block
            ? painted
              ? WALL_TINT
              : dim(base, 0.45)
            : cell.walkable
              ? dim(base, 0.8 + (0.2 * (cell.z - low)) / span)
              : base;
      const image = (
        painted
          ? scene.add.image(cx, cy - facePx, painted.key, painted.frame).setScale(0.5)
          : scene.add.image(
              cx,
              cy,
              cell.layer === 1 ? TEX.deck : cell.stairs ? TEX.stairs(0) : TEX.block(0),
            )
      )
        .setOrigin(0.5, blockOriginY(painted ? facePx : cell.layer === 1 ? DECK_THICKNESS : 0))
        .setTint(tint)
        .setDepth(depth);
      const below = cell.layer === 1 && index.cellAt(cell.x, cell.y, 0)?.walkable;
      if (below && mapViewMode() === 'sol') image.setAlpha(GHOST_DECK);
      const edges = neighbours(index, cell).map(
        (c) => !!c?.walkable && (block || (cell.walkable && c.z < cell.z && !canStep(cell, c))),
      );
      const record: TileRecord = {
        cell,
        depth,
        cx,
        cy,
        facePx,
        image,
        tint,
        prop: null,
        rims:
          cell.layer === 1
            ? []
            : edges.flatMap((on, side) =>
                on
                  ? [
                      scene.add
                        .image(cx, painted ? cy - facePx : cy, TEX.rim(side))
                        .setTint(RIM_COLOR)
                        .setAlpha(0.85)
                        .setDepth(depth + 0.3),
                    ]
                  : [],
              ),
        room: isRoom(index.def.id, cell),
      };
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
    if (this.flat) return;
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
    this.release();
    this.painter?.destroy();
  }

  /** Retire les cases mais garde le pinceau, pour la vue suivante de la même carte. */
  release(): TilePainter | null {
    for (const g of this.glints.splice(0)) g.image.destroy();
    this.swaying.length = 0;
    for (const r of this.records) {
      r.image.destroy();
      r.prop?.destroy();
      for (const x of r.rims) x.destroy();
    }
    this.records.length = 0;
    return this.painter;
  }
}
