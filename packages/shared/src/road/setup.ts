/**
 * Rogue Riders : avant et après la poursuite. L'équipage, l'offre de Monseigneur Midi, puis le bilan.
 */
import type { Pursuit } from './stages.ts';
import { startHunt } from './hunt.ts';
import type { StepGift } from './stalls.ts';
import { callRiders, drawRiders, roadRecruits } from './crew.ts';
import { openStalls, TRADES } from './stalls.ts';
import { gatherBroken } from './morale.ts';
import { giveGifts, strikeGifts } from './gifts.ts';
import { gainXp, winXp } from './xp.ts';
import { questWon } from './confidences.ts';
import type { Trip, Stop } from './types.ts';
import { riderGender, unmixed } from '../data/roadCast.ts';
import { hasKit } from '../survival/heroes.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { startCombat } from '../combat/turns.ts';
import { companionSpec, companionTemplateId } from '../data/pregens.ts';
import { PILOTS, PILOT_ID, pilotOfTemplate } from '../data/roadPilots.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { createRoller } from '../rules/dice.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, EventRoll, GameState, Intent, World } from '../state/types.ts';
import { worldFor } from '../state/world.ts';
import { moveToMap } from '../survival/field.ts';
import { createSurvivalState } from '../survival/run.ts';
import type { SurvivalOptions } from '../survival/run.ts';
import { call, catchUp, loseVehicle, shout } from './falls.ts';
import { gainHeroPoints, heroPointsEligible } from '../combat/heroPoints.ts';
import { heartOf } from '../combat/heroPowers3.ts';
import { readyRoadHero } from '../combat/heroPowers4.ts';
import { armTower, isLoosed, newWagon, arrange } from './convoy.ts';
import {
  deal,
  endExtort,
  enterHalt,
  haltProblem,
  freeDeck,
  freshTally,
  mountPilot,
  seatPilot,
  wholeTally,
  RIDERS_ABOARD,
} from './halt.ts';
import {
  ROAD_MAP,
  convoyEnd,
  convoyLayout,
  isWagon,
  onConvoy,
  vehicleSize,
  wagonsOf,
} from './layout.ts';
import { stow } from './buggy.ts';
import { openPlaces } from './guns.ts';
import {
  arrivalsOf,
  bringIn,
  crownCaptain,
  foesOnRoad,
  hookFirst,
  isZenith,
  planChariots,
} from './pursuit.ts';
import {
  DAWN_LEAD,
  DROP_LEAD,
  STOPS,
  actOf,
  drawTrip,
  startLead,
  stopAt,
  travelCost,
  travelProblem,
} from './journey.ts';
import { raise, setNight } from './night.ts';
import { LAST_STAGE, PURSUITS, pursuitOf, stageOf } from './stages.ts';
import { bringConvoy, chiefOf } from './foeConvoy.ts';
import { MIDI_ID } from '../data/roadFoes.ts';
import { tellWon } from './won.ts';
import { closeAct, endRoad, isFinale, isTrophy, nextAct } from './acts.ts';
import { recallMidi } from './memory.ts';
import {
  choiceCost,
  choiceProblem,
  openScene,
  remember,
  sceneOf,
  setScene,
  sceneSpoils,
} from './scene.ts';
import { board, dropOff, gripe, rides, seatProblem } from './passengers.ts';
import { callAid, endEvent, openEvent, stepOn, tryEvent } from './encounters.ts';
import { eventAt, foresee } from './signs.ts';
import { castFate, settleFate, throwDegree, throwOk, throwText } from './fate.ts';
import { climbBack, descend, endFoot, tryFoot, walkWon } from './walk.ts';
import { roadMoved } from './vehicles.ts';
import { hasCard, hasFind } from './owned.ts';
import { START_GOLD, moveGold } from './prizes.ts';
import type { GhostConvoy } from '../data/convoys.ts';
import { MAX_DEGREE, degreeDef } from '../data/degrees.ts';
import { ELITES } from '../data/elites.ts';
import { DEFAULT_CONVOY, START_WORKS, firstConvoy } from '../data/starts.ts';
import type { HaltAct, RoadState, RoadTongue, RoadVehicle, WagonKind, WalkAct } from './types.ts';

export const ROAD_WORK_POINTS = 6;
/** Marchander, et parler aux fidèles (difficile, très difficile pour une équipe de niveau 3). */
export const BARGAIN_DC = 20;
export const FAITHFUL_DC = 23;
/** Ce que Monseigneur accepte à la place d'un wagon, en ferraille (avant : 2 braise). */
export const FERRAILLE_PRICE = 4;

function startingWagons(kinds: readonly WagonKind[] = DEFAULT_CONVOY): RoadVehicle[] {
  const { xs } = convoyLayout(kinds);
  return kinds.map((kind, i) => ({ ...newWagon(kind), x: xs[i] ?? 0 }));
}

function freshRoad(stage: number): RoadState {
  return {
    step: 'setup',
    stage,
    vehicles: startingWagons(),
    pace: 'steady',
    parley: { price: 'wagon' },
    arrived: [],
    doubt: 0,
    fuses: [],
    tally: freshTally(),
  };
}

