/**
 * Entrée en combat, initiative, début et fin de tour, issue du combat.
 * Initiative : Perception, ou Discrétion pour qui Évite d'être remarqué ; à égalité, l'ennemi
 * joue avant le personnage.
 * Mourant : jet de récupération (jet plat, DD 10 + mourant) au début du tour.
 * Endormi : test de Perception contre le bruit du combat (DD 10, hypothèse) au début du tour.
 * Durées : un effet de 1 minute (10 rounds) prend fin au début du tour de son lanceur.
 */
import { hasFind } from '../road/owned.ts';
import { saddleWatch } from '../road/saddle.ts';
import { foesOnRoad, moreToCome, roadRound, roadWatch } from '../road/pursuit.ts';
import { ROAD_MAP, isRiding, pilotOf } from '../road/layout.ts';
import { pursuitLoss, pursuitLost, pursuitWon } from '../road/setup.ts';
import { soulTurn } from './heroPowers3.ts';
import { sleightOfHand } from './twin.ts';
import { fillHand, tidyThreads } from './heroPowers2.ts';
import { dreadTouch, endDread, inDread } from './feats24.ts';
import { savesAtTurnEnd } from './spells24.ts';
import { ZONE_NAMES, zonesAtTurnEnd, zonesAtTurnStart } from './zones.ts';
import { abandonEngines, catapultRound, wearWorks } from './siege.ts';
import { bossPhase, bossRound } from './bosses.ts';
import { maxHpOf } from './conditions.ts';
import { heal } from './core.ts';
import { hasMinor, hasPact, hasRelic, isChallenger } from '../survival/relics.ts';
import { hasKit, hasTrait } from '../survival/heroes.ts';
import { stenchAtTurnStart } from './monsters12.ts';
import {
  confusedTurn,
  hasEffect,
  isConfused,
  perceptionBonus,
  perceptionStatusPenalty,
} from './conditions.ts';
import { forgetVision } from '../vision/view.ts';
import { recoverDropped } from './maneuvers.ts';
import { avoidNoticeAtStart, clearAllStealth } from './stealth.ts';
import { groupDefeated } from '../inventory/loot.ts';
import { survivalLoss, survivalLost, waveRepelled } from '../survival/run.ts';
import { SHIELDS } from '../data/items.ts';
import { DEGREE_LABELS, degreeOf, isSuccess } from '../rules/checks.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, CombatState, GameState, Intent, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { DAMAGE_TYPE_LABELS } from '../data/spells.ts';
import {
  FURIOUS_FOOTFALLS_LABEL,
  addEffect,
  clearEffects,
  dropRageSpeed,
  expireTimedEffects,
  expireTimedEffectsAtTurnEnd,
} from './effects.ts';
import { wornSpeedBonus } from '../data/worn.ts';
import {
  applyDamage,
  endMinionActivation,
  fail,
  getCreature,
  increaseDying,
  log,
  rollCheck,
  rollDice,
  setProne,
  signed,
  templateOf,
} from './core.ts';
import { cadenceSpent } from './pathPowers.ts';
import {
  conditionsAtTurnEnd,
  dismissAllSummons,
  fastHealingAtTurnStart,
  isHero,
  summonsAtTurnEnd,
  turnActions,
} from './summons.ts';

/** DD du test de Perception d'une créature endormie au milieu d'un combat (hypothèse du lot 2b). */
export const NOISE_DC = 10;

export const RAGE_ROUNDS = 10;

export function enterRage(ctx: Ctx, c: Creature): void {
  const t = templateOf(ctx.world, c);
  c.raging = true;
  c.rageRoundsLeft = RAGE_ROUNDS;
  if (!c.rageTempHpUsed) {
    c.tempHp = Math.max(c.tempHp, t.rageTempHp ?? 0);
    c.rageTempHpUsed = true;
  }
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Rage' });
  log(ctx, 'info', `${c.name} entre en rage (${c.tempHp} PV temporaires).`);
  // Lot 11 : Pas furieux (barbare 3) : +10 ft en rage au lieu de +5 (les 5 premiers sont comptés).
  if (t.abilities.furiousFootfalls)
    addEffect(ctx, c, { kind: 'speed', value: 5, label: FURIOUS_FOOTFALLS_LABEL });
}

function endRage(ctx: Ctx, c: Creature): void {
  if (!c.raging) return;
  dropRageSpeed(ctx, c);
  c.raging = false;
  c.rageRoundsLeft = 0;
  c.tempHp = 0;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Fin de la rage' });
  log(ctx, 'info', `La rage de ${c.name} prend fin.`);
}

