/**
 * Rogue Riders, lots 6 et C : les aventures, et les alliés qui viennent aider. Une aventure attend dans
 * un lieu ; on y vient ligne par ligne, on choisit comment s'y prendre, puis quoi faire, puis si
 * l'on pousse plus loin.
 */
import { gainXp, tryXp } from './xp.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { ROAD_EVENTS, roadEventById } from '../data/roadEvents.ts';
import type { EventNeeds, EventOption, Moment, RoadEvent } from '../data/roadEvents.ts';
import type { LandId } from '../data/lands.ts';
import type { Roller } from '../rules/dice.ts';
import { FACTIONS, FACTION_IDS } from '../data/scenes.ts';
import type { FactionId } from '../data/scenes.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, EventRoll, GameState } from '../state/types.ts';
import type { RoadAdventure } from './types.ts';
import { castFate } from './fate.ts';
import { applyFx, outcome } from './fx.ts';
import { freeDeck } from './halt.ts';
import { ROAD_MAP } from './layout.ts';
import { actOf } from './journey.ts';
import { rides, seatProblem } from './passengers.ts';
import { moveGold } from './prizes.ts';
import { sceneOf } from './scene.ts';
import { pursuitOf } from './stages.ts';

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
    (!n.degree || (road.degree ?? 0) >= n.degree) &&
    (!n.mark || !!road.event?.marks?.includes(n.mark))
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

/** Une aventure pour ce paysage ; à défaut, une autre. `taken` : déjà promises ailleurs. */
export function pickEvent(
  s: GameState,
  dice: Roller,
  land: LandId,
  taken: readonly string[] = [],
): string | undefined {
  const all = possibleEvents(s).filter((e) => !taken.includes(e.id));
  const here = all.filter((e) => e.walk?.at.includes(land));
  const list = here.length > 0 ? here : all;
  let n = dice.die(
    Math.max(
      1,
      list.reduce((k, e) => k + weightOf(e), 0),
    ),
  );
  return list.find((x) => (n -= weightOf(x)) <= 0)?.id;
}

/** On y est : l'aventure commence. */
export function openEvent(ctx: Ctx, id: string): void {
  const road = ctx.s.road;
  const e = roadEventById(id);
  if (!road || !e) return;
  road.event = { id };
  road.step = 'event';
  log(ctx, 'turn', `${e.name}. ${e.walk?.beats[0] ?? e.text}`);
}

/** Ce que l'on lit et ce que l'on peut faire maintenant ; `options` vide : il faut avancer. */
export function momentOf(s: GameState): Moment | null {
  const ev = s.road?.event;
  const e = roadEventById(ev?.id);
  if (!ev || !e) return null;
  const { walk } = e;
  if (!walk) return { text: e.text, options: e.options };
  if (!ev.at) return { text: walk.beats[ev.beat ?? 0] ?? '', options: [] };
  if (ev.at === 'avant') return walk.before;
  if (ev.at === 'apres') return walk.after ?? { text: '', options: [] };
  return { text: e.text, options: [...(walk.more ?? []), ...e.options] };
}

export const optionNow = (s: GameState, id: string | undefined): EventOption | undefined =>
  momentOf(s)?.options.find((x) => x.id === id);

/** Le DD de ce choix, une fois compté ce que l'on a appris en venant. */
export const momentDc = (s: GameState, o: EventOption): number =>
  Math.max(5, (o.check?.dc ?? 0) - (s.road?.event?.ease ?? 0));

