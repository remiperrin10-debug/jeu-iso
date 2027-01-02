/**
 * Rogue Riders : l'humeur de Grand-Mère (lot 2). Il n'en reste qu'une, invention du jeu :
 *
 *  - tendre : nourrie en plus. Une fois, elle améliore un ordre d'un cran.
 *
 * « Têtue » et « affamée » ont disparu le 01/01/2027. « Nerveuse » aussi, le 02/01/2027 : blessée, elle
 * prend peur et accélère (road/speed.ts). « stubborn » et « nervous » restent lus dans les parties
 * enregistrées avant.
 */
import type { GameState } from '../state/types.ts';

export type MoodId = 'calm' | 'stubborn' | 'nervous' | 'tender';

/** PV perdus en un round qui lui font prendre une allure. */
export const FRIGHT_HURT = 8;
export const STUBBORN_HARDNESS = 5;

export const MOODS: Readonly<Record<MoodId, { name: string; text: string }>> = {
  calm: { name: 'calme', text: 'Bien nourrie, bien menée.' },
  stubborn: {
    name: 'têtue',
    text: 'Ce round-ci, elle est bien plus dure à blesser (Solidité +5).',
  },
  nervous: {
    name: 'nerveuse',
    text: 'Blessée au round précédent.',
  },
  tender: {
    name: 'tendre',
    text: 'Bien nourrie : une fois pendant la poursuite, elle améliore un ordre d’un degré (faible, normal, fort).',
  },
};

export function moodOf(s: Pick<GameState, 'road' | 'combat'>): MoodId {
  const road = s.road;
  if (!road) return 'calm';
  const m = road.mood;
  if (m && road.step === 'chase' && (s.combat?.round ?? 0) <= m.until) return m.kind;
  return road.tender ? 'tender' : 'calm';
}
