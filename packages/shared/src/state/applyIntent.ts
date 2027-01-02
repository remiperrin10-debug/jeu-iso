import { drillGuard } from '../survival/drill.ts';
import {
  answerMidi,
  chooseCrew,
  choosePilot,
  answerApproach,
  walkIntent,
  eventIntent,
  fateIntent,
  answerNight,
  prepareRoad,
  placedIntent,
  halt,
  depart,
} from '../road/setup.ts';
import { pickSoul } from '../combat/heroPowers3.ts';
import { chooseOmen } from '../survival/omens.ts';
import { mendWork } from '../survival/challenger.ts';
import {
  buildWork,
  orderGuard,
  plateWork,
  placeGuard,
  reinforceHeart,
  removeWork,
} from '../survival/works.ts';
import { applyCombatIntent, barDoor, doorAction } from '../combat/actions.ts';
import { applyDialogueIntent, closeDialogueIfStale } from '../dialogue/engine.ts';
import { applyItemIntent } from '../inventory/actions.ts';
import type { Ctx } from '../combat/core.ts';
import { NeedDecision, RuleError, log } from '../combat/core.ts';
import { isHero } from '../combat/summons.ts';
import { rerollOffer } from '../survival/cards.ts';
import { answerHero, chooseOath, mendHero } from '../survival/heroRun.ts';
import { startNextWave, continueRun } from '../survival/run.ts';
import { buyPrize, chooseCurse, keepPrize } from '../survival/second.ts';
import { arrive, travel } from '../survival/outing.ts';
import {
  chooseEvent,
  cureScar,
  settleEvent,
  choosePact,
  rerollMarket,
  rollRewards,
  careFor,
  chooseRelic,
  chooseReward,
  chooseThreat,
  configureHero,
  levelUp,
  sellPieces,
  trainCompanion,
  survivalBuy,
} from '../survival/shop.ts';
import { worldFor } from './world.ts';
import { facingFromStep } from '../grid/directions.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import { isValidStep } from '../grid/neighbors.ts';
import type { Cell } from '../grid/types.ts';
import { choosePrize } from '../road/prizes.ts';
import { showMercy } from '../road/morale.ts';
import { riderCalls, riderIntent } from '../road/confidences.ts';
import { firstRider, takeStart } from '../road/crew.ts';
import { poolCures } from '../road/stalls.ts';
import { noticeSpots } from '../road/walk.ts';
import { onConvoy } from '../road/layout.ts';
import { createRoller } from '../rules/dice.ts';
import { pathCostFeet, stridesNeeded } from '../rules/movement.ts';
import { livingOnMap, placeAround } from './formation.ts';
import { prepareSlots, preparableSpells, slotLayout } from './initialState.ts';
import type {
  Creature,
  GameEvent,
  GameState,
  Intent,
  IntentResult,
  RejectReason,
  World,
} from './types.ts';

/** Ce qui se paie en or à l'intendant de la survie : la Route a ses propres marchands. */
const SURVIVAL_TRADE: ReadonlySet<Intent['type']> = new Set([
  'survivalBuy',
  'careFor',
  'trainCompanion',
  'sellPieces',
  'rerollMarket',
]);

function reject(reason: RejectReason, message: string): IntentResult {
  return { ok: false, reason, message };
}

/**
 * Personnage que l'intention fait agir (pour savoir quel joueur a le droit de l'envoyer),
 * ou null si elle ne fait agir personne en particulier (sélection, déclenchement du combat).
 */
export function intentActor(intent: Intent): string | null {
  if (intent.type === 'move') return intent.characterId;
  if (!('creatureId' in intent)) return null;
  return intent.creatureId;
}

/**
 * Seul point d'entrée qui fait évoluer l'état. Le client (et plus tard le serveur Colyseus)
 * lui envoie une intention ; il la valide et renvoie le nouvel état, sans jamais modifier
 * l'état reçu.
 */
