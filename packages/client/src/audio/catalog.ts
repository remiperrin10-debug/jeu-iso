/**
 * Bruitages du jeu : un fichier public/sons/<nom>.mp3, ou <nom>-1.mp3, <nom>-2.mp3… quand il y a
 * plusieurs variantes. Fabriqués par tools/assets/sons.py à partir de collections CC0.
 */

/** Nombre de variantes, tirées au hasard sans jouer deux fois de suite la même. */
export const VARIANTS = {
  elan: 3,
  'elan-lourd': 2,
  arc: 2,
  lame: 3,
  masse: 3,
  perce: 2,
  fleche: 2,
  morsure: 2,
  os: 2,
  pierre: 2,
  bois: 3,
  pare: 3,
  'mort-humain': 2,
  'mort-gobelin': 2,
  'mort-orque': 2,
  'mort-bete': 2,
  'pas-herbe': 4,
  'pas-pierre': 3,
  'pas-bois': 3,
  'pas-eau': 2,
  'pas-lourd': 2,
  roues: 2,
  ailes: 2,
} as const;

/** Sons en un seul exemplaire. */
export const SINGLES = [
  // Coups et corps
  'critique',
  'bouclier',
  'mort-insecte',
  'mort-os',
  'mort-zombie',
  'mort-pierre',
  'mort-monstre',
  'mort-engin',
  'evanoui',
  'heros-tombe',
  'chute',
  // Ouvrages et engins
  'porte-ouvre',
  'porte-ferme',
  'ouvrage-detruit',
  'coeur-touche',
  'coeur-detruit',
  'herse',
  'pont-coupe',
  'echelle',
  'baliste',
  'catapulte',
  'rocher',
  'belier',
  'huile',
  'piege',
  'construire',
  'reparer',
  'demonter',
  // Magie
  'incante-arcane',
  'incante-sacre',
  'incante-ombre',
  'trait',
  'sort-arcane',
  'sort-feu',
  'sort-feu-gros',
  'sort-feu-souffle',
  'sort-glace',
  'sort-foudre',
  'sort-foudre-gros',
  'sort-acide',
  'sort-sacre',
  'sort-ombre',
  'sort-onde',
  'sort-nature',
  'sort-griffes',
  'sort-roche',
  'bienfait',
  'soin',
  'convocation-mort',
  'convocation-bete',
  'convocation-element',
  'fumee',
  // Boss
  'boss-grotgar',
  'boss-fossoyeur',
  'boss-vashara',
  'boss-karnoth',
  'boss-matriarche',
  // Moments de la partie
  'cor-vague',
  'vague-finie',
  'combat',
  'boss-arrive',
  'presage',
  'niveau',
  'relique',
  'pacte',
  'evenement',
  'quete',
  'tour',
  'reaction',
  // Interface
  'ui-clic',
  'de-roule',
  'de-pose',
  'de-vingt',
  'de-un',
  'roue-cran',
  'xp',
  'ui-page',
  'ui-livre',
  'ui-sac',
  'ui-or',
  'ui-or-gros',
  'ui-refus',
  'ui-equiper',
  'ui-objet',
  'ui-potion',
  'coffre',
] as const;

export type SoundName = keyof typeof VARIANTS | (typeof SINGLES)[number];

/** Fichiers d'un son (sans l'extension). */
export function filesOf(name: SoundName): string[] {
  const n = (VARIANTS as Readonly<Record<string, number>>)[name];
  return n ? Array.from({ length: n }, (_, i) => `${name}-${i + 1}`) : [name];
}

export const ALL_FILES: readonly string[] = [
  ...(Object.keys(VARIANTS) as SoundName[]),
  ...SINGLES,
].flatMap(filesOf);
