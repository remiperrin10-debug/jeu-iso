/**
 * Lot 7, étape 2 : les 10 vagues du mode survie.
 *
 * Difficulté : budget d'XP de la construction de rencontres (GM Core) ; chaque ennemi coûte l'XP
 * de son niveau par rapport au niveau du groupe (ici, celui du magicien) :
 *   −4 : 10, −3 : 15, −2 : 20, −1 : 30, 0 : 40, +1 : 60, +2 : 80, +3 : 120, +4 : 160.
 * Les budgets vont de 40 (rencontre triviale pour 4 personnages) à 160 (extrême pour 4) : le
 * magicien n'est pas seul (gardes, convocations, palissade). Réglage provisoire, revu à l'étape 4.
 *
 * Composition : on tire au hasard (dés de la partie) des profils de la réserve de la vague tant
 * que le budget restant le permet ; la vague du chef ajoute d'abord sa garde fixe.
 */
import type { Roller } from '../rules/dice.ts';
import type { World } from '../state/types.ts';

export interface WaveDef {
  name: string;
  budget: number;
  /** Profils tirés au hasard dans le budget. */
  pool: readonly string[];
  /** Profils toujours présents (le chef et sa garde), comptés dans le budget. */
  fixed?: readonly string[];
  /** Nombre de côtés d'où arrivent les ennemis. */
  sides: number;
}

export const WAVE_COUNT = 10;
/** Au plus tant d'ennemis par vague (lisibilité, durée des tours de l'ordinateur). */
export const WAVE_MAX_CREATURES = 14;

export const WAVES: readonly WaveDef[] = [
  { name: 'Éclaireurs gobelins', budget: 40, pool: ['goblin-warrior'], sides: 1 },
  { name: 'Bande gobeline', budget: 50, pool: ['goblin-warrior'], sides: 1 },
  { name: 'Meute de loups', budget: 60, pool: ['wolf'], sides: 2 },
  { name: 'Kobolds', budget: 70, pool: ['kobold-warrior', 'kobold-scout'], sides: 2 },
  {
    name: 'Morts-vivants',
    budget: 80,
    pool: ['skeleton-guard', 'zombie-shambler', 'plague-zombie', 'wolf-skeleton'],
    sides: 2,
  },
  { name: 'Gobelins et loups', budget: 90, pool: ['goblin-warrior', 'wolf'], sides: 3 },
  { name: 'Orques', budget: 100, pool: ['orc-scrapper', 'orc-veteran'], sides: 2 },
  {
    name: 'Kobolds et morts-vivants',
    budget: 120,
    pool: ['kobold-warrior', 'kobold-scout', 'skeleton-guard', 'zombie-shambler', 'plague-zombie'],
    sides: 3,
  },
  { name: 'Horde orque', budget: 140, pool: ['orc-scrapper', 'orc-veteran', 'wolf'], sides: 3 },
  {
    name: 'Le chef de guerre',
    budget: 160,
    fixed: ['orc-warchief', 'orc-veteran', 'orc-veteran'],
    pool: ['orc-scrapper', 'wolf'],
    sides: 2,
  },
];

/** XP d'une créature selon l'écart entre son niveau et celui du groupe (GM Core). */
export function creatureXp(creatureLevel: number, partyLevel: number): number {
  const d = creatureLevel - partyLevel;
  if (d < -4) return 0;
  const table: Record<number, number> = {
    [-4]: 10,
    [-3]: 15,
    [-2]: 20,
    [-1]: 30,
    0: 40,
    1: 60,
    2: 80,
    3: 120,
    4: 160,
  };
  return table[d] ?? 160;
}

export function waveDef(wave: number): WaveDef {
  const def = WAVES[wave - 1];
  if (!def) throw new Error(`Vague inconnue : ${wave}.`);
  return def;
}

/** Profils des ennemis de la vague (ordre de tirage). */
export function waveRoster(world: World, wave: number, partyLevel: number, dice: Roller): string[] {
  const def = waveDef(wave);
  const xpOf = (id: string): number => {
    const t = world.templates[id];
    if (!t) throw new Error(`Profil inconnu : ${id}`);
    return creatureXp(t.level, partyLevel);
  };
  const out: string[] = [...(def.fixed ?? [])];
  let left = def.budget - out.reduce((n, id) => n + xpOf(id), 0);
  const pool = def.pool.filter((id) => xpOf(id) > 0);
  while (out.length < WAVE_MAX_CREATURES) {
    const fits = pool.filter((id) => xpOf(id) <= left);
    if (fits.length === 0) break;
    const pick = fits[dice.die(fits.length) - 1] ?? fits[0] ?? '';
    out.push(pick);
    left -= xpOf(pick);
  }
  return out;
}
