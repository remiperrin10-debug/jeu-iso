import type { Cell } from '@jeu-iso/shared';

/** Cartes chargées au démarrage (fichiers public/maps/<id>.tmj). */
export const MAP_FILES = ['exterieur', 'interieur', 'fortin'] as const;
export const START_MAP = 'exterieur';
export const START_SPAWN = 'depart';

/** Noms de cartes affichés. */
export const MAP_LABELS: Readonly<Record<string, string>> = {
  exterieur: 'Extérieur',
  interieur: 'Intérieur de la maison',
  fortin: 'Le fortin (mode survie)',
};

/** Durée d'un pas animé, en millisecondes. */
export const STEP_MS = 150;
/** Durée de chaque moitié du fondu de transition (sortie puis entrée), en millisecondes. */
export const FADE_MS = 300;
/** Hauteur de la barre de portraits en bas de l'écran. */
export const UI_BAR_HEIGHT = 76;

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2;
/** Vitesse de défilement de la caméra au clavier, en pixels écran par seconde. */
export const CAMERA_SPEED = 700;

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
  path: 0xfff3c4,
} as const;

export function cellColor(cell: Cell): number {
  if (cell.layer === 1) return COLORS.deck;
  if (cell.transitionId !== undefined) return COLORS.transition;
  // Lot 5 : la case d'un personnage non joueur est infranchissable mais reste un sol.
  if (!cell.walkable && cell.npcId === undefined)
    return cell.z >= 3 ? COLORS.blockedHigh : COLORS.blockedLow;
  if (cell.stairs) return COLORS.stairs;
  if (cell.terrain === 'difficult') return COLORS.difficult;
  if (cell.terrain === 'greaterDifficult') return COLORS.greaterDifficult;
  return HEIGHT_COLORS[cell.z] ?? HEIGHT_COLORS[0];
}

const CHARACTER_COLORS: Readonly<Record<string, number>> = {
  kael: 0xe05252,
  lyra: 0x4f8fe0,
  bram: 0x58b85c,
  sora: 0xe0c04f,
  isaure: 0xf2f2f2,
  fenn: 0xb27cf0,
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
