/** Rogue Riders, lot 8 : ce qu'une partie finie envoie au classement, et comment on compare. */
import { ROAD_SEASON } from './progress.ts';
import { ACTS, legOf } from './journey.ts';
import type { ActId } from './journey.ts';
import { wholeTally } from './halt.ts';
import { WAGONS } from '../data/wagons.ts';
import { MAX_DEGREE } from '../data/degrees.ts';
import { roadEventById } from '../data/roadEvents.ts';
import { FINALE } from './acts.ts';
import type { GameState } from '../state/types.ts';

export interface RoadScore {
  /** Graine de la partie : elle ne compte qu'une fois par joueur. */
  seed: number;
  won: boolean;
  degree: number;
  act: ActId;
  /** Étape atteinte dans l'acte, de 0 à 7. */
  leg: number;
  fights: number;
  chariots: number;
  hero: string;
  kit: string | null;
  /** Les trois premiers wagons, joints par « + » (ou le nom d'un ancien convoi de départ). */
  start: string;
  /** Nom de la fin choisie. */
  ending: string | null;
  /** Saison : 2 depuis le 1er janvier 2027 ; avant, rien ne compte plus pour les déblocages. */
  season?: number;
}

/** Le résultat d'une partie finie ; null si elle court encore. */
export function roadScore(s: GameState): RoadScore | null {
  const road = s.road;
  const report = road?.report;
  if (!road?.trip || road.step !== 'over' || !report) return null;
  return {
    seed: s.seed,
    won: !!report.ending,
    degree: road.degree ?? 0,
    act: road.trip.act ?? 1,
    leg: legOf(road.trip),
    fights: road.trip.wins,
    chariots: wholeTally(road).chariots,
    hero: s.survival?.hero?.name ?? '',
    kit: s.survival?.hero?.kit ?? null,
    start: (road.first ?? []).join('+') || 'postale',
    ending: report.ending?.name ?? null,
    season: ROAD_SEASON,
  };
}

/** Ce que le serveur accepte : des bornes, et des noms connus. */
export function cleanRoadScore(x: unknown): RoadScore | null {
  const b = (x ?? {}) as Partial<Record<keyof RoadScore, unknown>>;
  const int = (v: unknown, max: number): number | null =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : null;
  const seed = int(b.seed, 2 ** 53 - 1);
  const degree = int(b.degree, MAX_DEGREE);
  const act = int(b.act, 3);
  const leg = int(b.leg, 7);
  const fights = int(b.fights, 40);
  const chariots = int(b.chariots, 200);
  const won = b.won === true;
  if (
    seed === null ||
    degree === null ||
    leg === null ||
    fights === null ||
    chariots === null ||
    !act ||
    !(act in ACTS)
  )
    return null;
  if (won && (act !== 3 || leg !== 7)) return null;
  const ends = roadEventById(FINALE)?.options.map((o) => o.end) ?? [];
  const ending = won ? ends.find((e) => e === b.ending) : undefined;
  if (won && !ending) return null;
  return {
    seed,
    won,
    degree,
    act: act as ActId,
    leg,
    fights,
    chariots,
    hero: String(b.hero ?? '').slice(0, 24),
    kit: typeof b.kit === 'string' ? b.kit.slice(0, 20) : null,
    start:
      String(b.start ?? '')
        .split('+')
        .filter((k) => k in WAGONS)
        .slice(0, 6)
        .join('+') || 'postale',
    ending: ending ?? null,
    ...(b.season === ROAD_SEASON ? { season: ROAD_SEASON } : {}),
  };
}

/** Une Route menée au bout d'abord, au degré le plus haut ; puis le plus loin ; puis les chars. */
export const roadRank = (x: RoadScore): readonly number[] =>
  x.won ? [1, x.degree, x.chariots] : [0, x.act, x.leg, x.degree, x.chariots];
/** Négatif : `a` passe devant `b`. */
export function compareRoad(a: RoadScore, b: RoadScore): number {
  const [x, y] = [roadRank(a), roadRank(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (y[i] ?? 0) - (x[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
