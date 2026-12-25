/**
 * Survie, 25/12/2026 : la carte de route. Entre deux vagues, l'équipe fait une sortie dans une
 * région tirée au hasard, puis rentre défendre. Le lieu visité décide de la prochaine vague (type,
 * danger, boss), de ce qu'on y gagne et si l'on croise un pacte. On ne voit que les lieux voisins
 * de ceux déjà visités ; plus loin, des rumeurs, puis la brume. Après chaque vague, l'ennemi brûle
 * un ou deux lieux (annoncés une vague à l'avance). Trois fragments, un par contrée, forment le
 * trésor légendaire de la région. Tout est inventé pour le jeu ; le principe d'exploration vient de
 * Renowned Explorers.
 *
 * Ici : les données et les règles pures (tirage, brume, prix des trajets). Les effets d'une sortie
 * sont dans outing.ts.
 */
import type { GameState } from '../state/types.ts';
import type { Danger, Threat } from './threats.ts';

export type PlaceKind =
  | 'autel'
  | 'marchand'
  | 'campement'
  | 'forge'
  | 'carriere'
  | 'hameau'
  | 'repaire'
  | 'tour'
  | 'bibliotheque'
  | 'caveau'
  | 'inconnu';

/** Ce qu'on entend dire d'un lieu trop lointain pour être vu : toujours vrai, jamais précis. */
export type Rumor = 'or' | 'gens' | 'savoir' | 'peril' | 'silence';

export const RUMORS: Readonly<Record<Rumor, string>> = {
  or: 'On y parle de richesses : un marchand, une carrière ou un caveau.',
  gens: 'On y a vu des feux : un hameau ou un campement.',
  savoir: 'On y parle de vieux métiers : une forge, une bibliothèque ou une tour.',
  peril: 'On évite d’en parler : un repaire ou un autel.',
  silence: 'Personne n’en est revenu pour en parler.',
};

export interface PlaceDef {
  name: string;
  /** Ce qu'on y trouve, montré avant de partir. */
  gain: string;
  rumor: Rumor;
}

export const PLACES: Readonly<Record<PlaceKind, PlaceDef>> = {
  autel: {
    name: 'Autel sombre',
    gain: 'Un pacte au choix parmi trois, que l’on peut refuser.',
    rumor: 'peril',
  },
  marchand: {
    name: 'Marchand ambulant',
    gain: 'Trois articles, dont des raretés, un tiers moins chers.',
    rumor: 'or',
  },
  campement: {
    name: 'Campement',
    gain: 'Se reposer, soigner les séquelles, ou veiller autour du feu.',
    rumor: 'gens',
  },
  forge: { name: 'Forge', gain: 'Une rune, ou le cœur renforcé.', rumor: 'savoir' },
  carriere: {
    name: 'Carrière',
    gain: 'Beaucoup de pièces de construction.',
    rumor: 'or',
  },
  hameau: {
    name: 'Hameau',
    gain: 'Des gardes, un renfort à moitié prix, ou des vivres.',
    rumor: 'gens',
  },
  repaire: {
    name: 'Repaire',
    gain: 'Une relique, mais ses maîtres se joignent à la vague.',
    rumor: 'peril',
  },
  tour: {
    name: 'Tour de guet',
    gain: 'Révèle les environs et affaiblit la prochaine vague.',
    rumor: 'savoir',
  },
  bibliotheque: {
    name: 'Bibliothèque',
    gain: 'Des parchemins, ou une étude qui inspire.',
    rumor: 'savoir',
  },
  caveau: {
    name: 'Caveau scellé',
    gain: 'Une relique et 60 po, avec une clé (ou beaucoup de force).',
    rumor: 'or',
  },
  inconnu: {
    name: 'Lieu inconnu',
    gain: 'Une surprise, bonne ou mauvaise.',
    rumor: 'silence',
  },
};

export type PlaceExtra = 'cle' | 'fragment' | 'vivres';

export const EXTRAS: Readonly<Record<PlaceExtra, string>> = {
  cle: 'Une clé de caveau',
  fragment: 'Un fragment du trésor légendaire',
  vivres: '2 provisions',
};

export interface RegionPlace {
  id: number;
  kind: PlaceKind;
  /** Position sur la carte dessinée (0 à 1000, 0 à 620). */
  x: number;
  y: number;
  /** Cercle : 1 près de la base, 3 aux confins. */
  ring: 1 | 2 | 3;
  land: 0 | 1 | 2;
  links: number[];
  danger: Danger;
  extra?: PlaceExtra;
  /** 0 : brume ; 1 : rumeur ; 2 : vu. */
  seen: 0 | 1 | 2;
  state?: 'visited' | 'burnt';
  /** L'ennemi y mettra le feu à la fin de la prochaine vague. */
  doomed?: boolean;
  /** La vague qui suivra une visite (rien avant un boss). */
  threat?: Threat;
}