export function applyIntent(
  state: GameState,
  intent: Intent,
  world: World,
  /** Réactions en direct : réponses déjà données (rejeu d'une intention en attente). */
  answers: boolean[] = [],
): IntentResult {
  // Lot 7, étape 3 : le magicien créé par le joueur est un profil propre à la partie.
  world = worldFor(world, state);
  const pending = state.pendingReaction;
  if (intent.type === 'react') return applyReact(state, intent, world);
  if (pending) {
    const who = state.creatures.find((c) => c.id === pending.question.creatureId)?.name ?? '';
    return reject(
      'not_allowed',
      `En attente de la réaction de ${who} (${pending.question.title}).`,
    );
  }
  if (state.road?.fate && intent.type !== 'roadFate' && /^(road|move$)/.test(intent.type))
    return reject('not_allowed', 'Un jet attend votre décision.');
  if (state.road?.mercy && intent.type !== 'roadMercy' && /^(road|move$)/.test(intent.type))
    return reject('not_allowed', 'Décidez d’abord du sort de ceux qui se sont rendus.');
  if (state.road?.prize && intent.type !== 'roadPrize' && /^(road|move$)/.test(intent.type))
    return reject('not_allowed', 'Choisissez d’abord votre récompense.');
  if (state.road && SURVIVAL_TRADE.has(intent.type))
    return reject('not_allowed', 'Pas d’intendant sur la Route.');
  switch (intent.type) {
    case 'select':
      return applySelect(state, intent.characterIds);
    case 'move': {
      const d = state.dialogue;
      if (d && d.speakerId === intent.characterId) {
        const name = state.creatures.find((c) => c.id === d.speakerId)?.name ?? '';
        return reject(
          'not_allowed',
          `${name} est en pleine conversation (Partir pour la quitter).`,
        );
      }
      return withCtx(applyMove(state, intent, world), world, (ctx) => {
        closeDialogueIfStale(ctx);
        if (ctx.s.road?.walk) noticeSpots(ctx, intent.path);
      });
    }
    case 'setReactions':
      return applySetReactions(state, intent);
    case 'setPrepared':
      return applySetPrepared(state, intent, world);
    case 'setExploration':
      return applySetExploration(state, intent);
    case 'wield':
    case 'grip':
    case 'stow':
    case 'useItem':
    case 'giveItem':
    case 'takeItems':
    case 'buy':
    case 'sell':
    case 'etchRune':
      return applyWithCtx(state, world, (ctx) => applyItemIntent(ctx, intent), intent, answers);
    case 'talk':
    case 'dialogueChoose':
    case 'dialogueEnd':
      return applyWithCtx(state, world, (ctx) => applyDialogueIntent(ctx, intent), intent, answers);
    case 'engage':
      if (state.dialogue) return reject('not_allowed', 'Une conversation est en cours.');
      if (state.survival)
        return reject('not_allowed', 'En mode survie, les ennemis arrivent par vagues.');
      return applyCombat(state, intent, world, answers);
    // Rogue Riders : l'équipage, le départ, la réponse à Monseigneur Midi.
    case 'roadCrew':
      return applyWithCtx(
        state,
        world,
        (ctx) => chooseCrew(ctx, intent.companions),
        intent,
        answers,
      );
    case 'roadFirst':
      return applyWithCtx(
        state,
        world,
        (ctx) => firstRider(ctx, intent.companion),
        intent,
        answers,
      );
    case 'roadStart':
      return applyWithCtx(state, world, (ctx) => takeStart(ctx, intent.index), intent, answers);
    case 'roadPilot':
      return applyWithCtx(state, world, (ctx) => choosePilot(ctx, intent.pilot), intent, answers);
    case 'roadDepart':
      return applyWithCtx(state, world, (ctx) => depart(ctx), intent, answers);
    case 'roadHalt':
      return applyWithCtx(state, world, (ctx) => halt(ctx, intent.act), intent, answers);
    case 'roadSetup':
      return applyWithCtx(state, world, (ctx) => prepareRoad(ctx, intent), intent, answers);
    case 'roadSalvo':
      return applyWithCtx(state, world, placedIntent, intent, answers);
    case 'roadNight':
      return applyWithCtx(state, world, (ctx) => answerNight(ctx, intent.answer), intent, answers);
    case 'roadEvent':
      return applyWithCtx(
        state,
        world,
        (ctx) => eventIntent(ctx, intent.option, intent.who),
        intent,
        answers,
      );
    case 'roadRider':
      return applyWithCtx(state, world, (ctx) => riderIntent(ctx, intent.option), intent, answers);
    case 'roadMercy':
      return applyWithCtx(state, world, (ctx) => showMercy(ctx, intent.choice), intent, answers);
    case 'roadPrize':
      return applyWithCtx(state, world, (ctx) => choosePrize(ctx, intent.index), intent, answers);
    case 'roadFate':
      return applyWithCtx(state, world, (ctx) => fateIntent(ctx, intent.reroll), intent, answers);
    case 'roadWalk':
      return applyWithCtx(state, world, (ctx) => walkIntent(ctx, intent.act), intent, answers);
    case 'roadApproach':
      return applyWithCtx(
        state,
        world,
        (ctx) => answerApproach(ctx, intent.choice, intent.heroId),
        intent,
        answers,
      );
    case 'roadAnswer':
      return applyWithCtx(
        state,
        world,
        (ctx) => answerMidi(ctx, intent.answer, intent.heroId, intent.tongue),
        intent,
        answers,
      );
    case 'nextWave':
      if (state.road) return reject('not_allowed', 'Pas de vagues sur la route.');
      return applyWithCtx(state, world, (ctx) => startNextWave(ctx), intent, answers);
    // Lot 7, étape 3 : écran de création et écran entre deux vagues.
    case 'configureHero':
      return applyWithCtx(state, world, (ctx) => configureHero(ctx, intent), intent, answers);
    case 'chooseReward':
      return applyWithCtx(state, world, (ctx) => chooseReward(ctx, intent), intent, answers);
    case 'chooseRelic':
      return applyWithCtx(state, world, (ctx) => chooseRelic(ctx, intent), intent, answers);
    case 'careFor':
      return applyWithCtx(state, world, (ctx) => careFor(ctx, intent), intent, answers);
    case 'mendWork':
      return applyWithCtx(state, world, (ctx) => mendWork(ctx, intent), intent, answers);
    case 'reinforceHeart':
      return applyWithCtx(state, world, (ctx) => reinforceHeart(ctx), intent, answers);
    case 'plateWork':
      return applyWithCtx(state, world, (ctx) => plateWork(ctx, intent), intent, answers);
    case 'rerollOffer':
      return applyWithCtx(
        state,
        world,
        (ctx) => rerollOffer(ctx, (wave) => rollRewards(ctx, wave)),
        intent,
        answers,
      );
    case 'chooseOath':
      return applyWithCtx(state, world, (ctx) => chooseOath(ctx, intent), intent, answers);
    case 'soul':
      return state.combat
        ? applyCombat(state, intent, world, answers)
        : applyWithCtx(state, world, (ctx) => pickSoul(ctx, intent), intent, answers);
    case 'chooseOmen':
      return applyWithCtx(state, world, (ctx) => chooseOmen(ctx, intent), intent, answers);
    case 'mendHero':
      return applyWithCtx(state, world, (ctx) => mendHero(ctx, intent), intent, answers);
    case 'answerHero':
      return applyWithCtx(state, world, (ctx) => answerHero(ctx, intent), intent, answers);
    case 'chooseCurse':
      return applyWithCtx(state, world, (ctx) => chooseCurse(ctx, intent), intent, answers);
    case 'buyPrize':
      return applyWithCtx(state, world, (ctx) => buyPrize(ctx, intent), intent, answers);
    case 'keepPrize':
      return applyWithCtx(state, world, (ctx) => keepPrize(ctx, intent), intent, answers);
    case 'rerollMarket':
      return applyWithCtx(state, world, (ctx) => rerollMarket(ctx), intent, answers);
    case 'orderGuard':
      return applyWithCtx(state, world, (ctx) => orderGuard(ctx, intent), intent, answers);
    case 'drillGuard':
      return applyWithCtx(state, world, (ctx) => drillGuard(ctx, intent), intent, answers);
    case 'placeGuard':
      return applyWithCtx(state, world, (ctx) => placeGuard(ctx, intent), intent, answers);
    case 'trainCompanion':
      return applyWithCtx(state, world, (ctx) => trainCompanion(ctx, intent), intent, answers);
    case 'sellPieces':
      return applyWithCtx(state, world, (ctx) => sellPieces(ctx, intent), intent, answers);
    case 'chooseThreat':
      return applyWithCtx(state, world, (ctx) => chooseThreat(ctx, intent), intent, answers);
    case 'continueRun':
      return applyWithCtx(state, world, (ctx) => continueRun(ctx), intent, answers);
    case 'chooseEvent':
      return applyWithCtx(
        state,
        world,
        (ctx) => {
          chooseEvent(ctx, intent);
          arrive(ctx);
        },
        intent,
        answers,
      );
    case 'travel':
      return applyWithCtx(state, world, (ctx) => travel(ctx, intent), intent, answers);
    case 'settleEvent':
      return applyWithCtx(
        state,
        world,
        (ctx) => {
          settleEvent(ctx, intent);
          arrive(ctx);
        },
        intent,
        answers,
      );
    case 'cureScar':
      return applyWithCtx(state, world, (ctx) => cureScar(ctx, intent), intent, answers);
    case 'choosePact':
      return applyWithCtx(state, world, (ctx) => choosePact(ctx, intent), intent, answers);
    case 'survivalBuy':
      return applyWithCtx(state, world, (ctx) => survivalBuy(ctx, intent), intent, answers);
    case 'buildWork':
      return applyWithCtx(state, world, (ctx) => buildWork(ctx, intent), intent, answers);
    case 'removeWork':
      return applyWithCtx(state, world, (ctx) => removeWork(ctx, intent), intent, answers);
    case 'levelUp':
      return applyWithCtx(state, world, (ctx) => levelUp(ctx, intent), intent, answers);
    // Lot 12 : porte du donjon, en combat comme hors combat.
    case 'door':
      return state.combat
        ? applyCombat(state, intent, world, answers)
        : applyWithCtx(state, world, (ctx) => doorAction(ctx, intent), intent, answers);
    case 'barDoor':
      return state.combat
        ? applyCombat(state, intent, world, answers)
        : applyWithCtx(state, world, (ctx) => barDoor(ctx, intent), intent, answers);
    default:
      return applyCombat(state, intent, world, answers);
  }
}

