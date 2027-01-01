import type { Cell } from '@jeu-iso/shared';

/** Cartes chargées au démarrage (fichiers public/maps/<id>.tmj). */
export const MAP_FILES = [
  'exterieur',
  'interieur',
  'fortin',
  'village',
  'ponts',
  'crypte',
  'escalier',
  'route',
  'pied-convoi',
  'pied-puits',
  'pied-cote',
  'pied-relais',
] as const;
export const START_MAP = 'exterieur';
export const START_SPAWN = 'depart';

/** Noms de cartes affichés. */
export const MAP_LABELS: Readonly<Record<string, string>> = {
  exterieur: 'Extérieur',
  interieur: 'Intérieur de la maison',
  fortin: 'Le fortin (mode survie)',
  village: 'Le village assiégé (mode survie)',
  ponts: 'Les trois ponts (mode survie)',
  crypte: 'La crypte (mode survie)',
  escalier: 'L’Escalier des Rois (mode survie)',
  route: 'Rogue Riders',
  'pied-convoi': 'Le Convoi mort',
  'pied-puits': 'Le Puits numéro 9',
  'pied-cote': 'La Côte',
  'pied-relais': 'Le Relais brûlé',
};

/** Durée d'un pas animé, en millisecondes. */
export const STEP_MS = 150;
/** Durée de chaque moitié du fondu de transition (sortie puis entrée), en millisecondes. */
export const FADE_MS = 300;
/** Hauteur de la barre de portraits en bas de l'écran. */
export const UI_BAR_HEIGHT = 76;

/**
 * Vue figée (Rémi, 28/12/2026) : la molette ne fait rien. Partout le même zoom, sauf sur la Route,
 * où le jeu le règle pour que le convoi entier tienne à l'écran, entre ces deux bornes.
 */
export const FIXED_ZOOM = 1;
export const ROAD_ZOOM_MIN = 0.4;
export const ROAD_ZOOM_MAX = 1.25;
/** Vitesse de défilement de la caméra au clavier, en pixels écran par seconde. */
export const CAMERA_SPEED = 700;
/** Souris au bord de l'écran : largeur du bord, en pixels, et temps d'attente avant de défiler. */
export const EDGE_PX = 10;
export const EDGE_WAIT_MS = 150;

/** Couleurs par hauteur z (0 à 7) : du vert au sable. */
const HEIGHT_COLORS = [
  0x4e7d3a, 0x638c42, 0x7c9a4c, 0x97a65a, 0xb0b06a, 0xc5ba7c, 0xd6c590, 0xe6d3a8,
] as const;

export const COLORS = {
  background: 0x1b1f24,
  blockedLow: 0x5d6b47,
  blockedHigh: 0x7a7a84,
  difficult: 0x7a5a36,
  greaterDifficult: 0x4b3a26,
  stairs: 0xb39b72,
  deck: 0x9a6a3a,
  transition: 0xd9b13b,
  hover: 0xffffff,
  hoverBad: 0xff4d4d,
  /** Case de la créature visée : ennemie, alliée. */
  targetFoe: 0xff7a4a,
  targetAlly: 0x7ee08a,
  path: 0xfff3c4,
  // Lot 8, étape 3 : nature des cases et ouvertures.
  water: 0x2f5f96,
  wood: 0x8a5f34,
  woodWall: 0x6b4a2c,
  stone: 0x8f9098,
  stoneWall: 0x9c9ca6,
  foliage: 0x2f6e32,
  foliageHigh: 0x245a28,
  ruin: 0x857a68,
  slit: 0x3c4658,
  window: 0x6f8fb8,
} as const;