/** Nouvelle partie de Rogue Riders : le convoi à l'arrêt, avant le choix du héros. */
/** `stage` : commencer à une autre poursuite (essais). */
export function createRoadState(
  world: World,
  options: SurvivalOptions & { stage?: number; calm?: boolean; ghost?: GhostConvoy } = {},
): GameState {
  const s: GameState = {
    ...createSurvivalState(world, { ...options, setup: true }),
    road: {
      ...freshRoad(options.stage ?? 0),
      // Sans rencontres en chemin, ni salve (essais).
      ...(options.calm ? { calm: true } : {}),
      ...(options.ghost ? { ghost: options.ghost } : {}),
    },
  };
  const ctx: Ctx = { s, world: worldFor(world, s), dice: createRoller(s.rng), events: [] };
  s.money = START_GOLD * 100;
  // Une partie suit la carte ; `stage` donne les poursuites d'affilée du lot 2 (essais).
  if (options.stage === undefined && s.road) s.road.trip = drawTrip(ctx.dice);
  moveToMap(ctx, ROAD_MAP, ROAD_SETTINGS);
  s.log = [{ kind: 'info', text: 'Rogue Riders : choisissez votre Capitaine.' }];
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
  const captain = s.creatures.find((c) => c.id === run.heroId);
  if (captain && hasKit(s, 'garance')) captain.rider = true;
  run.works = { points: road.trip ? START_WORKS : ROAD_WORK_POINTS, placed: [] };
  // Le Cocher tient les rênes ; le garde de la Tour sert la baliste.
  const cocher = s.creatures.find((c) => c.templateId === PILOT_ID);
  if (cocher) {
    cocher.name = 'Cocher';
    mountPilot(ctx);
  }
  const gunner = s.creatures.find((c) => c.id === 'garde-2');
  if (gunner) {
    gunner.name = 'Servant';
    gunner.guardOrder = 'crew';
  }
  if (road.trip && road.first) settle(ctx);
  if (road.trip) {
    const list = drawRiders(ctx);
    if (list.length > 0) road.hire = list;
  }
  log(ctx, 'turn', 'Le convoi est attelé. Qui monte avec vous ?');
}

/** Avant de partir : les trois premiers wagons, et le degré. */
export function prepareRoad(ctx: Ctx, want: Extract<Intent, { type: 'roadSetup' }>): void {
  const s = ctx.s;
  const road = s.road;
  if (!road?.trip || road.step !== 'setup') fail('not_allowed', 'Le convoi est déjà attelé.');
  const kinds = firstConvoy(want.wagons, want.locked);
  road.first = kinds;
  if (want.locked?.length) road.locked = [...want.locked];
  else delete road.locked;
  if (want.riders?.length) road.riders = want.riders.filter((id) => riderGender(id) !== null);
  else delete road.riders;
  road.degree = Math.max(0, Math.min(MAX_DEGREE, Math.floor(want.degree)));
  if (road.degree === 0) delete road.degree;
  road.trip.lead = startLead(road.degree);
  road.vehicles = startingWagons(kinds);
  road.slots = convoyLayout(kinds).slots;
  roadMoved(ctx);
  settle(ctx);
}

/** Chacun à sa place sur ce convoi-là : les balistes suivent leur Tour, le Servant aussi. */
function settle(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  s.creatures = s.creatures.filter((c) => !c.id.startsWith('baliste-tour'));
  const tower = road.vehicles.find((v) => v.kind === 'tour');
  if (tower) armTower(ctx, 'baliste-tour');
  for (const c of s.creatures) {
    if (c.structure || c.dead || c.mapId !== ROAD_MAP || c.templateId === PILOT_ID) continue;
    const near: Pos =
      tower && c.id === 'garde-2'
        ? { x: tower.x + 3, y: tower.y + 2, layer: 0 }
        : { x: 10, y: 9, layer: 0 };
    c.pos = { x: -1, y: -1, layer: 0 };
    c.pos = freeDeck(ctx, near) ?? { x: 8, y: 9, layer: 0 };
  }
}

function requireStep(ctx: Ctx, step: RoadState['step']): RoadState {
  const road = ctx.s.road;
  if (!road || road.step !== step) fail('not_allowed', 'Ce n’est pas le moment.');
  return road;
}

/** Essais, et poursuites d'affilée : toute l'équipe d'un coup. */
export function chooseCrew(ctx: Ctx, companions: readonly string[]): void {
  requireStep(ctx, 'crew');
  const s = ctx.s;
  const wanted = [...new Set(companions)];
  if (wanted.length > RIDERS_ABOARD) fail('not_allowed', `${RIDERS_ABOARD} Riders au plus.`);
  // Le client ne le propose pas, et n'en dit rien.
  if (unmixed(s.survival?.hero?.kit, wanted)) fail('not_allowed', 'Pas cette équipe-là.');
  const known = roadRecruits(s);
  if (wanted.some((id) => !known.includes(id))) fail('not_allowed', 'Rider inconnu.');
  s.creatures = s.creatures.filter((c) => !c.companion || wanted.includes(c.companion));
  s.selectedIds = s.selectedIds.filter((id) => s.creatures.some((c) => c.id === id));
  const index = ctx.world.maps[ROAD_MAP];
  const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
  if (!index || !hero) return;
  for (const id of wanted) {
    if (s.creatures.some((c) => c.companion === id)) continue;
    const t = ctx.world.templates[companionTemplateId(id, 3)];
    const spot = freeDeck(ctx, { x: 10, y: 9, layer: 0 });
    if (!t || !spot) fail('not_allowed', 'Plus de place à bord.');
    const c = newCreature(t, id, companionSpec(id).name, ROAD_MAP, spot);
    c.companion = id;
    c.frail = true;
    s.creatures.push(c);
    log(ctx, 'info', `${c.name} monte à bord.`);
  }
  delete s.road?.hire;
}

/** Pourquoi on ne peut pas recruter ce pilote avant le départ, ou null. */
export function pilotProblem(s: GameState, id: string): string | null {
  const p = PILOTS.find((x) => x.id === id);
  if (!p || s.road?.step !== 'crew') return 'Ce n’est pas le moment.';
  const back = pilotOfTemplate(s.road.pilot).cost;
  return s.money / 100 + back < p.cost ? 'Pas assez d’or.' : null;
}