/**
 * Réponse à une réaction en attente : l'intention est rejouée depuis l'état d'avant, avec toutes
 * les réponses données. Elle peut s'arrêter sur une nouvelle question (autre réaction).
 */
function applyReact(
  state: GameState,
  intent: Extract<Intent, { type: 'react' }>,
  world: World,
): IntentResult {
  const p = state.pendingReaction;
  if (!p) return reject('not_allowed', 'Aucune réaction en attente.');
  if (p.question.creatureId !== intent.creatureId) {
    const who = state.creatures.find((c) => c.id === p.question.creatureId)?.name ?? '';
    return reject('not_allowed', `C’est à ${who} de réagir.`);
  }
  const r = applyIntent(p.before, p.intent, world, [...p.answers, intent.use === true]);
  if (!r.ok) return r;
  return { ok: true, state: { ...r.state, rev: state.rev + 1 }, events: r.events };
}

/** Après un déplacement réussi : traitement complémentaire (conversation devenue sans objet…). */
function withCtx(result: IntentResult, world: World, fn: (ctx: Ctx) => void): IntentResult {
  if (!result.ok) return result;
  const ctx: Ctx = { s: result.state, world, dice: createRoller(result.state.rng), events: [] };
  fn(ctx);
  return ctx.events.length === 0
    ? result
    : { ok: true, state: ctx.s, events: [...result.events, ...ctx.events] };
}

