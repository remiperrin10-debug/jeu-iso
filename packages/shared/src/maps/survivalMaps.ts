/**
 * Cartes du mode survie : le fortin (fortMap.ts), le village, les ponts, la crypte et l'escalier.
 *
 * Chaque carte a une fiche (SurvivalMap) : zone à défendre, cœur, postes des gardes, pièges de
 * départ, ponts qu'on peut couper. Le reste du mode (vagues, intendant, IA) lit cette fiche.
 * Toutes ont 36 × 36 cases, quatre points d'arrivée (« vague-a » à « vague-d ») et les mêmes vagues.
 */
import type { MapDef } from '../grid/types.ts';
import type { GameState } from '../state/types.ts';
import {
  addDeck,
  addEnemy,
  addLight,
  addSpawn,
  createDraft,
  finalizeDraft,
  patchRect,
} from './builder.ts';
import type { CellPatch, MapDraft } from './builder.ts';
import {
  BENCH_X,
  CONVOY_BOTTOM,
  CONVOY_TOP,
  DECK,
  ROAD_H,
  ROAD_MAP,
  ROAD_W,
} from '../road/layout.ts';
import { FORT_CALTROPS, FORT_GUARDS, FORT_HEART, insideFort, withinFortWalls } from './fortMap.ts';

type XY = readonly [number, number];

export const SURVIVAL_MAP_IDS = ['escalier', 'fortin', 'village', 'ponts', 'crypte'] as const;
/** « route » : le convoi de Rogue Riders, à part des cartes que l'on défend. */
export type SurvivalMapId = (typeof SURVIVAL_MAP_IDS)[number] | 'route';

/** Pont qu'un défenseur peut couper (ses cases sont sur la couche 1). */
export interface CuttableBridge {
  id: string;
  name: string;
  cells: readonly XY[];
}

/**
 * Mécanisme de la carte, déclenché une fois par vague par un défenseur voisin (2 actions) : ses
 * cases sont fixes, amis et ennemis y sont touchés (combat/levers.ts).
 */
export interface MapLever {
  /** Identifiant de l'ouvrage posé sur la carte. */
  id: string;
  /** « Pousser la boule ». */
  action: string;
  /** « la boule de pierre ». */
  the: string;
  /** Ce qui s'abat : « Boule de pierre ». */
  name: string;
  cells: readonly XY[];
  dice: { count: number; sides: number; type: 'bludgeoning' | 'fire' };
  /** DD de Réflexes. */
  dc: number;
  /** Jet raté : à terre. */
  prone: boolean;
}

/** Passage muré : l'arrivée `spawn` ne sert qu'à partir de la vague `wave` (survival/passage.ts). */
export interface HiddenPassage {
  spawn: string;
  wave: number;
  /** « à l’ouest du grand palier ». */
  where: string;
}

export interface SurvivalMap {
  id: SurvivalMapId;
  name: string;
  summary: string;
  /** « Cœur du village »… */
  heartName: string;
  /** « le village », « du village », « au village ». */
  the: string;
  of: string;
  /** Texte de fin : « Le village a tenu ! ». */
  held: string;
  fallen: string;
  /** Hauteur du sol. */
  ground: number;
  /** À ciel ouvert : jour et brume possibles. */
  outdoor: boolean;
  heart: XY;
  guards: readonly XY[];
  caltrops: readonly XY[];
  bridges: readonly CuttableBridge[];
  levers?: readonly MapLever[];
  passage?: HiddenPassage;
  /** Recommandée pour débuter : plus facile à défendre. */
  gentle?: boolean;
  /**
   * Pression de l'ennemi (étape E) : multiplie le budget d'XP des vagues, à plein à partir de la 7e.
   * Réglée par simulation pour que l'ordinateur gagne 4 à 8 % des runs en danger moyen, sur chaque
   * carte (demande de Rémi, 22/12/2026) ; remesurée le 23/12/2026, quand une vague repoussée n'a plus
   * rendu que la moitié des PV perdus, puis le 25/12/2026, quand les gardes n'ont plus été en vente.
   */
  pressure: number;
  /** Zone tenue par les défenseurs (postes, retour après une vague). */
  inside: (p: { x: number; y: number }) => boolean;
  /** La même, bords compris. */
  walls: (p: { x: number; y: number }) => boolean;
}