/** On change de pilote avant de partir : celui d'avant rend son or et descend. */
export function choosePilot(ctx: Ctx, id: string): void {
  const road = requireStep(ctx, 'crew');
  const problem = pilotProblem(ctx.s, id);
  if (problem) fail('not_allowed', problem);
  if (pilotOfTemplate(road.pilot).id === id) return;
  moveGold(ctx, pilotOfTemplate(road.pilot).cost - pilotOfTemplate(id).cost);
  seatPilot(ctx, id);
}

export function depart(ctx: Ctx): void {
  const road = requireStep(ctx, 'crew');
  if (!road.trip) return rollOut(ctx, road);
  if (road.dowry) fail('not_allowed', 'Votre Rider attend votre réponse.');
  delete road.hire;
  road.step = 'halt';
  road.site = { kind: 'depart' };
  log(ctx, 'turn', 'Le convoi s’ébranle. La nuit est loin derrière. Par où passe-t-on ?');
  foresee(ctx);
}

/** On choisit une route : les crans, et peut-être la nuit au bout. */
function travel(ctx: Ctx, road: RoadState, to: number): void {
  const trip = road.trip;
  const why = travelProblem(ctx.s, to);
  const stop = trip ? stopAt(trip, to) : undefined;
  if (why || !trip || !stop) fail('not_allowed', why ?? 'Aucune piste n’y mène.');
  const cost = travelCost(ctx.s, stop);
  trip.lead -= cost.lead;
  trip.pending = to;
  delete road.market;
  delete road.gains;
  delete road.departed;
  delete road.seatOffer;
  payWages(ctx);
  if ((road.rep?.deteles ?? 0) <= -2 && ctx.s.survival?.works?.points) {
    const run = ctx.s.survival;
    if (run.works) run.works = { ...run.works, points: run.works.points - 1 };
    log(ctx, 'info', 'De la ferraille a disparu dans la nuit. Les Dételés savent où vous dormez.');
  }
  if (trip.lead > 0) return arrive(ctx, road);
  trip.lead = 0;
  road.step = 'night';
  delete road.site;
  log(ctx, 'turn', 'Le ciel s’éteint derrière vous, puis au-dessus. La nuit vous a rattrapés.');
  gripe(ctx, 'night');
}

/** La veuve du cocher se paie à chaque étape. */
const WAGE_GOLD = 4;
function payWages(ctx: Ctx): void {
  const run = ctx.s.survival;
  if (!rides(ctx.s, 'veuve') || !run) return;
  if (ctx.s.money < WAGE_GOLD * 100) return gripe(ctx, 'wage');
  moveGold(ctx, -WAGE_GOLD);
}

function arrive(ctx: Ctx, road: RoadState): void {
  const trip = road.trip;
  const stop = trip ? stopAt(trip, trip.pending) : undefined;
  if (!trip || !stop) fail('not_allowed', 'Nulle part où aller.');
  trip.at = stop.id;
  trip.path = [...trip.path, stop.id];
  delete trip.pending;
  delete road.site;
  delete road.market;
  delete road.elite;
  if (!stop.way) return meet(ctx, road, stop);
  // Quelque chose attend en chemin : le combat vient après.
  trip.onWay = true;
  const id = stop.way.kind === 'captif' ? stop.way.event : eventAt(ctx, stop.way);
  if (id) return openEvent(ctx, id);
  unfold(ctx, road);
}

/** Au bout de la piste : son combat. */
function meet(ctx: Ctx, road: RoadState, stop: Stop): void {
  const trip = road.trip;
  if (!trip) return;
  delete trip.onWay;
  delete road.site;
  delete road.gains;
  if (stop.pursuit) {
    if (stop.elite) road.elite = stop.elite;
    road.stage = stageOf(stop.pursuit);
    return rollOut(ctx, road);
  }
  // Une aventure attend là : le lieu lui-même vient après.
  const id = stop.kind === 'captif' ? `captif-${actOf(trip)}` : eventAt(ctx, stop);
  if (id) return openEvent(ctx, id);
  unfold(ctx, road);
}

/** On s'installe : ce que l'on ramasse, le marchand, et la carte devant soi. */
function unfold(ctx: Ctx, road: RoadState): void {
  const trip = road.trip;
  const stop = trip ? stopAt(trip, trip.at) : undefined;
  if (!trip || !stop) return;
  const here = trip.onWay && stop.way ? stop.way : stop;
  // Une aventure est finie, et personne n'attend de réponse : on file au combat.
  if (trip.onWay && ['lieu', 'captif'].includes(here.kind) && !road.seatOffer)
    return meet(ctx, road, stop);
  road.step = 'halt';
  road.site = {
    kind: here.kind,
    ...(here.foot ? { foot: here.foot } : {}),
    ...(here.land ? { land: here.land } : {}),
  };
  road.gains = [];
  const works = ctx.s.survival?.works;
  if (here.kind === 'gisement') {
    // L'os du dieu : de la braise pour Grand-Mère, donc de l'avance (avant le 01/01/2027 : 2 braise).
    const more = rides(ctx.s, 'braconnier') ? 1 : 0;
    if (road.trip) road.trip.lead += 1 + more;
    road.gains.push('Ramassé au pied de l’os : +1 cran d’avance');
    if (more) road.gains.push('Sosthène et sa cuillère : +1 cran d’avance');
  }
  if (here.kind === 'epave' && works && ctx.s.survival) {
    ctx.s.survival.works = { ...works, points: works.points + 3 };
    road.gains.push('Ramassé autour de l’épave : +3 ferraille');
  }
  // Les parties d'avant 2027 ont encore leurs marchands : tous les étals y sont.
  if (here.kind === 'marchand') openStalls(ctx, TRADES);
  if ((road.trip?.lead ?? 99) <= 1) gripe(ctx, 'hungry');
  log(ctx, 'turn', `${STOPS[here.kind].name}. ${STOPS[here.kind].text}`);
  foresee(ctx);
}

