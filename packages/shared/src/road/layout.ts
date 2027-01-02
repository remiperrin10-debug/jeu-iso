/**
 * Rogue Riders : véhicules. Un véhicule est un morceau de carte qui bouge : ses cases s'ajoutent à la
 * route (du vide) et emportent ce qui se trouve dessus. `roadIndex` compose la carte du moment.
 * (Aucune règle ici : les cartes et le monde lisent ce fichier.)
 */
import { isPilot } from '../data/roadPilots.ts';
import { WAGONS } from '../data/wagons.ts';
import { indexMap } from '../grid/mapIndex.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Cell, CellDecor } from '../grid/types.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
import { groundCell } from './ground.ts';
import type {
  ChariotKind,
  RoadLane,
  RoadScene,
  RoadSide,
  RoadVehicle,
  WagonKind,
} from './types.ts';

export const ROAD_MAP = 'route';
/** Là où attendent ceux qui sont tombés jusqu'à la fin du combat. */
export const ROADSIDE = 'poussiere';
/**
 * Sur le dos de Grand-Mère : le pilote la chevauche (Rémi, 28/12/2026). Une carte à lui, faite
 * comme la route : il joue son tour et tient les rênes, mais rien ne l'atteint ni ne le vise.
 */
export const BEASTBACK = 'grand-mere';
export const isRiding = (c: Pick<Creature, 'mapId'>): boolean => c.mapId === BEASTBACK;

/** Assez long pour six wagons et un char derrière. */
export const ROAD_W = 58;
export const ROAD_H = 20;
/** Hauteur des planchers (niveaux de 5 ft). */
export const DECK = 2;
/** Convoi : rangées 8 à 11. */
export const CONVOY_TOP = 8;
export const CONVOY_BOTTOM = 11;
/** Le siège des rênes, juste derrière Grand-Mère. */
export const BENCH_X = 6;

/** Positions le long du convoi : Grand-Mère, Plateau, Dortoir, Tour, puis la queue. */
export const SLOTS: readonly number[] = [2, 8, 15, 22, 29];
export const slotsOf = (s: Pick<GameState, 'road'>): readonly number[] => s.road?.slots ?? SLOTS;
export const slotX = (s: Pick<GameState, 'road'>, slot: number): number => slotsOf(s)[slot] ?? 0;
export const lastSlot = (s: Pick<GameState, 'road'>): number => slotsOf(s).length - 1;

/** Dessin d'un véhicule : une lettre par case. */
const PLANS: Readonly<Record<WagonKind | ChariotKind, readonly string[]>> = {
  // . plancher ; o caisse ; # paroi ; = paroi percée d'une fenêtre ; / marche ; ^ plate-forme ;
  // + attelage ; espace : le vide.
  plateau: ['....o.', '......', '......', '.o....'],
  dortoir: [' #=##=#', '+......', '+......', ' #=##=#'],
  tour: [' ......', '+./^^^.', '+..^^^.', ' ......'],
  // s foyer de pierre ; g plantes ; T cuve ; S pierre ; w vitrail ; = barreaux
  forge: [' .ss...', '+......', '+....o.', ' ......'],
  serre: [' gg.gg.', '+......', '+......', ' gg.gg.'],
  citerne: [' ......', '+.TTT..', '+.TTT..', ' ......'],
  chapelle: [' Sw..wS', '+......', '+......', ' Sw..wS'],
  cage: [' ......', '+.=..=.', '+.=..=.', ' ......'],
  // B lest de pierre, au milieu.
  belier: [' ......', '+..ss..', '+..ss..', ' ......'],
  catapulte: [' .....o', '+......', '+......', ' o.....'],
  char: ['....', '....'],
  lourd: ['.....', '.....', '.....'],
  chaire: ['.....', './^^.', '.....'],
  batterie: ['.....', '.oo..', '.....'],
  guepe: ['...', '...'],
  // h encolure ; r selle. Rien à peindre : render/roadView.ts dessine la bête et la moto.
  cheval: ['hr'],
  sidecar: ['bb', 'bb'],
  // Convoi ennemi : un attelage au milieu, des caisses pour s'abriter.
  fourgon: [' ...o..', '+......', ' .o....'],
};

