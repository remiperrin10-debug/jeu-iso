/**
 * Musiques (public/sons/musique) : quelle ambiance joue quoi, et qui les a composées. Sauf mention
 * contraire, elles viennent de freepd.com, sous licence CC0 (sans obligation de citer).
 */
export interface Track {
  title: string;
  /** null : le fichier ne dit pas qui l'a composée. */
  author: string | null;
  /** Licence CC BY 4.0 : l'auteur doit être cité, avec son site (écran Crédits). */
  site?: string;
}

export const TRACKS = {
  'song-of-the-forge': {
    title: 'Song Of The Forge',
    author: 'Scott Buckley',
    site: 'www.scottbuckley.com.au',
  },
  'dark-lands': {
    title: 'Dark Lands',
    author: 'Alexandr Zhelanov',
    site: 'www.youtube.com/@AlexandrZhelanovsMusic',
  },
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
  'the-abyss': { title: 'The Abyss', author: 'Alexander Nakarada' },
  'ghost-town': { title: 'Ghost Town', author: 'Rafael Krux' },
  'creepy-hallow': { title: 'Creepy Hallow', author: 'Alexander Nakarada' },
  'mysterious-lights': { title: 'Mysterious Lights', author: 'Bryan Teoh' },
  'dreams-of-vain': { title: 'Dreams of Vain', author: 'Rafael Krux' },
  'fanfare-x': { title: 'Fanfare X', author: 'Alexander Nakarada' },
  'after-the-end': { title: 'After the End', author: 'Rafael Krux' },
} as const satisfies Record<string, Track>;

export type TrackId = keyof typeof TRACKS;

/**
 * Ambiances : menus (accueil, choix du Capitaine et des Riders), calme entre les vagues et en
 * exploration, conversations qui ont leur musique, puis combat, boss, fin de run.
 */
export type Mood =
  'menu' | 'calme' | 'palabre' | 'noir' | 'coeur' | 'combat' | 'boss' | 'victoire' | 'defaite';

export const PLAYLISTS: Readonly<Record<Mood, readonly TrackId[]>> = {
  // Jouées dans l'ordre, et toujours depuis la première (choix de Rémi).
  menu: ['song-of-the-forge', 'dark-lands'],
  calme: ['night-vigil', 'burts-requiem', 'deep-tones', 'winter', 'lonely-mountain'],
  palabre: ['the-abyss', 'ghost-town'],
  noir: ['creepy-hallow'],
  coeur: ['mysterious-lights', 'dreams-of-vain'],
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
  menu: 'Accueil et préparatifs',
  calme: 'Entre les vagues, exploration',
  palabre: 'Palabres avec Monseigneur Midi et les siens',
  noir: 'La nuit, le bord du noir',
  coeur: 'Confidences',
  combat: 'Combat',
  boss: 'Boss',
  victoire: 'Victoire',
  defaite: 'Défaite',
};