/** Le wagon que la nuit réclame : le plus solide. */
export const nightWants = (s: GameState): RoadVehicle | undefined =>
  [...wagonsOf(s)].sort((a, b) => b.hp - a.hp)[0];

/** La nuit est là : l'affronter, ou lui laisser le wagon qu'elle veut. */
export function answerNight(ctx: Ctx, answer: 'face' | 'drop'): void {
  const road = requireStep(ctx, 'night');
  const trip = road.trip;
  if (!trip) return;
  if (answer === 'drop') {
    if (wagonsOf(ctx.s).length < 2) fail('not_allowed', 'Il ne reste qu’un wagon à lui donner.');
    // La nuit choisit, et elle choisit bien : pas question de lui glisser un wagon tout neuf et vide.
    const want = nightWants(ctx.s);
    arrange(ctx, [
      ...wagonsOf(ctx.s).flatMap((w) => (w.id === want?.id ? [] : [w.id])),
      ...(want ? [want.id] : []),
    ]);
    const gone = dropTail(ctx, 1);
    trip.lead = DROP_LEAD;
    log(ctx, 'turn', `La nuit s’arrête sur ${gone}, et l’examine. Vous repartez devant.`);
    return arrive(ctx, road);
  }
  road.stage = stageOf('nuit');
  chase(ctx, road);
}

/** Une affaire à la halte, ou le départ. */
export function halt(ctx: Ctx, act: HaltAct): void {
  if (act.do !== 'leave' && act.do !== 'travel') return deal(ctx, act);
  const road = requireStep(ctx, 'halt');
  if (act.do === 'travel') return travel(ctx, road, act.to);
  const why = haltProblem(ctx.s, act);
  if (why) fail('not_allowed', why);
  const stop = road.trip?.onWay ? stopAt(road.trip, road.trip.at) : undefined;
  if (stop) return meet(ctx, road, stop);
  if (road.trip) return arrive(ctx, road);
  delete road.market;
  delete road.gains;
  rollOut(ctx, road);
}

/** Monseigneur se présente au deuxième départ ; au troisième, seulement si on l'a déjà payé. */
export const midiSpeaks = (road: RoadState): boolean =>
  // Sur la carte : quand il vous trouve, puis au rendez-vous du Miroir.
  (!!road.trip && ['midi', 'miroir'].includes(PURSUITS[road.stage ?? 0]?.id ?? '')) ||
  road.stage === undefined ||
  road.stage === 1 ||
  (road.stage === LAST_STAGE && !!road.paid);

function rollOut(ctx: Ctx, road: RoadState): void {
  const { scene } = pursuitOf(ctx.s);
  if (scene) return openScene(ctx, road, scene);
  if (!midiSpeaks(road)) return chase(ctx, road);
  road.step = 'offer';
  if (road.trip && pursuitOf(ctx.s).id === 'miroir') road.parley = { ...road.parley, count: 2 };
  log(
    ctx,
    'turn',
    'De la poussière au sud. Un char blanc vient à votre hauteur, sans armes sorties. Monseigneur Midi demande à vous parler.',
  );
}

/** Une aventure : on avance d'une ligne, ou l'on choisit ; au bout, on s'installe. */
export function eventIntent(ctx: Ctx, option?: string, who?: string): void {
  const road = requireStep(ctx, 'event');
  if (option) return tryEvent(ctx, option, who);
  if (stepOn(ctx) || !road.event) return;
  const { id } = road.event;
  if (isFinale(id)) return endRoad(ctx);
  delete road.event;
  if (isTrophy(id)) {
    nextAct(ctx, true);
    return foresee(ctx);
  }
  // Une prise se choisit après le combat : la halte est déjà là.
  if (id.startsWith('prise-')) {
    road.step = 'halt';
    return;
  }
  unfold(ctx, road);
}

/** À pied, et les passagers. */
export function walkIntent(ctx: Ctx, act: WalkAct): void {
  const road = ctx.s.road;
  switch (act.do) {
    case 'down':
      return descend(ctx);
    case 'up':
      climbBack(ctx);
      return foresee(ctx);
    case 'try':
      return tryFoot(ctx, act.spot, act.option, act.who);
    case 'seat': {
      const id = road?.seatOffer;
      if (!road || !id) fail('not_allowed', 'Personne ne demande à monter.');
      if (!act.take) {
        road.met = [...(road.met ?? []), id];
        delete road.seatOffer;
        return;
      }
      const why = seatProblem(ctx.s, id);
      if (why) fail('not_allowed', why);
      board(ctx, id);
      return foresee(ctx);
    }
    case 'dropOff':
      if (road?.step !== 'halt') fail('not_allowed', 'On ne descend pas en marche.');
      return dropOff(ctx, act.passenger);
  }
}

/** Devant une rencontre à l'arrêt : payer, parler, passer, ou se battre. */
export function answerApproach(ctx: Ctx, choiceId: string, heroId?: string): void {
  const s = ctx.s;
  const road = requireStep(ctx, 'approach');
  const scene = sceneOf(s);
  const choice = scene?.choices.find((c) => c.id === choiceId);
  if (!scene || !road.scene || !choice) fail('not_allowed', 'Choix inconnu.');
  const why = choiceProblem(s, choice);
  if (why) fail('not_allowed', why);
  const cost = choiceCost(choice);
  if (s.survival?.works)
    s.survival.works = { ...s.survival.works, points: s.survival.works.points - cost.works };
  if (cost.gold) moveGold(ctx, -cost.gold);
  if (road.trip) road.trip.lead -= cost.lead;
  if (choice.rep) remember(ctx, scene.faction, choice.rep);
  if (choice.check) {
    const who = speaker(ctx, heroId);
    const { tongue, dc } = choice.check;
    const roll = castFate(ctx, who, tongue, dc, pursuitOf(s).name, {
      do: 'approach',
      choice: choice.id,
      who: who.id,
    });
    if (roll) endApproach(ctx, choice.id, throwOk(roll));
    return;
  }
  endApproach(ctx, choice.id, choice.leads === 'pass');
}

