/** Rogue Riders, lot D : ce que l'on raconte d'un combat gagné, avant de passer au butin. */
import type { Ctx } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { actOf } from './journey.ts';
import type { ActId } from './journey.ts';
import type { Pursuit } from './stages.ts';
import type { RoadTally } from './types.ts';

export interface RoadWon {
  /** Change à chaque combat : l'écran ne se montre qu'une fois. */
  id: string;
  /** Où l'on s'est battu. */
  name: string;
  text: string;
  /** Le boss de cet acte vient de tomber. */
  boss?: ActId;
  dark?: boolean;
  /** Une traque (road/hunt.ts) : la proie est à vous, ou elle s'est échappée. */
  prey?: boolean;
  rounds: number;
  /** Les vôtres, tels que le combat les laisse. */
  held: { id: string; name: string; hp: number; max: number }[];
  blow?: { name: string; amount: number; target: string };
  kills: number;
  /** Ceux qui se sont enfuis, et ceux qui se sont rendus. */
  fled?: number;
  gave?: number;
  tally: Pick<RoadTally, 'thrown' | 'chariots' | 'lost' | 'wagons'>;
}

const FALLEN: Readonly<Record<ActId, string>> = {
  1: 'La casquette de la Directrice roule un moment toute seule, puis se couche. L’un après l’autre, les fourgons lèvent leur barrière. Personne ne demande ses papiers à personne.',
  2: 'Sur le verre, il y a un masque, et dans le masque, tout le ciel. Les chars se sont arrêtés en cercle. Quelqu’un a commencé à chanter, puis s’est souvenu qu’il n’y avait plus personne pour l’entendre.',
  3: 'Les lanternes d’en face s’éteignent une à une, sans se presser. Leur dernier wagon vous double. À la fenêtre, quelqu’un vous ressemble, et dort enfin.',
};

/** À appeler avant que ceux qui sont tombés se relèvent et que la halte remette les compteurs à zéro. */
export function tellWon(
  ctx: Ctx,
  p: Pick<Pursuit, 'id' | 'name' | 'dark'>,
  text: string,
  broken = { fled: 0, gave: 0 },
): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  if (!road?.trip || !run) return;
  const boss = road.trophy ? actOf(road.trip) : undefined;
  const { thrown, chariots, lost, wagons } = road.tally;
  road.won = {
    id: `${s.rng}-${road.trip.wins}-${boss ?? 0}-${p.id}`,
    name: p.name,
    text: boss ? FALLEN[boss] : text,
    ...(boss ? { boss } : {}),
    ...(p.dark ? { dark: true } : {}),
    ...(road.hunt ? { prey: !!road.hunt.taken } : {}),
    rounds: s.combat?.round ?? (run.tally?.rounds || 1),
    held: s.creatures
      .filter((c) => c.id === run.heroId || c.companion)
      .map((c) => ({
        id: c.id,
        name: c.name,
        hp: c.dead ? 0 : Math.max(0, c.hp),
        max: maxHpOf(ctx.world, c),
      })),
    ...(run.tally?.best ? { blow: { ...run.tally.best } } : {}),
    kills: s.creatures.filter((c) => c.side === 'enemy' && (c.dead || c.hp <= 0) && !c.mount)
      .length,
    ...(broken.fled ? { fled: broken.fled } : {}),
    ...(broken.gave ? { gave: broken.gave } : {}),
    tally: { thrown, chariots, lost: [...lost], wagons: [...wagons] },
  };
}