export const isWagon = (v: Pick<RoadVehicle, 'kind'>): boolean => v.kind in WAGONS;

export const vehicleSize = (kind: RoadVehicle['kind']): { w: number; h: number } => ({
  w: PLANS[kind][0]?.length ?? 0,
  h: PLANS[kind].length,
});

const GLYPHS: Readonly<Record<string, Partial<Cell> & { decor: CellDecor }>> = {
  '.': { z: DECK, walkable: true, decor: 'wood' },
  '+': { z: DECK, walkable: true, decor: 'wood' },
  o: { z: DECK + 1, walkable: false, decor: 'wood' },
  // À claire-voie : on voit au travers, et l'on s'abrite derrière.
  '#': { z: DECK + 2, walkable: false, decor: 'wood', opening: 'window' },
  '=': { z: DECK + 2, walkable: false, decor: 'wood', opening: 'window' },
  s: { z: DECK + 1, walkable: false, decor: 'stone' },
  // Des plantes, mais taillées bas : elles abritent sans masquer (elles gênaient vos propres tireurs).
  g: { z: DECK + 1, walkable: false, decor: 'foliage', trimmed: true },
  T: { z: DECK + 2, walkable: false, decor: 'water' },
  S: { z: DECK + 2, walkable: false, decor: 'stone' },
  w: { z: DECK + 2, walkable: false, decor: 'stone', opening: 'window' },
  '/': { z: DECK + 1, walkable: true, stairs: true, decor: 'wood' },
  '^': { z: DECK + 2, walkable: true, decor: 'wood' },
  h: { z: DECK, walkable: true, decor: 'bare' },
  b: { z: DECK, walkable: true, decor: 'bare' },
  r: { z: DECK + 1, walkable: true, decor: 'bare' },
};

/** Cases des planches d'un char accroché : deux, dans l'intervalle. */
export function plankCells(v: RoadVehicle): { x: number; y: number }[] {
  if (!v.hooked || !v.side) return [];
  const y = v.side === 'north' ? CONVOY_TOP - 1 : CONVOY_BOTTOM + 1;
  return [
    { x: v.x + 1, y },
    { x: v.x + 2, y },
  ];
}

/** Cases d'un véhicule là où il se trouve. */
export function vehicleCells(v: RoadVehicle): Cell[] {
  const out: Cell[] = [];
  PLANS[v.kind].forEach((row, dy) => {
    [...row].forEach((glyph, dx) => {
      const g = GLYPHS[glyph];
      if (!g) return;
      out.push({
        x: v.x + dx,
        y: v.y + dy,
        layer: 0,
        z: DECK,
        walkable: true,
        terrain: 'normal',
        stairs: false,
        ...g,
      });
    });
  });
  for (const p of plankCells(v))
    out.push({
      ...p,
      layer: 0,
      z: DECK,
      walkable: true,
      terrain: 'normal',
      stairs: false,
      decor: 'wood',
    });
  return out;
}

/** Ordonnée d'un char de cette hauteur sur cette bande. */
export function laneY(kind: ChariotKind, side: RoadSide, lane: RoadLane): number {
  const { h } = vehicleSize(kind);
  // Un cavalier se faufile entre les chars collés au convoi et ceux du large.
  if (kind === 'cheval' && lane === 'far') return side === 'north' ? 3 : 16;
  if (side === 'north') return lane === 'near' ? CONVOY_TOP - 1 - h : 3 - h;
  return lane === 'near' ? CONVOY_BOTTOM + 2 : 17;
}

const rectOf = (v: RoadVehicle): { x0: number; y0: number; x1: number; y1: number } => {
  const { w, h } = vehicleSize(v.kind);
  return { x0: v.x, y0: v.y, x1: v.x + w - 1, y1: v.y + h - 1 };
};