/** On nous laisse passer, ou non. */
function endApproach(ctx: Ctx, choiceId: string, pass: boolean): void {
  const s = ctx.s;
  const road = requireStep(ctx, 'approach');
  const scene = sceneOf(s);
  const choice = scene?.choices.find((c) => c.id === choiceId);
  if (!scene || !road.scene || !choice) return;
  const cost = choiceCost(choice);
  if (choice.check && !pass) road.scene.extra = 1;
  if (scene.faction === 'compagnie') {
    if (!pass) gripe(ctx, 'raid');
    else if (cost.gold > 0) gripe(ctx, 'toll');
  }
  if (!pass) return chase(ctx, road);
  log(ctx, 'turn', choice.check ? 'On vous laisse passer.' : choice.text);
  delete road.scene;
  roadMoved(ctx);
  road.step = 'halt';
  road.site = { kind: 'passage' };
  road.gains = [];
  settleIn(ctx, { why: 'Oublié au bord de la route, ou laissé exprès', size: 'small' });
  foresee(ctx);
}

/** La halte au bout d'une piste : ses étals, son cadeau, et peut-être un Rider. */
function settleIn(ctx: Ctx, gift: StepGift): void {
  const road = ctx.s.road;
  const trip = road?.trip;
  if (!road || !trip) return;
  openStalls(ctx, stopAt(trip, trip.at)?.stalls ?? [], gift);
  callRiders(ctx);
}

/** Celui des vôtres qui prend la parole. */
function speaker(ctx: Ctx, heroId: string | undefined): Creature {
  const s = ctx.s;
  const c = s.creatures.find((x) => x.id === (heroId ?? s.survival?.heroId));
  if (!c || c.side !== 'party' || c.structure || c.npcAlly || c.dead)
    fail('invalid_target', 'Qui parle ?');
  return c;
}

/** Jet hors combat en attente : relancer contre un point d'héroïsme, ou s'y tenir. */
export function fateIntent(ctx: Ctx, reroll: boolean): void {
  const { roll, then } = settleFate(ctx, reroll);
  const who = ctx.s.creatures.find((c) => c.id === then.who);
  if (!who) return;
  switch (then.do) {
    case 'event':
      return endEvent(ctx, then.option, who, roll);
    case 'foot':
      return endFoot(ctx, then.spot, then.option, who, roll);
    case 'extort':
      return endExtort(ctx, who, roll);
    case 'approach':
      return endApproach(ctx, then.choice, throwOk(roll));
    case 'midi':
      return endWords(ctx, then.answer, who, roll);
  }
}

/** Degré 3 : Midi ne vend plus le passage. */
export const noDeal = (road: RoadState): boolean => (road.degree ?? 0) >= 3;

export function answerMidi(
  ctx: Ctx,
  answer: 'accept' | 'refuse' | 'bargain' | 'faithful',
  heroId?: string,
  tongue?: RoadTongue,
): void {
  const road = requireStep(ctx, 'offer');
  const { parley } = road;
  switch (answer) {
    case 'bargain':
    case 'faithful': {
      if (answer === 'bargain' && noDeal(road)) fail('not_allowed', 'Il ne propose plus rien.');
      if (answer === 'bargain' ? parley.bargained : parley.spoke)
        fail('not_allowed', 'C’est déjà dit.');
      const who = speaker(ctx, heroId);
      const [dc, title] =
        answer === 'bargain'
          ? ([BARGAIN_DC, 'Marchander'] as const)
          : ([FAITHFUL_DC, 'Parler à ses fidèles'] as const);
      const roll = castFate(ctx, who, tongue ?? 'diplomacy', dc, title, {
        do: 'midi',
        answer,
        who: who.id,
      });
      if (roll) endWords(ctx, answer, who, roll);
      return;
    }
    case 'accept':
      if (noDeal(road)) fail('not_allowed', 'Il ne propose plus rien.');
      return pay(ctx, road);
    case 'refuse':
      if (road.trip && pursuitOf(ctx.s).id === 'midi')
        road.flags = [...(road.flags ?? []), 'midi-non'];
      if (road.flags?.includes('midi-fils')) {
        road.flags = road.flags.filter((f) => f !== 'midi-fils');
        road.doubt += 3;
        log(
          ctx,
          'turn',
          'Quelqu’un, sur le toit, lit une lettre tout haut. « Mon fils, je dis ton nom tous les jours à midi. » Derrière le char blanc, plus personne ne crie.',
        );
      }
      return chase(ctx, road);
  }
}

/** Ce que Monseigneur, ou les siens, en ont pensé. */
function endWords(ctx: Ctx, answer: 'bargain' | 'faithful', who: Creature, cast: EventRoll): void {
  const road = requireStep(ctx, 'offer');
  const ok = throwOk(cast);
  const roll = throwText(who.name, cast);
  if (answer === 'bargain') {
    if (ok) road.parley.price = 'ferraille';
    else road.extra = true;
    road.parley = {
      ...road.parley,
      bargained: true,
      note: {
        ok,
        roll,
        text: ok
          ? `« Vous êtes attachés à ces planches. Je comprends. » Il ne demande plus que ${FERRAILLE_PRICE} ferraille.`
          : '« Vous marchandez avec le soleil ? » Il lève un doigt : un char de plus vous attendra si vous refusez.',
      },
    };
    return;
  }
  if (ok) road.doubt = throwDegree(cast) === 'critSuccess' ? 3 : 2;
  road.grudge = true;
  road.parley = {
    ...road.parley,
    spoke: true,
    note: {
      ok,
      roll,
      text: ok
        ? `Derrière lui, des têtes se tournent les unes vers les autres. ${road.doubt} Mèches hésiteront au moment de sauter. Il l’a vu aussi.`
        : 'Personne ne bouge. Il attend que vous ayez fini, poliment. Il s’en souviendra.',
    },
  };
}

