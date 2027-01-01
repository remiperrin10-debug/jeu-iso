/** Rogue Riders : la dernière équipe partie, pour repartir avec les mêmes en un clic. */
import type { HeroSpec, WagonKind } from '@jeu-iso/shared';
import { captainOpen, ridersOpen } from './unlocks.ts';

export interface LastCrew {
  spec: HeroSpec;
  prepared: string[];
  /** Absent : équipe retenue avant le choix des wagons. */
  wagons?: WagonKind[];
  degree: number;
  companions: string[];
  pilot: string;
}

const KEY = 'jeuIso.routeEquipe';
const AGAIN = 'jeuIso.routeEncore';

export function lastCrew(): LastCrew | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LastCrew | null;
    if (!x?.spec || !Array.isArray(x.companions)) return null;
    // Une équipe d'avant la remise à zéro : ce qui n'est plus ouvert ne repart pas.
    const open = ridersOpen();
    if (!captainOpen(x.spec.kit ?? 'custom') || !x.companions.every((id) => open.includes(id)))
      return null;
    return x;
  } catch {
    return null;
  }
}

export function rememberCrew(x: LastCrew): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(x));
  } catch {
    /* stockage indisponible */
  }
}

/** La page se recharge pour une nouvelle partie : on se souvient de ce que l'on voulait. */
export function wantSame(): void {
  try {
    sessionStorage.setItem(AGAIN, '1');
  } catch {
    /* stockage indisponible */
  }
}

/** Vrai une seule fois : la partie qui s'ouvre reprend la dernière équipe. */
export function takeSame(): boolean {
  try {
    const on = sessionStorage.getItem(AGAIN) === '1';
    sessionStorage.removeItem(AGAIN);
    return on;
  } catch {
    return false;
  }
}
