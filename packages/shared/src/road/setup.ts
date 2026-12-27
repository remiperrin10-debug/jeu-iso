/**
 * Rogue Road : avant et après la poursuite. L'équipage, l'offre de Monseigneur Midi, puis le bilan.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { startCombat } from '../combat/turns.ts';
import { companionSpec, COMPANION_IDS, companionTemplateId } from '../data/pregens.ts';
import { PILOTS, PILOT_ID, isPilot, pilotOfTemplate } from '../data/roadPilots.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { DEGREE_LABELS, degreeOf, isSuccess } from '../rules/checks.ts';
import { createRoller } from '../rules/dice.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { worldFor } from '../state/world.ts';
import { moveToMap } from '../survival/field.ts';
import { createSurvivalState } from '../survival/run.ts';
import type { SurvivalOptions } from '../survival/run.ts';
import { CHECK_NAMES } from '../survival/events.ts';
import { eventBonus, offered } from '../survival/shop.ts';
import { call, catchUp, loseVehicle, shout } from './falls.ts';
import { ROAD_MAP, isWagon, onConvoy, vehicleSize, wagonsOf } from './layout.ts';
import { ARRIVALS, bringIn, planChariots } from './pursuit.ts';
import type { RoadState, RoadTongue, RoadVehicle, WagonKind } from './types.ts';

export const ROAD_FUEL = 3;
export const ROAD_WORK_POINTS = 6;
export const ROAD_CREW = 2;
/** Marchander, et parler aux fidèles (difficile, très difficile pour une équipe de niveau 3). */
export const BARGAIN_DC = 20;
export const FAITHFUL_DC = 23;
export const BRAISE_PRICE = 2;

const WAGONS: readonly [WagonKind, string, number, number][] = [
  ['plateau', 'Le Plateau', 7, 70],
  ['dortoir', 'Le Dortoir', 13, 90],
  ['tour', 'La Tour', 20, 70],
];

function startingWagons(): RoadVehicle[] {
  return WAGONS.map(([kind, name, x, hp]) => ({ id: kind, kind, name, x, y: 8, hp, hpMax: hp }));
}

function freshRoad(): RoadState {
  return {
    step: 'setup',
    vehicles: startingWagons(),
    fuel: ROAD_FUEL,
    pace: 'steady',
    parley: { price: 'wagon' },
    arrived: [],
    doubt: 0,
    fuses: [],
    tally: { seen: [], unseen: [], thrown: 0, lost: [], wagons: [], chariots: 0 },
  };
}

/** Nouvelle partie de Rogue Road : le convoi à l'arrêt, avant le choix du héros. */
export function createRoadState(world: World, options: SurvivalOptions = {}): GameState {
  const s: GameState = {
    ...createSurvivalState(world, { ...options, setup: true }),
    road: freshRoad(),
  };
  const ctx: Ctx = { s, world: worldFor(world, s), dice: createRoller(s.rng), events: [] };
  moveToMap(ctx, ROAD_MAP, ROAD_SETTINGS);
  s.log = [{ kind: 'info', text: 'Rogue Road : choisissez qui mène le convoi.' }];
  return s;
}

/** Toujours en Challenger, en plein jour : la nuit est derrière. */
export const ROAD_SETTINGS = {
  light: 'day' as const,
  fog: false,
  ruined: false,
  challenger: true,
};

/** Le second garde et la baliste, sur la Tour. */
export function roadExtras(world: World): Creature[] {
  const guard = world.templates['garde-fortin'];
  const ballista = world.templates['baliste'];
  if (!guard || !ballista) return [];
  return [
    newCreature(guard, 'garde-2', 'Garde 2', ROAD_MAP, { x: 24, y: 10, layer: 0 }, 'fortin'),
    newCreature(ballista, 'baliste-tour', 'Baliste', ROAD_MAP, { x: 25, y: 9, layer: 0 }, 'fortin'),
  ];
}

/** Le héros est choisi : on passe à l'équipage. */
export function boardHero(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  if (!road || !run) return;
  road.step = 'crew';
  run.works = { points: ROAD_WORK_POINTS, placed: [] };
  // Le Cocher tient les rênes ; le garde de la Tour sert la baliste.
  const cocher = s.creatures.find((c) => c.templateId === PILOT_ID);
  if (cocher) {
    cocher.name = 'Cocher';
    cocher.guardOrder = 'hold';
  }
  const gunner = s.creatures.find((c) => c.id === 'garde-2');
  if (gunner) {
    gunner.name = 'Servant';
    gunner.guardOrder = 'crew';
  }
  log(ctx, 'turn', 'Le convoi est attelé. Qui monte avec vous ?');
}