export interface Region {
  /** Le lieu 0 est la base, toujours visitée. */
  places: RegionPlace[];
  /** Dernier lieu visité : le chemin reste ouvert jusque-là. */
  at: number;
  provisions: number;
  keys: number;
  fragments: number;
  /** Trésor légendaire de la région. */
  treasure: LegendId;
  /** Boss de chaque contrée, aux deux vagues de boss que couvre la région. */
  bosses: { wave: number; ids: [string, string, string] }[];
  /** Lieux visités pendant cette préparation (deux au plus). */
  legs: number;
  /** Lieu atteint, dont l'effet attend la fin de l'événement du chemin. */
  arriving?: boolean;
}

export const LANDS = [
  { name: 'Les Collines rouges', foes: 'gobelins, kobolds et orques' },
  { name: 'Le Bois des toiles', foes: 'bêtes, chauves-souris et trolls' },
  { name: 'Les Vieux Tombeaux', foes: 'morts-vivants et créatures de pierre' },
] as const;

/** Menaces que l'on croise surtout dans chaque contrée. */
export const LAND_THEMES: readonly (readonly string[])[] = [
  ['gobelins', 'kobolds', 'commando', 'orques', 'harpie', 'ogres', 'chef-ogre', 'collines'],
  ['meute', 'nuee', 'toiles', 'trolls', 'ailes', 'guerre-trolls', 'wyvernes'],
  ['squelettes', 'mage', 'pierre', 'geants-pierre', 'givre', 'forge'],
];

/** Boss que l'on attend dans chaque contrée ; les autres se répartissent au hasard. */
export const LAND_BOSSES: readonly (readonly string[])[] = [
  ['grotgar', 'warchief', 'morgash'],
  ['matriarche', 'karnoth', 'skarn', 'vorgul'],
  ['fossoyeur', 'vashara', 'hrimgar', 'surtha'],
];

// ---------------------------------------------------------------------------------------------
// Trésors légendaires
// ---------------------------------------------------------------------------------------------

export const LEGENDS = {
  couronne: {
    name: 'Couronne du premier roi',
    effect:
      'Au début de chaque vague, tous vos défenseurs ont 10 PV temporaires et +1 à l’attaque.',
  },
  cor: {
    name: 'Cor des trois vallées',
    effect: 'Chaque vague compte un cinquième d’ennemis en moins.',
  },
  egide: {
    name: 'Égide du cœur',
    effect: 'Au début de chaque vague, le cœur a 40 PV temporaires.',
  },
  etendard: {
    name: 'Étendard des morts',
    effect: 'Tous les ennemis arrivent effrayés 2.',
  },
  calice: {
    name: 'Calice de l’aube',
    effect: 'Au début de chaque vague, chaque héros a 2 points d’héroïsme de plus.',
  },
  cassette: {
    name: 'Cassette du roi marchand',
    effect: 'Chaque vague rapporte moitié plus d’or, et l’intendance vend un cinquième moins cher.',
  },
} as const;

export type LegendId = keyof typeof LEGENDS;

export function hasLegend(s: GameState, id: LegendId): boolean {
  return !!s.survival?.legends?.includes(id);
}

// ---------------------------------------------------------------------------------------------
// Tirage de la région
// ---------------------------------------------------------------------------------------------

type Die = (sides: number) => number;

export const PROVISIONS_START = 2;
export const PROVISIONS_MAX = 6;
/** Lieux par cercle. */
const RINGS = [6, 9, 15] as const;

function shuffle<T>(die: Die, list: readonly T[]): T[] {
  const left = [...list];
  const out: T[] = [];
  while (left.length > 0) out.push(...left.splice(die(left.length) - 1, 1));
  return out;
}

/** Lieux de chaque contrée : six partout, quatre qui changent. */
function drawKinds(die: Die): PlaceKind[][] {
  const base: PlaceKind[] = ['autel', 'repaire', 'marchand', 'campement', 'hameau', 'carriere'];
  // Caveaux dans deux contrées différentes ; le reste au hasard.
  const lands = shuffle(die, [0, 1, 2]);
  const rest = shuffle<PlaceKind>(die, [
    ...(['forge', 'forge', 'tour', 'tour', 'bibliotheque', 'bibliotheque'] as const),
    ...(['inconnu', 'inconnu', 'inconnu', 'inconnu'] as const),
  ]);
  return [0, 1, 2].map((land) => {
    const vault = lands.indexOf(land) < 2;
    return [...base, ...(vault ? (['caveau'] as const) : []), ...rest.splice(0, vault ? 3 : 4)];
  });
}

