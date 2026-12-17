/**
 * Dés à graine (générateur mulberry32). L'état du générateur est un entier 32 bits stocké
 * dans le GameState : même état de départ et mêmes intentions donnent le même combat.
 */

/** Avance le générateur : renvoie un nombre dans [0, 1) et le nouvel état. */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next };
}

/** Normalise une graine quelconque en état de générateur. */
export function seedState(seed: number): number {
  return Math.floor(Math.abs(seed)) >>> 0;
}

/**
 * Lanceur de dés local à un traitement : on part de l'état du GameState, on lance,
 * puis on remet `state` dans le nouveau GameState.
 */
export interface Roller {
  readonly state: number;
  die(sides: number): number;
  dice(count: number, sides: number): number[];
}

export function createRoller(initial: number): Roller {
  let state = initial >>> 0;
  const die = (sides: number): number => {
    const r = nextRandom(state);
    state = r.state;
    return 1 + Math.floor(r.value * sides);
  };
  return {
    get state() {
      return state;
    },
    die,
    dice: (count, sides) => Array.from({ length: count }, () => die(sides)),
  };
}