/** Intentions de combat : résolues sur une copie de l'état, avec les dés de l'état. */
function applyCombat(
  state: GameState,
  intent: Intent,
  world: World,
  answers: boolean[] = [],
): IntentResult {
  return applyWithCtx(state, world, (ctx) => applyCombatIntent(ctx, intent), intent, answers);
}

/**
 * Résout une intention sur une copie de l'état ; une RuleError devient un refus. Si un héros peut
 * réagir et que les réactions sont demandées, l'intention est mise en attente (rien ne change
 * encore, sauf la question) : elle sera rejouée avec la réponse.
 */
function applyWithCtx(
  state: GameState,
  world: World,
  fn: (ctx: Ctx) => void,
  intent?: Intent,
  answers: boolean[] = [],
): IntentResult {
  const ctx: Ctx = {
    s: JSON.parse(JSON.stringify(state)) as GameState,
    world,
    dice: createRoller(state.rng),
    events: [],
    decisions: { answers, next: 0, ask: state.askReactions === true && !!intent },
  };
  const note = (intent as { note?: unknown } | undefined)?.note;
  try {
    if (typeof note === 'string' && note !== '') log(ctx, 'ai', note);
    fn(ctx);
    // Un soin en bouteille va dans la réserve commune.
    poolCures(ctx);
    // Une halte, tout est réglé : un Rider a peut-être quelque chose à dire.
    if (ctx.s.road?.step === 'halt') riderCalls(ctx);
  } catch (err) {
    if (err instanceof NeedDecision && intent) {
      return {
        ok: true,
        state: {
          ...state,
          rev: state.rev + 1,
          pendingReaction: { intent, answers, question: err.question, before: state },
        },
        events: [{ type: 'reactionAsked', creatureId: err.question.creatureId }],
      };
    }
    if (err instanceof RuleError) return reject(err.reason, err.message);
    throw err;
  }
  ctx.s.rng = ctx.dice.state;
  ctx.s.rev = state.rev + 1;
  return { ok: true, state: ctx.s, events: ctx.events };
}

