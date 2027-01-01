/**
 * Rogue Riders : qui est qui, et qui est ouvert d'emblée (demandes de Rémi, 01/01/2027). Tropiqueur
 * seul et six Riders au départ ; une Route gagnée ouvre les suivants (road/progress.ts).
 */
import type { KitId } from '../survival/heroes.ts';
import type { CompanionId } from './pregens.ts';

export type Gender = 'f' | 'm';
export type CaptainId = KitId | 'custom';

export const FIRST_CAPTAINS: readonly CaptainId[] = ['tropiqueur'];
/** Dans l'ordre où ils s'ouvrent. */
export const NEXT_CAPTAINS: readonly CaptainId[] = [
  'garance',
  'treize',
  'vesper',
  'grisk',
  'ost',
  'couturiere',
  'decompte',
  'ismerie',
  'cendre',
  'locataire',
  'custom',
];
export const FIRST_RIDERS: readonly CompanionId[] = [
  'lucien',
  'ysolde',
  'orme',
  'zelie',
  'valere',
  'maelys',
];
/** Un Rider de plus avec chaque Capitaine ouvert, tant qu'il en reste. */
export const NEXT_RIDERS: readonly CompanionId[] = [
  'aldis',
  'bram',
  'lyra',
  'kael',
  'isaure',
  'elio',
  'aubin',
  'torvald',
];

const CAPTAINS: Readonly<Record<CaptainId, Gender | null>> = {
  tropiqueur: 'm',
  garance: 'f',
  treize: 'f',
  vesper: 'f',
  grisk: 'm',
  ost: 'm',
  couturiere: 'f',
  decompte: 'm',
  ismerie: 'f',
  cendre: 'f',
  // Trois âmes, et pas du même avis : il part avec qui il veut. Le magicien aussi.
  locataire: null,
  custom: null,
};
const RIDERS: Readonly<Record<CompanionId, Gender>> = {
  kael: 'm',
  lyra: 'f',
  bram: 'm',
  sora: 'f',
  isaure: 'f',
  elio: 'm',
  ysolde: 'f',
  maelys: 'f',
  torvald: 'm',
  aldis: 'f',
  aubin: 'm',
  orme: 'm',
  zelie: 'f',
  valere: 'm',
  garance: 'f',
  lucien: 'm',
};
export const captainGender = (id: KitId | undefined): Gender | null => CAPTAINS[id ?? 'custom'];
export const riderGender = (id: string): Gender | null => RIDERS[id as CompanionId] ?? null;

/** Une équipe de trois ou plus ne part jamais toute du même genre. */
export function unmixed(captain: KitId | undefined, riders: readonly string[]): boolean {
  const all = [captainGender(captain), ...riders.map(riderGender)];
  return all.length >= 3 && all.every((g) => g !== null && g === all[0]);
}

/** L'équipe une fois ce Rider cliqué : il monte, à la place d'un autre si c'est plein ; null : non. */
export function crewWith(
  captain: KitId | undefined,
  aboard: readonly string[],
  id: string,
  places: number,
): string[] | null {
  if (aboard.includes(id)) return aboard.filter((x) => x !== id);
  const tries =
    aboard.length < places
      ? [[...aboard, id]]
      : aboard.map((out) => [...aboard.filter((x) => x !== out), id]);
  return tries.find((x) => !unmixed(captain, x)) ?? null;
}
