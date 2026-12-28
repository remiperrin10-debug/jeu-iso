/**
 * Lecture et écriture des cartes Tiled au format JSON (.tmj), orientation isométrique.
 *
 * Convention des calques (noms exacts) :
 *  - sol         (tuiles)  visuel du sol ; une case de couche 0 existe là où il y a une tuile
 *  - hauteur     (tuiles)  propriété entière `z` (0 à 7) de la tuile
 *  - bloque      (tuiles)  toute tuile présente = case non praticable
 *  - terrain     (tuiles)  propriété `terrain` : difficult ou greaterDifficult
 *  - escaliers   (tuiles)  toute tuile présente = escalier
 *  - pont        (tuiles)  cases de couche 1, propriété `z` de la tuile
 *  - transitions (objets)  rectangles avec les propriétés id, targetMap, targetSpawn (+ layer facultatif)
 *  - spawns      (objets)  points nommés (+ propriété layer facultative)
 *  - ennemis     (objets)  points nommés, propriétés modele et groupe (+ layer facultatif)
 *  - pnj         (objets)  lot 5 : points nommés par l'id du personnage (+ layer facultatif)
 *  - conteneurs  (objets)  lot 5 : points nommés par l'id du coffre (+ layer facultatif)
 *  - ouvertures  (tuiles)  lot 8 : propriété `ouverture` : meurtriere ou fenetre (sur un mur)
 *  - lumieres    (objets)  lot 8 : points nommés, propriété entière `vive` (rayon de lumière vive, ft)
 *  - decor       (tuiles)  lot 8 : propriété `decor` : eau, bois, pierre, feuillage (masque) ou ruine ;
 *                          sur le sol (couche 0) ; `decor_pont` pour les cases de pont
 * La carte porte une propriété `id` (texte), et facultativement `lumiere` : vive, faible ou noir
 * (lot 8 : lumière ambiante ; vive par défaut). Les jeux de tuiles doivent être incorporés.
 */
import { TILE_H, TILE_W, Z_MAX } from '../constants.ts';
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
} from './types.ts';

/** Lot 8 : lumière ambiante, nom dans Tiled ↔ niveau. */
const AMBIENT_NAMES: Readonly<Record<string, LightLevel>> = {
  vive: 'bright',
  faible: 'dim',
  noir: 'dark',
};

// ---------------------------------------------------------------------------
// Types Tiled (sous-ensemble utilisé)

export type TiledPropertyValue = string | number | boolean;

export interface TiledProperty {
  name: string;
  type: 'string' | 'int' | 'float' | 'bool';
  value: TiledPropertyValue;
}

export interface TiledTile {
  id: number;
  properties?: TiledProperty[];
}

export interface TiledTileset {
  firstgid: number;
  name: string;
  tilewidth: number;
  tileheight: number;
  tilecount: number;
  columns: number;
  image: string;
  imagewidth: number;
  imageheight: number;
  margin: number;
  spacing: number;
  tiles: TiledTile[];
}

export interface TiledTileLayer {
  type: 'tilelayer';
  id: number;
  name: string;
  width: number;
  height: number;
  x: 0;
  y: 0;
  opacity: 1;
  visible: boolean;
  data: number[];
}

export interface TiledObject {
  id: number;
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: 0;
  visible: true;
  point?: true;
  properties?: TiledProperty[];
}

export interface TiledObjectLayer {
  type: 'objectgroup';
  id: number;
  name: string;
  draworder: 'topdown';
  x: 0;
  y: 0;
  opacity: 1;
  visible: true;
  objects: TiledObject[];
}

export interface TiledMap {
  type: 'map';
  version: string;
  tiledversion: string;
  orientation: 'isometric';
  renderorder: 'right-down';
  infinite: false;
  compressionlevel: -1;
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  nextlayerid: number;
  nextobjectid: number;
  properties: TiledProperty[];
  layers: (TiledTileLayer | TiledObjectLayer)[];
  tilesets: TiledTileset[];
}

