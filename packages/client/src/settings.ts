/**
 * Réglages du joueur, gardés dans ce navigateur : vitesse des tours, aide affichée. Le stockage
 * peut manquer (navigation privée) : on garde alors les valeurs pour la session.
 */
const KEY = 'jeuIso.reglages';

export interface Settings {
  /** Vitesse des animations et des tours de l'ordinateur. */
  speed: 1 | 2 | 4;
  /** Raccourcis affichés en haut de l'écran (touche H) ; null : selon le moment. */
  help: boolean | null;
}

const DEFAULTS: Settings = { speed: 1, help: null };

function read(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const speed = raw.speed === 2 || raw.speed === 4 ? raw.speed : 1;
    return { speed, help: typeof raw.help === 'boolean' ? raw.help : null };
  } catch {
    return { ...DEFAULTS };
  }
}

let current = read();
const listeners = new Set<(s: Settings) => void>();

export const settings = (): Readonly<Settings> => current;

export function changeSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Pas de stockage : le réglage vaut pour cette session.
  }
  for (const l of listeners) l(current);
}

export function onSettings(listener: (s: Settings) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