/** Les derniers wagons restent là ; tout le monde passe devant d'abord. Renvoie leurs noms. */
function dropTail(ctx: Ctx, n: number): string {
  const s = ctx.s;
  const tails = wagonsOf(s).slice(-n);
  for (const tail of [...tails].reverse()) {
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
  return tails.map((v) => v.name).join(' et ') || 'Rien';
}

function pay(ctx: Ctx, road: RoadState): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  let text: string;
  if (road.parley.price === 'ferraille') {
    if (run.works)
      run.works = { ...run.works, points: Math.max(0, run.works.points - FERRAILLE_PRICE) };
    text = `Vous lui laissez ${FERRAILLE_PRICE} ferraille. Il vous souhaite une bonne route, et il est sincère.`;
  } else {
    const n = road.parley.count ?? 1;
    const gone = dropTail(ctx, n);
    text = `${gone} reste${n > 1 ? 'nt' : ''} au bord de la route. Les Cavaliers tiennent parole : ils vous laissent rouler.`;
  }
  road.paid = true;
  gripe(ctx, 'midi');
  log(ctx, 'turn', text);
  if (road.trip) {
    const boss = stopAt(road.trip, road.trip.at)?.kind === 'col';
    enterHalt(ctx, 0, true);
    run.phase = 'prep';
    if (boss) closeAct(ctx, false);
    else {
      road.site = { kind: 'passage' };
      settleIn(ctx, { why: 'Tombé d’un char, en partant', size: 'small' });
    }
    return foresee(ctx);
  }
  if ((road.stage ?? 1) < LAST_STAGE) return enterHalt(ctx, 0, true);
  finish(ctx, road, 'paid', text);
  run.phase = 'won';
}

function finish(ctx: Ctx, road: RoadState, result: 'passed' | 'paid' | 'lost', text: string): void {
  road.step = 'over';
  road.report = {
    result,
    text,
    midi: opinion(road, result),
    ...(road.trip ? { act: actOf(road.trip) } : {}),
  };
  log(ctx, 'turn', text);
}

/** Ce que Monseigneur Midi pense de tout cela. */
function opinion(road: RoadState, result: 'passed' | 'paid' | 'lost'): string {
  const all = wholeTally(road);
  const { unseen, chariots } = all;
  const seen = all.seen.map((n) => n.replace(/^Mèche /, ''));
  if (result === 'paid')
    return road.parley.price === 'ferraille'
      ? 'Vous parlez bien. J’aime les gens qui parlent bien. Nous reparlerons.'
      : 'Vous avez choisi la sagesse. C’est rare, et cela ne dure pas. Bonne route.';
  if (result === 'lost')
    return (
      degreeDef(road.degree)?.lost ??
      'Je l’avais dit, sans colère. Ramassez-les. Donnez-leur de l’eau, à ceux qui restent.'
    );
  if (unseen.length > seen.length)
    return 'Vous leur avez pris leur mort. C’est la chose la plus cruelle que j’aie vue sur cette route.';
  if (seen.length > 0)
    return `J’ai vu ${seen.slice(-3).join(' et ')}. Je dirai ${seen.length > 1 ? 'leurs noms' : 'son nom'} à midi. Le vôtre aussi, bientôt.`;
  if (chariots >= 8)
    return 'Tant de bons chars. Vous conduisez comme quelqu’un qui a peur du soleil.';
  return 'Vous êtes passés. Tant mieux : il m’aurait déplu que ce soit si court.';
}

const NOWHERE: Trip = { stops: [], at: null, lead: 0, wins: 0, path: [] };
/** On refuse : les moteurs grondent. */
function chase(ctx: Ctx, road: RoadState): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  road.step = 'chase';
  road.slots = convoyLayout(wagonsOf(s).map((w) => w.kind as WagonKind)).slots;
  run.phase = 'fight';
  run.wave = road.trip ? road.trip.wins + 1 : (road.stage ?? 1) + 1;
  run.tally = { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 0 };
  s.selectedIds = [];
  payVows(ctx, road);
  readyRoadHero(ctx);
  playCards(ctx, road);
  const ember = heartOf(s);
  if (run.emberId && ember) ember.tempHp = Math.max(ember.tempHp, 10);
  if (rides(s, 'veuve')) road.tender = true;
  if (rides(s, 'precheur') && !pursuitOf(s).scene && !pursuitOf(s).dark) {
    road.doubt += 2;
    log(ctx, 'info', 'Frère Cendreux monte sur le toit et appelle deux Mèches par leur prénom.');
  }
  const p = pursuitOf(s);
  delete road.speed;
  startHunt(ctx);
  delete road.yielded;
  delete road.won;
  delete road.trophy;
  delete road.unmasked;
  if (road.trip && p.id === 'miroir') recallMidi(ctx);
  // Un mauvais tour en chemin, ou des Cavaliers qui vous cherchent : un char de plus.
  if (!p.scene && !p.dark && (road.trouble || (road.rep?.cavaliers ?? 0) <= -2)) road.extra = true;
  // Ceux que l'on est allé chercher vous attendaient.
  if (stopAt(road.trip ?? NOWHERE, road.trip?.at)?.quest) road.extra = true;
  if (road.elite === 'brandon' || (road.degree && isZenith(p))) road.extra = true;
  if (road.elite === 'cadence') road.zeal = 2;
  if (p.dark) setNight(ctx, convoyEnd(s) + 1);
  const first = p.scene
    ? setScene(ctx)
    : p.dark
      ? raise(ctx, 1)
      : [
          ...bringConvoy(ctx),
          ...arrivalsOf(s)
            .filter((a) => a.round === 1)
            .flatMap((a) => bringIn(ctx, a)),
        ];
  if (!p.dark) delete road.trouble;
  crownCaptain(ctx, first);
  if (!first[0]) fail('not_allowed', 'Les chars ne trouvent pas la route.');
  if (road.trip && !road.calm && !p.scene) {
    // Rien n'est encore engagé : on se place (demande de Rémi, 01/01/2027).
    run.phase = 'prep';
    return openPlaces(ctx, p.dark || p.convoy || p.hunt ? undefined : hookFirst(ctx));
  }
  engage(ctx, road);
}

