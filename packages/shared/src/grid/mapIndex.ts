import { MAX_LAYERS, Z_MAX } from '../constants.ts';
import type { Cell, Layer, MapDef, Pos } from './types.ts';

/**
 * Index d'accès rapide aux cases d'une carte. Construit une fois au chargement,
 * il ne fait pas partie du GameState et n'est jamais modifié.
 */
export interface MapIndex {
  readonly def: MapDef;
  readonly width: number;
  readonly height: number;
  /** Nombre de clés possibles (width × height × MAX_LAYERS). */
  readonly size: number;
  cellAt(x: number, y: number, layer: Layer): Cell | undefined;
  cellAtPos(pos: Pos): Cell | undefined;
  /** Cases d'une position, couche 0 puis couche 1. */
  cellsAt(x: number, y: number): Cell[];
  /** Clé numérique unique d'une position (utilisée par le pathfinding). */
  keyOf(pos: Pos): number;
  cellByKey(key: number): Cell | undefined;
  /** Rogue Riders : la route sans ses véhicules, dont cette carte est faite. */
  readonly base?: MapIndex;
}

export function inBounds(def: Pick<MapDef, 'width' | 'height'>, x: number, y: number): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < def.width &&
    y < def.height
  );
}

export function indexMap(def: MapDef): MapIndex {
  const { width, height } = def;
  const size = width * height * MAX_LAYERS;
  const slots: (Cell | undefined)[] = new Array<Cell | undefined>(size).fill(undefined);

  const keyOf = (pos: Pos): number => (pos.layer * height + pos.y) * width + pos.x;

  for (const cell of def.cells) {
    if (!inBounds(def, cell.x, cell.y)) {
      throw new Error(`Carte ${def.id} : case (${cell.x}, ${cell.y}) hors des limites.`);
    }
    if (!Number.isInteger(cell.z) || cell.z < 0 || cell.z > Z_MAX) {
      throw new Error(`Carte ${def.id} : hauteur ${cell.z} invalide en (${cell.x}, ${cell.y}).`);
    }
    const key = keyOf(cell);
    if (slots[key] !== undefined) {
      throw new Error(
        `Carte ${def.id} : case en double en (${cell.x}, ${cell.y}), couche ${cell.layer}.`,
      );
    }
    slots[key] = cell;
  }
  // Lot 5 : un personnage non joueur ne bouge pas ; sa case devient infranchissable (copie :
  // la définition de la carte reste intacte). `npcId` permet de la dessiner comme un sol.
  for (const npc of def.npcs) {
    const key = keyOf(npc.pos);
    const cell = slots[key];
    if (!cell) throw new Error(`Carte ${def.id} : ${npc.id} n’est sur aucune case.`);
    slots[key] = { ...cell, walkable: false, npcId: npc.id };
  }

  const cellAt = (x: number, y: number, layer: Layer): Cell | undefined =>
    inBounds(def, x, y) ? slots[keyOf({ x, y, layer })] : undefined;

  return {
    def,
    width,
    height,
    size,
    cellAt,
    cellAtPos: (pos) => cellAt(pos.x, pos.y, pos.layer),
    cellsAt: (x, y) => {
      const out: Cell[] = [];
      const c0 = cellAt(x, y, 0);
      const c1 = cellAt(x, y, 1);
      if (c0) out.push(c0);
      if (c1) out.push(c1);
      return out;
    },
    keyOf,
    cellByKey: (key) => slots[key],
  };
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y && a.layer === b.layer;
}

export function toPos(cell: Pos): Pos {
  return { x: cell.x, y: cell.y, layer: cell.layer };
}