/** Entrée en combat : tout le groupe présent et tous les ennemis du groupe de la cible. */
export function startCombat(ctx: Ctx, target: Creature): void {
  const s = ctx.s;
  const participants = s.creatures.filter(
    (c) =>
      // Le pilote, sur le dos de Grand-Mère, a son tour tant que le convoi roule.
      (c.mapId === s.mapId || (isRiding(c) && s.mapId === ROAD_MAP && !s.road?.scene)) &&
      !c.dead &&
      // Lot 7 : les ouvrages du fortin n'ont pas de tour.
      !c.structure &&
      // Un cheval agit avec son cavalier.
      !c.mount &&
      ((c.side === 'party' && !c.unconscious) || (c.side === 'enemy' && c.group === target.group)),
  );
  // Les engins n'ont encore rien tiré dans ce combat-ci.
  for (const c of s.creatures) {
    delete c.firedRound;
    delete c.twice;
    if (s.road && c.structure) c.unloaded = [];
  }
  const totals: Record<string, number> = {};
  const skills: Record<string, 'perception' | 'stealth'> = {};
  log(ctx, 'turn', 'Combat !');
  // Lot 10, étape 4 : bottes de bond : +5 ft de bonus d'objet à la Vitesse pendant le combat.
  for (const c of participants) {
    delete c.compositionRound;
    const bonus = wornSpeedBonus(c);
    if (bonus > 0)
      addEffect(ctx, c, { kind: 'speed', value: bonus, label: `Bottes de bond (+${bonus} ft)` });
  }
  for (const c of participants) {
    const t = templateOf(ctx.world, c);
    const natural = ctx.dice.die(20);
    const stealth =
      c.side === 'party' && c.exploration === 'avoidNotice' && t.skills?.stealth !== undefined;
    skills[c.id] = stealth ? 'stealth' : 'perception';
    // Lot 7, étape 3 : Initiative incroyable : +2 de circonstance.
    // Lot 9, étape 4 : aveuglé, fasciné, assourdi (initiative) : malus de statut à la Perception.
    const modifier =
      (stealth ? (t.skills?.stealth ?? 0) : t.perception) -
      (stealth ? c.frightened : perceptionStatusPenalty(c, true) - perceptionBonus(c)) +
      (t.abilities.incredibleInitiative ? 2 : 0) +
      (c.id === ctx.s.survival?.heroId && hasMinor(ctx.s, 'plume') ? 2 : 0) +
      (c.side === 'enemy' && hasPact(s, 'avant-garde') ? 4 : 0);
    totals[c.id] = natural + modifier;
    ctx.events.push({
      type: 'roll',
      creatureId: c.id,
      detail: {
        label: 'Initiative',
        natural,
        modifier,
        total: natural + modifier,
        dc: 0,
        degree: 'success',
      },
    });
    log(
      ctx,
      'roll',
      `Initiative de ${c.name}${stealth ? ' (Discrétion)' : ''} : d20 ${natural} ${signed(modifier)} = ${natural + modifier}.`,
    );
  }
  // Lot 8, étape 2 : Éviter d'être remarqué : on peut commencer inaperçu.
  avoidNoticeAtStart(ctx, participants, totals, skills);
  // Rogue Riders : le pilote ouvre chaque round, avant tout le monde.
  const pilot = pilotOf(s)?.id;
  const order = [...participants]
    .sort((a, b) => {
      if (a.id === pilot || b.id === pilot) return a.id === pilot ? -1 : 1;
      const d = (totals[b.id] ?? 0) - (totals[a.id] ?? 0);
      if (d !== 0) return d;
      if (a.side !== b.side) return a.side === 'enemy' ? -1 : 1;
      const p = templateOf(ctx.world, b).perception - templateOf(ctx.world, a).perception;
      return p !== 0 ? p : a.id.localeCompare(b.id);
    })
    .map((c) => c.id);
  const first = order[0] ?? '';
  const combat: CombatState = {
    group: target.group,
    round: 1,
    order,
    initiative: totals,
    activeId: first,
    actionsLeft: 3,
    attacksThisTurn: 0,
    targetsAttackedThisTurn: [],
    diagonalParity: 0,
    reactionAvailable: Object.fromEntries(participants.map((c) => [c.id, true])),
    precisionUsedThisRound: {},
    demoralizeImmune: {},
    outcome: null,
    flourishUsed: false,
    acted: [],
    initiativeSkill: skills,
    minion: null,
    lastStrike: null,
  };
  s.combat = combat;
  ctx.events.push({ type: 'combatStarted', order: [...order], initiative: { ...totals } });
  log(
    ctx,
    'turn',
    `Ordre : ${order.map((id) => s.creatures.find((c) => c.id === id)?.name ?? id).join(', ')}.`,
  );
  // Quick-Tempered : le barbare entre en rage en lançant l'initiative.
  for (const c of participants) {
    const t = templateOf(ctx.world, c);
    if (t.abilities.rage && t.abilities.quickTempered && !c.raging) enterRage(ctx, c);
  }
  startTurn(ctx, first);
  settle(ctx);
}

