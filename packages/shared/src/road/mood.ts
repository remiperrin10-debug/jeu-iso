/**
 * Rogue Riders : l'humeur de Grand-Mère (lot 2). Une seule à la fois ; inventions du jeu.
 *
 *  - têtue : deux ordres ratés de suite. Un round durant, elle refuse l'ordre qu'on vient de rater,
 *    et rien ne l'entame (Solidité +5) ;
 *  - nerveuse : blessée au round précédent. Ordres plus difficiles, mais frein et galop deux fois
 *    plus forts ;
 *  - affamée : plus de braise. Tenir droit n'aide plus personne ;
 *  - tendre : nourrie en plus. Une fois, elle fait d'elle-même ce qu'il fallait.
 */
import type { GameState } from '../state/types.ts';
import type { RoadOrder } from './types.ts';

export type MoodId = 'calm' | 'stubborn' | 'nervous' | 'hungry' | 'tender';

export const NERVOUS_DC = 2;
/** PV perdus en un round qui la rendent nerveuse. */
export const NERVOUS_HURT = 8;
export const STUBBORN_HARDNESS = 5;

export const MOODS: Readonly<Record<MoodId, { name: string; text: string }>> = {
  calm: { name: 'calme', text: 'Bien nourrie, bien menée.' },
  stubborn: {
    name: 'têtue',
    text: 'Deux ordres ratés de suite : ce round-ci, elle refuse le dernier, et elle est bien plus dure à blesser (Solidité +5).',
  },
  nervous: {
    name: 'nerveuse',
    text: 'Blessée au round précédent : ordres plus difficiles (DD +2), mais frein et galop deux fois plus forts.',
  },
  hungry: {
    name: 'affamée',
    text: 'Plus de braise : tenir droit ne donne plus de bonus aux attaques ni à la CA.',
  },
  tender: {
    name: 'tendre',
    text: 'Bien nourrie : une fois pendant la poursuite, elle réussit d’elle-même un ordre raté.',
  },
};

export function moodOf(s: Pick<GameState, 'road' | 'combat'>): MoodId {
  const road = s.road;
  if (!road) return 'calm';
  const m = road.mood;
  if (m && road.step === 'chase' && (s.combat?.round ?? 0) <= m.until) return m.kind;
  if (road.fuel <= 0) return 'hungry';
  return road.tender ? 'tender' : 'calm';
}

/** Têtue, elle refuse cet ordre ce round-ci. */
export const refuses = (s: GameState, order: RoadOrder): boolean =>
  moodOf(s) === 'stubborn' && s.road?.mood?.refuses === order;
