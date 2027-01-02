/**
 * Rogue Riders : ce qu'un mercenaire apprend à un Rider (demande de Rémi, 02/01/2027). Chaque leçon
 * une fois par Rider, et pour toute la Route. Inventions du jeu.
 */
export type DrillId = 'main' | 'garde' | 'cuir' | 'nerfs' | 'poigne';

export interface DrillDef {
  name: string;
  effect: string;
  /** Inutile à qui ne frappe pas. */
  strikes?: boolean;
  /** Ce qui change dans son profil (data/wornOut.ts), ou ses PV maximum. */
  attack?: number;
  ac?: number;
  save?: number;
  damage?: number;
  hp?: number;
}

export const DRILLS: Readonly<Record<DrillId, DrillDef>> = {
  main: { name: 'La main sûre', effect: '+1 à ses attaques et à ses DD', attack: 1 },
  garde: { name: 'La garde haute', effect: '+1 à sa CA', ac: 1 },
  cuir: { name: 'La peau dure', effect: '+12 PV maximum', hp: 12 },
  nerfs: { name: 'Les nerfs solides', effect: '+1 à ses sauvegardes', save: 1 },
  poigne: {
    name: 'La poigne',
    effect: '+2 aux dégâts de ses Frappes',
    damage: 2,
    strikes: true,
  },
};
export const DRILL_IDS = Object.keys(DRILLS) as DrillId[];
