/**
 * Habillage, étape 3 : arbres, rochers, caisses et fougères posés sur la carte. Rien ne change dans
 * les règles : la case garde sa hauteur, sa couverture et son terrain ; seul son dessin change.
 */
import type { Cell, MapIndex } from '@jeu-iso/shared';
import { ROAD_MAP } from '@jeu-iso/shared';

export interface Prop {
  id: string;
  /** Case de sol à peindre dessous à la place du bloc (absent : la case elle-même). */
  ground?: Cell;
  flip: boolean;
  /** Simple végétation : derrière les pions de la même case. */
  behind: boolean;
}

/** Cases qui ont un objet à elles (carte:x,y). */
const NAMED: Readonly<Record<string, string>> = {
  'fortin:13,13': 'puits',
  'village:20,22': 'puits',
};

/** Tirage stable d'une case (0 à 1) : le décor est le même à chaque partie. */
function pick(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function propOf(index: MapIndex, cell: Cell): Prop | null {
  if (cell.layer !== 0) return null;
  const r = pick(cell.x, cell.y);
  const flip = r * 100 - Math.floor(r * 100) > 0.5;
  if (cell.walkable)
    return cell.decor === 'foliage' && r < 0.4 ? { id: 'fougeres', flip, behind: true } : null;
  if (cell.opening !== undefined || cell.stairs || cell.npcId !== undefined) return null;
  // Bloc isolé : tous ses voisins sont plus bas, et au même niveau entre eux.
  const around = [
    index.cellAt(cell.x + 1, cell.y, 0),
    index.cellAt(cell.x - 1, cell.y, 0),
    index.cellAt(cell.x, cell.y + 1, 0),
    index.cellAt(cell.x, cell.y - 1, 0),
  ].filter((c) => c !== undefined);
  const ground = around.find((c) => c.walkable && c.z < cell.z);
  if (!ground) return null;
  if (cell.prop) return { id: cell.prop, ground, flip: false, behind: false };
  const named = NAMED[`${index.def.id}:${cell.x},${cell.y}`];
  if (named) return { id: named, ground, flip: false, behind: false };
  // Rogue Road, à l'arrêt : un rocher ou une caisse par case, même en tas.
  const pile = index.def.id === ROAD_MAP && cell.z === 1;
  if (!pile && around.some((c) => c.z >= cell.z)) return null;
  // Les braseros sont posés sur leur socle de pierre.
  if ((index.def.lights ?? []).some((l) => l.pos.x === cell.x && l.pos.y === cell.y)) return null;
  if (cell.decor === 'foliage')
    return {
      id: r < 0.45 ? 'sapin' : r < 0.8 ? 'chene' : 'arbre-mort',
      ground,
      flip,
      behind: false,
    };
  if (cell.decor === 'stone' && cell.z - ground.z === 1)
    return { id: 'rocher', ground, flip, behind: false };
  if (cell.decor === 'wood' && cell.z - ground.z === 1)
    return { id: 'caisses', ground, flip, behind: false };
  return null;
}