/** Les dix lieux d'une contrée, rangés : deux près de la base, trois plus loin, cinq aux confins. */
function settle(die: Die, kinds: readonly PlaceKind[]): PlaceKind[] {
  const far: PlaceKind[] = kinds.filter((k) => k === 'caveau');
  const wild = shuffle<PlaceKind>(
    die,
    kinds.filter((k) => k === 'autel' || k === 'repaire'),
  );
  const calm = shuffle(
    die,
    kinds.filter((k) => !far.includes(k) && !wild.includes(k)),
  );
  const near = calm.splice(0, 2);
  const mid = shuffle(die, [...wild.splice(0, 1), ...calm.splice(0, 2)]);
  return [...near, ...mid, ...shuffle(die, [...far, ...wild, ...calm])];
}

const DANGERS: Readonly<Record<1 | 2 | 3, readonly Danger[]>> = {
  1: [1, 2, 2],
  2: [1, 2, 2, 3],
  3: [2, 2, 3, 3],
};

const turn = (a: number): number => ((a % 360) + 360) % 360;
const gap = (a: number, b: number): number => {
  const d = Math.abs(turn(a) - turn(b));
  return Math.min(d, 360 - d);
};

/** Une région neuve : 30 lieux en trois contrées autour de la base. */
export function drawRegion(
  die: Die,
  treasures: readonly LegendId[],
  bosses: Region['bosses'],
): Region {
  const kinds = drawKinds(die).map((k) => settle(die, k));
  const places: RegionPlace[] = [
    {
      id: 0,
      kind: 'hameau',
      x: 500,
      y: 310,
      ring: 1,
      land: 0,
      links: [],
      danger: 1,
      seen: 2,
      state: 'visited',
    },
  ];
  const angles = [0];
  const link = (a: number, b: number): void => {
    if (a === b || places[a]?.links.includes(b)) return;
    places[a]?.links.push(b);
    places[b]?.links.push(a);
  };
  RINGS.forEach((count, r) => {
    const ring = (r + 1) as 1 | 2 | 3;
    const first = places.length;
    const perLand = count / 3;
    for (let k = 0; k < count; k++) {
      const land = Math.floor(k / perLand) as 0 | 1 | 2;
      const step = 360 / count;
      const angle = -150 + (k + 0.5) * step + (die(100) / 100 - 0.5) * step * 0.35;
      const reach = [0.36, 0.66, 0.96][r]! + (die(100) / 100 - 0.5) * 0.07;
      const rad = (angle * Math.PI) / 180;
      const id = places.length;
      const nth = [0, 2, 5][r]! + (k % perLand);
      places.push({
        id,
        kind: kinds[land]?.[nth] ?? 'inconnu',
        x: Math.round(500 + Math.cos(rad) * reach * 440),
        y: Math.round(310 + Math.sin(rad) * reach * 262),
        ring,
        land,
        links: [],
        danger: DANGERS[ring][die(DANGERS[ring].length) - 1] ?? 2,
        seen: 0,
      });
      angles.push(angle);
    }
    // Un chemin vers l'intérieur pour chacun, puis des traverses, dont un tiers manque.
    for (let id = first; id < places.length; id++) {
      if (ring === 1) link(0, id);
      else {
        const inner = places.filter((p) => p.ring === ring - 1 && p.id !== 0);
        const near = [...inner].sort(
          (a, b) => gap(angles[a.id]!, angles[id]!) - gap(angles[b.id]!, angles[id]!),
        );
        if (near[0]) link(near[0].id, id);
      }
      if (die(3) > 1) link(id, id + 1 < places.length ? id + 1 : first);
    }
  });
  // Trouvailles : un fragment par contrée, deux clés, quatre sacs de vivres.
  const free = (p: RegionPlace): boolean => p.id > 0 && !p.extra && p.kind !== 'caveau';
  const put = (extra: PlaceExtra, fits: (p: RegionPlace) => boolean): number | undefined => {
    const list = places.filter((p) => free(p) && fits(p));
    const p = list[die(Math.max(1, list.length)) - 1];
    if (p) p.extra = extra;
    return p?.land;
  };
  for (const land of [0, 1, 2]) put('fragment', (p) => p.land === land && p.ring > 1);
  const once = put('cle', (p) => p.ring > 1);
  put('cle', (p) => p.ring > 1 && p.land !== once);
  for (let i = 0; i < 4; i++) put('vivres', () => true);
  const region: Region = {
    places,
    at: 0,
    provisions: PROVISIONS_START,
    keys: 0,
    fragments: 0,
    treasure: treasures[die(treasures.length) - 1] ?? 'cor',
    bosses,
    legs: 0,
  };
  look(region);
  return region;
}

