import type {
  Cell,
  CellDecor,
  EnemyPlacement,
  Layer,
  LightLevel,
  LightPlacement,
  MapDef,
  Placement,
  Pos,
  Terrain,
  Transition,
} from '../grid/types.ts';

/** Brouillon de carte modifiable, utilisé seulement pour générer des cartes. */
export interface MapDraft {
  id: string;
  width: number;
  height: number;
  ground: (Cell | undefined)[];
  deck: (Cell | undefined)[];
  transitions: Transition[];
  spawns: Record<string, Pos>;
  enemies: EnemyPlacement[];
  npcs: Placement[];
  containers: Placement[];
  /** Lot 8 : lumière ambiante et sources fixes. */
  ambient?: LightLevel;
  /** Souterrain. */
  indoor?: boolean;
  lights: LightPlacement[];
}

export interface CellPatch {
  z?: number;
  walkable?: boolean;
  terrain?: Terrain;
  stairs?: boolean;
  /** Lot 8 : meurtrière ou fenêtre (sur un mur). */
  opening?: 'slit' | 'window';
  /** Lot 8, étape 3 : eau, bois, pierre, feuillage, ruine. */
  decor?: CellDecor;
}

/** Lot 8 : source de lumière fixe (brasero…), rayon de lumière vive en pieds. */
export function addLight(
  d: MapDraft,
  id: string,
  x: number,
  y: number,
  brightFeet: number,
  layer: Layer = 0,
): void {
  d.lights.push({ id, pos: { x, y, layer }, brightFeet });
}

/** Carte pleine : sol praticable à z = 0 partout. */
export function createDraft(id: string, width: number, height: number): MapDraft {
  const ground: (Cell | undefined)[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      ground.push({ x, y, layer: 0, z: 0, walkable: true, terrain: 'normal', stairs: false });
    }
  }
  return {
    id,
    width,
    height,
    ground,
    deck: new Array<Cell | undefined>(width * height).fill(undefined),
    transitions: [],
    spawns: {},
    enemies: [],
    npcs: [],
    containers: [],
    lights: [],
  };
}

function groundCell(d: MapDraft, x: number, y: number): Cell {
  const c = d.ground[y * d.width + x];
  if (!c) throw new Error(`${d.id} : pas de sol en (${x}, ${y}).`);
  return c;
}

/** Modifie les cases de sol du rectangle [x0..x1] × [y0..y1] (bornes incluses). */
export function patchRect(
  d: MapDraft,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  patch: CellPatch,
): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      Object.assign(groundCell(d, x, y), patch);
    }
  }
}

/** Pose un tablier de pont (couche 1) à la hauteur z sur le rectangle donné. */
export function addDeck(
  d: MapDraft,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  decor?: CellDecor,
): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      d.deck[y * d.width + x] = {
        x,
        y,
        layer: 1,
        z,
        walkable: true,
        terrain: 'normal',
        stairs: false,
        ...(decor ? { decor } : {}),
      };
    }
  }
}

export function addTransition(
  d: MapDraft,
  x: number,
  y: number,
  layer: Layer,
  t: Transition,
): void {
  const cell = layer === 0 ? groundCell(d, x, y) : d.deck[y * d.width + x];
  if (!cell) throw new Error(`${d.id} : pas de case pour la transition ${t.id}.`);
  cell.transitionId = t.id;
  if (!d.transitions.some((e) => e.id === t.id)) d.transitions.push(t);
}

export function addSpawn(d: MapDraft, name: string, x: number, y: number, layer: Layer = 0): void {
  d.spawns[name] = { x, y, layer };
}

export function addEnemy(
  d: MapDraft,
  id: string,
  templateId: string,
  group: string,
  x: number,
  y: number,
  layer: Layer = 0,
): void {
  d.enemies.push({ id, templateId, group, pos: { x, y, layer } });
}

/** Lot 5 : personnage non joueur (sa case devient infranchissable à l'indexation). */
export function addNpc(d: MapDraft, id: string, x: number, y: number, layer: Layer = 0): void {
  d.npcs.push({ id, pos: { x, y, layer } });
}

/** Lot 5 : coffre ou caisse ; on peut le poser sur un meuble (case bloquée). */
export function addContainer(
  d: MapDraft,
  id: string,
  x: number,
  y: number,
  layer: Layer = 0,
): void {
  d.containers.push({ id, pos: { x, y, layer } });
}

/** Fige le brouillon : cases de la couche 0 ligne par ligne, puis celles de la couche 1. */
export function finalizeDraft(d: MapDraft): MapDef {
  const copy = (c: Cell): Cell => ({ ...c });
  const cells = [
    ...d.ground.filter((c): c is Cell => c !== undefined).map(copy),
    ...d.deck.filter((c): c is Cell => c !== undefined).map(copy),
  ];
  return {
    id: d.id,
    width: d.width,
    height: d.height,
    cells,
    transitions: d.transitions.map((t) => ({ ...t })),
    spawns: Object.fromEntries(Object.entries(d.spawns).map(([k, p]) => [k, { ...p }])),
    enemies: d.enemies.map((e) => ({ ...e, pos: { ...e.pos } })),
    npcs: d.npcs.map((e) => ({ ...e, pos: { ...e.pos } })),
    containers: d.containers.map((e) => ({ ...e, pos: { ...e.pos } })),
    ...(d.ambient && d.ambient !== 'bright' ? { ambient: d.ambient } : {}),
    ...(d.indoor ? { indoor: true } : {}),
    ...(d.lights.length ? { lights: d.lights.map((l) => ({ ...l, pos: { ...l.pos } })) } : {}),
  };
}