function recoveryCheck(ctx: Ctx, c: Creature): void {
  const dc = 10 + c.dying;
  const natural = ctx.dice.die(20);
  const degree = degreeOf(natural, dc, natural);
  ctx.events.push({
    type: 'roll',
    creatureId: c.id,
    detail: { label: 'Récupération', natural, modifier: 0, total: natural, dc, degree },
  });
  log(
    ctx,
    'roll',
    `Jet de récupération de ${c.name} : ${natural} contre DD ${dc} → ${DEGREE_LABELS[degree]}.`,
  );
  if (degree === 'critSuccess' || degree === 'success') {
    c.dying = Math.max(0, c.dying - (degree === 'critSuccess' ? 2 : 1));
    if (c.dying === 0) {
      c.wounded += 1;
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: c.id,
        text: `Stabilisé, blessé ${c.wounded}`,
      });
      log(
        ctx,
        'info',
        `${c.name} n’est plus mourant (blessé ${c.wounded}) mais reste inconscient.`,
      );
    } else {
      ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `Mourant ${c.dying}` });
    }
  } else {
    increaseDying(ctx, c, degree === 'critFailure' ? 2 : 1);
  }
}

export function startTurn(ctx: Ctx, id: string): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  const c = ctx.s.creatures.find((x) => x.id === id);
  if (!c) return;
  combat.activeId = id;
  // Lot 7 : ralenti en permanence (zombis) : moins d'actions.
  combat.actionsLeft = turnActions(ctx.world, c, false);
  // Lot 9, étape 3 : étourdi N : N actions de moins (le ralenti compte dedans), puis N baisse.
  if ((c.stunned ?? 0) > 0) {
    const lost = Math.min(c.stunned ?? 0, 3);
    combat.actionsLeft = Math.min(combat.actionsLeft, 3 - lost);
    c.stunned = (c.stunned ?? 0) - lost;
    if (c.stunned <= 0) delete c.stunned;
    log(ctx, 'info', `${c.name} est étourdi : ${lost} action(s) de moins.`);
  }
  combat.weaponAttacks = {};
  combat.missedWith = [];
  // Lot 9, étape 4 : accéléré : une action de plus (Frapper ou Marcher).
  combat.quickenedLeft = 0;
  // Esquive bondissante : le pas gagné pendant le tour de l'autre.
  if (c.spring) {
    delete c.spring;
    combat.freeStep = c.id;
  }
  if (hasEffect(c, 'quickened') && canAct(c)) {
    combat.actionsLeft += 1;
    combat.quickenedLeft = 1;
  }
  // Rogue Riders, « Les vingt-deux montres ».
  if (
    combat.round === 1 &&
    (id === ctx.s.survival?.heroId || c.companion) &&
    canAct(c) &&
    hasFind(ctx.s, 'montres')
  ) {
    combat.actionsLeft += 1;
    log(ctx, 'info', `${c.name} regarde sa montre : une action de plus.`);
  }
  if (id === ctx.s.survival?.heroId && canAct(c)) {
    if (hasPact(ctx.s, 'ermite')) combat.actionsLeft += 1;
    if (hasRelic(ctx.s, 'verbe')) c.firstWord = true;
    if (ctx.s.survival.lastWord) {
      delete ctx.s.survival.lastWord;
      combat.actionsLeft += 1;
      log(ctx, 'info', `Dernier mot : ${c.name} a une action de plus.`);
    }
    if (combat.round === 1 && hasTrait(ctx.s, 'devant')) combat.actionsLeft += 1;
  }
  delete combat.beats;
  soulTurn(ctx, c);
  sleightOfHand(ctx, c);
  if (id === ctx.s.survival?.heroId && canAct(c) && hasTrait(ctx.s, 'somme')) {
    const hand = fillHand(ctx);
    if (new Set(hand).size < hand.length) {
      combat.actionsLeft += 1;
      log(ctx, 'info', `Somme nulle : deux dés égaux, ${c.name} a une action de plus.`);
    }
  }
  // Relique « Sablier fendu » : une action de plus au premier round.
  if (combat.round === 1 && id === ctx.s.survival?.heroId && hasRelic(ctx.s, 'sablier')) {
    combat.actionsLeft += 1;
    log(ctx, 'info', `Sablier fendu : ${c.name} a une action de plus.`);
  }
  // Lot 9, étape 4 : confus : pas de réaction.
  if (isConfused(c)) combat.reactionAvailable[id] = false;
  // Lot 10 : Injonction : il se jette à terre (sa première action, ou tout son tour).
  const order = (c.effects ?? []).find((e) => e.kind === 'commanded');
  if (order && canAct(c)) {
    c.effects = (c.effects ?? []).filter((e) => e !== order);
    if (!c.prone) setProne(ctx, c, 'Injonction');
    combat.actionsLeft = order.value >= 3 ? 0 : Math.max(0, combat.actionsLeft - 1);
    log(
      ctx,
      'info',
      `${c.name} obéit à l’injonction : à terre${order.value >= 3 ? ', il y passe tout son tour' : ' (1 action)'}.`,
    );
  }
  combat.minion = null;
  combat.attacksThisTurn = 0;
  combat.targetsAttackedThisTurn = [];
  combat.diagonalParity = 0;
  combat.flourishUsed = false;
  delete combat.finisherDone;
  delete combat.shadeMoved;
  combat.reactionAvailable[id] = true;
  combat.turnFresh = true;
  if (!combat.acted.includes(id)) combat.acted.push(id);
  // Lot 7 : le Cri de guerre de cette créature prend fin au début de son tour.
  for (const x of ctx.s.creatures) if (x.battleCryBy === id) delete x.battleCryBy;
  // Lever un bouclier (ou le sort Bouclier) dure jusqu'au début du tour suivant.
  c.shieldRaised = false;
  c.shieldSpell = false;
  delete c.quickBlockSpent;
  delete c.riposteSpent;
  ctx.events.push({ type: 'turnStarted', creatureId: id, round: combat.round });
  log(ctx, 'turn', `— Round ${combat.round}, tour de ${c.name}.`);
  expireEffects(ctx, c, combat.round);
  // Lot 7, étape 3 : états posés par cette créature (Liane entravante, Distorsion du vide…).
  expireTimedEffects(ctx, c.id, combat.round);
  zonesAtTurnStart(ctx, c);
  if (c.dead || !ctx.s.creatures.includes(c)) return;
  fastHealingAtTurnStart(ctx, c);
  // Lot 12 : aura de puanteur des harpies.
  stenchAtTurnStart(ctx, c);
  dreadTouch(ctx, c);
  if (!c.dead && c.dying > 0) recoveryCheck(ctx, c);
  if (!c.dead && c.asleep) {
    const t = templateOf(ctx.world, c);
    const degree = rollCheck(
      ctx,
      c,
      [
        { label: 'Perception', value: t.perception },
        { label: 'inconscient', value: -4 },
      ],
      NOISE_DC,
      { label: 'Perception (bruit du combat)' },
    );
    if (isSuccess(degree)) {
      c.asleep = false;
      ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Réveillé' });
      log(ctx, 'info', `${c.name} se réveille.`);
    }
  }
  // Lot 9, étape 4 : confus : ses actions partent toutes seules, au hasard.
  if (!c.dead && canAct(c) && isConfused(c)) confusedTurn(ctx, c);
}