export function cellColor(cell: Cell): number {
  if (cell.layer === 1) return COLORS.deck;
  if (cell.transitionId !== undefined) return COLORS.transition;
  // Lot 8 : meurtrières et fenêtres, puis nature des cases (eau, bois, pierre, feuillage, ruine).
  if (cell.opening === 'slit') return COLORS.slit;
  if (cell.opening === 'window') return COLORS.window;
  if (cell.decor === 'water') return COLORS.water;
  if (cell.decor === 'foliage') return cell.walkable ? COLORS.foliage : COLORS.foliageHigh;
  if (cell.decor === 'wood') return cell.walkable ? shade(COLORS.wood, cell.z) : COLORS.woodWall;
  if (cell.decor === 'stone') return cell.walkable ? shade(COLORS.stone, cell.z) : COLORS.stoneWall;
  if (cell.decor === 'ruin') return COLORS.ruin;
  // Lot 5 : la case d'un personnage non joueur est infranchissable mais reste un sol.
  if (!cell.walkable && cell.npcId === undefined)
    return cell.z >= 3 ? COLORS.blockedHigh : COLORS.blockedLow;
  if (cell.stairs) return COLORS.stairs;
  if (cell.terrain === 'difficult') return COLORS.difficult;
  if (cell.terrain === 'greaterDifficult') return COLORS.greaterDifficult;
  return HEIGHT_COLORS[cell.z] ?? HEIGHT_COLORS[0];
}

/** Éclaircit légèrement une couleur avec la hauteur (lisibilité des niveaux). */
function shade(color: number, z: number): number {
  const k = 1 + Math.min(7, z) * 0.05;
  const ch = (shift: number): number => Math.min(255, Math.round(((color >> shift) & 0xff) * k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

const CHARACTER_COLORS: Readonly<Record<string, number>> = {
  kael: 0xe05252,
  lyra: 0x4f8fe0,
  bram: 0x58b85c,
  sora: 0xe0c04f,
  lucien: 0x3fae7a,
  isaure: 0xf2f2f2,
  fenn: 0xb27cf0,
  // Lot 11 : renforts du mode survie.
  elio: 0xf08ac0,
  ysolde: 0x3cc8c8,
  maelys: 0xe08a3c,
  torvald: 0x8fb0c8,
  aldis: 0xe8c86a,
  aubin: 0xf07848,
  orme: 0x7ac86a,
  zelie: 0xb8e04a,
  valere: 0xe04a68,
  garance: 0x5a9fe0,
};

/** Lot 7, étape 3 : couleurs choisies par les joueurs (magicien du mode survie). */
const CUSTOM_COLORS: Record<string, number> = {};

export function setCustomColor(id: string, css: string | undefined): void {
  if (css && /^#[0-9a-fA-F]{6}$/.test(css)) CUSTOM_COLORS[id] = parseInt(css.slice(1), 16);
  else delete CUSTOM_COLORS[id];
}

export function characterColor(id: string): number {
  return CUSTOM_COLORS[id] ?? CHARACTER_COLORS[id] ?? 0xcccccc;
}

/** Rogue Riders : six couleurs qu'on ne confond pas, pour ceux qui voyagent avec le héros. */
const CREW_COLORS = [0x4f8fe0, 0xf0903c, 0x5cc060, 0xe05ac0, 0x3cc8c8, 0xe8d04f];

/**
 * Deux visages peints se ressemblent parfois : chacun reçoit en montant à bord une couleur à lui,
 * loin de celle du héros. Il la garde jusqu'au bout.
 */
export function colorCrew(heroId: string | undefined, crew: readonly string[]): void {
  const hero = characterColor(heroId ?? '');
  const far = (a: number, b: number): number =>
    [16, 8, 0].reduce((n, k) => n + Math.abs(((a >> k) & 0xff) - ((b >> k) & 0xff)), 0);
  const free = CREW_COLORS.filter((c) => far(c, hero) > 130);
  const taken = new Set(crew.map((id) => CUSTOM_COLORS[id]).filter((c) => c !== undefined));
  for (const id of crew) {
    if (CUSTOM_COLORS[id] !== undefined) continue;
    const c = free.find((x) => !taken.has(x));
    if (c === undefined) continue;
    CUSTOM_COLORS[id] = c;
    taken.add(c);
  }
}

/** Lot 7 : couleur d'une créature convoquée : celle de son lanceur, éclaircie. */
export function summonColor(casterId: string): number {
  const c = characterColor(casterId);
  const mix = (shift: number): number => {
    const v = (c >> shift) & 0xff;
    return Math.round(v + (255 - v) * 0.45);
  };
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