/** La place est-elle libre pour ce véhicule ? */
export function roomFor(s: GameState, v: RoadVehicle, x: number, y: number): boolean {
  const a = rectOf({ ...v, x, y });
  return !(s.road?.vehicles ?? []).some((o) => {
    if (o.id === v.id || isWagon(o)) return false;
    const b = rectOf(o);
    return a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
  });
}

export function vehicleAt(
  s: Pick<GameState, 'road'>,
  p: { x: number; y: number },
): RoadVehicle | undefined {
  return s.road?.vehicles.find((v) => {
    const r = rectOf(v);
    return (
      (p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1) ||
      plankCells(v).some((c) => c.x === p.x && c.y === p.y)
    );
  });
}

/** Qui se trouve à bord. */
export function ridersOf(s: GameState, v: RoadVehicle): Creature[] {
  return s.creatures.filter((c) => c.mapId === ROAD_MAP && !c.dead && vehicleAt(s, c.pos) === v);
}

/** Sur le convoi (Grand-Mère comprise). */
export const onConvoy = (p: { x: number; y: number }): boolean =>
  p.y >= CONVOY_TOP && p.y <= CONVOY_BOTTOM;

/** Au siège des rênes. */
export const onBench = (p: { x: number; y: number }): boolean =>
  p.x === BENCH_X && p.y >= CONVOY_TOP && p.y <= CONVOY_BOTTOM;

/** L'allié qui tient les rênes : c'est le joueur qui choisit ce qu'il tente. */
export const pilotOf = (s: GameState): Creature | undefined =>
  s.road
    ? s.creatures
        .filter((c) => c.npcAlly && c.side === 'party' && canAct(c))
        .filter((c) => isRiding(c) || (c.mapId === ROAD_MAP && onBench(c.pos)))
        .sort((a, b) => Number(isPilot(b.templateId)) - Number(isPilot(a.templateId)))[0]
    : undefined;

/** Au pilote de jouer, et il attend un ordre : la partie s'arrête jusqu'au choix du joueur. */
export function awaitsOrder(s: GameState): Creature | null {
  const { road, combat } = s;
  if (road?.step !== 'chase' || road.scene || !combat || combat.outcome || combat.actionsLeft < 1)
    return null;
  const c = pilotOf(s);
  return c && c.id === combat.activeId && !c.prone && road.order?.round !== combat.round ? c : null;
}

export const wagonsOf = (s: GameState): RoadVehicle[] =>
  (s.road?.vehicles ?? []).filter(isWagon).sort((a, b) => a.x - b.x);

/** Les chars ennemis. */
export const chariotsOf = (s: GameState): RoadVehicle[] =>
  (s.road?.vehicles ?? []).filter((v) => !isWagon(v) && !v.own);
/** Votre char, s'il roule. */
export const buggyOf = (s: Pick<GameState, 'road'>): RoadVehicle | undefined =>
  s.road?.vehicles.find((v) => v.own && v.kind === 'guepe');
/** Le cheval de votre championne, s'il est lancé. */
export const steedOf = (s: Pick<GameState, 'road'>): RoadVehicle | undefined =>
  s.road?.vehicles.find((v) => v.own && v.kind === 'cheval');
/** Là où sont les vôtres : le convoi, ou votre char. */
export const onOurs = (s: Pick<GameState, 'road'>, p: { x: number; y: number }): boolean => {
  return onConvoy(p) || !!vehicleAt(s, p)?.own;
};

/** Le wagon (ou Grand-Mère : undefined) à hauteur de cette position. */
export function wagonAtSlot(s: GameState, slot: number): RoadVehicle | undefined {
  const x = slotX(s, slot) + 1;
  return wagonsOf(s).find((w) => x >= w.x && x < w.x + vehicleSize(w.kind).w);
}

/** « de la Tour », « de la queue du convoi ». */
export function slotName(s: GameState, slot: number): string {
  if (slot === 0) return 'de Grand-Mère';
  const w = wagonAtSlot(s, slot);
  return w ? WAGONS[w.kind as WagonKind].of : 'de la queue du convoi';
}

/** Le wagon de cette sorte, s'il roule encore et n'est pas brisé : ses effets jouent. */
export const working = (s: GameState, kind: WagonKind): RoadVehicle | undefined =>
  s.road?.vehicles.find((v) => v.kind === kind && v.hp > 0);