function requireStep(ctx: Ctx, step: RoadState['step']): RoadState {
  const road = ctx.s.road;
  if (!road || road.step !== step) fail('not_allowed', 'Ce n’est pas le moment.');
  return road;
}

/** Recrues qu'on peut emmener sur la route. */
export const roadRecruits = (s: GameState): string[] =>
  COMPANION_IDS.filter((id) => offered(s, `renfort-${id}`));

export function chooseCrew(ctx: Ctx, companions: readonly string[]): void {
  requireStep(ctx, 'crew');
  const s = ctx.s;
  const wanted = [...new Set(companions)];
  if (wanted.length > ROAD_CREW) fail('not_allowed', `${ROAD_CREW} recrues au plus.`);
  const known = roadRecruits(s);
  if (wanted.some((id) => !known.includes(id))) fail('not_allowed', 'Recrue inconnue.');
  s.creatures = s.creatures.filter((c) => !c.companion || wanted.includes(c.companion));
  s.selectedIds = s.selectedIds.filter((id) => s.creatures.some((c) => c.id === id));
  const index = ctx.world.maps[ROAD_MAP];
  const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
  if (!index || !hero) return;
  for (const id of wanted) {
    if (s.creatures.some((c) => c.companion === id)) continue;
    const t = ctx.world.templates[companionTemplateId(id, 3)];
    const spot = freeDeck(s, index, { x: 10, y: 9, layer: 0 });
    if (!t || !spot) fail('not_allowed', 'Plus de place à bord.');
    const c = newCreature(t, id, companionSpec(id).name, ROAD_MAP, spot);
    c.companion = id;
    c.frail = true;
    s.creatures.push(c);
    log(ctx, 'info', `${c.name} monte à bord.`);
  }
}

/** Pourquoi on ne peut pas recruter ce pilote, ou null. */
export function pilotProblem(s: GameState, id: string): string | null {
  const p = PILOTS.find((x) => x.id === id);
  if (!p || s.road?.step !== 'crew') return 'Ce n’est pas le moment.';
  const back = pilotOfTemplate(s.road.pilot).cost;
  return (s.survival?.works?.points ?? 0) + back < p.cost
    ? 'Pas assez de pièces de construction.'
    : null;
}

/** On change de pilote avant de partir : celui d'avant rend ses pièces et descend. */
export function choosePilot(ctx: Ctx, id: string): void {
  const road = requireStep(ctx, 'crew');
  const s = ctx.s;
  const run = s.survival;
  const problem = pilotProblem(s, id);
  if (problem) fail('not_allowed', problem);
  const t = ctx.world.templates[id];
  const old = s.creatures.find((c) => isPilot(c.templateId));
  if (!t || !old || !run?.works) fail('not_allowed', 'Personne ne tient les rênes.');
  if (old.templateId === id) return;
  const next = pilotOfTemplate(id);
  run.works = {
    ...run.works,
    points: run.works.points + pilotOfTemplate(road.pilot).cost - next.cost,
  };
  const c = newCreature(t, old.id, next.name, old.mapId, old.pos, old.group);
  c.guardOrder = 'hold';
  s.creatures = s.creatures.map((x) => (x.id === old.id ? c : x));
  road.pilot = id;
  log(ctx, 'info', `${next.name} prend les rênes. ${next.strong}`);
}

function freeDeck(s: GameState, index: MapIndex, from: Pos): Pos | undefined {
  return cellsByDistance(
    index,
    from,
    (c) =>
      onConvoy(c) &&
      !s.creatures.some(
        (o) => o.mapId === ROAD_MAP && !o.dead && o.pos.x === c.x && o.pos.y === c.y,
      ) &&
      !(s.traps ?? []).some((t) => t.pos.x === c.x && t.pos.y === c.y),
  ).map(toPos)[0];
}

export function depart(ctx: Ctx): void {
  const road = requireStep(ctx, 'crew');
  road.step = 'offer';
  log(
    ctx,
    'turn',
    'La Tour signale de la poussière au sud. Un char blanc vient à votre hauteur, sans armes sorties. Monseigneur Midi demande à vous parler.',
  );
}

