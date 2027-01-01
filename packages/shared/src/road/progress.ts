/**
 * Ce qu'un joueur a ouvert sur la Route (règle de Rémi, 01/01/2027) : une victoire à l'acte III ouvre un
 * Capitaine et un Rider ; il faut ensuite gagner avec ce Capitaine-là, au degré le plus haut ouvert, pour
 * avoir les suivants. Rien d'avant le 1er janvier 2027 ne compte (saison 2).
 */
import { MAX_DEGREE } from '../data/degrees.ts';
import { FIRST_CAPTAINS, FIRST_RIDERS, NEXT_CAPTAINS, NEXT_RIDERS } from '../data/roadCast.ts';
import type { CaptainId } from '../data/roadCast.ts';
import type { KitId } from '../survival/heroes.ts';

export const ROAD_SEASON = 2;

export interface RoadProgress {
  /** Combien de Capitaines ont été ouverts en plus des premiers. */
  opened: number;
  /** Degré le plus haut mené à son terme ; −1 : aucun. */
  degree: number;
  /** Actes dont le boss est tombé au moins une fois. */
  bosses: readonly number[];
}
export const NO_PROGRESS: RoadProgress = { opened: 0, degree: -1, bosses: [] };

/** Degré qu'il faut mener à son terme pour ouvrir la suite. */
export const goalDegree = (p: RoadProgress): number => Math.min(MAX_DEGREE, p.degree + 1);
/** Avec qui ; null : n'importe lequel des premiers. */
export const goalCaptain = (p: RoadProgress): CaptainId | null =>
  p.opened === 0 ? null : (NEXT_CAPTAINS[p.opened - 1] ?? null);

/** Une Route gagnée de plus. */
export function afterVictory(
  p: RoadProgress,
  run: { degree: number; kit: KitId | null },
): RoadProgress {
  const who = goalCaptain(p);
  const fits =
    (who === null || (run.kit ?? 'custom') === who) &&
    run.degree >= goalDegree(p) &&
    p.opened < NEXT_CAPTAINS.length;
  return {
    opened: p.opened + (fits ? 1 : 0),
    degree: Math.max(p.degree, run.degree),
    bosses: [1, 2, 3],
  };
}

/** Le même compte, refait depuis les parties enregistrées, de la plus ancienne à la plus récente. */
export const progressOf = (
  runs: readonly { won: boolean; degree: number; act: number; kit: string | null }[],
): RoadProgress =>
  runs.reduce<RoadProgress>(
    (p, r) =>
      r.won
        ? afterVictory(p, { degree: r.degree, kit: r.kit as KitId | null })
        : { ...p, bosses: [1, 2, 3].filter((a) => p.bosses.includes(a) || r.act > a) },
    NO_PROGRESS,
  );

/** Deux sources (ce navigateur, le compte) : on garde le mieux de chacune. */
export const bestProgress = (a: RoadProgress, b: RoadProgress): RoadProgress => ({
  opened: Math.max(a.opened, b.opened),
  degree: Math.max(a.degree, b.degree),
  bosses: [...new Set([...a.bosses, ...b.bosses])].sort(),
});

export const openCaptains = (p: RoadProgress): readonly CaptainId[] => [
  ...FIRST_CAPTAINS,
  ...NEXT_CAPTAINS.slice(0, p.opened),
];
export const openRiders = (p: RoadProgress): readonly string[] => [
  ...FIRST_RIDERS,
  ...NEXT_RIDERS.slice(0, p.opened),
];