/** Chacun est à sa place : l'abordage. */
export function placedIntent(ctx: Ctx): void {
  engage(ctx, requireStep(ctx, 'salvo'));
}

/** L'abordage. */
function engage(ctx: Ctx, road: RoadState): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  const p = pursuitOf(s);
  road.step = 'chase';
  run.phase = 'fight';
  callAid(ctx);
  // Toute la première ligne est tombée avant d'arriver : les suivants pressent le pas.
  for (const a of arrivalsOf(s))
    if (foesOnRoad(s).length === 0 && !road.arrived.includes(a.id) && (!a.extra || road.extra))
      bringIn(ctx, a);
  const lead = foesOnRoad(s)[0];
  if (!lead) return pursuitWon(ctx);
  if (road.grudge) road.zeal = 1;
  // Le chef parle d'abord, seul ; le combat vient après.
  const elite = road.elite ? ELITES[road.elite] : undefined;
  const speaker = elite
    ? foesOnRoad(s).find((c) => c.name === elite.name)
    : (chiefOf(s) ?? foesOnRoad(s).find((c) => c.templateId === MIDI_ID));
  const line = speaker && (elite?.cry ?? p.speech ?? p.cry);
  if (speaker && line) ctx.events.push({ type: 'speech', creatureId: speaker.id, text: line });
  startCombat(ctx, lead);
  strikeGifts(ctx);
  if (road.grudge)
    log(
      ctx,
      'info',
      'Monseigneur a répété vos paroles : ses Cavaliers ont +1 à l’attaque pour ce round.',
    );
  planChariots(ctx);
  if (!line && !p.dark && !p.scene) shout(ctx, lead, p.cry ?? 'Midi ! Midi pour tous !');
  call(ctx, p.start, 'route');
}

/** Ce que les cartes et les objets uniques donnent au début d'un combat. */
export function playCards(ctx: Ctx, road: RoadState): void {
  const s = ctx.s;
  delete road.tripped;
  delete road.climbers;
  delete road.catUsed;
  if (hasCard(s, 'chemin')) road.tender = true;
  if (hasFind(s, 'sermon') && !pursuitOf(s).dark) road.doubt += 2;
  if (hasCard(s, 'coeur')) gainHeroPoints(ctx, 'cœur au ventre');
  // Ce qu'il y a eu entre eux et vous (road/gifts.ts).
  giveGifts(ctx);
  for (const c of s.creatures) {
    if (c.side !== 'party' || c.dead || c.structure) continue;
    // Le bonus du combat d'avant ne s'ajoute pas à lui-même.
    if (c.edge?.label === CARD_EDGE) delete c.edge;
    if (c.companion && hasCard(s, 'ceinturons')) c.tempHp = Math.max(c.tempHp, 8);
    if (c.companion && hasCard(s, 'serment')) c.edge = { label: CARD_EDGE, attack: 1, damage: 2 };
    if (c.npcAlly && hasCard(s, 'sifflet')) c.edge = { label: CARD_EDGE, attack: 1 };
  }
}
const CARD_EDGE = 'cartes';

function payVows(ctx: Ctx, road: RoadState): void {
  const s = ctx.s;
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  if (road.vows?.includes('chair')) {
    if (beast) beast.hp = Math.max(1, beast.hp - 10);
    for (const c of s.creatures)
      if (c.side === 'party' && !c.structure && !c.dead) c.tempHp = Math.max(c.tempHp, 12);
  }
  if (road.vows?.includes('effroi'))
    for (const c of s.creatures) if (heroPointsEligible(c)) c.heroPoints = 0;
}

const prizeWhy = (p: { dark?: unknown }, boss: unknown, elite: unknown): string =>
  boss
    ? 'Leur chef est tombé'
    : elite
      ? 'Leur capitaine est tombé'
      : p.dark
        ? 'Le jour se lève'
        : 'La route est à vous';

/** Le Wagon couché, sans un seul rescapé vivant. */
const nobodySaved = (s: GameState): boolean =>
  s.road?.scene?.id === 'sauvetage' && sceneSpoils(s).length === 0;
const NOBODY_SAVED =
  'Sous le wagon, plus personne ne frappe. On les couvre comme on peut, avec la bâche. Personne ne parle avant la halte suivante.';

/** Une traque se finit de deux façons. */
const huntTold = (p: Pursuit, road: RoadState): string =>
  p.hunt ? (road.hunt?.taken ? p.hunt.taken : p.hunt.gone) : p.passed;