/** Marchander ou parler aux fidèles : le jet, gardé pour l'écran. */
function tryWords(
  ctx: Ctx,
  heroId: string | undefined,
  tongue: RoadTongue | undefined,
  dc: number,
): { degree: ReturnType<typeof degreeOf>; roll: string } {
  const s = ctx.s;
  const c = s.creatures.find((x) => x.id === (heroId ?? s.survival?.heroId));
  if (!c || c.side !== 'party' || c.structure || c.npcAlly || c.dead)
    fail('invalid_target', 'Qui parle ?');
  const check = tongue ?? 'diplomacy';
  const bonus = eventBonus(ctx.world, c, check);
  const natural = ctx.dice.die(20);
  const degree = degreeOf(natural + bonus, dc, natural);
  const roll = `${c.name}, ${CHECK_NAMES[check]} : ${natural} ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)} = ${natural + bonus} contre DD ${dc}, ${DEGREE_LABELS[degree].toLowerCase()}`;
  log(ctx, 'roll', `${roll}.`);
  return { degree, roll };
}

export function answerMidi(
  ctx: Ctx,
  answer: 'accept' | 'refuse' | 'bargain' | 'faithful',
  heroId?: string,
  tongue?: RoadTongue,
): void {
  const road = requireStep(ctx, 'offer');
  const { parley } = road;
  switch (answer) {
    case 'bargain': {
      if (parley.bargained) fail('not_allowed', 'Il a déjà répondu.');
      const { degree, roll } = tryWords(ctx, heroId, tongue, BARGAIN_DC);
      const ok = isSuccess(degree);
      if (ok) parley.price = 'braise';
      else road.extra = true;
      road.parley = {
        ...parley,
        bargained: true,
        note: {
          ok,
          roll,
          text: ok
            ? `« Vous êtes attachés à ces planches. Je comprends. » Il ne demande plus que ${BRAISE_PRICE} mesures de braise.`
            : '« Vous marchandez avec le soleil ? » Il lève un doigt : un char de plus vous attendra si vous refusez.',
        },
      };
      return;
    }
    case 'faithful': {
      if (parley.spoke) fail('not_allowed', 'Ils vous ont déjà entendu.');
      const { degree, roll } = tryWords(ctx, heroId, tongue, FAITHFUL_DC);
      const ok = isSuccess(degree);
      if (ok) road.doubt = degree === 'critSuccess' ? 3 : 2;
      road.grudge = true;
      road.parley = {
        ...parley,
        spoke: true,
        note: {
          ok,
          roll,
          text: ok
            ? `Derrière lui, des têtes se tournent les unes vers les autres. ${road.doubt} Mèches hésiteront au moment de sauter. Il l’a vu aussi.`
            : 'Personne ne bouge. Il attend que vous ayez fini, poliment. Il s’en souviendra.',
        },
      };
      return;
    }
    case 'accept':
      return pay(ctx, road);
    case 'refuse':
      return chase(ctx, road);
  }
}

function pay(ctx: Ctx, road: RoadState): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  let text: string;
  if (road.parley.price === 'braise') {
    road.fuel = Math.max(0, road.fuel - BRAISE_PRICE);
    text = `Vous lui laissez ${BRAISE_PRICE} mesures de braise. Il vous souhaite une bonne route, et il est sincère.`;
  } else {
    const tail = wagonsOf(s).at(-1);
    if (tail) {
      // On fait passer tout le monde vers l'avant avant de dételer.
      const index = ctx.world.maps[ROAD_MAP];
      const { w } = vehicleSize(tail.kind);
      for (const c of s.creatures) {
        if (c.structure || c.dead || c.mapId !== ROAD_MAP) continue;
        if (c.pos.x < tail.x || c.pos.x >= tail.x + w || !index) continue;
        const spot = cellsByDistance(
          index,
          { x: 10, y: 9, layer: 0 },
          (k) =>
            onConvoy(k) &&
            k.x < tail.x &&
            !s.creatures.some((o) => !o.dead && o.pos.x === k.x && o.pos.y === k.y),
        )[0];
        if (spot) c.pos = toPos(spot);
      }
      loseVehicle(ctx, tail, 'est dételé, et reste derrière');
    }
    text = `${tail?.name ?? 'Le dernier wagon'} reste au bord de la route. Les Cavaliers tiennent parole : ils ne vous toucheront plus pendant deux rencontres.`;
  }
  finish(ctx, road, 'paid', text);
  run.phase = 'won';
  run.victory = true;
}