/** Fin des effets d'une minute lancés par cette créature, ou qui la visent. */
function expireEffects(ctx: Ctx, c: Creature, round: number): void {
  if (c.bless && round >= c.bless.endsRound) {
    c.bless = null;
    log(ctx, 'info', `La Bénédiction de ${c.name} prend fin.`);
  }
  if (c.dread && round >= c.dread.endsRound) endDread(ctx, c);
  const ending = ctx.s.zones.filter((z) => z.casterId === c.id && round >= z.endsRound);
  if (ending.length > 0) {
    ctx.s.zones = ctx.s.zones.filter((z) => !ending.includes(z));
    for (const kind of new Set(ending.map((z) => z.kind)))
      log(ctx, 'info', `Fin du sort de ${c.name} : ${ZONE_NAMES[kind]}.`);
    // Lot 10, étape 2 : l'éclairage change.
    if (ending.some((z) => ['darkness', 'mist', 'cloud'].includes(z.kind))) forgetVision(ctx.s);
  }
  if (c.healersBlessingEnds > 0 && round >= c.healersBlessingEnds) c.healersBlessingEnds = 0;
}

function endTurnEffects(ctx: Ctx, c: Creature): void {
  cadenceSpent(ctx, c);
  // Lot 7, étape 3 : une métamagie inutilisée est perdue à la fin du tour.
  c.spellshape = null;
  if (ctx.s.combat) ctx.s.combat.freeStep = null;
  // Lot 9 : effets « jusqu'à la fin de votre (prochain) tour » (Feinter).
  if (ctx.s.combat) expireTimedEffectsAtTurnEnd(ctx, c.id, ctx.s.combat.round);
  const round = ctx.s.combat?.round ?? 0;
  // Spirale d'horreurs non maintenue ; second drain de l'objet lié non utilisé.
  if (c.dread?.sustainedRound !== undefined && c.dread.sustainedRound < round) endDread(ctx, c);
  if (c.spellcasting?.bondExtra && c.spellcasting.bondExtra.endsRound <= round)
    delete c.spellcasting.bondExtra;
  // Régénération coupée « jusqu'à la fin de son prochain tour ».
  delete c.regenOff;
  // Dégâts persistants : on les subit, puis un jet plat DD 15 y met fin.
  for (const p of [...c.persistent]) {
    if (c.dead) break;
    const label = DAMAGE_TYPE_LABELS[p.type] ?? p.type;
    // Lot 7 : dés de dégâts persistants (1d4 feu), relancés à chaque tour.
    const amount = p.dice ? rollDice(ctx, p.dice.count, p.dice.sides).total + p.amount : p.amount;
    log(ctx, 'damage', `${c.name} subit ${amount} dégât(s) de ${label} persistant(s).`);
    // Lot 9, étape 4 : pas une attaque ni un sort (le confus ne s'en remet pas).
    ctx.quietDamage = true;
    applyDamage(ctx, c, amount, false, 0, p.type);
    ctx.quietDamage = false;
    if (!ctx.s.creatures.includes(c)) return;
    const natural = ctx.dice.die(20);
    if (natural >= 15) {
      c.persistent = c.persistent.filter((x) => x !== p);
      // Lot 7 : la Vitesse perdue avec le saignement des chausse-trappes revient.
      if (p.slowFeet) c.speedFeet += p.slowFeet;
      log(ctx, 'info', `Jet plat ${natural} contre DD 15 : le ${label} sur ${c.name} cesse.`);
    }
  }
  // Lot 7 : poisons, empoignades, convocations non maintenues.
  conditionsAtTurnEnd(ctx, c);
  savesAtTurnEnd(ctx, c);
  zonesAtTurnEnd(ctx, c);
  summonsAtTurnEnd(ctx, c);
  if (c.frightened > 0) {
    // Ténacité naine : effrayé diminue de 2 au lieu de 1.
    const by = templateOf(ctx.world, c).abilities.dwarvenDoughtiness ? 2 : 1;
    // Chant funeste, Spirale d'horreurs : pas en dessous de 1 dans l'aura.
    const before = c.frightened;
    c.frightened = Math.max(inDread(ctx, c) ? 1 : 0, c.frightened - by);
    if (c.frightened !== before)
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: c.id,
        text: c.frightened > 0 ? `Effrayé ${c.frightened}` : 'N’est plus effrayé',
      });
  }
  if (c.raging) {
    c.rageRoundsLeft -= 1;
    if (c.rageRoundsLeft <= 0) endRage(ctx, c);
  }
}