/** L'arrivée est en vue, ou la route est vide. */
export function pursuitWon(ctx: Ctx): void {
  if (ctx.s.road?.walk) return walkWon(ctx);
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  if (!road || !run) return;
  delete road.won;
  const fought = pursuitOf(s);
  const broken = gatherBroken(ctx);
  tellWon(
    ctx,
    fought,
    nobodySaved(s)
      ? NOBODY_SAVED
      : road.passed || fought.scene
        ? huntTold(fought, road)
        : `Plus rien ne roule derrière vous. En vue : ${fought.goal}.`,
    broken,
  );
  catchUp(ctx);
  const kills = s.creatures.filter((c) => c.side === 'enemy' && c.dead).length;
  // La prise se mérite : le capitaine doit être tombé, ou resté dans la poussière.
  const captain = road.elite
    ? s.creatures.find((c) => c.side === 'enemy' && c.name === ELITES[road.elite ?? 'cadence'].name)
    : undefined;
  const captainUp = !!captain && !captain.dead && captain.hp > 0 && !captain.leftBehind;
  // Ceux qui sont venus aider repartent avec les leurs.
  if (s.creatures.some((c) => c.helper && !c.dead))
    log(ctx, 'info', 'Ceux qui sont venus vous aider repartent avec les leurs.');
  s.creatures = s.creatures.filter((c) => c.side !== 'enemy' && !c.helper);
  road.fuses = [];
  stow(s);
  road.vehicles = road.vehicles.filter(isWagon);
  ctx.world = worldFor(ctx.world, s);
  const p = pursuitOf(s);
  const { trophy, elite } = road;
  const alone = nobodySaved(s);
  const text = alone
    ? NOBODY_SAVED
    : road.passed
      ? huntTold(p, road)
      : p.scene
        ? 'Plus personne ne vous barre la route. On prend le temps de tout ramasser.'
        : `Plus rien ne roule derrière vous. En vue : ${p.goal}.`;
  const missed = !!road.hunt && !road.hunt.taken;
  const trip = road.trip;
  // Des gens sauvés le racontent.
  if (p.scene === 'sauvetage' && sceneSpoils(s).length > 0) {
    remember(ctx, 'deteles', 1);
    // L'un d'eux demande à rester.
    const who = (['medecin', 'nine'] as const).filter((id) => !road.met?.includes(id));
    const id = who[ctx.dice.die(Math.max(1, who.length)) - 1];
    if (id) road.seatOffer = id;
  }
  if (alone) remember(ctx, 'deteles', -1);
  const more = !!trip || (road.stage ?? 1) < LAST_STAGE;
  if (more) {
    log(ctx, 'turn', text);
    run.phase = 'prep';
    enterHalt(ctx, kills, false);
    if (trip) {
      trip.wins += 1;
      questWon(s);
      road.site = { kind: p.dark ? 'aube' : 'victoire' };
      const gift: StepGift = {
        why: prizeWhy(p, trophy, elite && !captainUp),
        size:
          trophy || (elite && !captainUp) || (p.hunt && !missed)
            ? 'rich'
            : missed
              ? 'small'
              : 'plain',
      };
      if (p.hunt)
        gift.why = missed ? 'Tombé du fourgon, en chemin' : 'Dans le coffre, rien que pour vous';
      // La nuit tombe en route : un cadeau, mais pas d'étals. Après le boss, c'est l'entracte.
      if (p.dark) openStalls(ctx, [], gift);
      else if (stopAt(trip, trip.at)?.kind !== 'col') settleIn(ctx, gift);
      if (p.dark) trip.lead = DAWN_LEAD;
      if (hasFind(s, 'cartes')) {
        trip.lead += 1;
        road.gains = [...(road.gains ?? []), 'Les cartes de Rosalie : +1 cran d’avance'];
      }
      const end = !p.dark && stopAt(trip, trip.at)?.kind === 'col';
      const xp = gainXp(ctx, winXp(p.danger, end, !!elite && !captainUp), p.name);
      if (xp) road.gains = [...(road.gains ?? []), xp[0]];
    }
    ctx.events.push({ type: 'waveEnded', wave: run.wave, result: 'repelled' });
    if (trip && stopAt(trip, trip.at)?.kind === 'col' && !p.dark) closeAct(ctx, !!trophy);
    else if (elite && captainUp) {
      const { name, bye } = ELITES[elite];
      road.gains = [
        ...(road.gains ?? []),
        `${name}, encore debout, vous laisse passer : « ${bye} »`,
      ];
      log(ctx, 'info', `${name} : « ${bye} »`);
    } else if (elite && !p.dark) {
      road.event = { id: `prise-${elite}` };
      road.step = 'event';
    }
    foresee(ctx);
    return;
  }
  run.phase = 'won';
  run.victory = true;
  finish(ctx, road, 'passed', text);
  ctx.events.push({ type: 'waveEnded', wave: run.wave, result: 'won' });
}

export function pursuitLost(ctx: Ctx, reason: string): void {
  const road = ctx.s.road;
  const run = ctx.s.survival;
  if (!road || !run) return;
  run.phase = 'lost';
  run.lostReason = reason;
  finish(ctx, road, 'lost', reason);
  ctx.events.push({ type: 'waveEnded', wave: run.wave, result: 'lost' });
}

/** Raison de la défaite sur la route, ou null. */
export function pursuitLoss(s: GameState): string | null {
  const run = s.survival;
  const beast = s.creatures.find((c) => c.id === run?.heartId);
  if (!beast || beast.dead) return 'Grand-Mère s’effondre, et le convoi avec elle.';
  const hero = s.creatures.find((c) => c.id === run?.heroId);
  if (!hero || hero.dead) return `${hero?.name ?? 'Votre Capitaine'} est mort sur la route.`;
  const aboard = s.creatures.some(
    (c) =>
      c.side === 'party' &&
      !c.structure &&
      !c.leftBehind &&
      !isLoosed(c) &&
      c.mapId === s.mapId &&
      !c.dead &&
      c.hp > 0 &&
      !c.unconscious,
  );
  if (aboard) return null;
  return s.road?.scene
    ? 'Plus personne ne tient debout. Le convoi change de mains.'
    : s.road?.walk
      ? 'Personne ne remonte à bord. Le cocher attend jusqu’au soir, puis il détourne la tête.'
      : pursuitOf(s).convoy === 'avant'
        ? 'Plus personne ne tient debout. Il y a une place pour chacun, de l’autre côté.'
        : 'Plus personne à bord ne tient debout. D’autres prennent les rênes.';
}
