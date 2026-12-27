/**
 * Rogue Road : véhicules. Un véhicule est un morceau de carte qui bouge : ses cases s'ajoutent à la
 * route (du vide) et emportent ce qui se trouve dessus. `roadIndex` compose la carte du moment.
 * (Aucune règle ici : les cartes et le monde lisent ce fichier.)
 */
import { PILOT_ID } from '../data/roadFoes.ts';
import { indexMap } from '../grid/mapIndex.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Cell, CellDecor } from '../grid/types.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
import type { ChariotKind, RoadLane, RoadSide, RoadVehicle, WagonKind } from './types.ts';

export const ROAD_MAP = 'route';
/** Là où attendent ceux qui sont tombés jusqu'à la fin du combat. */
export const ROADSIDE = 'poussiere';

export const ROAD_W = 36;
export const ROAD_H = 20;
/** Hauteur des planchers (niveaux de 5 ft). */
export const DECK = 2;
/** Convoi : rangées 8 à 11. */
export const CONVOY_TOP = 8;
export const CONVOY_BOTTOM = 11;
export const CONVOY_END = 26;
/** Le siège des rênes, juste derrière Grand-Mère. */
export const BENCH_X = 6;

/** Positions le long du convoi : Grand-Mère, Plateau, Dortoir, Tour, puis la queue. */
export const SLOTS: readonly number[] = [2, 8, 15, 22, 29];
export const SLOT_NAMES: readonly string[] = [
  'de Grand-Mère',
  'du Plateau',
  'du Dortoir',
  'de la Tour',
  'de la queue du convoi',
];
export const LAST_SLOT = SLOTS.length - 1;

/** Dessin d'un véhicule : une lettre par case. */
const PLANS: Readonly<Record<WagonKind | ChariotKind, readonly string[]>> = {
  // . plancher ; o caisse ; # paroi ; = paroi percée d'une fenêtre ; / marche ; ^ plate-forme ;
  // + attelage ; espace : le vide.
  plateau: ['....o.', '......', '......', '.o....'],
  dortoir: [' #=##=#', '+......', '+......', ' #=##=#'],
  tour: [' ......', '+./^^^.', '+..^^^.', ' ......'],
  char: ['....', '....'],
  lourd: ['.....', '.....', '.....'],
  chaire: ['.....', './^^.', '.....'],
};

export const isWagon = (v: Pick<RoadVehicle, 'kind'>): boolean =>
  v.kind === 'plateau' || v.kind === 'dortoir' || v.kind === 'tour';

export const vehicleSize = (kind: RoadVehicle['kind']): { w: number; h: number } => ({
  w: PLANS[kind][0]?.length ?? 0,
  h: PLANS[kind].length,
});

const GLYPHS: Readonly<Record<string, Partial<Cell> & { decor: CellDecor }>> = {
  '.': { z: DECK, walkable: true, decor: 'wood' },
  '+': { z: DECK, walkable: true, decor: 'wood' },
  o: { z: DECK + 1, walkable: false, decor: 'wood' },
  '#': { z: DECK + 2, walkable: false, decor: 'wood' },
  '=': { z: DECK + 2, walkable: false, decor: 'wood', opening: 'window' },
  '/': { z: DECK + 1, walkable: true, stairs: true, decor: 'wood' },
  '^': { z: DECK + 2, walkable: true, decor: 'wood' },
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
  p.y >= CONVOY_TOP && p.y <= CONVOY_BOTTOM && p.x <= CONVOY_END;

/** Au siège des rênes. */
export const onBench = (p: { x: number; y: number }): boolean =>
  p.x === BENCH_X && p.y >= CONVOY_TOP && p.y <= CONVOY_BOTTOM;

/** L'allié qui tient les rênes : c'est le joueur qui choisit ce qu'il tente. */
export const pilotOf = (s: GameState): Creature | undefined =>
  s.road
    ? s.creatures
        .filter((c) => c.npcAlly && c.side === 'party' && c.mapId === ROAD_MAP)
        .filter((c) => onBench(c.pos) && canAct(c))
        .sort((a, b) => Number(b.templateId === PILOT_ID) - Number(a.templateId === PILOT_ID))[0]
    : undefined;

/** Au pilote de jouer, et il attend un ordre : la partie s'arrête jusqu'au choix du joueur. */
export function awaitsOrder(s: GameState): Creature | null {
  const { road, combat } = s;
  if (road?.step !== 'chase' || !combat || combat.outcome || combat.actionsLeft < 1) return null;
  const c = pilotOf(s);
  return c && c.id === combat.activeId && !c.prone && road.order?.round !== combat.round ? c : null;
}

export const wagonsOf = (s: GameState): RoadVehicle[] =>
  (s.road?.vehicles ?? []).filter(isWagon).sort((a, b) => a.x - b.x);

export const chariotsOf = (s: GameState): RoadVehicle[] =>
  (s.road?.vehicles ?? []).filter((v) => !isWagon(v));

/** Le wagon (ou Grand-Mère : undefined) à hauteur de cette position. */
export function wagonAtSlot(s: GameState, slot: number): RoadVehicle | undefined {
  const x = (SLOTS[slot] ?? 0) + 1;
  return wagonsOf(s).find((w) => x >= w.x && x < w.x + vehicleSize(w.kind).w);
}

/** Le conducteur de ce char tient-il encore les rênes ? */
export function driverOf(s: GameState, v: RoadVehicle): Creature | undefined {
  return s.creatures.find(
    (c) => c.id === v.driverId && !c.dead && c.hp > 0 && vehicleAt(s, c.pos) === v,
  );
}

const composed = new Map<string, { base: MapIndex; index: MapIndex }>();
const KEPT = 48;

/** Carte de la route avec ses véhicules, gardée en mémoire par disposition. */
export function roadIndex(base: MapIndex, vehicles: readonly RoadVehicle[]): MapIndex {
  const road = base.base ?? base;
  const key = vehicles
    .map((v) => `${v.kind}${v.x},${v.y}${v.hooked ? `h${v.side ?? ''}` : ''}`)
    .join('|');
  const hit = composed.get(key);
  if (hit && hit.base === road) return hit.index;
  const over = new Map<number, Cell>();
  for (const v of vehicles)
    for (const c of vehicleCells(v))
      if (c.x >= 0 && c.y >= 0 && c.x < road.width && c.y < road.height)
        over.set(c.y * road.width + c.x, c);
  const cells = road.def.cells.map((c) =>
    c.layer === 0 ? (over.get(c.y * road.width + c.x) ?? c) : c,
  );
  const index: MapIndex = { ...indexMap({ ...road.def, cells }), base: road };
  composed.set(key, { base: road, index });
  if (composed.size > KEPT) {
    const oldest = composed.keys().next().value;
    if (oldest !== undefined) composed.delete(oldest);
  }
  return index;
}