/** Fin du tour du combattant actif, puis passage au suivant (les inconscients jouent seuls). */
export function endTurn(ctx: Ctx, between?: (ended: Creature) => void): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  const current = ctx.s.creatures.find((x) => x.id === combat.activeId);
  if (current && !current.dead) endTurnEffects(ctx, current);
  // Challenger : un boss agit entre deux tours (combat/actions.ts).
  if (current) between?.(current);
  if (!ctx.s.combat || ctx.s.combat.outcome) return;
  advance(ctx);
  settle(ctx);
}

/** Nouveau round : pièges réarmés (Ressort d'horloger), chaudrons remplis (Chaudron sans fond). */
function windUp(ctx: Ctx): void {
  const s = ctx.s;
  if (!s.survival) return;
  if (hasRelic(s, 'ressort'))
    s.traps = (s.traps ?? []).map((t) => (t.spent ? { ...t, spent: false } : t));
  if (hasRelic(s, 'fond'))
    for (const c of s.creatures) if (c.structure === 'cauldron' && !c.dead) c.unloaded = [];
}

/** Survie : le dernier ennemi debout est repéré, et fonce sur le cœur : plus de cache-cache. */
function exposeLast(ctx: Ctx): void {
  const s = ctx.s;
  if (!s.survival || s.survival.phase !== 'fight' || s.road) return;
  const left = s.creatures.filter(
    (c) =>
      c.side === 'enemy' && !c.dead && c.hp > 0 && !c.structure && !templateOf(ctx.world, c).engine,
  );
  const [last] = left;
  if (left.length !== 1 || !last || last.exposed) return;
  last.exposed = true;
  delete last.stealth;
  forgetVision(s);
  ctx.events.push({ type: 'lastFoe', creatureId: last.id });
  log(ctx, 'info', `Il n’en reste qu’un : ${last.name} est repéré, et fonce sur le cœur.`);
}

