/**
 * Rogue Road, lot 5 : à pied. Toute l'équipe descend, sauf les gardes et le pilote. On marche, on
 * s'approche d'un endroit, on choisit qui essaie quoi ; un endroit ne se tente qu'une fois.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { readyRoadHero } from '../combat/heroPowers4.ts';
import { startCombat } from '../combat/turns.ts';
import { FOOT_MAPS } from '../data/foot.ts';
import type { FootFx, FootOption, FootSpot } from '../data/foot.ts';
import { spotsOf } from '../maps/footMaps.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { cellsByDistance, placeAround } from '../state/formation.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, EventRoll, GameState } from '../state/types.ts';
import { restParty } from '../survival/run.ts';
import { forgetVision } from '../vision/view.ts';
import { castFate } from './fate.ts';
import { applyFx, outcome } from './fx.ts';
import { ROAD_MAP } from './layout.ts';
import { liftFallen } from './worn.ts';
import { gripe, seatProblem } from './passengers.ts';
import { moveGold, offerPrize } from './prizes.ts';
import type { RoadState, WalkState } from './types.ts';

const FOE_GROUP = 'poursuite';
/** Il faut être là : à 10 ft. */
export const REACH = 2;

/** Ceux qui descendent. */
export const walkersOf = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) => (c.id === s.survival?.heroId || !!c.companion) && !c.dead && !c.structure,
  );

export function spotAt(walk: Pick<WalkState, 'id'>, i: number): FootSpot | undefined {
  return FOOT_MAPS[walk.id].spots[i];
}

/** Ceux de l'équipe qui sont assez près de cet endroit. */
export function whoIsNear(s: GameState, i: number): Creature[] {
  const walk = s.road?.walk;
  const p = walk ? spotsOf(walk.id)[i] : undefined;
  return p
    ? walkersOf(s).filter(
        (c) =>
          c.mapId === walk?.id &&
          c.hp > 0 &&
          Math.max(Math.abs(c.pos.x - p.x), Math.abs(c.pos.y - p.y)) <= REACH,
      )
    : [];
}

export function descendProblem(s: GameState): string | null {
  const road = s.road;
  if (road?.step !== 'halt' || road.site?.kind !== 'pied' || !road.site.foot)
    return 'Rien à voir ici.';
  return road.site.digs ? 'Vous en revenez.' : null;
}

function go(ctx: Ctx, team: Creature[], to: string, spots: readonly Pos[]): void {
  const s = ctx.s;
  const from = s.mapId;
  team.forEach((c, i) => {
    const p = spots[i];
    if (p) c.pos = p;
    c.mapId = to;
  });
  s.mapId = to;
  s.selectedIds = team.map((c) => c.id);
  forgetVision(s);
  ctx.events.push({
    type: 'mapChanged',
    fromMapId: from,
    toMapId: to,
    spawn: 'depart',
    triggeredBy: team[0]?.id ?? '',
  });
}

export function descend(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const why = descendProblem(s);
  const id = road?.site?.foot;
  if (why || !road || !id) fail('not_allowed', why ?? 'Rien à voir ici.');
  const index = ctx.world.maps[id];
  const start = index?.def.spawns['depart'];
  if (!index || !start) fail('unknown_map', 'Carte absente.');
  const team = walkersOf(s);
  road.walk = {
    id,
    done: [],
    gains: [],
    back: Object.fromEntries(team.map((c) => [c.id, { ...c.pos }])),
  };
  road.step = 'walk';
  go(ctx, team, id, placeAround(index, start, team.length));
  log(ctx, 'turn', `${FOOT_MAPS[id].name}. ${FOOT_MAPS[id].intro}`);
}

export function climbBack(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const walk = road?.walk;
  if (!road || !walk || road.step !== 'walk' || s.combat)
    fail('not_allowed', 'Ce n’est pas le moment.');
  const team = walkersOf(s);
  go(
    ctx,
    team,
    ROAD_MAP,
    team.map((c) => walk.back[c.id] ?? c.pos),
  );
  road.step = 'halt';
  road.site = { kind: 'pied', foot: walk.id, digs: 1 };
  road.gains = walk.gains;
  delete road.walk;
  log(ctx, 'turn', 'Tout le monde remonte. On compte, par habitude.');
}

/** Pourquoi cette personne ne peut pas tenter cela ici, ou null. */
export function footProblem(
  s: GameState,
  i: number,
  option: FootOption,
  who?: Creature,
): string | null {
  const road = s.road;
  const walk = road?.walk;
  const spot = walk ? spotAt(walk, i) : undefined;
  if (!road || !walk || road.step !== 'walk' || !spot) return 'Rien à faire ici.';
  if (s.combat) return 'Pas en plein combat.';
  if (walk.done.includes(i)) return 'C’est fait.';
  const near = whoIsNear(s, i);
  if (near.length === 0) return 'Trop loin : approchez-vous.';
  if (who && !near.includes(who)) return `${who.name} est trop loin.`;
  if (spot.crans > 0 && (road.trip?.lead ?? 99) <= spot.crans) return 'La nuit est trop proche.';
  if ((s.survival?.works?.points ?? 0) < (option.cost?.works ?? 0))
    return `Il faut ${option.cost?.works} pièces.`;
  if (s.money < (option.cost?.gold ?? 0) * 100) return `Il faut ${option.cost?.gold} po.`;
  if (road.fuel < (option.cost?.fuel ?? 0)) return `Il faut ${option.cost?.fuel} braise.`;
  const rider = option.ok.passenger ?? option.ko?.spoils?.passenger;
  return rider ? seatProblem(s, rider) : null;
}

