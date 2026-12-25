/**
 * Survie : séquelles et élans. Un événement peut laisser une trace pendant plusieurs vagues, sur le
 * héros qui a tenté sa chance ou sur toute la défense ; bonne ou mauvaise, elle s'applique au début
 * de chaque vague (run.ts) puis s'éteint d'elle-même. Une mauvaise trace peut aussi se soigner entre
 * deux vagues. Les états (drainé, maladroit, effrayé, condamné, fatigué) sont ceux du
 * Player Core ; leur durée en vagues est inventée pour le jeu.
 *
 * Ce fichier ne dépend que des types : les règles le lisent sans cycle.
 */
import type { GameState } from '../state/types.ts';

export interface ScarDef {
  name: string;
  effect: string;
  good: boolean;
  /** Sur le héros qui a tenté sa chance, ou sur toute la défense. */
  on: 'hero' | 'defense';
  waves: number;
  /** Prix pour s'en débarrasser plus tôt (absent : il faut attendre). */
  care?: { gold?: number; pieces?: number };
}

export const SCARS = {
  // --- Sur un héros ---
  epuise: {
    name: 'Épuisé',
    effect: 'fatigué (CA et sauvegardes −1)',
    good: false,
    on: 'hero',
    waves: 1,
  },
  cheville: {
    name: 'Cheville foulée',
    effect: '−10 ft de Vitesse',
    good: false,
    on: 'hero',
    waves: 3,
    care: { gold: 15 },
  },
  cote: {
    name: 'Côte fêlée',
    effect: 'drainé 1 (Vigueur −1, PV max réduits de son niveau)',
    good: false,
    on: 'hero',
    waves: 3,
    care: { gold: 20 },
  },
  main: {
    name: 'Main brûlée',
    effect: 'maladroit 1 (CA, Réflexes et armes de Dextérité −1)',
    good: false,
    on: 'hero',
    waves: 3,
    care: { gold: 20 },
  },
  fievre: {
    name: 'Fièvre noire',
    effect: 'fatigué (CA et sauvegardes −1)',
    good: false,
    on: 'hero',
    waves: 3,
    care: { gold: 15 },
  },
  cauchemars: {
    name: 'Cauchemars',
    effect: 'commence la vague effrayé 2',
    good: false,
    on: 'hero',
    waves: 3,
    care: { gold: 15 },
  },
  marque: {
    name: 'Marque funeste',
    effect: 'condamné 1 (meurt à Mourant 3)',
    good: false,
    on: 'hero',
    waves: 3,
    care: { gold: 25 },
  },
  aguerri: {
    name: 'Aguerri',
    effect: '10 PV temporaires au début de la vague',
    good: true,
    on: 'hero',
    waves: 3,
  },
  elan: { name: 'Pied léger', effect: '+10 ft de Vitesse', good: true, on: 'hero', waves: 3 },
  inspire: {
    name: 'Inspiré',
    effect: '1 point d’héroïsme au début de la vague',
    good: true,
    on: 'hero',
    waves: 3,
  },
  // --- Sur toute la défense ---
  voleur: {
    name: 'Rats dans la réserve',
    effect: '−2 pièces de construction par vague',
    good: false,
    on: 'defense',
    waves: 3,
    care: { gold: 15 },
  },
  'mauvais-renom': {
    name: 'Mauvais renom',
    effect: 'l’intendance vend un quart plus cher',
    good: false,
    on: 'defense',
    waves: 3,
    care: { gold: 25 },
  },
  dette: {
    name: 'Dette',
    effect: '−15 po par vague',
    good: false,
    on: 'defense',
    waves: 3,
    care: { gold: 35 },
  },
  traque: {
    name: 'Repérés',
    effect: 'un dixième d’ennemis en plus',
    good: false,
    on: 'defense',
    waves: 3,
    care: { pieces: 5 },
  },
  moral: {
    name: 'Moral en berne',
    effect: 'les gardes commencent la vague effrayés 1',
    good: false,
    on: 'defense',
    waves: 3,
    care: { gold: 15 },
  },
  fissure: {
    name: 'Cœur fissuré',
    effect: 'le cœur perd 10 PV au début de la vague',
    good: false,
    on: 'defense',
    waves: 3,
    care: { pieces: 6 },
  },
  nid: {
    name: 'Nid réveillé',
    effect: 'une chauve-souris géante de plus',
    good: false,
    on: 'defense',
    waves: 3,
    care: { pieces: 4 },
  },
  malediction: {
    name: 'Malédiction',
    effect: 'les ennemis ont +1 aux attaques',
    good: false,
    on: 'defense',
    waves: 3,
    care: { gold: 30 },
  },
  filon: {
    name: 'Filon',
    effect: '+3 pièces de construction par vague',
    good: true,
    on: 'defense',
    waves: 3,
  },
  'bon-renom': {
    name: 'Bon renom',
    effect: 'l’intendance vend un cinquième moins cher',
    good: true,
    on: 'defense',
    waves: 3,
  },
  tribut: { name: 'Tribut', effect: '+15 po par vague', good: true, on: 'defense', waves: 3 },
  ferveur: {
    name: 'Ferveur',
    effect: 'les gardes ont 6 PV temporaires au début de la vague',
    good: true,
    on: 'defense',
    waves: 3,
  },
  guetteurs: {
    name: 'Guetteurs',
    effect: 'un dixième d’ennemis en moins',
    good: true,
    on: 'defense',
    waves: 3,
  },
} as const satisfies Record<string, ScarDef>;

export type ScarId = keyof typeof SCARS;

/** Une trace en cours : vagues restantes, et le héros touché. */
export interface Scar {
  id: ScarId;
  left: number;
  heroId?: string;
}

export const scarDef = (id: ScarId): ScarDef => SCARS[id];

/** La défense porte-t-elle cette trace ? */
export function hasScar(s: GameState, id: ScarId): boolean {
  return !!s.survival?.scars?.some((x) => x.id === id);
}

/** Traces d'un héros. */
export function scarsOf(s: GameState, heroId: string): readonly Scar[] {
  return (s.survival?.scars ?? []).filter((x) => x.heroId === heroId);
}

/** « 2 vagues ». */
export function wavesLabel(n: number): string {
  return `${n} vague${n > 1 ? 's' : ''}`;
}

/** Ajoute une trace ; la même au même endroit repart pour sa durée entière. */
export function addScar(s: GameState, id: ScarId, heroId: string): Scar | null {
  const run = s.survival;
  if (!run) return null;
  const def = scarDef(id);
  const scar: Scar = { id, left: def.waves, ...(def.on === 'hero' ? { heroId } : {}) };
  run.scars = [...(run.scars ?? []).filter((x) => x.id !== id || x.heroId !== scar.heroId), scar];
  return scar;
}

/** Vague terminée : une vague de moins ; les traces d'un héros mort partent avec lui. */
export function ageScars(s: GameState): void {
  const run = s.survival;
  if (!run?.scars) return;
  const alive = new Set(s.creatures.filter((c) => !c.dead).map((c) => c.id));
  run.scars = run.scars
    .map((x) => ({ ...x, left: x.left - 1 }))
    .filter((x) => x.left > 0 && (!x.heroId || alive.has(x.heroId)));
}