// ---------------------------------------------------------------------------------------------
// Brume, trajets, feu
// ---------------------------------------------------------------------------------------------

export const placeOf = (r: Region, id: number): RegionPlace | undefined => r.places[id];

/** Lieu que l'on peut encore visiter. */
export const isOpen = (p: RegionPlace): boolean => !p.state;

/** Ce que l'on voit depuis les lieux visités : les voisins, et une rumeur sur les leurs. */
export function look(r: Region): void {
  for (const p of r.places) {
    if (p.state !== 'visited') continue;
    for (const id of p.links) reveal(r, id, 1);
  }
}

/** Dévoile ce lieu et ses environs, à `steps` pas ; juste après, des rumeurs. */
export function reveal(r: Region, from: number, steps: number): void {
  const far = distances(r, from, () => true);
  for (const p of r.places) {
    const d = far.get(p.id);
    if (d === undefined) continue;
    if (d < steps) p.seen = 2;
    else if (d === steps && p.seen === 0) p.seen = 1;
  }
}

function distances(
  r: Region,
  from: number,
  passes: (p: RegionPlace) => boolean,
): Map<number, number> {
  const out = new Map([[from, 0]]);
  const queue = [from];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    const p = placeOf(r, id);
    if (!p || (id !== from && !passes(p))) continue;
    for (const n of p.links)
      if (!out.has(n)) {
        out.set(n, (out.get(id) ?? 0) + 1);
        queue.push(n);
      }
  }
  return out;
}

/** Une sortie compte au plus deux lieux ; le second se paie double. */
export const MAX_LEGS = 2;
export const SECOND_LEG = 2;

/**
 * Prix en provisions de chaque lieu accessible. Le premier pas d'une sortie est gratuit ; repasser
 * par un lieu visité ou brûlé coûte une provision. Le second lieu de la même sortie coûte deux
 * provisions par pas. Il reste toujours une destination pour le premier lieu : la moins chère se
 * fait avec ce que l'on a.
 */
export function travelCosts(r: Region): Map<number, number> {
  const out = new Map<number, number>();
  if (r.legs >= MAX_LEGS) return out;
  const far = distances(r, r.at, (p) => !isOpen(p));
  for (const [id, d] of far) {
    const p = placeOf(r, id);
    if (!p || !isOpen(p) || d < 1) continue;
    out.set(id, r.legs === 0 ? d - 1 : d * SECOND_LEG);
  }
  if (r.legs === 0 && out.size > 0) {
    const least = Math.min(...out.values());
    if (least > r.provisions)
      for (const [id, cost] of out) if (cost === least) out.set(id, r.provisions);
  }
  return out;
}

/** Destinations que l'on peut payer. */
export function destinations(r: Region): number[] {
  return [...travelCosts(r)].filter(([, cost]) => cost <= r.provisions).map(([id]) => id);
}

/** Boss qui viendrait si la prochaine vague en est une, selon la contrée. */
export function landBoss(r: Region, land: number, wave: number): string | null {
  return r.bosses.find((b) => b.wave === wave)?.ids[land] ?? null;
}

/** Lieux brûlés à la fin de la vague `wave`. */
export function firesAt(wave: number): number {
  const w = ((wave - 1) % 10) + 1;
  return w < 2 ? 0 : w < 5 ? 1 : 2;
}

/** Fin de vague : les lieux annoncés brûlent, les suivants sont annoncés. */
export function spreadFire(r: Region, die: Die, wave: number): RegionPlace[] {
  const burnt = r.places.filter((p) => p.doomed && isOpen(p));
  for (const p of burnt) p.state = 'burnt';
  for (const p of r.places) delete p.doomed;
  // Des confins vers la base ; un fragment n'est menacé qu'à partir de la 6e vague de la région.
  const late = (wave % 10) + 1 >= 6;
  for (let i = 0; i < firesAt(wave + 1); i++) {
    const pool = r.places
      .filter((p) => isOpen(p) && !p.doomed && (late || p.extra !== 'fragment'))
      .flatMap((p) => Array.from({ length: p.ring }, () => p));
    const p = pool[die(Math.max(1, pool.length)) - 1];
    if (p) p.doomed = true;
  }
  return burnt;
}