function applySelect(state: GameState, characterIds: readonly string[]): IntentResult {
  const unique: string[] = [];
  for (const id of characterIds) {
    // Lot 7 : seuls les héros se sélectionnent (pas les gardes ni les ouvrages du fortin).
    if (!state.creatures.some((c) => c.id === id && isHero(c))) {
      return reject('invalid_selection', `Personnage inconnu : ${id}.`);
    }
    if (!unique.includes(id)) unique.push(id);
  }
  return {
    ok: true,
    state: { ...state, rev: state.rev + 1, selectedIds: unique },
    events: [{ type: 'selected', characterIds: [...unique] }],
  };
}

function applySetReactions(
  state: GameState,
  intent: Extract<Intent, { type: 'setReactions' }>,
): IntentResult {
  const c = state.creatures.find((x) => x.id === intent.creatureId && x.side === 'party');
  if (!c) return reject('unknown_character', `Personnage inconnu : ${intent.creatureId}.`);
  const updated = { ...c, reactions: { ...c.reactions, ...intent.reactions } };
  return {
    ok: true,
    state: {
      ...state,
      rev: state.rev + 1,
      creatures: state.creatures.map((x) => (x.id === c.id ? updated : x)),
    },
    events: [],
  };
}

function replaceCreature(state: GameState, updated: Creature): IntentResult {
  return {
    ok: true,
    state: {
      ...state,
      rev: state.rev + 1,
      creatures: state.creatures.map((x) => (x.id === updated.id ? updated : x)),
    },
    events: [],
  };
}