/** Abscisses du convoi rangé dans cet ordre, et positions des chars à côté. */
export function convoyLayout(kinds: readonly WagonKind[]): { xs: number[]; slots: number[] } {
  const xs: number[] = [];
  const slots = [2];
  let x = BENCH_X + 1;
  for (const kind of kinds) {
    const { w } = vehicleSize(kind);
    xs.push(x);
    slots.push(x + Math.round((w - 4) / 2));
    x += w;
  }
  slots.push(x + 2);
  return { xs, slots };
}

/** Le conducteur de ce char tient-il encore les rênes ? */
export function driverOf(s: GameState, v: RoadVehicle): Creature | undefined {
  return s.creatures.find(
    (c) => c.id === v.driverId && !c.dead && c.hp > 0 && vehicleAt(s, c.pos) === v,
  );
}

/** La première colonne après le dernier wagon. */
const endOf = (wagons: readonly RoadVehicle[]): number => {
  const tail = wagons.at(-1);
  return tail ? tail.x + vehicleSize(tail.kind).w : BENCH_X + 1;
};
export const convoyEnd = (s: GameState): number => endOf(wagonsOf(s));

/** Marchepieds du convoi garé : au siège des rênes, et un de chaque côté par wagon ouvert. */
function stepsOf(
  wagons: readonly RoadVehicle[],
  over: ReadonlyMap<number, Cell>,
  width: number,
): Set<string> {
  const out = new Set([`${BENCH_X},${CONVOY_TOP - 1}`, `${BENCH_X},${CONVOY_BOTTOM + 1}`]);
  for (const w of wagons) {
    const mid = w.x + Math.floor(vehicleSize(w.kind).w / 2);
    for (const [y, foot] of [
      [CONVOY_TOP, CONVOY_TOP - 1],
      [CONVOY_BOTTOM, CONVOY_BOTTOM + 1],
    ] as const) {
      const x = [mid, mid + 1, mid - 1, mid + 2, mid - 2].find((k) => {
        const c = over.get(y * width + k);
        return !!c && c.walkable && c.z === DECK;
      });
      if (x !== undefined) out.add(`${x},${foot}`);
    }
  }
  return out;
}

const composed = new Map<string, { base: MapIndex; index: MapIndex }>();
const KEPT = 48;

/** Carte de la route avec ses véhicules, gardée en mémoire par disposition. */
export function roadIndex(
  base: MapIndex,
  vehicles: readonly RoadVehicle[],
  scene?: RoadScene,
): MapIndex {
  const road = base.base ?? base;
  const key =
    (scene ? `${scene.id}:${scene.gone.join(';')}|` : '') +
    vehicles.map((v) => `${v.kind}${v.x},${v.y}${v.hooked ? `h${v.side ?? ''}` : ''}`).join('|');
  const hit = composed.get(key);
  if (hit && hit.base === road) return hit.index;
  const over = new Map<number, Cell>();
  for (const v of vehicles)
    for (const c of vehicleCells(v))
      if (c.x >= 0 && c.y >= 0 && c.x < road.width && c.y < road.height)
        over.set(c.y * road.width + c.x, c);
  const wagons = vehicles.filter(isWagon).sort((a, b) => a.x - b.x);
  const end = endOf(wagons);
  const steps = scene ? stepsOf(wagons, over, road.width) : new Set<string>();
  const gone = new Set(scene?.gone);
  const cells = road.def.cells.map((c) => {
    if (c.layer !== 0) return c;
    const top = over.get(c.y * road.width + c.x);
    if (top) return top;
    return scene && c.decor === 'chasm' ? groundCell(scene.id, c.x, c.y, end, steps, gone) : c;
  });
  const index: MapIndex = { ...indexMap({ ...road.def, cells }), base: road };
  composed.set(key, { base: road, index });
  if (composed.size > KEPT) {
    const oldest = composed.keys().next().value;
    if (oldest !== undefined) composed.delete(oldest);
  }
  return index;
}
