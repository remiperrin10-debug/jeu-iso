/** Rogue Road, lot 6 : les événements en chemin, et les alliés qui viennent aider. */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { ROAD_EVENTS, roadEventById } from '../data/roadEvents.ts';
import type { EventNeeds, EventOption, RoadEvent } from '../data/roadEvents.ts';
import { FACTIONS, FACTION_IDS } from '../data/scenes.ts';
import type { FactionId } from '../data/scenes.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, EventRoll, GameState } from '../state/types.ts';
import { castFate } from './fate.ts';
import { applyFx, outcome } from './fx.ts';
import { freeDeck } from './halt.ts';
import { ROAD_MAP } from './layout.ts';
import { actOf } from './journey.ts';
import { rides, seatProblem } from './passengers.ts';
import { moveGold } from './prizes.ts';
import { sceneOf } from './scene.ts';
import { pursuitOf } from './stages.ts';

/** Une étape sur quatre se passe sans rien. */
const QUIET = 1;

export function meets(s: GameState, n: EventNeeds | undefined): boolean {
  const road = s.road;
  if (!n) return true;
  if (!road) return false;
  const rep = (f: FactionId): number => road.rep?.[f] ?? 0;
  return (
    (!n.flag || !!road.flags?.includes(n.flag)) &&
    (!n.not || !road.flags?.includes(n.not)) &&
    (!n.passenger || rides(s, n.passenger)) &&
    (!n.wagon || road.vehicles.some((v) => v.kind === n.wagon && v.hp > 0)) &&
    (!n.liked || rep(n.liked[0]) >= n.liked[1]) &&
    (!n.hated || rep(n.hated[0]) <= n.hated[1]) &&
    (!n.kit || s.survival?.hero?.kit === n.kit) &&
    (!n.act || actOf(road.trip) >= n.act) &&
    (!n.degree || (road.degree ?? 0) >= n.degree)
  );
}

/** Ce qui peut arriver maintenant : jamais deux fois la même chose. */
export const possibleEvents = (s: GameState): RoadEvent[] =>
  ROAD_EVENTS.filter(
    (e) => !e.fixed && !s.road?.tales?.some((t) => t.id === e.id) && meets(s, e.needs),
  );

/** Une histoire commencée revient bien plus volontiers que le reste. */
const weightOf = (e: RoadEvent): number =>
  e.needs?.kit ? 10 : e.needs?.flag ? 20 : e.needs ? 4 : e.tale ? 2 : 1;

/** Tire ce qui arrive en chemin ; faux : la route est tranquille. */
export function drawEvent(ctx: Ctx): boolean {
  const road = ctx.s.road;
  if (!road || road.calm || ctx.dice.die(4) <= QUIET) return false;
  const list = possibleEvents(ctx.s);
  let n = ctx.dice.die(
    Math.max(
      1,
      list.reduce((k, e) => k + weightOf(e), 0),
    ),
  );
  const e = list.find((x) => (n -= weightOf(x)) <= 0);
  if (!e) return false;
  road.event = { id: e.id };
  road.step = 'event';
  delete road.site;
  log(ctx, 'turn', `${e.name}. ${e.text}`);
  return true;
}

/** Ceux qui peuvent s'y essayer : toute l'équipe est là. */
export const speakersOf = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) => (c.id === s.survival?.heroId || !!c.companion) && !c.dead && !c.structure,
  );

export function eventProblem(s: GameState, o: EventOption): string | null {
  const road = s.road;
  if (road?.step !== 'event' || !road.event) return 'Ce n’est pas le moment.';
  if (road.event.note) return 'C’est fait.';
  if (!meets(s, o.needs)) return 'Ce choix n’est pas pour vous.';
  if ((s.survival?.works?.points ?? 0) < (o.cost?.works ?? 0))
    return `Il faut ${o.cost?.works} pièces.`;
  if (s.money < (o.cost?.gold ?? 0) * 100) return `Il faut ${o.cost?.gold} po.`;
  if (road.fuel < (o.cost?.fuel ?? 0)) return `Il faut ${o.cost?.fuel} braise.`;
  if ((road.trip?.lead ?? 99) <= -(o.ok.lead ?? 0)) return 'La nuit est trop proche.';
  return o.ok.passenger ? seatProblem(s, o.ok.passenger) : null;
}