function advance(ctx: Ctx, turnEnded = true): void {
  const combat = ctx.s.combat;
  if (!combat || combat.order.length === 0) return;
  const ended = combat.activeId;
  // Lot 9 : qui a retardé après cette créature revient maintenant, juste après elle.
  const back = turnEnded ? (combat.delayed ?? []).find((d) => d.afterId === ended) : undefined;
  if (back && ctx.s.creatures.find((x) => x.id === back.id && !x.dead)) {
    rejoin(ctx, back.id, ended);
    return;
  }
  bossPhase(ctx);
  abandonEngines(ctx);
  exposeLast(ctx);
  let next = combat.order.indexOf(ended);
  // Les morts restent dans l'ordre (pour l'affichage du journal) mais n'ont plus de tour.
  for (let step = 0; step <= combat.order.length; step++) {
    next += 1;
    if (next >= combat.order.length) {
      next = 0;
      combat.round += 1;
      combat.precisionUsedThisRound = {};
      mendHeart(ctx);
      trollBlood(ctx);
      bossRound(ctx);
      catapultRound(ctx);
      wearWorks(ctx);
      windUp(ctx);
      if (ctx.s.road) roadRound(ctx);
    }
    const id = combat.order[next] ?? '';
    const c = ctx.s.creatures.find((x) => x.id === id);
    if (!c || c.dead || c.leftBehind) continue;
    // Lot 9 : un tour retardé tout un round sans revenir : on reprend sa place, actions perdues.
    if ((combat.delayed ?? []).some((d) => d.id === id)) {
      combat.delayed = (combat.delayed ?? []).filter((d) => d.id !== id);
      log(ctx, 'info', `${c.name} n’a pas repris son tour retardé : il joue à sa place.`);
    }
    break;
  }
  startTurn(ctx, combat.order[next] ?? '');
}

/** Lot 9 : retour d'un tour retardé, juste après `afterId` ; sa place d'initiative change. */
function rejoin(ctx: Ctx, id: string, afterId: string): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  const c = ctx.s.creatures.find((x) => x.id === id);
  combat.delayed = (combat.delayed ?? [])
    .filter((d) => d.id !== id)
    // Ceux qui attendaient la même créature passeront après celui-ci.
    .map((d) => (d.afterId === afterId ? { ...d, afterId: id } : d));
  combat.order = combat.order.filter((x) => x !== id);
  combat.order.splice(combat.order.indexOf(afterId) + 1, 0, id);
  combat.initiative[id] = combat.initiative[afterId] ?? combat.initiative[id] ?? 0;
  log(ctx, 'turn', `${c?.name ?? id} reprend son tour retardé.`);
  startTurn(ctx, id);
}

/**
 * Lot 9 : Retarder (Player Core p. 416), au début de son tour. Les effets néfastes de fin de tour
 * ont lieu tout de suite ; plus de réaction jusqu'au retour.
 */