/**
 * Préparation des sorts (hors combat) : un sort par emplacement normal, puis par emplacement du
 * programme. Les emplacements déjà dépensés aujourd'hui le restent.
 */
function applySetPrepared(
  state: GameState,
  intent: Extract<Intent, { type: 'setPrepared' }>,
  world: World,
): IntentResult {
  if (state.combat) return reject('in_combat', 'On prépare ses sorts hors combat.');
  const c = state.creatures.find((x) => x.id === intent.creatureId && x.side === 'party');
  const t = c ? world.templates[c.templateId] : undefined;
  const sc = t?.spellcasting;
  if (!c || !t || !sc || !c.spellcasting)
    return reject('not_allowed', 'Ce personnage ne prépare pas de sorts.');
  // Lot 11 : le barde et l'ensorceleur lancent spontanément : rien à préparer.
  if (sc.spontaneous)
    return reject('not_allowed', `${c.name} lance ses sorts spontanément : rien à préparer.`);
  // Lot 7 : un sort par emplacement, rang par rang ; un sort de rang inférieur est intensifié.
  const layout = slotLayout(sc);
  if (intent.prepared.length !== layout.length)
    return reject('not_allowed', 'Nombre de sorts préparés incorrect.');
  for (let i = 0; i < intent.prepared.length; i++) {
    const id = intent.prepared[i] ?? '';
    const slot = layout[i];
    if (!slot || !preparableSpells(sc, slot).includes(id))
      return reject('not_allowed', `Sort non disponible dans cet emplacement : ${id}.`);
  }
  if (c.spellcasting.slots.some((x) => x.used && x.kind !== 'font'))
    return reject('not_allowed', 'Des emplacements ont déjà servi aujourd’hui.');
  const slots = prepareSlots(t, intent.prepared).map((slot, i) => ({
    ...slot,
    used: c.spellcasting?.slots[i]?.used ?? false,
  }));
  return replaceCreature(state, { ...c, spellcasting: { ...c.spellcasting, slots } });
}

function applySetExploration(
  state: GameState,
  intent: Extract<Intent, { type: 'setExploration' }>,
): IntentResult {
  if (state.combat) return reject('in_combat', 'L’activité d’exploration se choisit hors combat.');
  const c = state.creatures.find((x) => x.id === intent.creatureId && x.side === 'party');
  if (!c) return reject('unknown_character', `Personnage inconnu : ${intent.creatureId}.`);
  return replaceCreature(state, { ...c, exploration: intent.activity });
}