const box =
  (x0: number, y0: number, x1: number, y1: number) =>
  (p: { x: number; y: number }): boolean =>
    p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;

/** Le trône, le grand palier et ses deux balcons. */
const onHeights = (p: { x: number; y: number }): boolean =>
  box(11, 3, 24, 9)(p) ||
  box(16, 10, 19, 11)(p) ||
  box(9, 12, 26, 14)(p) ||
  box(9, 15, 10, 20)(p) ||
  box(25, 15, 26, 20)(p);

export const SURVIVAL_MAPS: Readonly<Record<SurvivalMapId, SurvivalMap>> = {
  escalier: {
    id: 'escalier',
    name: 'L’Escalier des Rois',
    summary: 'Un grand escalier qui se resserre, sous vos balcons. Un mur cède à la vague 6.',
    heartName: 'Cœur du trône',
    the: 'le trône',
    of: 'du trône',
    held: 'Le trône a tenu !',
    fallen: 'Le trône est tombé',
    ground: 0,
    outdoor: false,
    heart: [17, 5],
    guards: [
      [18, 13],
      [25, 19],
      [10, 19],
    ],
    caltrops: [
      [15, 17],
      [20, 17],
      [16, 24],
      [19, 24],
    ],
    // Plus bas que les autres : carte des débuts (décision du 26/12/2026).
    pressure: 1.2,
    bridges: [],
    levers: [
      {
        id: 'boule',
        action: 'Pousser la boule',
        the: 'la boule de pierre',
        name: 'Boule de pierre',
        cells: rect(15, 15, 20, 27),
        dice: { count: 4, sides: 6, type: 'bludgeoning' },
        dc: 18,
        prone: true,
      },
      {
        id: 'lustre',
        action: 'Lâcher le lustre',
        the: 'le lustre',
        name: 'Lustre de fer',
        cells: rect(15, 19, 20, 22),
        dice: { count: 4, sides: 6, type: 'fire' },
        dc: 18,
        prone: false,
      },
    ],
    passage: { spawn: 'vague-d', wave: 6, where: 'à l’ouest du grand palier' },
    gentle: true,
    inside: onHeights,
    walls: (p) => box(8, 2, 27, 14)(p) || box(8, 15, 11, 21)(p) || box(24, 15, 27, 21)(p),
  },
  fortin: {
    id: 'fortin',
    name: 'Le fortin',
    summary: 'Palissade, douves, tours et donjon : on tient les murs.',
    heartName: 'Cœur du fortin',
    the: 'le fortin',
    of: 'du fortin',
    held: 'Le fortin a tenu !',
    fallen: 'Le fortin est tombé',
    ground: 1,
    outdoor: true,
    heart: FORT_HEART,
    guards: FORT_GUARDS,
    caltrops: FORT_CALTROPS,
    pressure: 1.6,
    bridges: [],
    inside: insideFort,
    walls: withinFortWalls,
  },
  village: {
    id: 'village',
    name: 'Le village assiégé',
    summary:
      'Pas d’enceinte : on tient les rues, les fenêtres et les toits. Le cœur est dans la chapelle.',
    heartName: 'Cœur du village',
    the: 'le village',
    of: 'du village',
    held: 'Le village a tenu !',
    fallen: 'Le village est tombé',
    ground: 1,
    outdoor: true,
    heart: [18, 15],
    guards: [
      [15, 21],
      [21, 21],
    ],
    caltrops: [
      [5, 20],
      [30, 21],
      [17, 6],
      [18, 28],
    ],
    pressure: 1.65,
    bridges: [],
    inside: box(8, 9, 27, 26),
    walls: box(7, 8, 28, 27),
  },
  ponts: {
    id: 'ponts',
    name: 'Les trois ponts',
    summary:
      'Un piton cerné par un ravin. Trois ponts à tenir, ou à couper ; poussez l’ennemi dans le vide.',
    heartName: 'Cœur du piton',
    the: 'le piton',
    of: 'du piton',
    held: 'Le piton a tenu !',
    fallen: 'Le piton est tombé',
    ground: 3,
    outdoor: true,
    heart: [17, 17],
    guards: [
      [21, 21],
      [14, 21],
    ],
    caltrops: [
      [17, 7],
      [28, 17],
      [28, 18],
      [7, 16],
    ],
    pressure: 2.28,
    bridges: [
      { id: 'nord', name: 'pont nord', cells: rect(17, 8, 17, 11) },
      { id: 'est', name: 'pont est', cells: rect(24, 17, 27, 18) },
      { id: 'ouest', name: 'pont ouest', cells: rect(8, 16, 11, 16) },
    ],
    inside: box(12, 12, 23, 23),
    walls: box(12, 12, 23, 23),
  },
  crypte: {
    id: 'crypte',
    name: 'La crypte',
    summary:
      'Sous terre, dans le noir : couloirs, salles et portes à fermer. Votre lumière compte.',
    heartName: 'Cœur de la crypte',
    the: 'la crypte',
    of: 'de la crypte',
    held: 'La crypte a tenu !',
    fallen: 'La crypte est tombée',
    ground: 1,
    outdoor: false,
    heart: [17, 17],
    guards: [
      [15, 14],
      [20, 21],
    ],
    caltrops: [
      [14, 9],
      [21, 9],
      [14, 26],
      [21, 26],
    ],
    pressure: 2.42,
    bridges: [],
    inside: box(12, 12, 23, 23),
    walls: box(11, 11, 24, 24),
  },
  route: {
    id: 'route',
    name: 'La Route',
    summary: 'Un convoi lancé à pleine allure, et les Cavaliers du Zénith tout autour.',
    heartName: 'Grand-Mère',
    the: 'le convoi',
    of: 'du convoi',
    held: 'Le convoi est passé !',
    fallen: 'Le convoi est tombé',
    ground: 2,
    outdoor: true,
    heart: [5, 9],
    guards: [
      [6, 9],
      [24, 9],
    ],
    caltrops: [],
    bridges: [],
    pressure: 1,
    inside: box(1, 8, ROAD_W - 1, 11),
    walls: box(1, 8, ROAD_W - 1, 11),
  },
};

