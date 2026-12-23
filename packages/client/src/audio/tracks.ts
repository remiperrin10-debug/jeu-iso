/**
 * Musiques (public/sons/musique) : quelle ambiance joue quoi, et qui les a composées. Toutes
 * viennent de freepd.com, sous licence CC0 (libres de droits, sans obligation de citer).
 */
export interface Track {
  title: string;
  /** null : le fichier ne dit pas qui l'a composée. */
  author: string | null;
}

export const TRACKS = {
  'night-vigil': { title: 'Night Vigil', author: 'Kevin MacLeod' },
  'burts-requiem': { title: 'Burt’s Requiem', author: 'Alexander Nakarada' },
  'deep-tones': { title: 'Deep Tones', author: 'Kevin MacLeod' },
  winter: { title: 'Winter', author: 'Alexander Nakarada' },
  'lonely-mountain': { title: 'Lonely Mountain', author: null },
  'the-enemy': { title: 'The Enemy', author: 'Alexander Nakarada' },
  'strength-of-the-titans': { title: 'Strength of the Titans', author: 'Kevin MacLeod' },
  'behind-the-sword': { title: 'Behind the Sword', author: 'Alexander Nakarada' },
  'evil-incoming': { title: 'Evil Incoming', author: 'Kevin MacLeod' },
  'blood-eagle': { title: 'Blood Eagle', author: 'Alexander Nakarada' },
  'kings-trailer': { title: 'Kings Trailer', author: 'Rafael Krux' },
  'epic-boss-battle': { title: 'Epic Boss Battle', author: null },
  'epic-blockbuster': { title: 'Epic Blockbuster 2', author: 'Rafael Krux' },
  'rulers-of-our-lands': { title: 'Rulers of Our Lands', author: 'Rafael Krux' },
  'fanfare-x': { title: 'Fanfare X', author: 'Alexander Nakarada' },
  'after-the-end': { title: 'After the End', author: 'Rafael Krux' },
} as const satisfies Record<string, Track>;

export type TrackId = keyof typeof TRACKS;

/** Ambiances : calme entre les vagues et en exploration, puis combat, boss, fin de run. */
export type Mood = 'calme' | 'combat' | 'boss' | 'victoire' | 'defaite';

export const PLAYLISTS: Readonly<Record<Mood, readonly TrackId[]>> = {
  calme: ['night-vigil', 'burts-requiem', 'deep-tones', 'winter', 'lonely-mountain'],
  combat: [
    'the-enemy',
    'strength-of-the-titans',
    'behind-the-sword',
    'evil-incoming',
    'blood-eagle',
    'kings-trailer',
  ],
  boss: ['epic-boss-battle', 'epic-blockbuster', 'rulers-of-our-lands'],
  victoire: ['fanfare-x'],
  defaite: ['after-the-end'],
};

export const MOOD_NAMES: Readonly<Record<Mood, string>> = {
  calme: 'Entre les vagues, exploration',
  combat: 'Combat',
  boss: 'Boss',
  victoire: 'Victoire',
  defaite: 'Défaite',
};
