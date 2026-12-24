/**
 * Paliers Challenger ouverts : le plus haut palier gagné, gardé dans ce navigateur et, avec un
 * compte, retrouvé sur le serveur (les victoires y sont enregistrées).
 */
import { CHALLENGER_TIERS } from '@jeu-iso/shared';
import { api } from '../net/api.ts';

const KEY = 'jeuIso.palierGagne';

function local(): number {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}

let best = local();

/** Palier le plus haut que l'on peut jouer : un de plus que le plus haut gagné. */
export const openTier = (): number => Math.min(CHALLENGER_TIERS.length, best + 1);

export function winTier(tier: number): void {
  if (tier <= best) return;
  best = tier;
  try {
    localStorage.setItem(KEY, String(best));
  } catch {
    // Pas de stockage : le compte, s'il y en a un, s'en souvient.
  }
}

/** Demande au serveur ; sans compte ou hors ligne, on garde ce que dit le navigateur. */
export async function fetchTier(): Promise<void> {
  const r = await api<{ won: number }>('/api/palier').catch(() => null);
  if (r?.ok) winTier(r.won);
}