function finish(ctx: Ctx, road: RoadState, result: 'passed' | 'paid' | 'lost', text: string): void {
  road.step = 'over';
  road.report = { result, text, midi: opinion(road, result) };
  log(ctx, 'turn', text);
}

/** Ce que Monseigneur Midi pense de tout cela. */
function opinion(road: RoadState, result: 'passed' | 'paid' | 'lost'): string {
  const { unseen, chariots } = road.tally;
  const seen = road.tally.seen.map((n) => n.replace(/^Mèche /, ''));
  if (result === 'paid')
    return road.parley.price === 'braise'
      ? 'Vous parlez bien. J’aime les gens qui parlent bien. Nous reparlerons.'
      : 'Vous avez choisi la sagesse. C’est rare, et cela ne dure pas. Bonne route.';
  if (result === 'lost')
    return 'Je l’avais dit, sans colère. Ramassez-les. Donnez-leur de l’eau, à ceux qui restent.';
  if (unseen.length > seen.length)
    return 'Vous leur avez pris leur mort. C’est la chose la plus cruelle que j’aie vue sur cette route.';
  if (seen.length > 0)
    return `J’ai vu ${seen.join(' et ')}. Je dirai ${seen.length > 1 ? 'leurs noms' : 'son nom'} à midi. Le vôtre aussi, bientôt.`;
  if (chariots >= 4)
    return 'Tant de bons chars. Vous conduisez comme quelqu’un qui a peur du soleil.';
  return 'Vous êtes passés. Tant mieux : il m’aurait déplu que ce soit si court.';
}

/** On refuse : les moteurs grondent. */
function chase(ctx: Ctx, road: RoadState): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  road.step = 'chase';
  road.fuel = ROAD_FUEL;
  run.phase = 'fight';
  run.wave = 1;
  run.tally = { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 0 };
  s.selectedIds = [];
  const first = ARRIVALS.filter((a) => a.round === 1).flatMap((a) => bringIn(ctx, a));
  const lead = first[0];
  if (!lead) fail('not_allowed', 'Les chars ne trouvent pas la route.');
  if (road.grudge) road.zeal = 1;
  startCombat(ctx, lead);
  if (road.grudge)
    log(
      ctx,
      'info',
      'Monseigneur a répété vos paroles : ses Cavaliers ont +1 à l’attaque pour ce round.',
    );
  planChariots(ctx);
  shout(ctx, lead, 'Midi ! Midi pour tous !');
  call(ctx, 'Dix rounds jusqu’au col de la Mâchoire. Tenez.', 'route');
}

/** Le col est atteint, ou la route est vide. */
export function pursuitWon(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  if (!road || !run) return;
  catchUp(ctx);
  s.creatures = s.creatures.filter((c) => c.side !== 'enemy');
  road.fuses = [];
  road.vehicles = road.vehicles.filter(isWagon);
  ctx.world = worldFor(ctx.world, s);
  run.phase = 'won';
  run.victory = true;
  finish(
    ctx,
    road,
    'passed',
    road.passed
      ? 'Le col de la Mâchoire se referme derrière vous. La poussière retombe. Vous êtes passés.'
      : 'Plus rien ne roule derrière vous. Le col de la Mâchoire vous attend, grand ouvert.',
  );
  ctx.events.push({ type: 'waveEnded', wave: 1, result: 'won' });
}

export function pursuitLost(ctx: Ctx, reason: string): void {
  const road = ctx.s.road;
  const run = ctx.s.survival;
  if (!road || !run) return;
  run.phase = 'lost';
  run.lostReason = reason;
  finish(ctx, road, 'lost', reason);
  ctx.events.push({ type: 'waveEnded', wave: 1, result: 'lost' });
}

/** Raison de la défaite sur la route, ou null. */
export function pursuitLoss(s: GameState): string | null {
  const run = s.survival;
  const beast = s.creatures.find((c) => c.id === run?.heartId);
  if (!beast || beast.dead) return 'Grand-Mère s’effondre, et le convoi avec elle.';
  const hero = s.creatures.find((c) => c.id === run?.heroId);
  if (!hero || hero.dead) return `${hero?.name ?? 'Votre héros'} est mort sur la route.`;
  const aboard = s.creatures.some(
    (c) =>
      c.side === 'party' &&
      !c.structure &&
      !c.leftBehind &&
      c.mapId === ROAD_MAP &&
      !c.dead &&
      c.hp > 0 &&
      !c.unconscious,
  );
  return aboard ? null : 'Plus personne à bord ne tient debout. Les Cavaliers prennent les rênes.';
}