export function tryFoot(ctx: Ctx, i: number, optionId: string, whoId?: string): void {
  const s = ctx.s;
  const road = s.road;
  const walk = road?.walk;
  const spot = walk ? spotAt(walk, i) : undefined;
  const option = spot?.options.find((o) => o.id === optionId);
  if (!road || !walk || !spot || !option) fail('not_allowed', 'Choix inconnu.');
  const who = s.creatures.find((c) => c.id === whoId) ?? whoIsNear(s, i)[0];
  const why = footProblem(s, i, option, who);
  if (why || !who) fail('not_allowed', why ?? 'Personne n’est là.');
  if (road.trip) road.trip.lead -= spot.crans;
  road.fuel -= option.cost?.fuel ?? 0;
  if (option.cost?.works && s.survival?.works)
    s.survival.works = { ...s.survival.works, points: s.survival.works.points - option.cost.works };
  if (option.cost?.gold) {
    moveGold(ctx, -option.cost.gold);
    if (walk.id === 'pied-puits' && i === 0) gripe(ctx, 'toll');
    if (walk.id === 'pied-puits' && i === 2) gripe(ctx, 'toll');
  }
  walk.done = [...walk.done, i];
  const roll = option.check
    ? castFate(ctx, who, option.check.skill, option.check.dc, spot.name, {
        do: 'foot',
        spot: i,
        option: option.id,
        who: who.id,
      })
    : undefined;
  if (roll !== null) endFoot(ctx, i, option.id, who, roll);
}

/** Le jet est décidé : ce qui en sort. */
export function endFoot(
  ctx: Ctx,
  i: number,
  optionId: string,
  who: Creature,
  cast?: EventRoll,
): void {
  const road = ctx.s.road;
  const walk = road?.walk;
  const option = walk && spotAt(walk, i)?.options.find((o) => o.id === optionId);
  if (!road || !walk || !option) fail('not_allowed', 'Choix inconnu.');
  const { fx, roll, ok } = outcome(option, who, cast);
  settleFx(ctx, road, walk, i, fx, who, roll, ok);
}

/** Applique un effet, le raconte, et lance le combat s'il y en a un. */
function settleFx(
  ctx: Ctx,
  road: RoadState,
  walk: WalkState,
  i: number,
  fx: FootFx,
  who: Creature,
  roll?: string,
  ok = true,
): void {
  const lines = applyFx(ctx, road, fx, who);
  walk.note = { spot: i, ok, text: fx.text, ...(roll ? { roll } : {}), lines };
  const good = lines.filter(([, g]) => g).map(([t]) => t);
  if (good.length > 0)
    walk.gains = [...walk.gains, `${spotAt(walk, i)?.name} : ${good.join(', ')}`];
  if (fx.fight) ambush(ctx, walk, i, fx);
}

function ambush(ctx: Ctx, walk: WalkState, i: number, fx: FootFx): void {
  const s = ctx.s;
  const index = ctx.world.maps[walk.id];
  const at = spotsOf(walk.id)[i];
  if (!index || !at || !s.survival) return;
  const elite = (s.survival.level ?? 3) >= 5;
  const near = index.def.cells
    .filter((c) => c.walkable)
    .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0];
  if (!near) return;
  const foes: Creature[] = [];
  (fx.fight ?? []).forEach((id, k) => {
    const t = (elite ? ctx.world.templates[`${id}-elite`] : undefined) ?? ctx.world.templates[id];
    // Pas collés à l'équipe : à 10 ft au moins.
    const spot = cellsByDistance(
      index,
      toPos(near),
      (c) =>
        !s.creatures.some(
          (o) =>
            o.mapId === walk.id &&
            !o.dead &&
            Math.max(Math.abs(o.pos.x - c.x), Math.abs(o.pos.y - c.y)) <
              (o.side === 'party' ? 2 : 1),
        ),
    )[0];
    if (!t || !spot) return;
    const c = newCreature(
      t,
      `pied-${i}-${k + 1}`,
      `${t.name}${(fx.fight ?? []).length > 1 ? ` ${k + 1}` : ''}`,
      walk.id,
      toPos(spot),
      FOE_GROUP,
    );
    c.side = 'enemy';
    delete c.npcAlly;
    c.role = 'hunter';
    s.creatures.push(c);
    foes.push(c);
  });
  const lead = foes[0];
  if (!lead) return;
  ctx.events.push({ type: 'climbed', creatureIds: foes.map((c) => c.id) });
  walk.fight = { spot: i, ...(fx.spoils ? { spoils: fx.spoils } : {}) };
  s.survival.phase = 'fight';
  s.survival.tally = { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 0 };
  s.selectedIds = [];
  readyRoadHero(ctx);
  startCombat(ctx, lead);
}

/** Le combat à pied est gagné : on ramasse. */
export function walkWon(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const walk = road?.walk;
  if (!road || !walk || !s.survival) return;
  s.creatures = s.creatures.filter((c) => c.side !== 'enemy');
  liftFallen(ctx, true);
  // Comme après une poursuite : les sorts et les états, pas les PV.
  restParty(ctx);
  s.survival.phase = 'prep';
  s.selectedIds = walkersOf(s).map((c) => c.id);
  const fight = walk.fight;
  delete walk.fight;
  const who = walkersOf(s)[0];
  if (fight?.spoils && who) settleFx(ctx, road, walk, fight.spot, fight.spoils, who);
  offerPrize(ctx, 'Le combat est gagné');
}
