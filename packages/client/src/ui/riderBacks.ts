/**
 * Le tableau derrière une conversation de Rider : le lieu où elle se passe (demandes de Rémi des 01/01
 * et 02/01/2027). Chaque scène a le sien ; une nuit à deux finit dans la cabine du Capitaine.
 */
import { RIDER_TALES } from '@jeu-iso/shared';
import type { RiderId, RiderSceneId } from '@jeu-iso/shared';

const BACKS = {
  feu: 'fond-riders',
  route: 'fond-victoire',
  cabine: 'fond-cabine',
  dortoir: 'lieu-dortoir',
  toit: 'lieu-toit',
  atelier: 'lieu-atelier',
  infirmerie: 'lieu-infirmerie',
  matin: 'lieu-matin',
  marche: 'lieu-marche',
  chapelle: 'lieu-chapelle',
} as const;
type Back = keyof typeof BACKS;
/** Tous les tableaux, pour vérifier qu'ils sont peints. */
export const BACK_URLS = Object.values(BACKS).map((n) => `/images/ui/menu/${n}.webp`);
export const backUrl = (b: Back): string => `/images/ui/menu/${BACKS[b]}.webp`;

/** Confidences et retours de quête, puis les nuits entre amis. */
const SCENES: Readonly<Record<RiderSceneId, Back>> = {
  veillee: 'chapelle',
  cercueil: 'route',
  nuit: 'toit',
  tour: 'cabine',
  boite: 'route',
  rideau: 'dortoir',
  cible: 'feu',
  potence: 'route',
  repos: 'matin',
  eclair: 'matin',
  racines: 'route',
  beautemps: 'dortoir',
  gala: 'marche',
  noces: 'route',
  duel: 'toit',
  carnet: 'infirmerie',
  grumeau: 'route',
  essai: 'atelier',
};

/** Tout ce que l'on peut se dire à partir de là. */
function reach(id: RiderId, scene: RiderSceneId, from: string): Set<string> {
  const nodes = RIDER_TALES[id].scenes[scene]?.nodes ?? {};
  const seen = new Set<string>();
  const todo = [from];
  for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
    if (seen.has(at)) continue;
    seen.add(at);
    for (const o of nodes[at]?.options ?? []) if (o.to) todo.push(o.to);
  }
  return seen;
}

/** Le lieu de cette scène ; la nuit qui n'est pas celle de deux amis se passe dans la cabine. */
export function sceneBack(id: RiderId, scene: RiderSceneId, node: string): string {
  const { steps, night } = RIDER_TALES[id];
  const heart =
    scene === steps[2] &&
    reach(id, scene, night.heart).has(node) &&
    !reach(id, scene, night.friend).has(node);
  return backUrl(heart ? 'cabine' : SCENES[scene]);
}

/** Là où un Rider monte à bord, avec son bonus de départ. */
const STARTS: Readonly<Record<string, Back>> = {
  ysolde: 'chapelle',
  lucien: 'marche',
  maelys: 'marche',
  orme: 'matin',
  zelie: 'infirmerie',
  valere: 'marche',
  aldis: 'atelier',
  bram: 'atelier',
  lyra: 'toit',
  kael: 'feu',
  isaure: 'infirmerie',
  elio: 'marche',
  aubin: 'toit',
  torvald: 'atelier',
  sora: 'marche',
  garance: 'matin',
};
export const startBack = (id: string): string => backUrl(STARTS[id] ?? 'feu');
