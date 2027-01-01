/**
 * Réglages du joueur, gardés dans ce navigateur : vitesse des tours, aide affichée, son. Le stockage
 * peut manquer (navigation privée) : on garde alors les valeurs pour la session.
 */
const KEY = 'jeuIso.reglages';

export interface Settings {
  /** Vitesse des animations et des tours de l'ordinateur. */
  speed: 1 | 2 | 4;
  /** Raccourcis affichés en haut de l'écran (touche H) ; null : selon le moment. */
  help: boolean | null;
  /** Vue tactique : carte à plat (touche T), et étages montrés à la place du sol (Maj+T). */
  tactical: boolean;
  upper: boolean;
  /** Le d20 des jets de l'équipe : une bonne seconde, rapide, ou sans animation. */
  dice: 'normal' | 'fast' | 'off';
  /** La souris au bord de l'écran déplace la vue. */
  edge: boolean;
  /** En poursuite, la molette approche ou éloigne la vue. */
  zoom: boolean;
  /** Volumes, de 0 à 1. */
  music: number;
  effects: number;
  /** Les voix : cris et dialogues. */
  voices: number;
  /** Tout le son coupé (touche M). */
  mute: boolean;
  /** Musiques écartées par le joueur (noms de audio/tracks.ts). */
  skipped: readonly string[];
}

const DEFAULTS: Settings = {
  speed: 1,
  help: null,
  tactical: false,
  upper: false,
  dice: 'normal',
  edge: true,
  zoom: true,
  music: 0.7,
  effects: 0.8,
  voices: 0.85,
  mute: false,
  skipped: [],
};

const volume = (v: unknown, fallback: number): number =>
  typeof v === 'number' && v >= 0 && v <= 1 ? v : fallback;

function read(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const speed = raw.speed === 2 || raw.speed === 4 ? raw.speed : 1;
    return {
      speed,
      help: typeof raw.help === 'boolean' ? raw.help : null,
      tactical: raw.tactical === true,
      upper: raw.upper === true,
      dice: raw.dice === 'fast' || raw.dice === 'off' ? raw.dice : 'normal',
      edge: raw.edge !== false,
      zoom: raw.zoom !== false,
      music: volume(raw.music, DEFAULTS.music),
      effects: volume(raw.effects, DEFAULTS.effects),
      voices: volume(raw.voices, DEFAULTS.voices),
      mute: raw.mute === true,
      skipped: Array.isArray(raw.skipped)
        ? raw.skipped.filter((x): x is string => typeof x === 'string')
        : [],
    };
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