function rect(x0: number, y0: number, x1: number, y1: number): XY[] {
  const out: XY[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
  return out;
}

export function isSurvivalMap(id: string): id is (typeof SURVIVAL_MAP_IDS)[number] {
  return (SURVIVAL_MAP_IDS as readonly string[]).includes(id);
}

/** Fiche de la carte de la run (les runs d'avant les nouvelles cartes : le fortin). */
export function survivalMapOf(s: GameState): SurvivalMap {
  return SURVIVAL_MAPS[s.survival?.mapId ?? 'fortin'];
}

// ---------------------------------------------------------------------------------------------
// Pièces communes
// ---------------------------------------------------------------------------------------------

const SIZE = 36;

function cell(d: MapDraft, x: number, y: number, patch: CellPatch): void {
  patchRect(d, x, y, x, y, patch);
}

/** Arbres, rochers et sous-bois dehors : blocs isolés, dessinés par le client. */
function trees(d: MapDraft, g: number, list: readonly XY[]): void {
  for (const [x, y] of list)
    cell(d, x, y, { z: Math.min(7, g + 4), walkable: false, decor: 'foliage' });
}
function rocks(d: MapDraft, g: number, list: readonly XY[]): void {
  for (const [x, y] of list) cell(d, x, y, { z: g + 1, walkable: false, decor: 'stone' });
}
function bushes(d: MapDraft, x0: number, y0: number, x1: number, y1: number): void {
  patchRect(d, x0, y0, x1, y1, { terrain: 'difficult', decor: 'foliage' });
}
function brazier(d: MapDraft, g: number, id: string, x: number, y: number): void {
  cell(d, x, y, { z: g + 1, walkable: false, decor: 'stone' });
  addLight(d, `brasero-${id}`, x, y, 20);
}

/**
 * Bâtiment : murs de 20 ft percés de fenêtres, une porte, un escalier contre le mur ouest qui mène
 * au toit-terrasse (15 ft), comme le donjon du fortin.
 */
function house(
  d: MapDraft,
  g: number,
  id: string,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  door: XY,
  windows: readonly XY[],
  decor: 'stone' | 'wood',
  doorTemplate = 'porte-maison',
): void {
  const stairs: XY[] = [
    [x0 + 1, y1 - 1],
    [x0 + 1, y1 - 2],
  ];
  for (const [x, y] of rect(x0, y0, x1, y1)) {
    if (x === x0 || x === x1 || y === y0 || y === y1) {
      cell(d, x, y, { z: g + 4, walkable: false, decor });
      continue;
    }
    cell(d, x, y, { decor: decor === 'stone' ? 'stone' : 'wood' });
    if (!stairs.some(([a, b]) => a === x && b === y)) addDeck(d, x, y, x, y, g + 3, 'wood');
  }
  stairs.forEach(([x, y], i) => cell(d, x, y, { z: g + 1 + i, stairs: true }));
  cell(d, door[0], door[1], { z: g, walkable: true, decor: 'wood' });
  addEnemy(d, `porte-${id}`, doorTemplate, 'fortin', door[0], door[1]);
  for (const [x, y] of windows) cell(d, x, y, { opening: 'window' });
}

function works(d: MapDraft, template: string, prefix: string, list: readonly XY[]): void {
  list.forEach(([x, y], i) => addEnemy(d, `${prefix}-${i + 1}`, template, 'fortin', x, y));
}

function defenders(d: MapDraft, id: SurvivalMapId, start: XY, spawns: readonly XY[]): void {
  const m = SURVIVAL_MAPS[id];
  addEnemy(d, 'coeur', 'coeur-fortin', 'fortin', m.heart[0], m.heart[1]);
  works(d, 'garde-fortin', 'garde', m.guards);
  addSpawn(d, 'depart', start[0], start[1]);
  spawns.forEach(([x, y], i) => addSpawn(d, `vague-${'abcd'[i] ?? 'a'}`, x, y));
}

// ---------------------------------------------------------------------------------------------
// Le village assiégé
// ---------------------------------------------------------------------------------------------

/**
 * Rogue Riders : la route est du vide (on ne marche pas dessus à cette allure). Seule Grand-Mère fait
 * partie de la carte : son corps au milieu, un marchepied de chaque côté, le siège des rênes
 * derrière. Les wagons et les chars s'y ajoutent (road/vehicles.ts).
 */
export function buildRoute(): MapDef {
  const d = createDraft(ROAD_MAP, ROAD_W, ROAD_H);
  patchRect(d, 0, 0, ROAD_W - 1, ROAD_H - 1, { z: 0, walkable: false, decor: 'chasm' });
  const deck: CellPatch = { z: DECK, walkable: true, decor: 'wood' };
  patchRect(d, 2, CONVOY_TOP, BENCH_X, CONVOY_BOTTOM, deck);
  patchRect(d, 1, 9, 4, 10, { z: DECK + 2, walkable: false, decor: 'rock' });
  cell(d, 5, 10, { z: DECK + 2, walkable: false, decor: 'rock' });
  const m = SURVIVAL_MAPS.route;
  addEnemy(d, 'coeur', 'grand-mere', 'fortin', m.heart[0], m.heart[1]);
  works(d, 'cocher', 'garde', [[BENCH_X, 9]]);
  addSpawn(d, 'depart', BENCH_X, 10);
  return finalizeDraft(d);
}

/**
 * Six maisons autour d'une chapelle, deux rues en croix. Des murets et des barricades ferment les
 * rues ; deux ruelles (est et ouest) restent ouvertes.
 */
export function buildVillage(): MapDef {
  const g = 1;
  const d = createDraft('village', SIZE, SIZE);
  patchRect(d, 0, 0, SIZE - 1, SIZE - 1, { z: g });
  d.ambient = 'dark';
  // Rues et place, pavées.
  patchRect(d, 0, 20, SIZE - 1, 21, { decor: 'stone' });
  patchRect(d, 17, 0, 18, 12, { decor: 'stone' });
  patchRect(d, 17, 19, 18, SIZE - 1, { decor: 'stone' });
  patchRect(d, 14, 19, 22, 23, { decor: 'stone' });
  patchRect(d, 13, 12, 13, 19, { decor: 'stone' });
  patchRect(d, 22, 12, 22, 19, { decor: 'stone' });
  patchRect(d, 13, 12, 22, 12, { decor: 'stone' });

  house(
    d,
    g,
    'chapelle',
    [15, 13, 21, 18],
    [18, 18],
    [
      [15, 15],
      [21, 15],
      [18, 13],
    ],
    'stone',
    'porte-chapelle',
  );
  house(
    d,
    g,
    'forge',
    [7, 8, 11, 12],
    [11, 10],
    [
      [7, 10],
      [9, 8],
      [9, 12],
    ],
    'wood',
  );
  house(
    d,
    g,
    'auberge',
    [24, 8, 28, 12],
    [24, 10],
    [
      [28, 10],
      [26, 8],
      [26, 12],
    ],
    'wood',
  );
  house(
    d,
    g,
    'moulin',
    [7, 23, 11, 27],
    [9, 23],
    [
      [7, 25],
      [9, 27],
      [11, 25],
    ],
    'wood',
  );
  house(
    d,
    g,
    'grange',
    [24, 23, 28, 27],
    [26, 23],
    [
      [28, 25],
      [26, 27],
      [24, 25],
    ],
    'wood',
  );
  house(
    d,
    g,
    'tisserand',
    [7, 15, 11, 18],
    [9, 18],
    [
      [7, 16],
      [9, 15],
    ],
    'wood',
  );
  house(
    d,
    g,
    'potier',
    [24, 15, 28, 18],
    [26, 18],
    [
      [28, 16],
      [26, 15],
    ],
    'wood',
  );

  // Murets de pierre (5 ft) entre les maisons ; barricades dans les rues.
  for (const [x0, y0, x1, y1] of [
    [12, 8, 16, 8],
    [19, 8, 23, 8],
    [12, 27, 16, 27],
    [19, 27, 23, 27],
    [7, 19, 7, 19],
    [7, 22, 7, 22],
    [28, 19, 28, 19],
    [28, 22, 28, 22],
  ] as const)
    patchRect(d, x0, y0, x1, y1, { z: g + 1, walkable: false, decor: 'ruin' });
  works(d, 'barricade', 'barricade', [
    [17, 8],
    [18, 8],
    [17, 27],
    [18, 27],
    [7, 20],
    [7, 21],
    [28, 20],
    [28, 21],
  ]);

  // Place : puits, caisses, braseros. Lampes dans la chapelle et deux maisons.
  cell(d, 20, 22, { z: g + 1, walkable: false, decor: 'stone' });
  for (const [x, y] of [
    [13, 10],
    [22, 25],
    [13, 25],
  ] as const)
    cell(d, x, y, { z: g + 1, walkable: false, decor: 'wood' });
  brazier(d, g, 'place-1', 15, 23);
  brazier(d, g, 'place-2', 21, 19);
  brazier(d, g, 'nord', 16, 10);
  brazier(d, g, 'sud', 19, 25);
  brazier(d, g, 'ouest', 5, 19);
  brazier(d, g, 'est', 30, 19);
  addLight(d, 'lampe-chapelle', 19, 15, 20);
  addLight(d, 'lampe-forge', 9, 10, 20);
  addLight(d, 'lampe-grange', 26, 25, 20);

  // Dehors : champs, bosquets, rochers.
  bushes(d, 1, 3, 4, 8);
  bushes(d, 30, 26, 34, 31);
  bushes(d, 22, 1, 27, 4);
  bushes(d, 6, 31, 12, 33);
  trees(d, g, [
    [2, 4],
    [4, 7],
    [23, 2],
    [26, 3],
    [31, 27],
    [33, 30],
    [7, 32],
    [11, 32],
    [33, 5],
    [2, 28],
  ]);
  rocks(d, g, [
    [12, 4],
    [31, 11],
    [4, 25],
    [23, 31],
  ]);
  patchRect(d, 30, 13, 33, 16, { terrain: 'difficult' });
  patchRect(d, 2, 13, 4, 16, { terrain: 'difficult' });
  defenders(
    d,
    'village',
    [18, 21],
    [
      [17, 2],
      [33, 20],
      [17, 33],
      [2, 21],
    ],
  );
  return finalizeDraft(d);
}

// ---------------------------------------------------------------------------------------------
// Les trois ponts
// ---------------------------------------------------------------------------------------------

/** Un piton (12 × 12) cerné par un ravin de 4 cases ; un donjon, deux plates-formes, trois ponts. */
export function buildPonts(): MapDef {
  const g = 3;
  const d = createDraft('ponts', SIZE, SIZE);
  patchRect(d, 0, 0, SIZE - 1, SIZE - 1, { z: g });
  d.ambient = 'dark';
  const chasm: CellPatch = { z: 0, walkable: false, decor: 'chasm', terrain: 'normal' };
  for (const [x, y] of rect(8, 8, 27, 27)) {
    if (x >= 12 && x <= 23 && y >= 12 && y <= 23) continue;
    cell(d, x, y, chasm);
  }
  // Bords irréguliers : coins du piton et avancées du vide.
  for (const [x, y] of [
    [12, 12],
    [23, 12],
    [12, 23],
    [23, 23],
    [7, 11],
    [7, 12],
    [7, 23],
    [28, 10],
    [28, 24],
    [28, 25],
    [12, 7],
    [22, 7],
    [23, 7],
    [14, 28],
    [15, 28],
    [21, 28],
  ] as const)
    cell(d, x, y, chasm);
  for (const b of SURVIVAL_MAPS.ponts.bridges)
    for (const [x, y] of b.cells) addDeck(d, x, y, x, y, g, 'wood');

  // Portes à la tête des ponts, un pan de palissade de chaque côté.
  works(d, 'porte-fortin', 'porte', [
    [17, 12],
    [23, 17],
    [23, 18],
    [12, 16],
  ]);
  works(d, 'palissade', 'palissade', [
    [15, 12],
    [16, 12],
    [18, 12],
    [19, 12],
    [23, 15],
    [23, 16],
    [23, 19],
    [23, 20],
    [12, 14],
    [12, 15],
    [12, 17],
    [12, 18],
  ]);
  house(
    d,
    g,
    'donjon',
    [15, 15, 19, 19],
    [17, 19],
    [
      [15, 17],
      [19, 17],
      [17, 15],
    ],
    'stone',
    'porte-donjon',
  );
  // Plates-formes de guet (10 ft), une marche chacune.
  patchRect(d, 21, 21, 22, 22, { z: g + 2, decor: 'stone' });
  cell(d, 20, 22, { z: g + 1, stairs: true, decor: 'stone' });
  patchRect(d, 13, 21, 14, 22, { z: g + 2, decor: 'stone' });
  cell(d, 15, 22, { z: g + 1, stairs: true, decor: 'stone' });
  brazier(d, g, 'piton-1', 21, 14);
  brazier(d, g, 'piton-2', 14, 19);
  brazier(d, g, 'pont-nord', 16, 6);
  brazier(d, g, 'pont-est', 29, 16);
  brazier(d, g, 'pont-ouest', 6, 15);
  addLight(d, 'lampe-donjon', 18, 16, 20);

  bushes(d, 1, 1, 6, 5);
  bushes(d, 29, 28, 34, 33);
  bushes(d, 28, 2, 33, 6);
  trees(d, g, [
    [2, 2],
    [5, 4],
    [30, 3],
    [33, 5],
    [30, 30],
    [33, 32],
    [3, 30],
    [6, 33],
    [10, 31],
    [24, 32],
    [33, 23],
    [2, 9],
  ]);
  rocks(d, g, [
    [11, 4],
    [23, 3],
    [31, 12],
    [4, 21],
    [13, 31],
    [20, 30],
  ]);
  defenders(
    d,
    'ponts',
    [17, 21],
    [
      [17, 2],
      [33, 17],
      [17, 33],
      [2, 16],
    ],
  );
  return finalizeDraft(d);
}

// ---------------------------------------------------------------------------------------------
// La crypte
// ---------------------------------------------------------------------------------------------

/** Tout est roche, sauf les salles : quatre caveaux aux coins, deux galeries, une grande salle. */
export function buildCrypte(): MapDef {
  const g = 1;
  const d = createDraft('crypte', SIZE, SIZE);
  d.ambient = 'dark';
  d.indoor = true;
  patchRect(d, 0, 0, SIZE - 1, SIZE - 1, { z: g + 2, walkable: false, decor: 'rock' });
  const dig = (x0: number, y0: number, x1: number, y1: number): void =>
    patchRect(d, x0, y0, x1, y1, { z: g, walkable: true, decor: 'stone' });
  // Caveaux des coins (arrivées) et grande salle.
  dig(2, 2, 9, 9);
  dig(26, 2, 33, 9);
  dig(2, 26, 9, 33);
  dig(26, 26, 33, 33);
  dig(12, 12, 23, 23);
  // Couloirs nord et sud, descentes vers la grande salle.
  dig(10, 5, 25, 6);
  dig(10, 29, 25, 30);
  dig(14, 7, 15, 10);
  dig(20, 7, 21, 10);
  dig(14, 25, 15, 28);
  dig(20, 25, 21, 28);
  // Galeries ouest et est, reliées aux caveaux.
  dig(3, 13, 7, 22);
  dig(28, 13, 32, 22);
  dig(4, 10, 5, 12);
  dig(4, 23, 5, 25);
  dig(30, 10, 31, 12);
  dig(30, 23, 31, 25);
  dig(8, 17, 10, 18);
  dig(25, 17, 27, 18);
  // Six portes de la grande salle.
  const doors: XY[] = [
    [14, 11],
    [21, 11],
    [14, 24],
    [21, 24],
    [11, 17],
    [24, 17],
  ];
  for (const [x, y] of doors) dig(x, y, x, y);
  works(d, 'porte-crypte', 'porte', doors);
  // Piliers, tombeaux, éboulis.
  for (const [x, y] of [
    [14, 14],
    [21, 14],
    [14, 21],
    [21, 21],
    [5, 17],
    [30, 18],
  ] as const)
    cell(d, x, y, { z: g + 2, walkable: false, decor: 'stone' });
  rocks(d, g, [
    [4, 4],
    [7, 7],
    [31, 4],
    [28, 7],
    [4, 31],
    [28, 31],
    [17, 30],
  ]);
  for (const [x, y] of [
    [12, 22],
    [23, 13],
    [3, 20],
    [32, 14],
  ] as const)
    cell(d, x, y, { z: g + 1, walkable: false, decor: 'wood' });
  patchRect(d, 16, 5, 18, 5, { terrain: 'difficult', decor: 'ruin' });
  patchRect(d, 18, 30, 19, 30, { terrain: 'difficult', decor: 'ruin' });
  brazier(d, g, 'salle-1', 15, 17);
  brazier(d, g, 'salle-2', 20, 18);
  addLight(d, 'lampe-ouest', 6, 15, 20);
  addLight(d, 'lampe-est', 29, 20, 20);
  addLight(d, 'lampe-nord', 18, 6, 15);
  addLight(d, 'lampe-sud', 17, 29, 15);
  defenders(
    d,
    'crypte',
    [18, 21],
    [
      [5, 6],
      [30, 6],
      [30, 29],
      [5, 29],
    ],
  );
  return finalizeDraft(d);
}

// ---------------------------------------------------------------------------------------------
// L'Escalier des Rois
// ---------------------------------------------------------------------------------------------

/**
 * Forteresse naine sous la montagne. Du bas (sud) vers le haut (nord) : la salle basse (0), une
 * volée large de 14 cases, le premier palier (10 ft), une volée de 8 cases sous deux balcons, le
 * grand palier (20 ft), quatre cases de marches, la porte et la salle du trône (25 ft). Les marches
 * sont en terrain difficile. À l'ouest, une galerie murée rejoint le grand palier.
 */
export function buildEscalier(): MapDef {
  const d = createDraft('escalier', SIZE, SIZE);
  d.ambient = 'dark';
  d.indoor = true;
  patchRect(d, 0, 0, SIZE - 1, SIZE - 1, { z: 7, walkable: false, decor: 'rock' });
  const dig = (z: number, x0: number, y0: number, x1: number, y1: number): void =>
    patchRect(d, x0, y0, x1, y1, { z, walkable: true, decor: 'stone' });
  const steps = (z: number, x0: number, y0: number, x1: number, y1: number): void =>
    patchRect(d, x0, y0, x1, y1, {
      z,
      walkable: true,
      decor: 'stone',
      stairs: true,
      terrain: 'difficult',
    });
  const wall = (z: number, x0: number, y0: number, x1: number, y1: number): void =>
    patchRect(d, x0, y0, x1, y1, { z, walkable: false, decor: 'stone' });

  dig(0, 2, 27, 33, 33);
  steps(1, 11, 25, 24, 26);
  steps(2, 11, 23, 24, 24);
  dig(2, 12, 19, 23, 22);
  steps(3, 14, 17, 21, 18);
  steps(4, 14, 15, 21, 16);
  dig(4, 9, 12, 26, 14);
  dig(4, 9, 15, 10, 20);
  dig(4, 25, 15, 26, 20);
  steps(5, 16, 11, 19, 11);
  dig(5, 17, 10, 18, 10);
  dig(5, 11, 3, 24, 9);
  // Galerie de l'ouest, éboulée par endroits.
  dig(4, 2, 7, 6, 16);
  dig(4, 7, 12, 8, 13);
  patchRect(d, 5, 10, 6, 11, { terrain: 'difficult', decor: 'ruin' });
  patchRect(d, 3, 14, 5, 14, { terrain: 'difficult', decor: 'ruin' });

  // Roche : deux niveaux au-dessus de la salle la plus proche (elle ne cache que ce qu'il faut).
  const open = d.ground.filter((c) => c?.walkable === true);
  for (const c of d.ground) {
    if (!c || c.walkable) continue;
    let near = Infinity;
    let z = 0;
    for (const o of open) {
      if (!o) continue;
      const far = Math.max(Math.abs(o.x - c.x), Math.abs(o.y - c.y));
      if (far < near || (far === near && o.z > z)) [near, z] = [far, o.z];
    }
    c.z = Math.min(7, z + 2);
  }
  // Limons de l'escalier et parapets des balcons (5 ft : on tire par-dessus).
  wall(4, 12, 15, 13, 18);
  wall(4, 22, 15, 23, 18);
  wall(5, 11, 15, 11, 21);
  wall(5, 24, 15, 24, 21);
  wall(5, 9, 21, 10, 21);
  wall(5, 25, 21, 26, 21);
  // Salle du trône : deux fenêtres de part et d'autre de la porte, estrade, piliers.
  for (const x of [16, 19])
    cell(d, x, 10, { z: 7, walkable: false, decor: 'stone', opening: 'window' });
  works(d, 'porte-trone', 'porte', [
    [17, 10],
    [18, 10],
  ]);
  cell(d, 17, 5, { z: 6, stairs: true });
  for (const [x, y] of [
    [14, 5],
    [21, 5],
    [14, 8],
    [21, 8],
  ] as const)
    wall(7, x, y, x, y);
  // Salle basse : une double rangée de colonnes brisées.
  for (const [x, y, z] of [
    [8, 29, 2],
    [8, 32, 1],
    [13, 30, 1],
    [22, 30, 2],
    [27, 29, 1],
    [27, 32, 2],
  ] as const)
    wall(z, x, y, x, y);
  patchRect(d, 4, 28, 6, 28, { terrain: 'difficult', decor: 'ruin' });
  patchRect(d, 29, 28, 31, 28, { terrain: 'difficult', decor: 'ruin' });

  works(d, 'barricade', 'barricade', [
    [14, 14],
    [15, 14],
    [20, 14],
    [21, 14],
  ]);
  addEnemy(d, 'boule', 'boule-pierre', 'fortin', 17, 14);
  addEnemy(d, 'lustre', 'treuil-lustre', 'fortin', 26, 20);
  works(d, 'mur-perce', 'passage', [
    [8, 12],
    [8, 13],
  ]);

  brazier(d, 5, 'trone-1', 12, 4);
  brazier(d, 5, 'trone-2', 23, 4);
  brazier(d, 4, 'palier-1', 12, 12);
  brazier(d, 4, 'palier-2', 23, 12);
  brazier(d, 2, 'marches-1', 12, 22);
  brazier(d, 2, 'marches-2', 23, 22);
  brazier(d, 0, 'bas-1', 10, 28);
  brazier(d, 0, 'bas-2', 25, 28);
  addLight(d, 'lampe-lustre', 17, 20, 20);
  addLight(d, 'lampe-galerie', 4, 9, 10);
  defenders(
    d,
    'escalier',
    [17, 13],
    [
      [3, 30],
      [18, 32],
      [32, 30],
      [4, 11],
    ],
  );
  return finalizeDraft(d);
}