// ---------------------------------------------------------------------------
// Lecture défensive d'un JSON inconnu

type Json = Record<string, unknown>;

function fail(message: string): never {
  throw new Error(`Carte Tiled invalide : ${message}`);
}

function isRecord(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function rec(v: unknown, what: string): Json {
  if (!isRecord(v)) fail(`${what} doit être un objet.`);
  return v;
}

function arr(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) fail(`${what} doit être une liste.`);
  return v;
}

function num(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${what} doit être un nombre.`);
  return v;
}

function str(v: unknown, what: string): string {
  if (typeof v !== 'string') fail(`${what} doit être un texte.`);
  return v;
}

function readProps(v: unknown, what: string): Map<string, TiledPropertyValue> {
  const out = new Map<string, TiledPropertyValue>();
  if (v === undefined) return out;
  for (const p of arr(v, `${what}.properties`)) {
    const prop = rec(p, `${what}.properties[]`);
    const name = str(prop['name'], `${what}.properties[].name`);
    const value = prop['value'];
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      fail(`propriété ${name} de ${what} : valeur non prise en charge.`);
    }
    out.set(name, value);
  }
  return out;
}

/** Les 4 bits de poids fort d'un GID Tiled codent les retournements : on les ignore. */
const GID_MASK = 0x0fffffff;

function flattenLayers(layers: unknown[]): Json[] {
  const out: Json[] = [];
  for (const l of layers) {
    const layer = rec(l, 'calque');
    if (layer['type'] === 'group') {
      out.push(...flattenLayers(arr(layer['layers'], 'groupe de calques')));
    } else {
      out.push(layer);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// parseTmj

export function parseTmj(json: unknown): MapDef {
  const map = rec(json, 'la carte');
  if (map['orientation'] !== 'isometric') fail('l’orientation doit être « isométrique ».');
  if (map['infinite'] === true) fail('les cartes infinies ne sont pas prises en charge.');
  const width = num(map['width'], 'width');
  const height = num(map['height'], 'height');
  const tileW = num(map['tilewidth'], 'tilewidth');
  const tileH = num(map['tileheight'], 'tileheight');
  if (tileW !== TILE_W || tileH !== TILE_H) {
    fail(`les tuiles doivent mesurer ${TILE_W} × ${TILE_H} px (trouvé ${tileW} × ${tileH}).`);
  }

  const mapProps = readProps(map['properties'], 'la carte');
  const idValue = mapProps.get('id');
  if (typeof idValue !== 'string' || idValue === '') {
    fail('propriété de carte « id » (texte) manquante.');
  }
  const id = idValue;

  // Propriétés des tuiles, indexées par GID.
  const tileProps = new Map<number, Map<string, TiledPropertyValue>>();
  for (const t of arr(map['tilesets'], 'tilesets')) {
    const ts = rec(t, 'tileset');
    if (ts['source'] !== undefined) {
      fail(
        `le jeu de tuiles « ${String(ts['source'])} » est externe : incorporez-le à la carte dans Tiled (Incorporer le jeu de tuiles).`,
      );
    }
    const firstgid = num(ts['firstgid'], 'tileset.firstgid');
    const tiles = ts['tiles'] === undefined ? [] : arr(ts['tiles'], 'tileset.tiles');
    for (const tl of tiles) {
      const tile = rec(tl, 'tuile');
      const tid = num(tile['id'], 'tuile.id');
      tileProps.set(firstgid + tid, readProps(tile['properties'], `la tuile ${tid}`));
    }
  }

  const layers = flattenLayers(arr(map['layers'], 'layers'));
  const findLayer = (name: string): Json | undefined => layers.find((l) => l['name'] === name);

  const tileData = (name: string): number[] | undefined => {
    const layer = findLayer(name);
    if (!layer) return undefined;
    if (layer['type'] !== 'tilelayer') fail(`le calque « ${name} » doit être un calque de tuiles.`);
    if (layer['encoding'] !== undefined && layer['encoding'] !== 'csv') {
      fail(`le calque « ${name} » est encodé en ${String(layer['encoding'])} : choisissez CSV.`);
    }
    if (layer['compression'] !== undefined && layer['compression'] !== '') {
      fail(`le calque « ${name} » est compressé : désactivez la compression.`);
    }
    const data = arr(layer['data'], `données du calque ${name}`).map(
      (g) => num(g, `GID du calque ${name}`) & GID_MASK,
    );
    if (data.length !== width * height)
      fail(`le calque « ${name} » n’a pas la taille de la carte.`);
    return data;
  };

  const sol = tileData('sol');
  if (!sol) fail('calque « sol » manquant.');
  const hauteur = tileData('hauteur');
  const bloque = tileData('bloque');
  const terrainLayer = tileData('terrain');
  const escaliers = tileData('escaliers');
  const pont = tileData('pont');
  const ouvertures = tileData('ouvertures');
  const decorLayer = tileData('decor');
  const decorDeck = tileData('decor_pont');
  const decorOf = (gid: number, x: number, y: number): CellDecor | undefined => {
    if (gid === 0) return undefined;
    const v = tileProps.get(gid)?.get('decor');
    const d = typeof v === 'string' ? DECOR_NAMES[v] : undefined;
    return (
      d ??
      fail(
        `propriété decor invalide en (${x}, ${y}) : eau, bois, pierre, feuillage, ruine, gouffre ou roche.`,
      )
    );
  };

  const openingOf = (gid: number, x: number, y: number): Cell['opening'] => {
    if (gid === 0) return undefined;
    const o = tileProps.get(gid)?.get('ouverture');
    if (o === 'meurtriere') return 'slit';
    if (o === 'fenetre') return 'window';
    return fail(`propriété ouverture invalide en (${x}, ${y}) : meurtriere ou fenetre attendu.`);
  };

  const zOf = (gid: number, x: number, y: number, layerName: string): number => {
    const z = tileProps.get(gid)?.get('z');
    if (typeof z !== 'number' || !Number.isInteger(z) || z < 0 || z > Z_MAX) {
      fail(`tuile sans propriété z valide (0 à ${Z_MAX}) en (${x}, ${y}), calque ${layerName}.`);
    }
    return z;
  };

  const terrainOf = (gid: number, x: number, y: number): Terrain => {
    if (gid === 0) return 'normal';
    const t = tileProps.get(gid)?.get('terrain');
    if (t === 'difficult' || t === 'greaterDifficult') return t;
    return fail(
      `propriété terrain invalide en (${x}, ${y}) : difficult ou greaterDifficult attendu.`,
    );
  };

  const cells: Cell[] = [];
  const at = (data: number[] | undefined, i: number): number => (data ? (data[i] ?? 0) : 0);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (at(sol, i) === 0) continue;
      const hGid = at(hauteur, i);
      const opening = openingOf(at(ouvertures, i), x, y);
      if (opening && at(bloque, i) === 0)
        fail(`ouverture en (${x}, ${y}) sur une case praticable : elle doit être dans un mur.`);
      cells.push({
        x,
        y,
        layer: 0,
        z: hGid === 0 ? 0 : zOf(hGid, x, y, 'hauteur'),
        walkable: at(bloque, i) === 0,
        terrain: terrainOf(at(terrainLayer, i), x, y),
        stairs: at(escaliers, i) !== 0,
        ...(opening ? { opening } : {}),
        ...(decorOf(at(decorLayer, i), x, y) ? { decor: decorOf(at(decorLayer, i), x, y) } : {}),
      });
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gid = at(pont, y * width + x);
      if (gid === 0) continue;
      cells.push({
        x,
        y,
        layer: 1,
        z: zOf(gid, x, y, 'pont'),
        walkable: true,
        terrain: 'normal',
        stairs: false,
        ...(decorOf(at(decorDeck, y * width + x), x, y)
          ? { decor: decorOf(at(decorDeck, y * width + x), x, y) }
          : {}),
      });
    }
  }

  const cellIndex = new Map<string, Cell>();
  for (const c of cells) cellIndex.set(`${c.x},${c.y},${c.layer}`, c);

  const layerProp = (props: Map<string, TiledPropertyValue>, what: string): Layer => {
    const l = props.get('layer') ?? 0;
    if (l !== 0 && l !== 1) fail(`${what} : la propriété layer doit valoir 0 ou 1.`);
    return l;
  };

  const objects = (name: string): Json[] => {
    const layer = findLayer(name);
    if (!layer) return [];
    if (layer['type'] !== 'objectgroup')
      fail(`le calque « ${name} » doit être un calque d’objets.`);
    return arr(layer['objects'], `objets du calque ${name}`).map((o) => rec(o, 'objet'));
  };

  // Transitions : les coordonnées d'objets d'une carte isométrique sont exprimées
  // en pixels de tileheight sur les deux axes.
  const transitions: Transition[] = [];
  for (const obj of objects('transitions')) {
    const props = readProps(obj['properties'], 'un objet transition');
    const tid = props.get('id');
    const targetMap = props.get('targetMap');
    const targetSpawn = props.get('targetSpawn');
    if (
      typeof tid !== 'string' ||
      typeof targetMap !== 'string' ||
      typeof targetSpawn !== 'string'
    ) {
      fail('chaque transition doit porter les propriétés texte id, targetMap et targetSpawn.');
    }
    const layer = layerProp(props, `la transition ${tid}`);
    const ox = num(obj['x'], 'objet.x');
    const oy = num(obj['y'], 'objet.y');
    const ow = typeof obj['width'] === 'number' ? obj['width'] : 0;
    const oh = typeof obj['height'] === 'number' ? obj['height'] : 0;
    const x0 = Math.floor(ox / tileH);
    const y0 = Math.floor(oy / tileH);
    const x1 = Math.max(x0, Math.ceil((ox + ow) / tileH) - 1);
    const y1 = Math.max(y0, Math.ceil((oy + oh) / tileH) - 1);
    let covered = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = cellIndex.get(`${x},${y},${layer}`);
        if (c) {
          c.transitionId = tid;
          covered++;
        }
      }
    }
    if (covered === 0) fail(`la transition ${tid} ne couvre aucune case.`);
    const existing = transitions.find((t) => t.id === tid);
    if (!existing) {
      transitions.push({ id: tid, targetMap, targetSpawn });
    } else if (existing.targetMap !== targetMap || existing.targetSpawn !== targetSpawn) {
      fail(`la transition ${tid} est définie deux fois avec des cibles différentes.`);
    }
  }

  const spawns: Record<string, Pos> = {};
  for (const obj of objects('spawns')) {
    const name = str(obj['name'], 'nom du spawn');
    if (name === '') fail('un spawn n’a pas de nom.');
    const props = readProps(obj['properties'], `le spawn ${name}`);
    const pos: Pos = {
      x: Math.floor(num(obj['x'], 'spawn.x') / tileH),
      y: Math.floor(num(obj['y'], 'spawn.y') / tileH),
      layer: layerProp(props, `le spawn ${name}`),
    };
    if (!cellIndex.get(`${pos.x},${pos.y},${pos.layer}`)) {
      fail(`le spawn ${name} n’est pas sur une case existante.`);
    }
    spawns[name] = pos;
  }

  const enemies: EnemyPlacement[] = [];
  for (const obj of objects('ennemis')) {
    const name = str(obj['name'], 'nom de l’ennemi');
    if (name === '' || enemies.some((e) => e.id === name)) {
      fail(`chaque ennemi doit avoir un nom unique (trouvé « ${name} »).`);
    }
    const props = readProps(obj['properties'], `l’ennemi ${name}`);
    const templateId = props.get('modele');
    const group = props.get('groupe');
    if (typeof templateId !== 'string' || typeof group !== 'string') {
      fail(`l’ennemi ${name} doit porter les propriétés texte modele et groupe.`);
    }
    const pos: Pos = {
      x: Math.floor(num(obj['x'], 'ennemi.x') / tileH),
      y: Math.floor(num(obj['y'], 'ennemi.y') / tileH),
      layer: layerProp(props, `l’ennemi ${name}`),
    };
    const cell = cellIndex.get(`${pos.x},${pos.y},${pos.layer}`);
    if (!cell || !cell.walkable) fail(`l’ennemi ${name} n’est pas sur une case praticable.`);
    enemies.push({ id: name, templateId, group, pos });
  }

  /** Lot 5 : points nommés (personnages non joueurs, coffres). */
  const placements = (layerName: string, what: string, mustWalk: boolean): Placement[] => {
    const list: Placement[] = [];
    for (const obj of objects(layerName)) {
      const name = str(obj['name'], `nom ${what}`);
      if (name === '' || list.some((e) => e.id === name))
        fail(`chaque objet du calque ${layerName} doit avoir un nom unique (trouvé « ${name} »).`);
      const props = readProps(obj['properties'], `${what} ${name}`);
      const pos: Pos = {
        x: Math.floor(num(obj['x'], `${layerName}.x`) / tileH),
        y: Math.floor(num(obj['y'], `${layerName}.y`) / tileH),
        layer: layerProp(props, `${what} ${name}`),
      };
      const cell = cellIndex.get(`${pos.x},${pos.y},${pos.layer}`);
      if (!cell || (mustWalk && !cell.walkable))
        fail(`${what} ${name} n’est pas sur une case ${mustWalk ? 'praticable' : 'existante'}.`);
      list.push({ id: name, pos });
    }
    return list;
  };
  const npcs = placements('pnj', 'le personnage', true);
  const containers = placements('conteneurs', 'le conteneur', false);

  // Lot 8 : lumière ambiante et sources de lumière fixes.
  const ambientName = mapProps.get('lumiere');
  let ambient: LightLevel | undefined;
  if (ambientName !== undefined) {
    ambient = typeof ambientName === 'string' ? AMBIENT_NAMES[ambientName] : undefined;
    if (!ambient) fail('propriété lumiere de la carte invalide : vive, faible ou noir attendu.');
  }
  const lights: LightPlacement[] = [];
  for (const obj of objects('lumieres')) {
    const name = str(obj['name'], 'nom de la lumière');
    if (name === '' || lights.some((l) => l.id === name))
      fail(`chaque lumière doit avoir un nom unique (trouvé « ${name} »).`);
    const props = readProps(obj['properties'], `la lumière ${name}`);
    const brightFeet = props.get('vive');
    if (typeof brightFeet !== 'number' || brightFeet <= 0)
      fail(`la lumière ${name} doit porter la propriété entière vive (rayon en pieds).`);
    const pos: Pos = {
      x: Math.floor(num(obj['x'], 'lumiere.x') / tileH),
      y: Math.floor(num(obj['y'], 'lumiere.y') / tileH),
      layer: layerProp(props, `la lumière ${name}`),
    };
    if (!cellIndex.get(`${pos.x},${pos.y},${pos.layer}`))
      fail(`la lumière ${name} n’est sur aucune case.`);
    lights.push({ id: name, pos, brightFeet });
  }

  return {
    id,
    width,
    height,
    cells,
    transitions,
    spawns,
    enemies,
    npcs,
    containers,
    ...(ambient ? { ambient } : {}),
    ...(mapProps.get('souterrain') === true ? { indoor: true } : {}),
    ...(lights.length ? { lights } : {}),
  };
}

// ---------------------------------------------------------------------------
// Écriture (utilisée par tools/gen-test-maps.ts)

/** Jeux de tuiles des cartes générées. Les images ne servent qu'à l'édition dans Tiled. */
export const GENERATED_TILESETS = {
  sol: { firstgid: 1, tilecount: 1, image: 'tuiles/sol.png' },
  hauteurs: { firstgid: 2, tilecount: Z_MAX + 1, image: 'tuiles/hauteurs.png' },
  marqueurs: { firstgid: 2 + Z_MAX + 1, tilecount: 13, image: 'tuiles/marqueurs.png' },
} as const;

/** Index des tuiles du jeu « marqueurs ». */
export const MARKER_TILES = {
  bloque: 0,
  escalier: 1,
  difficile: 2,
  tresDifficile: 3,
  meurtriere: 4,
  fenetre: 5,
  eau: 6,
  bois: 7,
  pierre: 8,
  feuillage: 9,
  ruine: 10,
  gouffre: 11,
  roche: 12,
} as const;

/** Lot 8, étape 3 : nature des cases, nom dans Tiled ↔ valeur. */
const DECOR_NAMES: Readonly<Record<string, CellDecor>> = {
  eau: 'water',
  bois: 'wood',
  pierre: 'stone',
  feuillage: 'foliage',
  ruine: 'ruin',
  gouffre: 'chasm',
  roche: 'rock',
};
const DECOR_TILES: Readonly<Partial<Record<CellDecor, number>>> = {
  water: MARKER_TILES.eau,
  wood: MARKER_TILES.bois,
  stone: MARKER_TILES.pierre,
  foliage: MARKER_TILES.feuillage,
  ruin: MARKER_TILES.ruine,
  chasm: MARKER_TILES.gouffre,
  rock: MARKER_TILES.roche,
};

function tileset(name: keyof typeof GENERATED_TILESETS, tiles: TiledTile[]): TiledTileset {
  const def = GENERATED_TILESETS[name];
  return {
    firstgid: def.firstgid,
    name,
    tilewidth: TILE_W,
    tileheight: TILE_H,
    tilecount: def.tilecount,
    columns: def.tilecount,
    image: def.image,
    imagewidth: TILE_W * def.tilecount,
    imageheight: TILE_H,
    margin: 0,
    spacing: 0,
    tiles,
  };
}

/**
 * Convertit une MapDef en carte Tiled. Seules les cartes représentables avec la
 * convention ci-dessus sont acceptées (une case de pont est praticable, en terrain normal).
 */
export function mapDefToTmj(def: MapDef): TiledMap {
  const { width, height } = def;
  const blank = (): number[] => new Array<number>(width * height).fill(0);
  const sol = blank();
  const hauteur = blank();
  const bloque = blank();
  const terrain = blank();
  const escaliers = blank();
  const pont = blank();
  const ouvertures = blank();
  const decor = blank();
  const decorPont = blank();
  const hGid = (z: number): number => GENERATED_TILESETS.hauteurs.firstgid + z;
  const mGid = (m: number): number => GENERATED_TILESETS.marqueurs.firstgid + m;

  for (const c of def.cells) {
    const i = c.y * width + c.x;
    if (c.layer === 0) {
      sol[i] = GENERATED_TILESETS.sol.firstgid;
      hauteur[i] = hGid(c.z);
      if (!c.walkable) bloque[i] = mGid(MARKER_TILES.bloque);
      if (c.stairs) escaliers[i] = mGid(MARKER_TILES.escalier);
      if (c.terrain === 'difficult') terrain[i] = mGid(MARKER_TILES.difficile);
      if (c.terrain === 'greaterDifficult') terrain[i] = mGid(MARKER_TILES.tresDifficile);
      if (c.opening === 'slit') ouvertures[i] = mGid(MARKER_TILES.meurtriere);
      if (c.opening === 'window') ouvertures[i] = mGid(MARKER_TILES.fenetre);
      if (c.decor) decor[i] = mGid(DECOR_TILES[c.decor] ?? 0);
    } else {
      if (c.decor) decorPont[i] = mGid(DECOR_TILES[c.decor] ?? 0);
      if (!c.walkable || c.terrain !== 'normal' || c.stairs) {
        throw new Error(
          `Carte ${def.id} : la case de pont (${c.x}, ${c.y}) doit être praticable, sans escalier, en terrain normal.`,
        );
      }
      pont[i] = hGid(c.z);
    }
  }

  let nextObjectId = 1;
  const transitionObjects: TiledObject[] = [];
  for (const t of def.transitions) {
    for (const c of def.cells) {
      if (c.transitionId !== t.id) continue;
      const properties: TiledProperty[] = [
        { name: 'id', type: 'string', value: t.id },
        { name: 'targetMap', type: 'string', value: t.targetMap },
        { name: 'targetSpawn', type: 'string', value: t.targetSpawn },
      ];
      if (c.layer === 1) properties.push({ name: 'layer', type: 'int', value: 1 });
      transitionObjects.push({
        id: nextObjectId++,
        name: t.id,
        type: '',
        x: c.x * TILE_H,
        y: c.y * TILE_H,
        width: TILE_H,
        height: TILE_H,
        rotation: 0,
        visible: true,
        properties,
      });
    }
  }
  for (const c of def.cells) {
    if (c.transitionId !== undefined && !def.transitions.some((t) => t.id === c.transitionId)) {
      throw new Error(`Carte ${def.id} : transition ${c.transitionId} non déclarée.`);
    }
  }

  const spawnObjects: TiledObject[] = Object.entries(def.spawns).map(([name, p]) => ({
    id: nextObjectId++,
    name,
    type: '',
    x: (p.x + 0.5) * TILE_H,
    y: (p.y + 0.5) * TILE_H,
    width: 0,
    height: 0,
    rotation: 0,
    visible: true,
    point: true,
    ...(p.layer === 1
      ? { properties: [{ name: 'layer', type: 'int', value: 1 } as TiledProperty] }
      : {}),
  }));

  const enemyObjects: TiledObject[] = def.enemies.map((e) => {
    const properties: TiledProperty[] = [
      { name: 'modele', type: 'string', value: e.templateId },
      { name: 'groupe', type: 'string', value: e.group },
    ];
    if (e.pos.layer === 1) properties.push({ name: 'layer', type: 'int', value: 1 });
    return {
      id: nextObjectId++,
      name: e.id,
      type: '',
      x: (e.pos.x + 0.5) * TILE_H,
      y: (e.pos.y + 0.5) * TILE_H,
      width: 0,
      height: 0,
      rotation: 0,
      visible: true,
      point: true,
      properties,
    };
  });

  const pointObjects = (list: readonly Placement[]): TiledObject[] =>
    list.map((e) => ({
      id: nextObjectId++,
      name: e.id,
      type: '',
      x: (e.pos.x + 0.5) * TILE_H,
      y: (e.pos.y + 0.5) * TILE_H,
      width: 0,
      height: 0,
      rotation: 0,
      visible: true,
      point: true,
      ...(e.pos.layer === 1
        ? { properties: [{ name: 'layer', type: 'int', value: 1 } as TiledProperty] }
        : {}),
    }));
  const npcObjects = pointObjects(def.npcs);
  const containerObjects = pointObjects(def.containers);
  const lightObjects: TiledObject[] = (def.lights ?? []).map((l) => ({
    id: nextObjectId++,
    name: l.id,
    type: '',
    x: (l.pos.x + 0.5) * TILE_H,
    y: (l.pos.y + 0.5) * TILE_H,
    width: 0,
    height: 0,
    rotation: 0,
    visible: true,
    point: true,
    properties: [
      { name: 'vive', type: 'int', value: l.brightFeet },
      ...(l.pos.layer === 1 ? [{ name: 'layer', type: 'int', value: 1 } as TiledProperty] : []),
    ],
  }));

  let layerId = 1;
  const tileLayer = (name: string, data: number[], visible = true): TiledTileLayer => ({
    type: 'tilelayer',
    id: layerId++,
    name,
    width,
    height,
    x: 0,
    y: 0,
    opacity: 1,
    visible,
    data,
  });
  const objectLayer = (name: string, objects: TiledObject[]): TiledObjectLayer => ({
    type: 'objectgroup',
    id: layerId++,
    name,
    draworder: 'topdown',
    x: 0,
    y: 0,
    opacity: 1,
    visible: true,
    objects,
  });

  const layers: (TiledTileLayer | TiledObjectLayer)[] = [
    tileLayer('sol', sol),
    tileLayer('hauteur', hauteur),
    tileLayer('bloque', bloque),
    tileLayer('terrain', terrain),
    tileLayer('escaliers', escaliers),
    tileLayer('pont', pont),
    ...(ouvertures.some((g) => g !== 0) ? [tileLayer('ouvertures', ouvertures)] : []),
    ...(decor.some((g) => g !== 0) ? [tileLayer('decor', decor)] : []),
    ...(decorPont.some((g) => g !== 0) ? [tileLayer('decor_pont', decorPont)] : []),
    objectLayer('transitions', transitionObjects),
    objectLayer('spawns', spawnObjects),
    objectLayer('ennemis', enemyObjects),
    objectLayer('pnj', npcObjects),
    objectLayer('conteneurs', containerObjects),
    ...(lightObjects.length ? [objectLayer('lumieres', lightObjects)] : []),
  ];

  const heightTiles: TiledTile[] = [];
  for (let z = 0; z <= Z_MAX; z++) {
    heightTiles.push({ id: z, properties: [{ name: 'z', type: 'int', value: z }] });
  }

  return {
    type: 'map',
    version: '1.10',
    tiledversion: '1.11.2',
    orientation: 'isometric',
    renderorder: 'right-down',
    infinite: false,
    compressionlevel: -1,
    width,
    height,
    tilewidth: TILE_W,
    tileheight: TILE_H,
    nextlayerid: layerId,
    nextobjectid: nextObjectId,
    properties: [
      { name: 'id', type: 'string', value: def.id },
      ...(def.indoor ? [{ name: 'souterrain', type: 'bool' as const, value: true }] : []),
      ...(def.ambient && def.ambient !== 'bright'
        ? [
            {
              name: 'lumiere',
              type: 'string',
              value: def.ambient === 'dim' ? 'faible' : 'noir',
            } as TiledProperty,
          ]
        : []),
    ],
    layers,
    tilesets: [
      tileset('sol', []),
      tileset('hauteurs', heightTiles),
      tileset('marqueurs', [
        { id: MARKER_TILES.bloque },
        { id: MARKER_TILES.escalier },
        {
          id: MARKER_TILES.difficile,
          properties: [{ name: 'terrain', type: 'string', value: 'difficult' }],
        },
        {
          id: MARKER_TILES.tresDifficile,
          properties: [{ name: 'terrain', type: 'string', value: 'greaterDifficult' }],
        },
        {
          id: MARKER_TILES.meurtriere,
          properties: [{ name: 'ouverture', type: 'string', value: 'meurtriere' }],
        },
        {
          id: MARKER_TILES.fenetre,
          properties: [{ name: 'ouverture', type: 'string', value: 'fenetre' }],
        },
        ...Object.entries(DECOR_NAMES).map(([name, value]) => ({
          id: DECOR_TILES[value] ?? 0,
          properties: [{ name: 'decor', type: 'string' as const, value: name }],
        })),
      ]),
    ],
  };
}