/** « Continuer » : la ligne suivante, ou la suite de l'histoire. Faux : elle est finie. */
export function stepOn(ctx: Ctx): boolean {
  const road = ctx.s.road;
  const ev = road?.event;
  const walk = roadEventById(ev?.id)?.walk;
  if (!road || !ev) return false;
  if (walk && !ev.at) {
    const beat = (ev.beat ?? 0) + 1;
    if (beat < walk.beats.length) road.event = { ...ev, beat };
    else road.event = { ...ev, beat, at: 'avant' };
    return true;
  }
  if (!ev.note) fail('not_allowed', 'Il faut d’abord choisir.');
  if (!ev.next) return false;
  const on: RoadAdventure = { ...ev, at: ev.next };
  delete on.note;
  delete on.next;
  delete on.chose;
  // Ce que l'on a appris servait au cœur de l'histoire, pas à tenter sa chance ensuite.
  if (on.at === 'apres') delete on.ease;
  road.event = on;
  return true;
}

/** Ce choix mène-t-il à la suite de l'histoire ? */
const leadsOn = (from: readonly string[], id: string, ok: boolean): boolean =>
  from.some((f) => f === '*' || f === id || f === `${id}${ok ? '+' : '-'}`);

/** Ceux qui peuvent s'y essayer : toute l'équipe est là. */
export const speakersOf = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) => (c.id === s.survival?.heroId || !!c.companion) && !c.dead && !c.structure,
  );

export function eventProblem(s: GameState, o: EventOption): string | null {
  const road = s.road;
  if (road?.step !== 'event' || !road.event) return 'Ce n’est pas le moment.';
  if (road.event.note) return 'C’est fait.';
  if (!momentOf(s)?.options.includes(o)) return 'Pas maintenant.';
  if (!meets(s, o.needs)) return 'Ce choix n’est pas pour vous.';
  if ((s.survival?.works?.points ?? 0) < (o.cost?.works ?? 0))
    return `Il faut ${o.cost?.works} pièces.`;
  if (s.money < (o.cost?.gold ?? 0) * 100) return `Il faut ${o.cost?.gold} po.`;
  if (road.fuel < (o.cost?.fuel ?? 0)) return `Il faut ${o.cost?.fuel} braise.`;
  if ((road.trip?.lead ?? 99) <= (o.cost?.lead ?? 0) - Math.min(0, o.ok.lead ?? 0))
    return 'La nuit est trop proche.';
  return o.ok.passenger ? seatProblem(s, o.ok.passenger) : null;
}

export function tryEvent(ctx: Ctx, optionId: string, whoId?: string): void {
  const s = ctx.s;
  const road = s.road;
  const e = roadEventById(road?.event?.id);
  const o = optionNow(s, optionId);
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
  if (o.cost?.lead && road.trip) road.trip.lead -= o.cost.lead;
  const roll = o.check
    ? castFate(ctx, who, o.check.skill, momentDc(s, o), e.name, {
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
  const ev = road?.event;
  const e = roadEventById(ev?.id);
  const o = optionNow(ctx.s, optionId);
  if (!road || !ev || !e || !o) fail('not_allowed', 'Choix inconnu.');
  const { fx, roll, ok } = outcome(o, who, cast);
  const lines = applyFx(ctx, road, fx, who);
  const at = e.walk ? (ev.at ?? 'coeur') : 'coeur';
  const xp = gainXp(ctx, tryXp(cast, at === 'coeur'), e.name);
  if (xp) lines.push(xp);
  const after = e.walk?.after;
  const next = !e.walk
    ? undefined
    : at === 'avant'
      ? ('coeur' as const)
      : at === 'coeur' && after && leadsOn(after.from, o.id, ok)
        ? ('apres' as const)
        : undefined;
  road.event = {
    ...ev,
    ...(e.walk ? { at } : {}),
    chose: o.name,
    note: { ok, text: fx.text, lines, ...(roll ? { roll } : {}) },
    ...(fx.ease ? { ease: (ev.ease ?? 0) + fx.ease } : {}),
    ...(fx.mark ? { marks: [...(ev.marks ?? []), fx.mark] } : {}),
  };
  if (next) road.event.next = next;
  else delete road.event.next;
  // Le registre garde le cœur de l'histoire.
  if (at === 'coeur')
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
