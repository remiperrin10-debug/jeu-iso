/**
 * Rogue Riders : douze objets uniques, un seul exemplaire chacun. On les prend aux élites et aux boss.
 * Ils servent au convoi entier et ne se portent pas. Inventions du jeu.
 */
export type FindId =
  | 'nappe'
  | 'cartes'
  | 'mangonneau'
  | 'montres'
  | 'tambour'
  | 'baguettes'
  | 'chat'
  | 'marmite'
  | 'tampon'
  | 'barriere'
  | 'masque'
  | 'sermon';

export interface Find {
  id: FindId;
  name: string;
  effect: string;
}

const f = (id: FindId, name: string, effect: string): Find => ({ id, name, effect });

export const FINDS: readonly Find[] = [
  f(
    'nappe',
    'La nappe de Rosalie',
    'Le premier ennemi qui aborde le convoi, à chaque round, tombe à terre.',
  ),
  f('cartes', 'Les cartes de Rosalie', 'Un cran d’avance de plus après chaque combat gagné.'),
  f(
    'mangonneau',
    'Le mangonneau de l’Horloger',
    'Au round 2, un pot tombe sur leur char le plus chargé : 4d6 au char et à chacun à bord, Réflexes pour la moitié.',
  ),
  f(
    'montres',
    'Les vingt-deux montres',
    'Au premier round, votre Capitaine et vos Riders ont une action de plus.',
  ),
  f(
    'tambour',
    'Le tambour de Cadence',
    '« Tenir droit » donne +1 de plus aux attaques des vôtres sur le convoi.',
  ),
  f(
    'baguettes',
    'Les baguettes de Cadence',
    'Répéter un ordre deux rounds de suite ne le rend plus difficile.',
  ),
  f(
    'chat',
    'Le chat des Brandon',
    'Une fois par combat, le premier des vôtres qui tombe sur la route est repêché à l’arrière, sans rien dépenser.',
  ),
  f(
    'marmite',
    'La marmite des Brandon',
    '12 PV rendus à chacun, Grand-Mère comprise, après chaque combat gagné.',
  ),
  f(
    'tampon',
    'Le tampon de la Douane',
    'Tout ce qui se paie en po coûte un quart de moins, et chaque wagon 2 pièces de moins.',
  ),
  f('barriere', 'La barrière de péage', 'Frein réussi : 3d8 à chaque char emporté vers l’avant.'),
  f('masque', 'Le masque de Midi', 'Votre Capitaine a +1 à la CA.'),
  f(
    'sermon',
    'Le dernier sermon',
    'À chaque combat, les deux premières Mèches allumées n’osent pas sauter.',
  ),
];
export const findById = (id: string | undefined): Find | undefined =>
  FINDS.find((x) => x.id === id);