function applyMove(
  state: GameState,
  intent: Extract<Intent, { type: 'move' }>,
  world: World,
): IntentResult {
  if (state.combat) return reject('in_combat', 'En combat, on se déplace avec l’action Marcher.');
  const index = world.maps[state.mapId];
  if (!index) return reject('unknown_map', `Carte inconnue : ${state.mapId}.`);
  const mover = state.creatures.find((c) => c.id === intent.characterId && isHero(c));
  if (!mover || mover.mapId !== state.mapId) {
    return reject('unknown_character', `Personnage inconnu : ${intent.characterId}.`);
  }
  if (mover.dead || mover.unconscious)
    return reject('not_allowed', `${mover.name} ne peut pas se déplacer.`);
  if (intent.path.length < 2) {
    return reject('path_too_short', 'Le chemin doit contenir au moins deux cases.');
  }

  const cells: Cell[] = [];
  for (const p of intent.path) {
    const cell = index.cellAtPos(p);
    if (!cell) {
      return reject('unknown_cell', `Case inexistante (${p.x}, ${p.y}, couche ${p.layer}).`);
    }
    cells.push(cell);
  }
  const first = cells[0] as Cell;
  const last = cells[cells.length - 1] as Cell;
  // Avant une poursuite, chacun se place où il veut, mais à bord.
  if (state.road?.step === 'salvo' && !onConvoy(last))
    return reject('not_allowed', 'Le convoi roule : restez à bord.');
  if (!samePos(first, mover.pos)) {
    return reject('bad_start', 'Le chemin ne part pas de la position du personnage.');
  }
  const living = livingOnMap(state, state.mapId);
  // Chacun court à sa place avant l'abordage : d'une case à l'autre, sans chercher son chemin.
  const placing = state.road?.step === 'salvo' && cells.length === 2;
  if (placing && !last.walkable) return reject('invalid_step', 'On ne tient pas là.');
  for (let i = placing ? cells.length : 1; i < cells.length; i++) {
    const from = cells[i - 1] as Cell;
    const to = cells[i] as Cell;
    if (!isValidStep(index, from, to)) {
      return reject(
        'invalid_step',
        `Pas impossible de (${from.x}, ${from.y}) à (${to.x}, ${to.y}) : mur, coin, ou dénivelé sans escalier.`,
      );
    }
    if (living.some((c) => c.side === 'enemy' && samePos(c.pos, to))) {
      return reject('invalid_step', 'Un ennemi bloque le passage.');
    }
    if (living.some((c) => c.structure && !c.doorOpen && samePos(c.pos, to))) {
      return reject('invalid_step', 'Un ouvrage bloque le passage.');
    }
  }
  if (living.some((c) => c.id !== mover.id && samePos(c.pos, last))) {
    return reject('destination_occupied', 'La case d’arrivée est occupée.');
  }

  const costFeet = pathCostFeet(cells);
  const prev = cells[cells.length - 2] as Cell;
  const facing = facingFromStep(last.x - prev.x, last.y - prev.y) ?? mover.facing;
  const moved = { ...mover, pos: toPos(last), facing };
  let creatures = state.creatures.map((c) => (c.id === mover.id ? moved : c));
  let mapId = state.mapId;

  const events: GameEvent[] = [
    {
      type: 'moved',
      characterId: mover.id,
      path: cells.map(toPos),
      costFeet,
      strides: stridesNeeded(costFeet, mover.speedFeet),
    },
  ];

  // Transition : un personnage qui finit sur une case de transition emmène tout le groupe.
  if (last.transitionId !== undefined) {
    const transition = index.def.transitions.find((t) => t.id === last.transitionId);
    const target = transition ? world.maps[transition.targetMap] : undefined;
    const spawn = transition ? target?.def.spawns[transition.targetSpawn] : undefined;
    if (!transition || !target || !spawn) {
      return reject('bad_transition', `Transition ${last.transitionId} mal définie.`);
    }
    const party = creatures.filter((c) => isHero(c));
    const order = [moved, ...party.filter((c) => c.id !== mover.id)];
    const enemiesThere = creatures.filter(
      (c) => c.side === 'enemy' && c.mapId === target.def.id && !c.dead,
    );
    const spots = placeAround(target, spawn, order.length, (cell) =>
      enemiesThere.some((e) => samePos(e.pos, cell)),
    );
    const placed = new Map(order.map((c, i) => [c.id, spots[i] ?? spawn]));
    creatures = creatures.map((c) =>
      isHero(c) ? { ...c, mapId: target.def.id, pos: toPos(placed.get(c.id) ?? spawn) } : c,
    );
    events.push({
      type: 'mapChanged',
      fromMapId: state.mapId,
      toMapId: target.def.id,
      spawn: transition.targetSpawn,
      triggeredBy: mover.id,
    });
    mapId = target.def.id;
  }

  return { ok: true, state: { ...state, rev: state.rev + 1, mapId, creatures }, events };
}
