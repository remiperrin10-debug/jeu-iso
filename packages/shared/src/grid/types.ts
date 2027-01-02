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
  /**
   * Lot 8 : ouverture dans un mur (case infranchissable) : on voit et on tire au travers.
   * « slit » : meurtrière (abri important) ; « window » : fenêtre large (abri standard).
   */
  opening?: 'slit' | 'window';
  /**
   * Lot 8, étape 3 : nature de la case. Le feuillage (buissons, haies, sous-bois) masque ce qui s'y
   * trouve ou se tient derrière ; les autres valeurs ne servent qu'à l'affichage.
   */
  decor?: CellDecor;
  /** Feuillage taillé (la Serre) : il abrite, mais ne masque pas. */
  trimmed?: true;
  /** Rogue Riders : objet à dessiner sur cette case (treuil, coffre) ; sans effet sur les règles. */
  prop?: string;
  transitionId?: string;
  /** Lot 5 : case occupée par un personnage non joueur (rendue infranchissable à l'indexation). */
  npcId?: string;
}

/** `chasm` : vide d'un ravin (infranchissable, on y tombe) ; `rock` : roche pleine (souterrain) ; `bare` : rien à peindre (dos de cheval). */
export type CellDecor = 'water' | 'wood' | 'stone' | 'foliage' | 'ruin' | 'chasm' | 'rock' | 'bare';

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
  /** Lot 8 : lumière ambiante (vive par défaut : le jour). */
  ambient?: LightLevel;
  /** Souterrain : la roche monte jusqu'au plafond (rien ne vole par-dessus). */
  indoor?: boolean;
  /** Lot 8 : sources de lumière fixes (braseros, torches murales), rayon de lumière vive en pieds. */
  lights?: LightPlacement[];
}

/** Lot 8 : niveaux de lumière (Player Core p. 432). */
export type LightLevel = 'bright' | 'dim' | 'dark';

export interface LightPlacement {
  id: string;
  pos: Pos;
  /** Rayon de lumière vive, en pieds ; lumière faible jusqu'au double. */
  brightFeet: number;
}

/** Lot 5 : objet posé sur une case, identifié par son id (profil dans content/). */
export interface Placement {
  id: string;
  pos: Pos;
}