export function tryEvent(ctx: Ctx, optionId: string, whoId?: string): void {
  const s = ctx.s;
  const road = s.road;
  const e = roadEventById(road?.event?.id);
  const o = e?.options.find((x) => x.id === optionId);
  if (!road?.event || !e || !o) fail('not_allowed', 'Choix inconnu.');
  const why = eventProblem(s, o);
  if (why) fail('not_allowed', why);
  const team = speakersOf(s);
  const who = team.find((c) => c.id === whoId) ?? team[0];
  if (!who) fail('not_allowed', 'Personne ne répond.');
  if (o.cost?.works && s.survival?.works)
    s.survival.works = { ...s.survival.works, points: s.survival.works.points - o.cost.works };
  road.fuel -= o.cost?.fuel ?? 0;
  if (o.cost?.gold) moveGold(ctx, -o.cost.gold);
  const roll = o.check
    ? castFate(ctx, who, o.check.skill, o.check.dc, e.name, {
        do: 'event',
        option: o.id,
        who: who.id,
      })
    : undefined;
  if (roll !== null) endEvent(ctx, o.id, who, roll);
}

/** Le jet est décidé : ce qui en sort. */
export function endEvent(ctx: Ctx, optionId: string, who: Creature, cast?: EventRoll): void {
  const road = ctx.s.road;
  const e = roadEventById(road?.event?.id);
  const o = e?.options.find((x) => x.id === optionId);
  if (!road?.event || !e || !o) fail('not_allowed', 'Choix inconnu.');
  const { fx, roll, ok } = outcome(o, who, cast);
  const lines = applyFx(ctx, road, fx, who);
  road.event = { id: e.id, note: { ok, text: fx.text, lines, ...(roll ? { roll } : {}) } };
  road.tales = [...(road.tales ?? []), { id: e.id, choice: o.name, text: fx.text }];
}

/** Contre qui l'on se bat en ce moment. */
const foeOf = (s: GameState): FactionId =>
  sceneOf(s)?.faction ?? (pursuitOf(s).dark ? 'eteints' : 'cavaliers');

/** La faction alliée qui viendrait aider dans ce combat, ou null. */
export function aidFor(s: GameState): FactionId | null {
  const road = s.road;
  if (!road || pursuitOf(s).danger < 2) return null;
  return (
    FACTION_IDS.find(
      (f) =>
        f !== foeOf(s) &&
        !road.aided?.includes(f) &&
        ((road.rep?.[f] ?? 0) >= 2 || (f === 'deteles' && !!road.flags?.includes('brasse-ami'))),
    ) ?? null
  );
}

/** Des alliés montent à bord, le temps de ce combat. */
export function callAid(ctx: Ctx): void {
  const s = ctx.s;
  const f = aidFor(s);
  if (!f || !s.road) return;
  s.road.aided = [...(s.road.aided ?? []), f];
  const names: string[] = [];
  FACTIONS[f].aid.forEach((id, i) => {
    const t = ctx.world.templates[id];
    const spot = freeDeck(ctx, { x: 10, y: 9, layer: 0 });
    if (!t || !spot) return;
    const c = newCreature(
      t,
      `secours-${i + 1}`,
      `${t.name} allié ${i + 1}`,
      ROAD_MAP,
      spot,
      'fortin',
    );
    c.side = 'party';
    c.npcAlly = true;
    c.helper = true;
    s.creatures.push(c);
    names.push(c.name);
  });
  if (names.length > 0)
    log(ctx, 'turn', `${FACTIONS[f].name} : on vient vous aider. ${names.join(' et ')} à bord.`);
}