export function delayTurn(ctx: Ctx, intent: Extract<Intent, { type: 'delay' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (combat.minion) fail('not_allowed', 'Une créature convoquée agit en ce moment.');
  if (combat.turnFresh === false)
    fail('not_allowed', 'Retarder se décide au début du tour, avant toute action.');
  if (isConfused(c)) fail('not_allowed', `${c.name} est confus : il ne peut pas retarder.`);
  const after = getCreature(ctx.s, intent.afterId);
  if (after.id === c.id) fail('not_allowed', 'Choisissez une autre créature.');
  if (after.dead || !combat.order.includes(after.id))
    fail('invalid_target', `${after.name} n’a plus de tour.`);
  if ((combat.delayed ?? []).some((d) => d.id === after.id))
    fail('invalid_target', `${after.name} retarde aussi son tour.`);
  combat.delayed = [...(combat.delayed ?? []), { id: c.id, afterId: after.id }];
  combat.reactionAvailable[c.id] = false;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Retarde' });
  log(ctx, 'info', `${c.name} retarde son tour : il agira après ${after.name}.`);
  endTurnEffects(ctx, c);
  advance(ctx, false);
  settle(ctx);
}

/**
 * Vérifie l'issue du combat, puis fait jouer automatiquement les combattants qui ne peuvent
 * pas agir (inconscients : jet de récupération puis fin du tour ; morts : sautés).
 */
export function settle(ctx: Ctx): void {
  // Boss passé sous la moitié de ses PV : la seconde phase part au coup même.
  if (ctx.s.combat && !ctx.s.combat.outcome) bossPhase(ctx);
  if (ctx.s.road) {
    roadWatch(ctx);
    saddleWatch(ctx);
  }
  tidyThreads(ctx);
  for (let guard = 0; guard < 100; guard++) {
    if (checkOutcome(ctx)) return;
    const combat = ctx.s.combat;
    if (!combat) return;
    // Lot 7 : un sbire agit pendant le tour de son lanceur ; il rend la main quand il ne peut plus.
    if (combat.minion) {
      const m = ctx.s.creatures.find((c) => c.id === combat.minion?.id);
      if (m && canAct(m) && combat.actionsLeft > 0) return;
      endMinionActivation(ctx);
      continue;
    }
    const active = ctx.s.creatures.find((c) => c.id === combat.activeId);
    // Lot 9, étape 4 : un confus qui a tout joué finit son tour de lui-même.
    const spent = !!active && isConfused(active) && combat.actionsLeft <= 0;
    if (active && canAct(active) && combat.order.includes(active.id) && !spent) return;
    if (active && !active.dead) endTurnEffects(ctx, active);
    advance(ctx);
  }
}

/** Victoire : plus d'ennemi vivant dans le groupe. Défaite : plus aucun personnage capable d'agir. */
/** PV après une vague : la moitié des PV perdus revient (arrondie en faveur du blessé). */
export function restedHp(world: World, c: Creature): number {
  return c.hp + Math.ceil(Math.max(0, maxHpOf(world, c) - c.hp) / 2);
}

/** Survie : PV à la fin de la vague ; en Challenger, elle ne rend rien (1 PV pour qui est à terre). */
function afterWaveHp(s: GameState, world: World, c: Creature): number {
  return isChallenger(s) || (c.id === s.survival?.heroId && hasKit(s, 'ost'))
    ? Math.max(1, c.hp)
    : restedHp(world, c);
}

export function checkOutcome(ctx: Ctx): boolean {
  const s = ctx.s;
  const combat = s.combat;
  if (!combat || combat.outcome) return true;
  // Lot 7 : un ennemi assommé (attaque non létale) est hors de combat.
  const enemiesLeft = s.road
    ? // Rogue Riders : le col atteint, la poursuite est finie ; sinon, des chars peuvent encore venir.
      !s.road.passed && (foesOnRoad(s).length > 0 || moreToCome(s))
    : s.creatures.some(
        (c) =>
          c.side === 'enemy' &&
          c.group === combat.group &&
          !c.dead &&
          !(c.unconscious && c.hp === 0),
      );
  // Le héros est tombé avec le dernier ennemi : la run est perdue quand même.
  const alone = s.survival?.heroId;
  const heroGone = !!alone && !s.creatures.some((c) => c.id === alone && !c.dead);
  if (!enemiesLeft && !heroGone) {
    // Lot 7 : les créatures convoquées s'en vont avec la fin du combat.
    dismissAllSummons(ctx);
    s.combat = null;
    // Lot 8, étape 2 : plus de discrétion à suivre hors combat ; ni d'escalade (étape 3).
    clearAllStealth(ctx);
    for (const c of s.creatures) delete c.climb;
    // Lot 9 : chacun ramasse l'arme qu'on lui a fait lâcher.
    for (const c of s.creatures) {
      if (c.dropped) recoverDropped(c);
      // Lot 9 : hors combat, on reprend son arme à deux mains sans y penser.
      if (c.oneHanded) delete c.oneHanded;
      delete c.stunned;
      // Lot 10 : les immunités temporaires aux sorts ne durent pas au-delà du combat.
      delete c.spellImmunities;
      // Lot 11 : le compte des compositions repart à chaque combat (les rounds aussi).
      delete c.compositionRound;
      // Lot 10, étape 4 : « une fois par jour » des objets portés : une fois par combat.
      delete c.itemUses;
      // Lot 9, étape 4 : la campagne n'a pas de repos : fatigué, drainé et condamné cessent
      // avec le combat (en survie, ils baissent entre deux vagues).
      if (!s.survival) {
        delete c.fatigued;
        delete c.drained;
        delete c.doomed;
      }
    }
    for (const c of s.creatures) {
      if (c.side !== 'party' || c.dead) continue;
      const t = templateOf(ctx.world, c);
      // Lot 11 : un renfort à terre (mourant ou inconscient à 0 PV) se relève à 1 PV seulement.
      const downed = !!c.companion && !!s.survival && (c.hp === 0 || c.dying > 0);
      c.afflictions = [];
      c.restraint = null;
      // Lot 7, étape 3 : et les états à durée (armure mystique comprise).
      clearEffects(c);
      delete c.saddle;
      // Simplification du lot 2 (Soigner les blessures hors périmètre) : le groupe récupère tout.
      // Lot 2b : les points de focalisation reviennent (Refocaliser, 10 minutes), pas les emplacements.
      if (c.spellcasting) c.spellcasting.focusPoints = t.spellcasting?.focus?.points ?? 0;
      Object.assign(c, {
        prone: false,
        asleep: false,
        shieldSpell: false,
        shieldSpellSpent: false,
        bless: null,
        healersBlessingEnds: 0,
        persistent: [],
        // Survie : la moitié des PV perdus seulement ; le reste se soigne (potions, infirmerie).
        hp: s.survival ? afterWaveHp(s, ctx.world, c) : t.hpMax,
        tempHp: 0,
        dying: 0,
        wounded: 0,
        frightened: 0,
        unconscious: false,
        raging: false,
        rageRoundsLeft: 0,
        rageTempHpUsed: false,
        shieldRaised: false,
        shieldHp: SHIELDS[t.shieldId ?? '']?.hp ?? 0,
        shieldBroken: false,
        cover: 'none',
        preyId: null,
      });
      if (downed) {
        c.hp = 1;
        log(ctx, 'info', `${c.name}, tombé pendant la vague, se relève à 1 PV.`);
      }
    }
    s.zones = [];
    // Le Mur de pierre s'effondre avec la vague.
    s.creatures = s.creatures.filter((x) => x.structure !== 'stoneWall');
    // Lot 7 : mode survie : vague repoussée ; sinon (lot 5) drapeau « vaincu:<groupe> » (quêtes)
    // et tas de butin à fouiller.
    if (s.road) pursuitWon(ctx);
    else if (s.survival) waveRepelled(ctx, combat.group);
    else groupDefeated(ctx, combat.group);
    ctx.events.push({ type: 'combatEnded', result: 'victory' });
    log(
      ctx,
      'turn',
      s.survival
        ? isChallenger(s)
          ? 'Victoire ! En mode Challenger, personne ne récupère de PV.'
          : 'Victoire ! Chacun récupère la moitié de ses PV perdus.'
        : 'Victoire ! Le groupe reprend son souffle et récupère ses PV.',
    );
    return true;
  }
  // Lot 7 : mode survie : cœur détruit, magicien mort, ou plus aucun défenseur.
  if (s.survival) {
    const reason = s.road ? pursuitLoss(s) : survivalLoss(s);
    if (!reason) return false;
    combat.outcome = 'defeat';
    ctx.events.push({ type: 'combatEnded', result: 'defeat' });
    if (s.road) pursuitLost(ctx, reason);
    else survivalLost(ctx, reason);
    return true;
  }
  // Lot 7 : les créatures convoquées ne comptent pas (sans leur lanceur, elles disparaissent).
  const partyUp = s.creatures.some((c) => isHero(c) && c.mapId === s.mapId && canAct(c));
  if (!partyUp) {
    combat.outcome = 'defeat';
    ctx.events.push({ type: 'combatEnded', result: 'defeat' });
    log(ctx, 'turn', 'Défaite… Tout le groupe est hors de combat.');
    return true;
  }
  return false;
}

/** Pacte « Sang de troll » : chaque ennemi blessé regagne 2 PV à chaque nouveau round. */
function trollBlood(ctx: Ctx): void {
  const s = ctx.s;
  if (!hasPact(s, 'troll')) return;
  let n = 0;
  for (const c of s.creatures) {
    if (c.side !== 'enemy' || c.dead || c.hp <= 0 || c.group !== s.combat?.group) continue;
    const amount = Math.min(2, maxHpOf(ctx.world, c) - c.hp);
    if (amount <= 0 || templateOf(ctx.world, c).engine) continue;
    c.hp += amount;
    n += 1;
    ctx.events.push({ type: 'healed', creatureId: c.id, amount });
  }
  if (n)
    log(
      ctx,
      'info',
      `Sang de troll : ${n} ennemi${n > 1 ? 's' : ''} regagne${n > 1 ? 'nt' : ''} 2 PV.`,
    );
}

/** Relique « Pierre de garde » : le cœur regagne 5 PV à chaque nouveau round. */
function mendHeart(ctx: Ctx): void {
  if (!hasRelic(ctx.s, 'pierre')) return;
  const heart = ctx.s.creatures.find((c) => c.id === ctx.s.survival?.heartId);
  if (!heart || heart.dead || heart.hp >= maxHpOf(ctx.world, heart)) return;
  heal(ctx, heart, 5, 'Pierre de garde');
}
