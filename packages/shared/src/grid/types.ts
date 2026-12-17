export type Layer = 0 | 1;

/** Position d'une case : coordonnées de grille et couche (0 = sol, 1 = pont). */
export type Pos = { x: number; y: number; layer: Layer };

export type Terrain = 'normal' | 'difficult' | 'greaterDifficult';

/** Orientation sur 8 directions, dans l'ordre de DIRECTIONS (voir directions.ts). */
export type Facing = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Cell {
  x: number;
  y: number;
  layer: Layer;
  /** Hauteur entière, de 0 à Z_MAX. */
  z: number;
  walkable: boolean;
  terrain: Terrain;
  /** Un escalier autorise un changement de hauteur de 1. */
  stairs: boolean;
  transitionId?: string;
  /** Lot 5 : case occupée par un personnage non joueur (rendue infranchissable à l'indexation). */
  npcId?: string;
}

export interface Transition {
  id: string;
  targetMap: string;
  targetSpawn: string;
}

/** Ennemi posé sur la carte (calque d'objets « ennemis » de Tiled). */
export interface EnemyPlacement {
  id: string;
  /** Identifiant du profil dans le bestiaire, par exemple « goblin-warrior ». */
  templateId: string;
  /** Les ennemis d'un même groupe entrent en combat ensemble. */
  group: string;
  pos: Pos;
}

export interface MapDef {
  id: string;
  width: number;
  height: number;
  /** Couche 0 en ordre ligne par ligne, puis couche 1. L'index est construit au chargement. */
  cells: Cell[];
  transitions: Transition[];
  spawns: Record<string, Pos>;
  enemies: EnemyPlacement[];
  /** Lot 5 : personnages non joueurs (calque d'objets « pnj »). */
  npcs: Placement[];
  /** Lot 5 : coffres et caisses (calque d'objets « conteneurs »). */
  containers: Placement[];
}

/** Lot 5 : objet posé sur une case, identifié par son id (profil dans content/). */
export interface Placement {
  id: string;
  pos: Pos;
}
