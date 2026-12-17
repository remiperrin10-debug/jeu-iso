/**
 * Jets et degrés de réussite (Player Core, chapitre 8).
 * ≥ DD + 10 : réussite critique ; ≥ DD : réussite ; < DD : échec ; ≤ DD − 10 : échec critique.
 * Un 20 naturel améliore le résultat d'un cran, un 1 naturel le dégrade d'un cran.
 */
export type Degree = 'critFailure' | 'failure' | 'success' | 'critSuccess';

const ORDER: readonly Degree[] = ['critFailure', 'failure', 'success', 'critSuccess'];

export function degreeOf(total: number, dc: number, natural: number): Degree {
  let i: number;
  if (total >= dc + 10) i = 3;
  else if (total >= dc) i = 2;
  else if (total <= dc - 10) i = 0;
  else i = 1;
  if (natural === 20) i = Math.min(3, i + 1);
  if (natural === 1) i = Math.max(0, i - 1);
  return ORDER[i] ?? 'failure';
}

export function isSuccess(d: Degree): boolean {
  return d === 'success' || d === 'critSuccess';
}

export interface DegreeChances {
  critSuccess: number;
  success: number;
  failure: number;
  critFailure: number;
}

/** Probabilités exactes de chaque degré, en comptant les 20 faces du d20. */
export function degreeChances(modifier: number, dc: number): DegreeChances {
  const out: DegreeChances = { critSuccess: 0, success: 0, failure: 0, critFailure: 0 };
  for (let n = 1; n <= 20; n++) out[degreeOf(n + modifier, dc, n)] += 1 / 20;
  return out;
}

export const DEGREE_LABELS: Readonly<Record<Degree, string>> = {
  critSuccess: 'réussite critique',
  success: 'réussite',
  failure: 'échec',
  critFailure: 'échec critique',
};

/** Améliore (+1) ou dégrade (−1) un degré de réussite. */
export function shiftDegree(d: Degree, by: number): Degree {
  const i = Math.max(0, Math.min(3, ORDER.indexOf(d) + by));
  return ORDER[i] ?? d;
}

/** Rang d'un degré : 0 échec critique … 3 réussite critique. */
export function degreeRank(d: Degree): number {
  return ORDER.indexOf(d);
}
