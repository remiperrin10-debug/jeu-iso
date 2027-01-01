/**
 * Rogue Riders : l'humeur de Grand-Mère (lot 2). Une seule à la fois ; inventions du jeu.
 *
 *  - nerveuse : blessée au round précédent. Les ordres lui viennent moins bien, mais frein et galop
 *    emportent les chars deux fois plus loin ;
 *  - tendre : nourrie en plus. Une fois, elle améliore un ordre d'un cran.
 *
 * Depuis le 01/01/2027, les ordres réussissent toujours et la braise n'existe plus : « têtue » (deux
 * ordres ratés) et « affamée » (plus de braise) ont disparu. « stubborn » reste lu dans les parties
 * enregistrées avant.
 */
import type { GameState } from '../state/types.ts';

export type MoodId = 'calm' | 'stubborn' | 'nervous' | 'tender';

export const NERVOUS_DC = 2;
/** PV perdus en un round qui la rendent nerveuse. */
export const NERVOUS_HURT = 8;
export const STUBBORN_HARDNESS = 5;

export const MOODS: Readonly<Record<MoodId, { name: string; text: string }>> = {
  calm: { name: 'calme', text: 'Bien nourrie, bien menée.' },
  stubborn: {
    name: 'têtue',
    text: 'Ce round-ci, elle est bien plus dure à blesser (Solidité +5).',
  },
  nervous: {
    name: 'nerveuse',
    text: 'Blessée au round précédent : les ordres lui viennent moins bien, mais frein et galop emportent les chars deux fois plus loin.',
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
