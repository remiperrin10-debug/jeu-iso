/**
 * Cœur de la résolution du combat : contexte de traitement, journal, attaques (Frappes et
 * attaques de sort), défense, jets de sauvegarde, dégâts, soins, mise hors de combat et réactions.
 * Les fonctions de ce fichier travaillent sur une COPIE de l'état (ctx.s), créée par applyIntent :
 * l'état reçu n'est jamais modifié.
 */
import { GALLOP } from '../data/pregensMonte.ts';
import { heldBonus } from '../road/board.ts';
import { hasCard, hasFind } from '../road/owned.ts';
import { moduleOn } from '../road/foeConvoy.ts';
import { onConvoy, steedOf } from '../road/layout.ts';
import { unseated } from '../road/saddle.ts';
import { STUBBORN_HARDNESS, moodOf } from '../road/mood.ts';
import {
  CARRIED_MAP,
  bearerOf,
  caughtOut,
  feedHeart,
  fourthTenant,
  shareWithHeart,
  soulDamage,
  startledAwake,
} from './heroPowers3.ts';
import {
  afterCount,
  d20For,
  misledDie,
  pullThread,
  strategicDice,
  threadOf,
} from './heroPowers2.ts';
import {
  comeBack,
  guardFalls,
  hurtShade,
  shadeBehind,
  syncShade,
  throwerOf,
  tryRetribution,
  underCommand,
} from './heroPowers.ts';
import { shareWithTreize } from './heroPowers4.ts';
import { countOath, hasKit, hasTrait } from '../survival/heroes.ts';
import { absorbEnergy, cleave, opportuneBackstab } from './feats24.ts';
import { inDreadStance } from './pathPowers.ts';
import { fearless, hasPact, hasRelic, hasUpgrade, isChallenger } from '../survival/relics.ts';
import {
  confusionRecovery,
  deathThreshold,
  isConfused,
  isFascinated,
  maxHpOf,
} from './conditions.ts';
import { applyCritSpec, critSpecApplies } from './critSpec.ts';
import { offerHeroicRecovery, offerReroll } from './heroPoints.ts';
import { spiritBacklash, spiritGuard } from './spirits.ts';
import { afterMissed, hasPanache, isPreciseWeapon } from './swashbuckler.ts';
import { bombBurst, spendDose } from './bombs.ts';
import { attackFor, attacksOf, handsUsed, strikeBlocker, usesHands } from '../inventory/hands.ts';
import { NATURAL_WEAPONS, SHIELDS, WEAPONS, weaponById } from '../data/items.ts';
import type { WeaponDef } from '../data/items.ts';
import type { SaveType } from '../data/spells.ts';
import { DAMAGE_TYPE_LABELS, autoHeightenRank, heightenSteps, spellById } from '../data/spells.ts';
import { AFFLICTIONS } from '../data/afflictions.ts';
import { RUNES, armorEnergyResistances, armorRunesOf, weaponRunesOf } from '../data/runes.ts';
import { wornOf, wornSkillBonus, wornUsed } from '../data/worn.ts';
import { profileOf, wornPenalty } from '../data/wornOut.ts';
import {
  addEffect,
  dropRageSpeed,
  effectValue,
  enfeebledOf,
  fortifiedOf,
  sickenedOf,
} from './effects.ts';
import { hasEffect } from './flags.ts';
import { basicSaveFactor } from './spells.ts';
import { levelDc } from './spells11.ts';
import { isInert } from '../data/templates.ts';
import type { AttackProfile, CreatureTemplate } from '../data/templates.ts';
import { facingFromStep } from '../grid/directions.ts';
import {
  AWARENESS_LABELS,
  canPerceive,
  detectionOf,
  flatCheckChance,
  flatCheckDc,
  knowsWhere,
} from '../vision/detection.ts';
import type { Awareness } from '../vision/detection.ts';
import { climbingOffGuard } from './climb.ts';
import { wingThrash } from './monsters12.ts';
import type { Pos } from '../grid/types.ts';
import type { Degree, DegreeChances } from '../rules/checks.ts';
import {
  DEGREE_LABELS,
  degreeChances,
  degreeOf,
  degreeRank,
  isSuccess,
  shiftDegree,
} from '../rules/checks.ts';
import type { Roller } from '../rules/dice.ts';
import type { CoverResult } from '../rules/geometry.ts';
import {
  canAct,
  coverBetween,
  creaturesOnMap,
  distanceFeet,
  inLongReach,
  inMeleeReach,
  isFlankedBy,
  mapOf,
} from '../rules/geometry.ts';
import type {
  Creature,
  GameEvent,
  GameState,
  LogEntry,
  ReactionQuestion,
  RejectReason,
  World,
  TollSource,
} from '../state/types.ts';

export const LOG_LIMIT = 200;

export interface Ctx {
  s: GameState;
  world: World;
  dice: Roller;
  events: GameEvent[];
  /** Points d'héroïsme : ceux à qui l'on a déjà proposé de relancer pendant cette action. */
  askedReroll?: Set<string>;
  /** Réactions en direct : réponses déjà données, rejouées dans l'ordre. */
  decisions?: Decisions;
  /** Lot 9, étape 4 : dégâts qui ne viennent ni d'une attaque ni d'un sort (persistants). */
  quietDamage?: boolean;
  /** Qui frappe (attribution des dégâts dans les chiffres de la run). */
  hitter?: string;
  /** Dégâts d'un piège ou d'un engin : ils comptent pour les ouvrages. */
  tolling?: TollSource;
  /** Énergie écrasante : résistances aux énergies ignorées par le sort en cours. */
  pierceEnergy?: number;
  /** Lot 11 : Contre-représentation déjà jouée pour l'effet en cours de résolution. */
  counterPerformance?: { bardId: string; natural: number; total: number };
  /** Un fil de la Couturière tire : il ne se tire pas lui-même. */
  pulling?: boolean;
}

export interface Decisions {
  answers: boolean[];
  next: number;
  /** Poser la question (sinon : la case de la fiche décide). */
  ask: boolean;
}

/** Levée quand une réaction attend la réponse du joueur : l'intention est mise en attente. */
export class NeedDecision extends Error {
  readonly question: ReactionQuestion;
  constructor(question: ReactionQuestion) {
    super(question.title);
    this.question = question;
  }
}

/** Les réactions des héros sont-elles demandées aux joueurs ? */
export function askingReactions(ctx: Ctx): boolean {
  return !!ctx.decisions?.ask;
}

/**
 * Décision d'une réaction : réponse déjà donnée (rejeu), sinon question au joueur pour un héros,
 * sinon la case de la fiche (ennemis, tests, réactions non demandées).
 */
export function decide(ctx: Ctx, q: ReactionQuestion): boolean {
  const d = ctx.decisions;
  const c = ctx.s.creatures.find((x) => x.id === q.creatureId);
  // Lot 7 : les gardes du fortin (alliés menés par l'IA) réagissent seuls, comme les ennemis.
  if (!d || !d.ask || c?.side !== 'party' || c.npcAlly) return q.defaultYes;
  if (d.next < d.answers.length) return d.answers[d.next++] === true;
  const before = alreadyDone(ctx);
  const active = ctx.s.combat?.activeId;
  const otherId = q.otherId ?? (active !== q.creatureId ? active : undefined);
  throw new NeedDecision({ ...q, ...(before ? { before } : {}), ...(otherId ? { otherId } : {}) });
}

/** Ce que l'action en cours a déjà fait, pour décider en connaissance de cause. */
function alreadyDone(ctx: Ctx): string {
  const name = (id: string): string => ctx.s.creatures.find((c) => c.id === id)?.name ?? '?';
  const out: { id: string; text: string; hurt: number }[] = [];
  for (const e of ctx.events) {
    if (e.type === 'roll' && e.targetId && isWeaponLabel(e.detail.label))
      out.push({
        id: e.targetId,
        text: `${e.detail.label} sur ${name(e.targetId)}, ${DEGREE_LABELS[e.detail.degree]}`,
        hurt: 0,
      });
    else if (e.type === 'damage' && e.amount > 0) {
      const last = out[out.length - 1];
      if (last?.id === e.creatureId) last.hurt += e.amount;
      else out.push({ id: e.creatureId, text: name(e.creatureId), hurt: e.amount });
    }
  }
  const lines = out.slice(-3).map((x) => (x.hurt > 0 ? `${x.text} : −${x.hurt} PV` : x.text));
  return lines.length > 0 ? `Déjà fait : ${lines.join(' · ')}.` : '';
}

const isWeaponLabel = (label: string): boolean =>
  [...Object.values(WEAPONS), ...Object.values(NATURAL_WEAPONS)].some((w) => w.name === label) ||
  ['Baliste', 'Poings', 'Griffes du tigre'].includes(label);

export class RuleError extends Error {
  readonly reason: RejectReason;
  constructor(reason: RejectReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

export function fail(reason: RejectReason, message: string): never {
  throw new RuleError(reason, message);
}

/** « de Le Locataire » s'écrit « du Locataire » ; « de Archer », « d’Archer ». */
export const elide = (said: string): string =>
  said
    .replace(/\bde Le Locataire/g, 'du Locataire')
    .replace(/\bà Le Loc/g, 'au Loc')
    .replace(/\bde (?=[AEIOUÀÂÉÈÊÎÔ]\p{Ll})/gu, 'd’');

export function log(ctx: Ctx, kind: LogEntry['kind'], said: string): void {
  const text = elide(said);
  ctx.s.log.push({ kind, text });
  if (ctx.s.log.length > LOG_LIMIT) ctx.s.log.splice(0, ctx.s.log.length - LOG_LIMIT);
}

/** « Hors de portée » avec les deux nombres : ce qu'il manque se lit d'un coup d'œil. */
export const tooFar = (what: string, feet: number, range: number): string =>
  `${what} est à ${feet} ft, portée ${range} ft.`;

export function templateOf(world: World, c: Creature): CreatureTemplate {
  const t = profileOf(world, c);
  if (!t) throw new Error(`Profil inconnu : ${c.templateId}`);
  return t;
}

export function getCreature(s: GameState, id: string): Creature {
  const c = s.creatures.find((x) => x.id === id);
  if (!c) fail('unknown_character', `Créature inconnue : ${id}.`);
  return c;
}

export function attackOf(world: World, c: Creature, weaponId: string): AttackProfile {
  const blocker = strikeBlocker(world, c, weaponId);
  if (blocker) fail('not_allowed', blocker);
  const a = attackFor(world, c, weaponId);
  if (!a) fail('not_allowed', `${c.name} n’a pas d’arme ${weaponId}.`);
  return a;
}

export function face(c: Creature, toward: Pos): void {
  const dx = Math.sign(toward.x - c.pos.x);
  const dy = Math.sign(toward.y - c.pos.y);
  c.facing = facingFromStep(dx, dy) ?? c.facing;
}

export function signed(n: number): string {
  return `${n >= 0 ? '+' : ''}${n}`;
}

// ---------------------------------------------------------------------------
// Modificateurs communs (attaque et défense)

export interface ModifierPart {
  label: string;
  value: number;
}

export function sum(parts: ModifierPart[]): number {
  return parts.reduce((t, p) => t + p.value, 0);
}

/** L'attaquant est-il dans une Bénédiction alliée (la sienne comprise) ? */
export function blessedBy(s: GameState, c: Creature): Creature | undefined {
  return s.creatures.find(
    (b) =>
      b.bless !== null &&
      !b.dead &&
      b.side === c.side &&
      b.mapId === c.mapId &&
      distanceFeet(b.pos, c.pos) <= b.bless.radius,
  );
}

/** Attaque surprise : round 1, initiative en Discrétion, cible qui n'a pas encore agi. */
function surpriseAttack(s: GameState, world: World, attacker: Creature, target: Creature): boolean {
  const combat = s.combat;
  return (
    !!combat &&
    combat.round === 1 &&
    !!templateOf(world, attacker).abilities.surpriseAttack &&
    combat.initiativeSkill[attacker.id] === 'stealth' &&
    !combat.acted.includes(target.id)
  );
}

/**
 * Lot 9 : modificateurs d'un test de compétence (Athlétisme, Duperie…) : la compétence, le malus
 * d'attaques multiples pour une action d'attaque, le pire malus de statut, fortifié. Ce n'est pas
 * un jet d'attaque : ni « à terre », ni Bénédiction.
 */
export function skillCheckParts(
  s: GameState,
  c: Creature,
  base: ModifierPart,
  opts: { attack?: boolean; agile?: boolean; strBased?: boolean; dexBased?: boolean } = {},
): ModifierPart[] {
  const parts = showFalls(c, [base]);
  const combat = s.combat;
  if (opts.attack && combat?.activeId === c.id && combat.attacksThisTurn >= 1) {
    const n = combat.attacksThisTurn;
    const agile = !!opts.agile;
    parts.push({
      label: 'attaques multiples',
      value: n === 1 ? (agile ? -4 : -5) : agile ? -8 : -10,
    });
  }
  const st = statusPenalty(c, false, !!opts.dexBased, !!opts.strBased);
  // Lot 9, étape 4 : fasciné : −2 de statut aux compétences (sans cumul avec les autres statuts).
  if (isFascinated(c) && -(st?.value ?? 0) < 2) parts.push({ label: 'fasciné', value: -2 });
  else if (st) parts.push(st);
  const bonus = checkBonus(c);
  if (bonus) parts.push(bonus);
  return parts;
}

/** Raisons pour lesquelles la cible est prise au dépourvu face à cet attaquant. */
export function offGuardReasons(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
  melee: boolean,
): string[] {
  const out: string[] = [];
  // Lot 7 : un objet n'est jamais « pris au dépourvu ».
  if (target.structure) return out;
  if (melee && isFlankedBy(s, world, target, attacker)) out.push('tenaille');
  if (target.prone) out.push('à terre');
  if (target.asleep) out.push('endormi');
  else if (target.unconscious) out.push('inconscient');
  if (surpriseAttack(s, world, attacker, target)) out.push('attaque surprise');
  if (target.restraint?.kind === 'grabbed') out.push('empoigné');
  // Lot 9 : entravé ; pris au dépourvu par un effet (Feinter, Désarmer raté).
  if (target.restraint?.kind === 'restrained') out.push('entravé');
  for (const e of target.effects ?? []) {
    if (e.kind !== 'offGuard') continue;
    if (e.vs && e.vs !== attacker.id) continue;
    if (e.meleeOnly && !melee) continue;
    if (!out.includes(e.label.toLowerCase())) out.push(e.label.toLowerCase());
  }
  if (poisonedOffGuard(target)) out.push('venin');
  if (
    templateOf(world, attacker).abilities.naturesEdge &&
    (mapOf(world, target).cellAtPos(target.pos)?.terrain ?? 'normal') !== 'normal'
  )
    out.push('terrain difficile');
  if (target.side === 'enemy' && s.combat?.round === 1 && hasRelic(s, 'cloche'))
    out.push('cloche d’alarme');
  // Lot 9, étape 4 : confus.
  if (isConfused(target)) out.push('confus');
  if (shadeBehind(s, attacker, target)) out.push('l’ombre dans son dos');
  if (caughtOut(s, attacker)) out.push('arrivée de Mouche');
  if (hasTrait(s, 'patron') && threadOf(s, target.id)) out.push('patron de papier');
  if (hasEffect(target, 'paralyzed')) out.push('paralysé');
  // Lot 8, étape 3 : en pleine escalade (sans Vitesse d'escalade).
  if (climbingOffGuard(world, target)) out.push('escalade');
  // Lot 8, étape 2 : face à un attaquant caché ou non détecté, on est pris au dépourvu.
  if (canPerceive(target)) {
    const a = detectionOf(s, world, target, attacker);
    if (a === 'hidden' && !templateOf(world, target).abilities.blindFight)
      out.push('attaquant caché');
    else if (a === 'undetected' || a === 'unnoticed') out.push('attaquant non détecté');
  }
  return out;
}

/**
 * Bonus de circonstance à la CA : le plus élevé entre bouclier levé, sort Bouclier, abri et
 * Esquive agile (ils ne se cumulent pas).
 */
function circumstanceAc(
  world: World,
  target: Creature,
  cover: CoverResult,
  extra: ModifierPart | null,
): ModifierPart | null {
  const options: ModifierPart[] = [];
  if (target.shieldRaised && !target.shieldBroken) {
    const v = SHIELDS[templateOf(world, target).shieldId ?? '']?.acBonus ?? 0;
    if (v > 0) options.push({ label: 'bouclier levé', value: v });
  }
  if (target.shieldSpell) options.push({ label: 'sort Bouclier', value: 1 });
  const parry = effectValue(target, 'parry');
  if (parry > 0) options.push({ label: 'parade', value: parry });
  // Lot 8 : abri important (meurtrière) : +4.
  let coverBonus = cover === 'lesser' ? 1 : cover === 'standard' ? 2 : cover === 'greater' ? 4 : 0;
  if (target.cover === 'taken')
    coverBonus = cover === 'standard' || cover === 'greater' ? 4 : Math.max(coverBonus, 2);
  if (coverBonus > 0) {
    options.push({
      label: coverBonus === 4 ? 'abri supérieur' : coverBonus === 2 ? 'abri' : 'abri inférieur',
      value: coverBonus,
    });
  }
  if (extra) options.push(extra);
  if (options.length === 0) return null;
  return options.reduce((best, o) => (o.value > best.value ? o : best));
}

/**
 * Malus de statut : le pire entre effrayé, inconscient (−4) et maladroit (CA et Réflexes
 * seulement) ; ils ne se cumulent pas.
 */
export function statusPenalty(
  c: Creature,
  unconsciousPenalty = true,
  dexBased = false,
  strBased = false,
  /** Lot 9, étape 4 : CA ou jet de sauvegarde (fatigué). */
  defense = false,
  /** Lot 9, étape 4 : test de Constitution, comme la Vigueur (drainé). */
  conBased = false,
): ModifierPart | null {
  const asleep = unconsciousPenalty && (c.asleep || c.unconscious) ? 4 : 0;
  const clumsy = dexBased ? clumsyOf(c) : 0;
  // Lot 7, étape 3 : nauséeux (tous les tests et DD), affaibli (Force).
  const sick = sickenedOf(c);
  const weak = strBased ? enfeebledOf(c) : 0;
  const tired = defense && c.fatigued ? 1 : 0;
  const drained = conBased ? (c.drained ?? 0) : 0;
  const v = Math.max(c.frightened, asleep, clumsy, sick, weak, tired, drained);
  if (v === 0) return null;
  const label =
    v === asleep
      ? 'inconscient'
      : v === c.frightened
        ? 'effrayé'
        : v === sick
          ? `nauséeux ${sick}`
          : v === weak
            ? `affaibli ${weak}`
            : v === clumsy
              ? `maladroit ${clumsy}`
              : v === drained
                ? `drainé ${drained}`
                : 'fatigué';
  return { label, value: -v };
}

/**
 * Rogue Riders : le profil de qui est tombé compte déjà ses chutes. On les sort du premier chiffre
 * pour les montrer à part, partout où le détail d'un jet se lit.
 */
function showFalls(c: Creature, parts: ModifierPart[]): ModifierPart[] {
  const n = wornPenalty(c);
  const [first, ...rest] = parts;
  if (n < 1 || !first) return parts;
  return [
    { ...first, value: first.value + n },
    { label: `chutes à 0 PV (${n})`, value: -n },
    ...rest,
  ];
}

/** Lot 10 : nom de la part d'Assistance divine (consommée par le premier jet qui l'emploie). */
export const GUIDANCE_LABEL = 'Assistance divine';

/**
 * Lot 10 : bonus de statut aux tests (attaque, sauvegarde, compétence, Perception) : Héroïsme,
 * fortifié, puis Assistance divine (elle ne sert que s'il n'y a rien d'autre).
 */
/** Lot 11 : Hymne de courage (barde). */
export const ANTHEM_LABEL = 'Hymne de courage';
export const HORN_LABEL = 'La charge';
/** La charge de Garance : ce qu'elle ajoute encore aux coups de celui-ci. */
const hornValue = (c: Creature): number =>
  (c.effects ?? []).reduce((n, e) => (e.kind === 'charge' ? Math.max(n, e.value) : n), 0);

export function checkBonus(c: Creature): ModifierPart | null {
  if (hasEffect(c, 'heroism')) return { label: 'Héroïsme', value: 1 };
  const f = fortifiedOf(c);
  if (f > 0) return { label: 'fortifié', value: f };
  if (hasEffect(c, 'guidance')) return { label: GUIDANCE_LABEL, value: 1 };
  return null;
}

/** Lot 10 : l'Assistance divine est dépensée par le jet qui l'a employée. */
export function consumeGuidance(ctx: Ctx, c: Creature, parts: readonly ModifierPart[]): void {
  if (!parts.some((p) => p.label === GUIDANCE_LABEL)) return;
  const now = ctx.s.creatures.find((x) => x.id === c.id) ?? c;
  now.effects = (now.effects ?? []).filter((e) => e.kind !== 'guidance');
}

/** Lot 10 : Frappe assurée : deux d20, le meilleur compte ; l'effet est dépensé. */
export function sureStrikeRoll(ctx: Ctx, c: Creature): number {
  const a = ctx.dice.die(20);
  const b = ctx.dice.die(20);
  const now = ctx.s.creatures.find((x) => x.id === c.id) ?? c;
  now.effects = (now.effects ?? []).filter((e) => e.kind !== 'sureStrike');
  log(ctx, 'roll', `Frappe assurée : d20 ${a} et ${b}, le meilleur compte.`);
  return Math.max(a, b);
}

/** Lot 7, étape 3 : bonus de statut à tous les tests et DD (Fortification de convocation). */
function statusBonusAll(c: Creature): ModifierPart | null {
  const f = fortifiedOf(c);
  return f > 0 ? { label: 'fortifié', value: f } : null;
}

/** Lot 7, étape 3 : malus de statut d'un lanceur à son DD de sorts (effrayé, nauséeux). */
export function casterDcPenalty(c: Creature): number {
  return Math.max(c.frightened, sickenedOf(c));
}

/** Lot 7 : maladroit N dû à un venin (le stade le plus fort). */
export function clumsyOf(c: Creature): number {
  // Lot 9, étape 3 : maladroit posé par un effet (lance).
  let n = (c.effects ?? []).reduce((m, e) => (e.kind === 'clumsy' ? Math.max(m, e.value) : m), 0);
  for (const a of c.afflictions ?? []) {
    const def = AFFLICTIONS[a.id];
    n = Math.max(n, def?.stages[a.stage - 1]?.clumsy ?? 0);
  }
  return n;
}

/** Lot 7 : pris au dépourvu par un venin. */
function poisonedOffGuard(c: Creature): boolean {
  return (c.afflictions ?? []).some((a) => !!AFFLICTIONS[a.id]?.stages[a.stage - 1]?.offGuard);
}

/** Composantes de la CA de la cible face à une attaque. */
export function defenseParts(
  world: World,
  target: Creature,
  cover: CoverResult,
  offGuard: string[],
  extra: ModifierPart | null = null,
): ModifierPart[] {
  const parts = showFalls(target, [{ label: 'CA', value: templateOf(world, target).ac }]);
  const circ = circumstanceAc(world, target, cover, extra);
  if (circ) parts.push(circ);
  // Barbare par archétype (Player Core 2 p. 176) : la rage découvre.
  if (target.raging && templateOf(world, target).abilities.rageClumsy)
    parts.push({ label: 'rage', value: -1 });
  const lure = templateOf(world, target).abilities.lure ?? 0;
  if (lure > 0) parts.push({ label: 'le cœur les attire', value: -lure });
  if (offGuard.length > 0)
    parts.push({ label: `pris au dépourvu (${offGuard.join(', ')})`, value: -2 });
  const st = statusPenalty(target, true, true, false, true);
  if (st) parts.push(st);
  // Lot 11 : Peau écailleuse (magie du sang draconique) : +1 de statut, sans cumul avec fortifié.
  if (target.edge?.ac) parts.push({ label: target.edge.label, value: target.edge.ac });
  const bonus = statusBonusAll(target);
  const skin = (target.effects ?? [])
    .filter((e) => e.kind === 'scalyHide')
    .sort((a, b) => b.value - a.value)[0];
  const scaly = skin ? { label: skin.label.replace(/ \(.*/, ''), value: skin.value } : null;
  if (bonus && (!scaly || bonus.value >= scaly.value)) parts.push(bonus);
  else if (scaly) parts.push(scaly);
  // Lot 10, étape 3 : rune de puissance d'armure gravée (en plus de ce que compte le profil).
  const counted = templateOf(world, target).acItemBonus ?? 0;
  const etched = armorRunesOf(target).potency;
  if (etched > counted) parts.push({ label: 'rune de puissance', value: etched - counted });
  // Lot 7, étape 3 : Armure mystique (+1 d'objet), sans cumul avec une armure magique.
  const mystic = effectValue(target, 'itemAc') - Math.max(counted, etched);
  if (mystic > 0) parts.push({ label: 'armure mystique', value: mystic });
  return parts;
}

/** Boucliers spirituels : +1 de statut, sans cumul avec un autre bonus de statut. */
function spiritAc(s: GameState, target: Creature, parts: ModifierPart[]): void {
  if (statusBonusAll(target) || hasEffect(target, 'scalyHide') || !spiritGuard(s, target)) return;
  parts.push({ label: 'Boucliers spirituels', value: 1 });
}

/** Modificateurs d'attaque communs : attaques multiples, effrayé, à terre, Bénédiction. */
function attackParts(
  s: GameState,
  attacker: Creature,
  base: ModifierPart,
  agile: boolean,
  reaction: boolean,
  /** Lot 7, étape 3 : attaque fondée sur la Force (affaibli s'applique). */
  strBased = false,
): ModifierPart[] {
  const parts = showFalls(attacker, [base]);
  const combat = s.combat;
  if (!reaction && combat?.activeId === attacker.id && combat.attacksThisTurn >= 1) {
    const n = combat.attacksThisTurn;
    const map = n === 1 ? (agile ? -4 : -5) : agile ? -8 : -10;
    parts.push({ label: 'attaques multiples', value: map });
  }
  // Malus de statut : le pire (effrayé, nauséeux, affaibli pour une attaque de Force).
  const st = statusPenalty(attacker, false, false, strBased);
  if (st) parts.push(st);
  if (attacker.prone) parts.push({ label: 'à terre', value: -2 });
  // Rogue Riders : l'allure du convoi (GM Core p. 212 : véhicule lancé, ou sans conducteur).
  if (s.road?.step === 'chase' && s.road.pace !== 'steady')
    parts.push(
      s.road.pace === 'bolt'
        ? { label: 'Grand-Mère s’emballe', value: -4 }
        : { label: 'secousses', value: -2 },
    );
  if (attacker.edge?.attack)
    parts.push({ label: attacker.edge.label, value: attacker.edge.attack });
  if (underCommand(s, attacker)) parts.push({ label: 'voix sans bouche', value: 1 });
  // Bonus de statut : ils ne se cumulent pas (Bénédiction, Cri de guerre, Hymne de courage,
  // Héroïsme, fortifié, Assistance divine) : le plus fort, le premier à égalité.
  const candidates: (ModifierPart | null)[] = [
    blessedBy(s, attacker) ? { label: 'Bénédiction', value: 1 } : null,
    underStandard(s, attacker) ? { label: 'Étendard', value: 1 } : null,
    battleCryActive(s, attacker) ? { label: 'Cri de guerre', value: 1 } : null,
    // Rogue Riders : les Cavaliers ont vu l'une des leurs partir en feu.
    attacker.side === 'enemy' && (s.road?.zeal ?? 0) >= (s.combat?.round ?? 1)
      ? { label: 'témoins', value: 1 }
      : null,
    // Lot 11 : Hymne de courage du barde.
    hasEffect(attacker, 'anthem') ? { label: ANTHEM_LABEL, value: 1 } : null,
    // Garance a sonné la charge.
    hornValue(attacker) > 0 ? { label: HORN_LABEL, value: hornValue(attacker) } : null,
    // Lot 10 : Héroïsme, fortifié, Assistance divine (gardée pour un jet qui en a besoin).
    checkBonus(attacker),
  ];
  const best = candidates.reduce<ModifierPart | null>(
    (a, b) => (b && (!a || b.value > a.value) ? b : a),
    null,
  );
  if (best) parts.push(best);
  // Rogue Riders : le pilote tient l'allure (circonstance).
  const held =
    s.road && attacker.side === 'party' && onConvoy(attacker.pos) ? heldBonus(s).attack : 0;
  if (held) parts.push({ label: 'allure tenue', value: held });
  // Rogue Riders : le fourgon des viseurs.
  if (attacker.side === 'enemy' && moduleOn(s, 'attack'))
    parts.push({ label: 'viseurs', value: 1 });
  return parts;
}

/** Lot 7 : la créature profite-t-elle du Cri de guerre d'un commandant orque ? */
export function battleCryActive(s: GameState, c: Creature): boolean {
  if (!c.battleCryBy) return false;
  const by = s.creatures.find((x) => x.id === c.battleCryBy);
  return !!by && !by.dead;
}

// ---------------------------------------------------------------------------
// Évaluation d'une Frappe (sans lancer de dé) : sert à la résolution, à l'IA et à l'affichage

export interface StrikeEvaluation {
  possible: boolean;
  reason?: string;
  reasonCode?: RejectReason;
  weapon: WeaponDef;
  attack: AttackProfile;
  modifier: number;
  modifierParts: ModifierPart[];
  dc: number;
  dcParts: ModifierPart[];
  offGuard: boolean;
  offGuardReasons: string[];
  cover: CoverResult;
  chances: DegreeChances;
  /** Dégâts moyens d'une Frappe, en tenant compte des chances de toucher et de critique. */
  expectedDamage: number;
  /** Dégâts moyens si la Frappe touche (réussite simple). */
  averageHit: number;
  /** Lot 8, étape 2 : comment l'attaquant détecte la cible, et le test nu à réussir (0 : aucun). */
  awareness: Awareness;
  flatDc: number;
  /** La dague part de l'ombre de Grisk, postée ici. */
  from?: Pos;
  /** Aperçu demandé (`defenses`) : moyenne d'un coup après résistances et faiblesses. */
  against?: { total: number; notes: string[] };
}

/** Lot 10 : Sanctuaire : l'attaquant ne peut plus attaquer la cible (ce tour-ci ou jusqu'au bout). */
export function sanctuaryBarred(attacker: Creature, target: Creature, round: number): boolean {
  if (attacker.id === target.id) return false;
  const eff = (target.effects ?? []).find((e) => e.kind === 'sanctuary');
  return !!eff && (eff.bars?.[attacker.id] ?? -1) >= round;
}

/** Les mains du moine : griffes dans la Posture du tigre, poings (1d6) en dehors. */
export function asHeld(c: Creature, w: WeaponDef): WeaponDef {
  if (w.id !== 'bandelettes') return w;
  return hasEffect(c, 'tigerStance')
    ? { ...w, name: 'Griffes du tigre' }
    : { ...w, name: 'Poings', die: 6, damageType: 'bludgeoning' };
}

export function evaluateStrike(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
  weaponId: string,
  opts: {
    reaction?: boolean;
    extraAc?: ModifierPart | null;
    /** Lot 8, étape 2 : Frappe sur une case choisie au hasard (cible non détectée). */
    guess?: boolean;
    /** Lot 9, étape 3 : arme lancée (trait lancer) : Frappe à distance. */
    thrown?: boolean;
    /** Malus d'un Double ou Triple tir. */
    penalty?: number;
    /** Entaille du tigre : dés d'arme en plus. */
    extraDice?: number;
    /** Botte du bretteur. */
    finisher?: boolean;
    /** Aperçu : dégâts moyens après les défenses de la cible, quand le groupe les connaît. */
    defenses?: boolean;
  } = {},
): StrikeEvaluation {
  const base = asHeld(attacker, weaponById(weaponId));
  // Lot 9, étape 3 : lancée, l'arme devient une arme à distance (facteur : son trait lancer).
  const weapon: WeaponDef = opts.thrown
    ? {
        ...base,
        kind: 'ranged',
        rangeIncrement: templateOf(world, attacker).abilities.thrownReach ?? base.thrown ?? 10,
      }
    : base;
  const tAtt = templateOf(world, attacker);
  // Grisk : la dague part de sa place ou de celle de son ombre.
  const origin = opts.thrown ? throwerOf(s, world, attacker, target, weapon) : attacker;
  const profile = opts.thrown
    ? thrownAttack(tAtt, attackOf(world, attacker, weaponId), base)
    : attackOf(world, attacker, weaponId);
  const attack: AttackProfile = {
    ...profile,
    ...(opts.extraDice ? { extraDice: opts.extraDice } : {}),
    ...(opts.finisher ? { finisher: true } : {}),
  };
  let possible = true;
  let reason: string | undefined;
  let reasonCode: RejectReason | undefined;
  const deny = (code: RejectReason, text: string): void => {
    if (possible) {
      possible = false;
      reason = text;
      reasonCode = code;
    }
  };

  if (!canAct(attacker)) deny('not_allowed', `${attacker.name} ne peut pas agir.`);
  if (!opts.reaction && s.combat?.finisherDone && s.combat.activeId === attacker.id)
    deny('not_allowed', 'Après une botte, plus d’attaque ce tour-ci.');
  if (target.dead) deny('invalid_target', `${target.name} est déjà mort.`);
  // Lot 3 : on peut frapper un allié (rien ne l'interdit dans les règles), mais pas soi-même.
  if (target.id === attacker.id) deny('invalid_target', 'On ne se frappe pas soi-même.');
  // Lot 12 : une porte ouverte ne gêne personne : on ne la frappe pas.
  if (isInert(target.structure))
    deny(
      'invalid_target',
      target.structure === 'gap' ? 'Il n’y a plus rien à frapper.' : 'Rien à frapper ici.',
    );
  if (target.structure === 'door' && target.doorOpen)
    deny('invalid_target', 'La porte est ouverte : il suffit de passer.');
  if (opts.thrown && (!base.thrown || !usesHands(world, attacker)))
    deny('not_allowed', `${base.name} ne se lance pas.`);
  if (target.mapId !== attacker.mapId) deny('invalid_target', 'Cible sur une autre carte.');
  if (attack.requiresGrabbed && target.restraint?.by !== attacker.id)
    deny('not_allowed', `${weapon.name} : seulement contre une créature qu’il empoigne.`);
  // Lot 9 : entravé : ni attaque ni manipulation (sauf S'échapper).
  if (attacker.restraint?.kind === 'restrained' && !opts.reaction)
    deny('not_allowed', `${attacker.name} est entravé : il doit d’abord S’échapper.`);
  // Lot 10 : Sanctuaire : après un échec au jet de Volonté, plus d'attaque contre la cible.
  if (sanctuaryBarred(attacker, target, s.combat?.round ?? 0))
    deny(
      'not_allowed',
      `${target.name} est sous Sanctuaire : ${attacker.name} n’ose pas l’attaquer.`,
    );
  // Lot 8, étape 2 : on ne cible pas une créature dont on ignore la case.
  // La dague part de l'ombre : Grisk vise avec ses yeux à elle.
  const awareness = detectionOf(s, world, origin, target);
  if (!knowsWhere(awareness) && !opts.guess)
    deny('invalid_target', `${attacker.name} ne sait pas où se trouve cette créature.`);
  // Combat à l'aveugle : rien contre une cible masquée, DD 5 contre une cible cachée.
  const flatDc = !tAtt.abilities.blindFight
    ? flatCheckDc(awareness)
    : awareness === 'concealed'
      ? 0
      : awareness === 'hidden'
        ? 5
        : flatCheckDc(awareness);

  const modifierParts = attackParts(
    s,
    attacker,
    { label: 'attaque', value: attack.bonus },
    weapon.agile,
    !!opts.reaction,
    strBasedWeapon(tAtt, weapon),
  );
  const combat = s.combat;
  if (
    !opts.reaction &&
    combat?.activeId === attacker.id &&
    weapon.sweep &&
    combat.targetsAttackedThisTurn.some((id) => id !== target.id)
  ) {
    modifierParts.push({ label: 'balayage', value: 1 });
  }
  // Lot 9, étape 3 : revers : +1 après avoir raté avec cette arme ce tour-ci.
  if (
    !opts.reaction &&
    combat?.activeId === attacker.id &&
    weapon.backswing &&
    (combat.missedWith ?? []).includes(weapon.id)
  )
    modifierParts.push({ label: 'revers', value: 1 });
  // Garance, au galop : son prochain coup de lance du tour.
  const charging =
    base.id === 'lance' &&
    !opts.reaction &&
    combat?.activeId === attacker.id &&
    attacker.gallop === combat.round &&
    (attacker.saddle || steedOf(s)?.driverId === attacker.id);
  if (charging) {
    modifierParts.push({ label: 'au galop', value: GALLOP.attack });
    attack.extraDice = (attack.extraDice ?? 0) + GALLOP.dice + (hasTrait(s, 'fer-froid') ? 1 : 0);
  }
  if (opts.penalty)
    modifierParts.push({
      label: opts.penalty <= -4 ? 'triple tir' : 'double tir',
      value: opts.penalty,
    });
  // Lot 9 : prise affaiblie (Désarmer) : −2 de circonstance avec cette arme.
  if ((attacker.effects ?? []).some((e) => e.kind === 'grip' && e.itemId === weapon.id))
    modifierParts.push({ label: 'prise affaiblie', value: -2 });
  // Lot 10 : rune de puissance gravée, ou sort Arme runique : bonus d'objet (le meilleur).
  const runic = runicPotencyBonus(attacker, weapon.id, attack);
  if (runic > 0)
    modifierParts.splice(1, 0, {
      label: weaponRunesOf(attacker, weapon.id).potency > 0 ? 'rune de puissance' : 'arme runique',
      value: runic,
    });

  let cover: CoverResult = 'none';
  if (weapon.kind === 'melee') {
    const near = inMeleeReach(world, attacker, target);
    const long = !near && (weapon.reach ?? 5) >= 10 && inLongReach(world, attacker, target);
    // À 10 ft : rien ne doit arrêter le coup, et ce qui est entre les deux abrite.
    if (long) {
      cover = coverBetween(s, world, attacker, target);
      if (cover === 'blocked') deny('no_line_of_sight', `Un mur le sépare de ${target.name}.`);
    }
    if (!near && !long) {
      deny(
        'out_of_range',
        `${target.name} est hors d’allonge (case voisine, 1 niveau d’écart au plus).`,
      );
    }
  } else {
    cover = coverBetween(s, world, origin, target);
    if (cover === 'blocked') deny('no_line_of_sight', `Pas de ligne de vue vers ${target.name}.`);
    const inc = Math.max(
      1,
      Math.ceil(distanceFeet(origin.pos, target.pos) / (weapon.rangeIncrement ?? 1)),
    );
    if (inc > 6)
      deny(
        'out_of_range',
        tooFar(target.name, distanceFeet(origin.pos, target.pos), 6 * (weapon.rangeIncrement ?? 1)),
      );
    let penalty = -2 * (inc - 1);
    if (inc === 2 && attacker.preyId === target.id && tAtt.abilities.huntPrey) penalty = 0;
    if (penalty < 0) modifierParts.push({ label: `portée (${inc} facteurs)`, value: penalty });
    // Lot 9, étape 3 : salve (arc long) : −2 contre une cible trop proche.
    if (
      weapon.volley &&
      !hasEffect(attacker, 'pointBlank') &&
      distanceFeet(attacker.pos, target.pos) <= weapon.volley
    )
      modifierParts.push({ label: 'salve', value: -2 });
  }

  const og = possible ? offGuardReasons(s, world, attacker, target, weapon.kind === 'melee') : [];
  const dcParts = defenseParts(world, target, cover, og, opts.extraAc ?? null);
  spiritAc(s, target, dcParts);
  // Vieux Sillon tient l'allure : +1 de circonstance à la CA, sans cumul avec un abri ou un bouclier.
  const smooth = s.road && target.side === 'party' && onConvoy(target.pos) ? heldBonus(s).ac : 0;
  if (smooth && !circumstanceAc(world, target, cover, opts.extraAc ?? null))
    dcParts.push({ label: 'allure tenue', value: smooth });
  if (underCommand(s, target)) dcParts.push({ label: 'voix sans bouche', value: 1 });
  if (target.side === 'enemy' && moduleOn(s, 'ac')) dcParts.push({ label: 'pavois', value: 1 });
  if (target.id === s.survival?.heroId && hasFind(s, 'masque'))
    dcParts.push({ label: 'masque de Midi', value: 1 });
  const modifier = sum(modifierParts);
  const dc = sum(dcParts);
  const chances = degreeChances(modifier, dc);
  const offGuard = og.length > 0;
  const avg = averageDamage(s, world, attacker, target, weapon, attack, offGuard);
  const expectedDamage = possible
    ? (chances.success * avg.hit + chances.critSuccess * avg.crit) * flatCheckChance(flatDc)
    : 0;
  return {
    possible,
    ...(reason !== undefined ? { reason } : {}),
    ...(reasonCode !== undefined ? { reasonCode } : {}),
    weapon,
    attack,
    modifier,
    modifierParts,
    dc,
    dcParts,
    offGuard,
    offGuardReasons: og,
    cover,
    chances,
    expectedDamage,
    averageHit: avg.hit,
    awareness,
    flatDc,
    ...(origin.id !== attacker.id ? { from: { ...origin.pos } } : {}),
    ...(opts.defenses
      ? {
          against: throughLore(
            s,
            world,
            target,
            damageByType(damageParts(s, world, attacker, target, weapon, attack, offGuard)),
          ),
        }
      : {}),
  };
}

// ---------------------------------------------------------------------------
// Attaque de sort (Lance divine, Projectile télékinésique)

export interface SpellAttackEvaluation {
  possible: boolean;
  reason?: string;
  reasonCode?: RejectReason;
  modifier: number;
  modifierParts: ModifierPart[];
  dc: number;
  dcParts: ModifierPart[];
  cover: CoverResult;
  offGuardReasons: string[];
  chances: DegreeChances;
}

export function evaluateSpellAttack(
  s: GameState,
  world: World,
  caster: Creature,
  target: Creature,
  range: number,
  extraAc: ModifierPart | null = null,
): SpellAttackEvaluation {
  const sc = templateOf(world, caster).spellcasting;
  let possible = true;
  let reason: string | undefined;
  let reasonCode: RejectReason | undefined;
  const deny = (code: RejectReason, text: string): void => {
    if (possible) {
      possible = false;
      reason = text;
      reasonCode = code;
    }
  };
  if (!sc) deny('not_allowed', `${caster.name} ne lance pas de sorts.`);
  if (target.dead) deny('invalid_target', `${target.name} est déjà mort.`);
  if (target.id === caster.id) deny('invalid_target', 'On ne se vise pas soi-même.');
  if (distanceFeet(caster.pos, target.pos) > range)
    deny('out_of_range', tooFar(target.name, distanceFeet(caster.pos, target.pos), range));
  const cover = coverBetween(s, world, caster, target);
  if (cover === 'blocked') deny('no_line_of_sight', `Pas de ligne d’effet vers ${target.name}.`);
  const modifierParts = attackParts(
    s,
    caster,
    { label: 'attaque de sort', value: sc?.attack ?? 0 },
    false,
    false,
  );
  const og = offGuardReasons(s, world, caster, target, false);
  const dcParts = defenseParts(world, target, cover, og, extraAc);
  spiritAc(s, target, dcParts);
  const modifier = sum(modifierParts);
  const dc = sum(dcParts);
  return {
    possible,
    ...(reason !== undefined ? { reason } : {}),
    ...(reasonCode !== undefined ? { reasonCode } : {}),
    modifier,
    modifierParts,
    dc,
    dcParts,
    cover,
    offGuardReasons: og,
    chances: degreeChances(modifier, dc),
  };
}

// ---------------------------------------------------------------------------
// Jets de sauvegarde

export const SAVE_LABELS: Readonly<Record<SaveType, string>> = {
  fortitude: 'Vigueur',
  reflex: 'Réflexes',
  will: 'Volonté',
};

/** Bonus d'abri aux Réflexes contre une zone : standard +2, supérieur +4 (l'abri inférieur ne compte pas). */
export function areaCoverBonus(target: Creature, cover: CoverResult): number {
  if (cover === 'greater') return 4;
  if (cover === 'standard') return target.cover === 'taken' ? 4 : 2;
  return 0;
}

export function saveParts(
  world: World,
  c: Creature,
  save: SaveType,
  coverBonus = 0,
  useAcrobatics = false,
  /** Lot 11 : sauvegarde contre un effet de terreur (Hymne de courage). */
  vsFear = false,
): ModifierPart[] {
  const t = templateOf(world, c);
  const acro =
    t.skills?.acrobatics !== undefined
      ? t.skills.acrobatics + wornSkillBonus(c, 'acrobatics')
      : undefined;
  const parts = showFalls(
    c,
    useAcrobatics && acro !== undefined && acro > t.reflex
      ? [{ label: 'Acrobaties', value: acro }]
      : [{ label: SAVE_LABELS[save], value: t[save] }],
  );
  let st = statusPenalty(
    c,
    save === 'reflex',
    save === 'reflex',
    false,
    true,
    save === 'fortitude',
  );
  // Lot 12 : Chant gobelin : −1 de statut en Volonté (les pénalités de statut ne se cumulent pas).
  if (save === 'will' && hasEffect(c, 'goblinSong') && (!st || st.value > -1))
    st = { label: 'Chant gobelin', value: -1 };
  if (st) parts.push(st);
  const bonus = checkBonus(c);
  if (bonus) parts.push(bonus);
  else if (vsFear && hasEffect(c, 'anthem')) parts.push({ label: ANTHEM_LABEL, value: 1 });
  if (c.edge?.save) parts.push({ label: c.edge.label, value: c.edge.save });
  // Lot 10, étape 3 : rune de résilience : +1 d'objet aux sauvegardes.
  const resilient = armorRunesOf(c).resilient;
  if (resilient > 0) parts.push({ label: 'rune de résilience', value: resilient });
  if (coverBonus > 0 && save === 'reflex')
    parts.push({ label: coverBonus === 4 ? 'abri supérieur' : 'abri', value: coverBonus });
  return parts;
}

/** Chance halfeline : relance un jet de sauvegarde ou de compétence raté, une fois par partie. */
function tryHalflingLuck(ctx: Ctx, c: Creature, degree: Degree): boolean {
  return (
    (degree === 'failure' || degree === 'critFailure') &&
    !!templateOf(ctx.world, c).abilities.halflingLuck &&
    !c.halflingLuckUsed &&
    !c.unconscious &&
    !c.dead
  );
}

export interface CheckOptions {
  label: string;
  /** Pour Incapacité : rang du sort (la cible de niveau > 2 × rang améliore son résultat). */
  incapacitationRank?: number;
  sourceId?: string;
  /** Lot 11 : sauvegarde contre un effet auditif ou visuel (Contre-représentation du barde). */
  sense?: 'auditory' | 'visual';
}

/**
 * Lot 11 : Contre-représentation (Player Core p. 370, sort de focalisation du barde, réaction) :
 * un allié à 60 ft (ou le barde) fait un jet de sauvegarde contre un effet auditif ou visuel ; le
 * barde dépense sa réaction et un point de focalisation, fait un test de Représentation, et chacun
 * de ses alliés dans les 60 ft garde le meilleur des deux résultats pour cet effet. Le test est
 * fait une fois par effet (même intention) : les sauvegardes suivantes le réutilisent.
 */
function counterPerformanceFor(
  ctx: Ctx,
  c: Creature,
  sense: 'auditory' | 'visual',
): { natural: number; total: number } | null {
  const s = ctx.s;
  const combat = s.combat;
  if (!combat || c.structure) return null;
  const near = (b: Creature): boolean =>
    b.mapId === c.mapId && b.side === c.side && distanceFeet(b.pos, c.pos) <= 60;
  const done = ctx.counterPerformance;
  if (done) {
    const b = s.creatures.find((x) => x.id === done.bardId);
    return b && !b.dead && near(b) ? done : null;
  }
  for (const b of s.creatures) {
    if (b.dead || !near(b) || !canAct(b)) continue;
    const t = templateOf(ctx.world, b);
    if (!t.abilities.counterPerformance || t.skills?.performance === undefined) continue;
    if (!combat.reactionAvailable[b.id] || (b.spellcasting?.focusPoints ?? 0) < 1) continue;
    const what = sense === 'auditory' ? 'auditif' : 'visuel';
    const yes = decide(ctx, {
      creatureId: b.id,
      reaction: 'counterPerformance',
      title: 'Contre-représentation',
      text: `${c.name} doit résister à un effet ${what}. Dépenser votre réaction et 1 point de focalisation : un test de Représentation, et vos alliés à 60 ft gardent le meilleur des deux résultats ?`,
      defaultYes: b.reactions.counterPerformance ?? true,
    });
    if (!yes) continue;
    combat.reactionAvailable[b.id] = false;
    if (b.spellcasting) b.spellcasting.focusPoints -= 1;
    const parts = skillCheckParts(s, b, { label: 'Représentation', value: t.skills.performance });
    const natural = ctx.dice.die(20);
    const total = natural + sum(parts);
    ctx.events.push({ type: 'reaction', creatureId: b.id, name: 'Contre-représentation' });
    log(
      ctx,
      'reaction',
      `${b.name} répond par une Contre-représentation : Représentation d20 ${natural} ${parts.map((p) => `${signed(p.value)} ${p.label}`).join(' ')} = ${total}.`,
    );
    ctx.counterPerformance = { bardId: b.id, natural, total };
    return ctx.counterPerformance;
  }
  return null;
}

function upgradedSave(world: World, c: Creature, parts: readonly ModifierPart[]): boolean {
  const ups = templateOf(world, c).abilities.saveUpgrades ?? [];
  return ups.some((k) => SAVE_LABELS[k] === parts[0]?.label);
}

/** Jet de la créature `c` (sauvegarde ou compétence) contre un DD, avec Chance halfeline. */
export function rollCheck(
  ctx: Ctx,
  c: Creature,
  parts: ModifierPart[],
  dc: number,
  opts: CheckOptions,
): Degree {
  const modifier = sum(parts);
  // Lot 10 : l'Assistance divine sert à ce jet.
  consumeGuidance(ctx, c, parts);
  const saving = Object.values(SAVE_LABELS).includes(parts[0]?.label ?? '');
  const once = (): { natural: number; total: number; degree: Degree } => {
    const natural =
      saving || ctx.s.combat?.activeId === c.id
        ? d20For(ctx, c, saving ? 'save' : 'act')
        : ctx.dice.die(20);
    const total = natural + modifier;
    let degree = degreeOf(total, dc, natural);
    if (
      opts.incapacitationRank !== undefined &&
      templateOf(ctx.world, c).level > 2 * opts.incapacitationRank
    ) {
      degree = shiftDegree(degree, 1);
    }
    // Maîtrise de classe (niveau 7 et plus) : une sauvegarde réussie devient critique.
    if (degree === 'success' && upgradedSave(ctx.world, c, parts)) degree = 'critSuccess';
    return { natural, total, degree };
  };
  // Lot 11 : Contre-représentation, décidée avant le jet (déclencheur : la tentative).
  const perf = opts.sense ? counterPerformanceFor(ctx, c, opts.sense) : null;
  let r = once();
  const emit = (): void => {
    ctx.events.push({
      type: 'roll',
      creatureId: c.id,
      ...(opts.sourceId ? { targetId: opts.sourceId } : {}),
      detail: {
        label: opts.label,
        natural: r.natural,
        modifier,
        total: r.total,
        dc,
        degree: r.degree,
      },
    });
    const mods = parts.map((p) => `${signed(p.value)} ${p.label}`).join(' ');
    log(
      ctx,
      'roll',
      `${c.name} — ${opts.label} : d20 ${r.natural} ${mods} = ${r.total} contre DD ${dc} → ${DEGREE_LABELS[r.degree]}.`,
    );
  };
  emit();
  if (perf && perf.total > r.total) {
    let degree = degreeOf(perf.total, dc, perf.natural);
    if (
      opts.incapacitationRank !== undefined &&
      templateOf(ctx.world, c).level > 2 * opts.incapacitationRank
    )
      degree = shiftDegree(degree, 1);
    r = { natural: perf.natural, total: perf.total, degree };
    log(
      ctx,
      'roll',
      `${c.name} garde le résultat de la Contre-représentation : ${perf.total} contre DD ${dc} → ${DEGREE_LABELS[degree]}.`,
    );
  }
  if (tryHalflingLuck(ctx, c, r.degree)) {
    c.halflingLuckUsed = true;
    ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Chance halfeline' });
    log(ctx, 'reaction', `${c.name} utilise Chance halfeline et relance.`);
    r = once();
    emit();
  } else if (
    // Lot 9 : point d'héroïsme (fortune : pas en plus de Chance halfeline sur le même jet).
    offerReroll(
      ctx,
      c,
      opts.label,
      `d20 ${r.natural} ${signed(modifier)} = ${r.total} contre DD ${dc}`,
      r.degree,
    )
  ) {
    r = once();
    emit();
  }
  // Relique « Bague de stupeur » : échec critique contre un sort du magicien.
  if (
    r.degree === 'critFailure' &&
    c.side === 'enemy' &&
    opts.sourceId !== undefined &&
    opts.sourceId === ctx.s.survival?.heroId &&
    ctx.s.combat?.activeId === opts.sourceId &&
    / contre /.test(opts.label) &&
    hasRelic(ctx.s, 'stupeur')
  ) {
    c.stunned = Math.max(c.stunned ?? 0, 1);
    log(ctx, 'info', `Bague de stupeur : ${c.name} perdra une action.`);
  }
  return r.degree;
}

// ---------------------------------------------------------------------------
// Dégâts des Frappes

interface DamageParts {
  /** Dés et bonus doublés sur un critique (dé d'arme, bonus fixes, précision). */
  dice: { count: number; sides: number; label: string; type?: string; rune?: string }[];
  flat: { value: number; label: string }[];
  /** Lot 9, étape 3 : type des dégâts de l'arme (polyvalent : le meilleur contre la cible). */
  mainType: string;
}

/** Lot 9, étape 3 : profil d'une arme lancée : Dextérité à l'attaque, Force aux dégâts. */
function thrownAttack(t: CreatureTemplate, melee: AttackProfile, w: WeaponDef): AttackProfile {
  const prof = t.weaponProficiency?.[w.category];
  if (prof === undefined) return melee;
  return {
    ...melee,
    bonus: t.attributes.dex + prof - (t.worn ?? 0),
    damageBonus: t.attributes.str,
  };
}

/** Lot 10 : dés de frappe (rune de frappe gravée, ou Arme runique sur l'arme en main). */
export function strikingOf(c: Creature, weaponId: string, attack: AttackProfile): number {
  const runic = (c.effects ?? []).some((e) => e.kind === 'runicWeapon' && e.itemId === weaponId);
  return Math.max(attack.striking ?? 0, runic ? 1 : 0, weaponRunesOf(c, weaponId).striking);
}

/**
 * Lot 10 : bonus d'objet de l'arme en plus de ce que compte déjà son profil : rune de puissance
 * gravée (étape 3) ou sort Arme runique ; le meilleur des deux.
 */
export function runicPotencyBonus(c: Creature, weaponId: string, attack: AttackProfile): number {
  const runic = (c.effects ?? []).some((e) => e.kind === 'runicWeapon' && e.itemId === weaponId);
  const best = Math.max(runic ? 1 : 0, weaponRunesOf(c, weaponId).potency);
  return Math.max(0, best - (attack.potency ?? 0));
}

/** Lot 9, étape 3 : dé de l'arme : fatal sur un critique, « à deux mains » si l'autre main est libre. */
function weaponDieOf(world: World, c: Creature, weapon: WeaponDef, critical: boolean): number {
  if (critical && weapon.fatal) return weapon.fatal;
  if (weapon.twoHand && usesHands(world, c) && handsUsed(world, c, weapon.id) === 0)
    return weapon.twoHand;
  return weapon.die;
}

/** Lot 9, étape 3 : polyvalent : le type qui fait le plus mal à la cible (résistances, faiblesses). */
export function bestDamageType(world: World, target: Creature, weapon: WeaponDef): string {
  if (!weapon.versatile && !weapon.versatileAll) return weapon.damageType;
  const t = templateOf(world, target);
  const score = (type: string): number =>
    t.immunities?.includes(type)
      ? -1000
      : (t.weaknesses?.[type] ?? 0) - (t.resistances?.[type] ?? 0);
  const others = [...(weapon.versatile ? [weapon.versatile] : []), ...(weapon.versatileAll ?? [])];
  return others.reduce<string>((best, x) => (score(x) > score(best) ? x : best), weapon.damageType);
}

/** Lot 9, étape 3 : noter une Frappe avec cette arme (puissante, revers). */
function noteWeaponUse(ctx: Ctx, attacker: Creature, weaponId: string, hit: boolean): void {
  const combat = ctx.s.combat;
  if (!combat || combat.activeId !== attacker.id) return;
  combat.weaponAttacks = {
    ...(combat.weaponAttacks ?? {}),
    [weaponId]: (combat.weaponAttacks?.[weaponId] ?? 0) + 1,
  };
  if (!hit && !(combat.missedWith ?? []).includes(weaponId))
    combat.missedWith = [...(combat.missedWith ?? []), weaponId];
}

/** Lot 7 : la cible est-elle à l'allonge d'au moins deux alliés de l'attaquant (meute) ? */
function packAttackApplies(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
): boolean {
  const allies = s.creatures.filter(
    (c) =>
      c.id !== attacker.id &&
      c.id !== target.id &&
      c.side === attacker.side &&
      canAct(c) &&
      inMeleeReach(world, c, target),
  );
  return allies.length >= 2;
}

function damageParts(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
  weapon: WeaponDef,
  attack: AttackProfile,
  offGuard: boolean,
  critical = false,
): DamageParts {
  const t = templateOf(world, attacker);
  const mainType = bestDamageType(world, target, weapon);
  const die = weaponDieOf(world, attacker, weapon, critical);
  const dice: DamageParts['dice'] = [
    {
      count: 1 + strikingOf(attacker, weapon.id, attack) + (attack.extraDice ?? 0),
      sides: die,
      label: `${weapon.name}${mainType !== weapon.damageType ? ` (${PHYSICAL_LABEL[mainType] ?? DAMAGE_LABEL[mainType] ?? mainType})` : ''}${critical && weapon.fatal ? ', fatal' : die !== weapon.die && !critical ? ', à deux mains' : ''}`,
    },
  ];
  const flat: DamageParts['flat'] = [];
  if (attack.damageBonus !== 0) flat.push({ value: attack.damageBonus, label: 'modificateur' });
  if (attacker.side === 'enemy' && moduleOn(s, 'damage'))
    flat.push({ value: 2, label: 'armurerie' });
  const run = s.survival;
  if (attacker.id === run?.heroId && run.hero?.kit) {
    const blade = 2 * countOath(run.hero, 'lame');
    if (blade > 0) flat.push({ value: blade, label: 'serment' });
    const dead = hasTrait(s, 'vengeance') ? Math.min(3, run.fallen ?? 0) : 0;
    if (dead > 0) dice.push({ count: dead, sides: 4, label: 'ils sont tous là' });
    const cleaver = weapon.kind === 'melee' ? soulDamage(s, false) : 0;
    if (cleaver > 0) flat.push({ value: cleaver, label: 'le couperet' });
    if (weapon.kind === 'ranged' && hasTrait(s, 'deux-mains')) {
      const near = throwerOf(s, world, attacker, target, weapon);
      if (near.shade) dice.push({ count: 1, sides: 4, label: 'deux mains gauches' });
    }
  }
  if (attacker.edge?.damage) flat.push({ value: attacker.edge.damage, label: attacker.edge.label });
  if (t.abilities.weaponSpecialization)
    flat.push({ value: t.abilities.weaponSpecialization, label: 'spécialisation' });
  // Lot 9, étape 3 : puissante : +1 par dé à la 2e attaque du tour avec l'arme, +2 ensuite.
  const used = s.combat?.activeId === attacker.id ? (s.combat.weaponAttacks?.[weapon.id] ?? 0) : 0;
  if (weapon.forceful && used >= 1) flat.push({ value: Math.min(2, used), label: 'puissante' });
  // Posture à bout portant : +2 dans le premier facteur de portée, sauf avec une arme à salve.
  if (
    weapon.kind === 'ranged' &&
    !weapon.volley &&
    hasEffect(attacker, 'pointBlank') &&
    distanceFeet(attacker.pos, target.pos) <= (weapon.rangeIncrement ?? 0)
  )
    flat.push({ value: 2, label: 'bout portant' });
  const hurled = weapon.kind === 'ranged' && !!weapon.thrown && !!t.abilities.ragingThrower;
  if (attacker.raging && (weapon.kind === 'melee' || hurled)) {
    const rage = t.abilities.rageDamage ?? 2;
    flat.push({ value: weapon.agile ? Math.floor(rage / 2) : rage, label: 'rage' });
  }
  // Attaque sournoise : arme agile, de finesse ou à distance (roublard) ; n'importe quelle arme
  // pour une créature qui a la capacité de monstre (kobold guerrier : 1d4).
  const sneakWeapon =
    t.abilities.sneakAttackAnyWeapon || weapon.kind === 'ranged' || weapon.agile || weapon.finesse;
  if (offGuard && sneakWeapon && (t.abilities.sneakAttackDice ?? 0) > 0) {
    dice.push({
      count: t.abilities.sneakAttackDice ?? 0,
      sides: t.abilities.sneakAttackDie ?? 6,
      label: 'attaque sournoise',
    });
  }
  // Bretteur : Frappe précise, seulement avec le panache ; des dés sur une botte.
  const precise = t.abilities.preciseStrike ?? 0;
  if (precise > 0 && isPreciseWeapon(weapon) && (attack.finisher || hasPanache(attacker))) {
    if (attack.finisher) dice.push({ count: precise, sides: 6, label: 'botte' });
    else flat.push({ value: precise, label: 'frappe précise' });
  }
  const strategic = strategicDice(s, world, attacker, target, weapon);
  if (strategic > 0) dice.push({ count: strategic, sides: 6, label: 'frappe stratégique' });
  // Lot 7 : Cri de guerre : +1 de statut aux dégâts (pas avec la Bénédiction, qui n'en donne pas).
  // Hymne de courage, charge de Garance, Posture d'effroi (1 par dé d'arme) : de statut, le meilleur.
  const roused = [
    { value: battleCryActive(s, attacker) ? 1 : 0, label: 'cri de guerre' },
    { value: hornValue(attacker), label: HORN_LABEL.toLowerCase() },
    { value: hasEffect(attacker, 'anthem') ? 1 : 0, label: 'hymne' },
    {
      value: inDreadStance(s, world, attacker) ? 1 + strikingOf(attacker, weapon.id, attack) : 0,
      label: 'posture d’effroi',
    },
  ].reduce((a, b) => (b.value > a.value ? b : a));
  if (roused.value > 0) flat.push(roused);
  // Lot 7, étape 3 : affaibli : malus aux dégâts d'une arme de Force.
  const weak = enfeebledOf(attacker);
  if (weak > 0 && strBasedWeapon(t, weapon)) flat.push({ value: -weak, label: `affaibli ${weak}` });
  if (
    t.abilities.precisionEdge &&
    attacker.preyId === target.id &&
    !(s.combat?.precisionUsedThisRound[attacker.id] ?? false)
  ) {
    dice.push({ count: 1, sides: 8, label: 'précision (proie)' });
  }
  if (offGuard && weapon.backstabber) flat.push({ value: 1, label: 'poignardeur' });
  // Lot 7 : dégâts en plus de la Frappe (feu du diablotin), attaque en meute.
  if (attack.extraDamage) {
    const x = attack.extraDamage;
    dice.push({
      count: x.count,
      sides: x.sides,
      label: DAMAGE_LABEL[x.type] ?? x.type,
      type: x.type,
    });
  }
  const pack = t.abilities.packAttackDie;
  if (pack && packAttackApplies(s, world, attacker, target))
    dice.push({ count: 1, sides: pack, label: 'meute' });
  // Frappes ensorcelées (magicien 4) : +1d6 du type du sort.
  const bespelled = (attacker.effects ?? []).find((e) => e.kind === 'bespell');
  if (bespelled)
    dice.push({
      count: 1,
      sides: 6,
      label: 'ensorcelée',
      type: bespelled.damageType ?? 'force',
    });
  // Lot 10, étape 3 : runes de propriété d'énergie (+1d6 de leur type).
  for (const p of weaponRunesOf(attacker, weapon.id).property) {
    const r = RUNES[p];
    if (r?.damage)
      dice.push({ count: 1, sides: r.damage.sides, label: r.name, type: r.damage.type, rune: p });
  }
  return { dice, flat, mainType };
}

/** Types touchés par Énergie écrasante (Player Core p. 133). */
const ENERGY_TYPES: readonly string[] = ['acid', 'cold', 'electricity', 'fire', 'sonic'];

const PHYSICAL_LABEL: Readonly<Record<string, string>> = {
  slashing: 'tranchant',
  piercing: 'perforant',
  bludgeoning: 'contondant',
};

const DAMAGE_LABEL: Readonly<Record<string, string>> = {
  fire: 'feu',
  poison: 'poison',
  cold: 'froid',
  acid: 'acide',
  electricity: 'électricité',
};

/** Moyenne d'un coup, type par type. */
function damageByType(parts: DamageParts): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (type: string, n: number): void => {
    out[type] = (out[type] ?? 0) + n;
  };
  for (const d of parts.dice) add(d.type ?? parts.mainType, (d.count * (d.sides + 1)) / 2);
  for (const f of parts.flat) add(parts.mainType, f.value);
  return out;
}

function averageDamage(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
  weapon: WeaponDef,
  attack: AttackProfile,
  offGuard: boolean,
): { hit: number; crit: number } {
  const avgOf = (p: DamageParts): number =>
    p.dice.reduce((t, d) => t + (d.count * (d.sides + 1)) / 2, 0) +
    p.flat.reduce((t, f) => t + f.value, 0);
  const parts = damageParts(s, world, attacker, target, weapon, attack, offGuard);
  const hit = Math.max(1, avgOf(parts));
  // Lot 9, étape 3 : fatal : dé plus gros sur un critique, et un dé de plus.
  const critParts = weapon.fatal
    ? damageParts(s, world, attacker, target, weapon, attack, offGuard, true)
    : parts;
  const crit =
    Math.max(1, 2 * avgOf(critParts)) +
    (weapon.deadly ? (weapon.deadly + 1) / 2 : 0) +
    (weapon.fatal ? (weapon.fatal + 1) / 2 : 0);
  return { hit, crit };
}

function rollDamage(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weapon: WeaponDef,
  attack: AttackProfile,
  offGuard: boolean,
  critical: boolean,
): {
  total: number;
  text: string;
  byType: Record<string, number>;
  weaponDie: number;
  runeRolls: Record<string, number>;
} {
  const parts = damageParts(ctx.s, ctx.world, attacker, target, weapon, attack, offGuard, critical);
  const texts: string[] = [];
  const runeRolls: Record<string, number> = {};
  let base = 0;
  let weaponDie = 0;
  // Lot 7 : dégâts d'un autre type que l'arme (feu…), comptés à part pour les résistances.
  const other: Record<string, number> = {};
  for (const [i, d] of parts.dice.entries()) {
    const rolls = ctx.dice.dice(d.count, d.sides);
    const v = rolls.reduce((a, b) => a + b, 0);
    if (i === 0) weaponDie = v;
    if (d.rune) runeRolls[d.rune] = v;
    if (d.type && d.type !== parts.mainType) other[d.type] = (other[d.type] ?? 0) + v;
    else base += v;
    texts.push(`${d.count}d${d.sides} ${d.label} (${rolls.join('+')})`);
    if (d.label === 'précision (proie)' && ctx.s.combat)
      ctx.s.combat.precisionUsedThisRound[attacker.id] = true;
  }
  for (const f of parts.flat) {
    base += f.value;
    texts.push(`${signed(f.value)} ${f.label}`);
  }
  const extra = Object.values(other).reduce((a, b) => a + b, 0);
  let main = Math.max(1, base);
  let text = texts.join(', ');
  const mult = critical ? 2 : 1;
  if (critical) {
    main = Math.max(1, 2 * base);
    text = `2 × [${text}]`;
    if (weapon.deadly) {
      const d = ctx.dice.die(weapon.deadly);
      main += d;
      text += ` + mortel 1d${weapon.deadly} (${d})`;
    }
    // Lot 9, étape 3 : fatal : un dé de l'arme en plus (non doublé).
    if (weapon.fatal) {
      const d = ctx.dice.die(weapon.fatal);
      main += d;
      text += ` + fatal 1d${weapon.fatal} (${d})`;
    }
  }
  const byType: Record<string, number> = { [parts.mainType]: main };
  for (const [k, v] of Object.entries(other)) byType[k] = (byType[k] ?? 0) + v * mult;
  return { total: main + extra * mult, text, byType, weaponDie, runeRolls };
}

/** Lot 10, étape 3 : sauvegarde de Vigueur contre un poison (élixir de vie, antidote). */
export function poisonSaveParts(world: World, c: Creature): ModifierPart[] {
  const parts = saveParts(world, c, 'fortitude');
  // Bonus d'objet : le meilleur de la rune de résilience et de l'élixir (pas de cumul).
  const resilient = armorRunesOf(c).resilient;
  const elixir = effectValue(c, 'poisonBonus');
  if (elixir > resilient) parts.push({ label: 'contre les poisons', value: elixir - resilient });
  return parts;
}

/**
 * Lot 10, étape 3 : effets des runes de propriété après une Frappe réussie (GM Core p. 237-239).
 * Sanglante : 1d6 saignement persistant ; vitalisante : 1d6 vitalité persistante contre un
 * mort-vivant (critique : affaibli 1). Critique : enflammée (1d10 feu persistant), glaciale
 * (ralenti 1 sauf Vigueur DD 24), électrique (même dégâts à deux autres ennemis à 10 ft),
 * tonnerre (assourdi sauf Vigueur DD 24), effroyable (effrayé 1).
 */
function weaponRuneEffects(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weapon: WeaponDef,
  critical: boolean,
  rolls: Record<string, number>,
): void {
  const props = weaponRunesOf(attacker, weapon.id).property;
  if (props.length === 0) return;
  const round = ctx.s.combat?.round ?? 0;
  const untilMyNextTurnEnd = {
    sourceId: attacker.id,
    endsRound: round + 1,
    atTurnEnd: true,
  };
  const undead = (templateOf(ctx.world, target).traits ?? []).includes('undead');
  for (const p of props) {
    if (target.dead) return;
    switch (p) {
      case 'rune-sanglante':
        target.persistent.push({ amount: 0, type: 'bleed', dice: { count: 1, sides: 6 } });
        log(ctx, 'info', `${target.name} saigne (1d6 persistant, rune sanglante).`);
        break;
      case 'rune-vitalisante':
        if (!undead) break;
        target.persistent.push({ amount: 0, type: 'vitality', dice: { count: 1, sides: 6 } });
        log(ctx, 'info', `${target.name} est rongé de vitalité (1d6 persistant).`);
        if (critical)
          addEffect(ctx, target, {
            kind: 'enfeebled',
            value: 1,
            label: 'Affaibli 1',
            ...untilMyNextTurnEnd,
          });
        break;
      case 'rune-enflammee':
        if (!critical) break;
        target.persistent.push({ amount: 0, type: 'fire', dice: { count: 1, sides: 10 } });
        ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'En feu' });
        log(ctx, 'info', `${target.name} brûle (1d10 feu persistant, rune enflammée).`);
        break;
      case 'rune-glaciale': {
        if (!critical) break;
        const d = rollCheck(ctx, target, saveParts(ctx.world, target, 'fortitude'), 24, {
          label: 'Vigueur contre la rune glaciale',
          sourceId: attacker.id,
        });
        if (!isSuccess(d))
          addEffect(ctx, target, {
            kind: 'slowed',
            value: 1,
            label: 'Ralenti 1 (givre)',
            ...untilMyNextTurnEnd,
          });
        break;
      }
      case 'rune-tonnerre': {
        if (!critical) break;
        const d = rollCheck(ctx, target, saveParts(ctx.world, target, 'fortitude'), 24, {
          label: 'Vigueur contre la rune de tonnerre',
          sourceId: attacker.id,
        });
        if (!isSuccess(d))
          addEffect(ctx, target, {
            kind: 'deafened',
            value: 1,
            label: 'Assourdi',
            ...(d === 'failure' ? { sourceId: attacker.id, endsRound: round + 10 } : {}),
          });
        break;
      }
      case 'rune-effroyable':
        if (!critical || fearless(ctx.s, target)) break;
        target.frightened = Math.max(target.frightened, 1);
        ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Effrayé 1' });
        log(ctx, 'info', `${target.name} est effrayé 1 (rune effroyable).`);
        break;
      case 'rune-electrique': {
        if (!critical) break;
        const amount = rolls[p] ?? 0;
        const others = ctx.s.creatures
          .filter(
            (o) =>
              o.id !== target.id &&
              o.side !== attacker.side &&
              !o.dead &&
              !o.structure &&
              o.mapId === target.mapId &&
              distanceFeet(o.pos, target.pos) <= 10,
          )
          .slice(0, 2);
        for (const o of others) {
          const dealt = adjustDamage(ctx, o, amount, 'electricity');
          log(ctx, 'damage', `L’arc électrique frappe ${o.name} : ${amount} électricité.`);
          applyDamage(ctx, o, dealt, false, 0, 'electricity');
        }
        break;
      }
      default:
        break;
    }
  }
}

/** Lance des dés de dégâts simples (sorts) : renvoie le total et le détail. */
export function rollDice(
  ctx: Ctx,
  count: number,
  sides: number,
  flat = 0,
): { total: number; text: string } {
  const rolls = ctx.dice.dice(count, sides);
  const total = rolls.reduce((a, b) => a + b, 0) + flat;
  return { total, text: `${count}d${sides}${flat ? signed(flat) : ''} (${rolls.join('+')})` };
}

// ---------------------------------------------------------------------------
// Application des dégâts, mise hors de combat, mort, soins

/** Porte doublée d'une herse (survie) : elle cède, la grille tombe à sa place. */
function dropPortcullis(ctx: Ctx, gate: Creature): boolean {
  const t = ctx.world.templates['herse'];
  const doubled = ctx.s.survival?.works?.herses?.some((x) => x.id === gate.id);
  if (!t || !doubled || gate.templateId === t.id) return false;
  log(ctx, 'damage', `${gate.name} est détruite : la herse tombe derrière elle !`);
  gate.templateId = t.id;
  gate.name = t.name;
  gate.hp = maxHpOf(ctx.world, gate);
  // Une échelle dressée contre la porte tombe avec elle.
  const siege = ctx.s.survival?.siege;
  if (siege?.placed) siege.placed = siege.placed.filter((id) => id !== gate.id);
  ctx.events.push({ type: 'portcullis', creatureId: gate.id });
  return true;
}

export function die(ctx: Ctx, c: Creature): void {
  if (c.structure === 'gate' && dropPortcullis(ctx, c)) return;
  const linceul = c.npcAlly && !c.risen && hasRelic(ctx.s, 'linceul');
  if (c.npcAlly && !linceul && guardFalls(ctx, c)) return;
  if (linceul) {
    c.risen = true;
    c.hp = Math.ceil(maxHpOf(ctx.world, c) / 2);
    ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Linceul du veilleur' });
    log(ctx, 'reaction', `Linceul du veilleur : ${c.name} se relève avec ${c.hp} PV.`);
    return;
  }
  if (ctx.s.road && c.companion) c.downed = true;
  c.dead = true;
  c.unconscious = true;
  c.asleep = false;
  c.hp = 0;
  c.dying = 0;
  c.raging = false;
  c.tempHp = 0;
  c.bless = null;
  c.persistent = [];
  // La créature reste dans l'ordre d'initiative : son tour est simplement sauté.
  ctx.events.push({ type: 'creatureDown', creatureId: c.id, dead: true });
  log(
    ctx,
    'damage',
    c.structure
      ? `${c.name} est détruit.`
      : c.downed
        ? `${c.name} est hors de combat.`
        : `${c.name} meurt.`,
  );
  relicsOnKill(ctx, c);
  corrosiveBlood(ctx, c);
  if (c.structure === 'barrel') explode(ctx, c);
}

/**
 * Lot 7 : meurt (ou est détruit) à 0 PV : ennemis, ouvrages du fortin et gardes (personnages non
 * joueurs ordinaires) ; les héros tombent mourants.
 */
export function diesAtZero(c: Creature): boolean {
  return c.side === 'enemy' || !!c.structure || !!c.npcAlly || !!c.frail;
}

/**
 * Mort-vivant, créature artificielle ou engin : détruit à 0 PV, jamais assommé (Player Core p. 462
 * pour les morts-vivants).
 */
function destroyedAtZero(ctx: Ctx, c: Creature): boolean {
  const traits = templateOf(ctx.world, c).traits ?? [];
  return ['undead', 'construct', 'object'].some((t) => traits.includes(t));
}

/** Lot 7 : assommé par une attaque non létale (matraque d'un garde) : hors de combat, vivant. */
function knockOutNpc(ctx: Ctx, c: Creature): void {
  c.hp = 0;
  c.unconscious = true;
  c.asleep = false;
  c.persistent = [];
  ctx.events.push({ type: 'creatureDown', creatureId: c.id, dead: false });
  log(ctx, 'damage', `${c.name} est assommé (attaque non létale).`);
}

/**
 * Régénération active : elle empêche de mourir (Monster Core). Ici, une seule fois par créature
 * (hypothèse) : elle tombe à terre à 1 PV, et reprend ses PV à son tour si on ne l'achève pas.
 */
function tryRegeneration(ctx: Ctx, c: Creature): boolean {
  if (!templateOf(ctx.world, c).abilities.regeneration || c.regenOff || c.regenUsed) return false;
  c.regenUsed = true;
  c.hp = 1;
  c.prone = true;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'À terre, se régénère' });
  log(
    ctx,
    'reaction',
    `${c.name} s’effondre, mais ses chairs se referment : à terre, 1 PV. Achevez-le, ou brûlez-le.`,
  );
  return true;
}

/**
 * Lot 7 : Férocité (Monster Core p. 359), réaction : réduite à 0 PV, la créature reste à 1 PV et
 * blessé augmente de 1 ; plus possible à blessé 3.
 */
function tryFerocity(ctx: Ctx, c: Creature): boolean {
  const combat = ctx.s.combat;
  const t = templateOf(ctx.world, c);
  // Lot 7, étape 3 : Férocité orque (don d'orque 1) : une fois par jour (ici : par vague).
  const orc = !t.abilities.ferocity && !!t.abilities.orcFerocity && !c.ferocityUsed;
  if (
    (!t.abilities.ferocity && !orc) ||
    c.wounded >= 3 ||
    c.asleep ||
    c.unconscious ||
    !combat ||
    !combat.reactionAvailable[c.id]
  )
    return false;
  combat.reactionAvailable[c.id] = false;
  c.hp = 1;
  c.wounded += 1;
  if (orc) c.ferocityUsed = true;
  const name = orc ? 'Férocité orque' : 'Férocité';
  ctx.events.push({ type: 'reaction', creatureId: c.id, name });
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `Blessé ${c.wounded}` });
  log(ctx, 'reaction', `${c.name} refuse de tomber (${name}) : 1 PV, blessé ${c.wounded}.`);
  // Férocité éternelle (don d'orque 5) : PV temporaires égaux au niveau.
  if (orc && t.abilities.undyingFerocity && c.tempHp < t.level) {
    c.tempHp = t.level;
    log(ctx, 'reaction', `${c.name} gagne ${t.level} PV temporaires (Férocité éternelle).`);
  }
  return true;
}

/** Mourant : augmentation, avec mort à mourant 4. */
export function increaseDying(ctx: Ctx, c: Creature, by: number): void {
  // Lot 9 : Rétablissement héroïque, si le héros est déjà mourant ; condamné : mort plus tôt.
  if (staysStable(ctx.s, c)) return;
  const limit = deathThreshold(ctx.world, c);
  if (c.dying > 0 && offerHeroicRecovery(ctx, c, c.dying + by, c.dying + by >= limit)) return;
  c.dying += by;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `Mourant ${c.dying}` });
  if (c.dying >= limit) die(ctx, c);
}

/**
 * Rogue Riders (demande de Rémi, 01/01/2027) : à 0 PV, un des vôtres est inconscient et stable.
 * Ni état mourant, ni jet de récupération, ni point d'héroïsme à dépenser : il ne meurt pas pendant
 * le combat. Ce que la chute lui coûte jusqu'au boss de l'acte (`fell`) ne change pas.
 */
export const staysStable = (s: GameState, c: Creature): boolean =>
  !!s.road && c.side === 'party' && !diesAtZero(c);

function knockOut(ctx: Ctx, c: Creature, critical: boolean): void {
  if (ctx.s.road && c.side === 'party') {
    c.downed = true;
    c.fell = (c.fell ?? 0) + 1;
  }
  c.hp = 0;
  c.unconscious = true;
  c.asleep = false;
  // Perdre connaissance fait tomber à terre.
  c.prone = true;
  if (c.raging) dropRageSpeed(ctx, c);
  // Une posture prend fin quand on tombe.
  c.effects = (c.effects ?? []).filter((e) => e.kind !== 'pointBlank');
  c.raging = false;
  c.rageRoundsLeft = 0;
  c.tempHp = 0;
  c.shieldRaised = false;
  c.shieldSpell = false;
  c.cover = 'none';
  const combat = ctx.s.combat;
  // Sa place d'initiative passe juste avant le tour de la créature qui l'a abattu.
  if (combat && combat.activeId !== c.id) {
    combat.order = combat.order.filter((x) => x !== c.id);
    const i = combat.order.indexOf(combat.activeId);
    combat.order.splice(Math.max(0, i), 0, c.id);
  }
  ctx.events.push({ type: 'creatureDown', creatureId: c.id, dead: false });
  if (staysStable(ctx.s, c)) {
    c.dying = 0;
    log(ctx, 'damage', `${c.name} tombe inconscient, stable.`);
    return;
  }
  log(ctx, 'damage', `${c.name} tombe inconscient.`);
  increaseDying(ctx, c, (critical ? 2 : 1) + c.wounded);
}

/** Ce que la cible oppose à un type de dégâts : profil, sorts en cours, runes d'armure. */
export function defenseAgainst(
  world: World,
  target: Creature,
  type: string,
): { immune: boolean; resistance: number; weakness: number } {
  const t = templateOf(world, target);
  // Lot 10 : résistances et faiblesses posées par des sorts (Résistance aux énergies, Morsure du
  // froid) : on garde la plus forte de chaque.
  const fromEffects = (kind: 'resistance' | 'weakness'): number =>
    (target.effects ?? []).reduce(
      (m, e) => (e.kind === kind && e.damageType === type ? Math.max(m, e.value) : m),
      0,
    );
  // Lot 10, étape 3 : rune de résistance aux énergies sur l'armure : résistance 5.
  const rune = armorEnergyResistances(target).includes(type) ? 5 : 0;
  return {
    immune: !!t.immunities?.includes(type),
    resistance: Math.max(t.resistances?.[type] ?? 0, fromEffects('resistance'), rune),
    weakness: Math.max(t.weaknesses?.[type] ?? 0, fromEffects('weakness')),
  };
}

/** Sorte de créature : l'élite et l'affaiblie sont de la même sorte que l'ordinaire. */
export const loreKey = (c: Creature): string =>
  c.templateId
    .replace(/-(elite|weak)$/, '')
    // À lame ou archer, c'est la même espèce : ce qu'on sait de l'un vaut pour l'autre.
    .replace(/^goblin-(blade|archer)$/, 'goblin-warrior')
    .replace(/^skeleton-(blade|archer)$/, 'skeleton-guard');

/** Comme `throughDefenses`, mais d'après ce que le groupe croit savoir (Se souvenir). */
export function throughLore(
  s: GameState,
  world: World,
  target: Creature,
  byType: Readonly<Record<string, number>>,
): { total: number; notes: string[] } {
  const wrong = s.lore?.wrong?.[loreKey(target)];
  if (!wrong) return throughDefenses(world, target, byType);
  const total = Object.values(byType).reduce((a, n) => a + n, 0);
  if ((byType[wrong.type] ?? 0) <= 0) return { total, notes: [] };
  return {
    total: total + wrong.value,
    notes: [`faiblesse ${wrong.value} (${DAMAGE_TYPE_LABELS[wrong.type] ?? wrong.type})`],
  };
}

/** Dégâts moyens par type, une fois passées les défenses de la cible (aperçu seulement). */
export function throughDefenses(
  world: World,
  target: Creature,
  byType: Readonly<Record<string, number>>,
): { total: number; notes: string[] } {
  const notes: string[] = [];
  let total = 0;
  for (const [type, amount] of Object.entries(byType)) {
    const d = defenseAgainst(world, target, type);
    const label = DAMAGE_TYPE_LABELS[type] ?? type;
    if (d.immune) {
      notes.push(`immunisé (${label})`);
      continue;
    }
    if (d.resistance > 0) notes.push(`résistance ${d.resistance} (${label})`);
    if (d.weakness > 0) notes.push(`faiblesse ${d.weakness} (${label})`);
    const left = Math.max(0, amount - d.resistance);
    total += left > 0 ? left + d.weakness : 0;
  }
  const hard = templateOf(world, target).hardness ?? 0;
  if (hard > 0) notes.push(`Solidité ${hard}`);
  return { total: Math.max(0, total - hard), notes };
}

/**
 * Lot 7 : immunité, résistance et faiblesse de la cible à ce type de dégâts (Player Core p. 408).
 * Renvoie les dégâts après ajustement, et l'écrit au journal quand ils changent.
 */
/** Cartes de la Route : feu plus vif contre eux, moins vif contre les vôtres. */
const VIVID_FIRE = 3;
const WET_SHEETS = 5;

export function adjustDamage(ctx: Ctx, target: Creature, amount: number, type: string): number {
  if (amount <= 0) return amount;
  const label = DAMAGE_LABEL[type] ?? type;
  // Challenger : la fausse faiblesse se révèle quand on la met à l'épreuve.
  const believed = ctx.s.lore?.wrong?.[loreKey(target)];
  if (believed?.type === type && ctx.s.lore) {
    const wrong = { ...ctx.s.lore.wrong };
    delete wrong[loreKey(target)];
    ctx.s.lore = {
      ...ctx.s.lore,
      wrong,
      known: ctx.s.lore.known.filter((k) => k !== loreKey(target)),
    };
    log(ctx, 'info', `Aucune faiblesse (${label}) chez ${target.name} : ce souvenir était faux.`);
  }
  if (defenseAgainst(ctx.world, target, type).immune) {
    log(ctx, 'damage', `${target.name} est immunisé aux dégâts de ${label}.`);
    return 0;
  }
  let out = amount;
  // Relique « Cœur de braise ».
  if (type === 'fire' && target.side === 'enemy' && hasRelic(ctx.s, 'braise')) {
    out += 3;
    log(ctx, 'damage', `Cœur de braise : +3 dégâts de feu.`);
  }
  // Cartes de la Route : « Braise vive » et « Bâches mouillées ».
  if (type === 'fire' && ctx.s.road) {
    if (target.side === 'enemy' && hasCard(ctx.s, 'vive')) {
      out += VIVID_FIRE;
      log(ctx, 'damage', `Braise vive : +${VIVID_FIRE} dégâts de feu.`);
    }
    if (target.side === 'party' && hasCard(ctx.s, 'baches')) {
      out = Math.max(0, out - WET_SHEETS);
      log(ctx, 'damage', `Bâches mouillées : −${WET_SHEETS} dégâts de feu.`);
    }
  }
  const { resistance, weakness: weak } = defenseAgainst(ctx.world, target, type);
  const res = ENERGY_TYPES.includes(type)
    ? Math.max(0, resistance - (ctx.pierceEnergy ?? 0))
    : resistance;
  // Régénération : le feu ou l'électricité la coupent jusqu'à la fin du prochain tour.
  if (templateOf(ctx.world, target).abilities.regeneration?.off.includes(type)) {
    if (!target.regenOff) log(ctx, 'info', `${target.name} ne se régénère plus.`);
    target.regenOff = true;
  }
  if (res > 0) {
    out = Math.max(0, out - res);
    log(ctx, 'damage', `Résistance ${res} de ${target.name} : ${amount} → ${out}.`);
  }
  if (weak > 0 && out > 0) {
    log(ctx, 'damage', `Faiblesse ${weak} de ${target.name} : ${out} → ${out + weak}.`);
    out += weak;
  }
  return absorbEnergy(ctx, target, out, type);
}

/**
 * Lot 7 : une créature convoquée disparaît (0 PV, sort non maintenu, fin du combat). Elle est
 * retirée de la partie ; ceux qu'elle empoignait sont libérés.
 */
export function banishCreature(ctx: Ctx, c: Creature, reason: string): void {
  const combat = ctx.s.combat;
  c.dead = true;
  c.hp = 0;
  ctx.events.push({ type: 'banished', creatureId: c.id });
  log(ctx, 'info', reason);
  for (const x of ctx.s.creatures)
    if (x.restraint?.by === c.id) {
      x.restraint = null;
      ctx.events.push({ type: 'conditionChanged', creatureId: x.id, text: 'Libéré' });
    }
  if (combat?.minion?.id === c.id) endMinionActivation(ctx);
  ctx.s.creatures = ctx.s.creatures.filter((x) => x.id !== c.id);
}

/**
 * Lot 7 : fin de l'activation d'un sbire : son lanceur reprend la main avec ce qui lui restait
 * (actions, attaques du tour).
 */
export function endMinionActivation(ctx: Ctx): void {
  const combat = ctx.s.combat;
  const m = combat?.minion;
  if (!combat || !m) return;
  combat.minion = null;
  combat.activeId = m.casterId;
  combat.actionsLeft = m.resume.actionsLeft;
  combat.attacksThisTurn = m.resume.attacksThisTurn;
  combat.targetsAttackedThisTurn = [...m.resume.targetsAttackedThisTurn];
  combat.diagonalParity = m.resume.diagonalParity;
  combat.flourishUsed = m.resume.flourishUsed;
  ctx.events.push({ type: 'minionTurn', creatureId: m.id, casterId: m.casterId, started: false });
}

/** Applique des dégâts : PV temporaires d'abord, puis PV ; gère mourant, mort, réveil. */
export function applyDamage(ctx: Ctx, target: Creature, ...rest: DamageArgs): void {
  const pool = target.dead ? 0 : target.hp + target.tempHp;
  const lived = !target.dead && target.hp > 0;
  const life = target.hp;
  hurt(ctx, target, ...rest);
  if (target.id === ctx.s.survival?.heroId) syncShade(ctx);
  if (target.saddle) unseated(ctx, target, !!rest[1]);
  if (ctx.s.survival && pool > 0)
    recordHit(ctx, target, Math.max(0, pool - target.hp - target.tempHp), lived);
  if (ctx.s.combat?.threads?.length) pullThread(ctx, target, life - target.hp);
  if (rest[1] && lived && !target.dead) startledAwake(ctx, target);
}

type DamageArgs = [
  amount: number,
  critical: boolean,
  blocked?: number,
  type?: string,
  nonlethal?: boolean,
];

/** Chiffres de la run (écran de fin) et de la vague (contrats). */
function recordHit(ctx: Ctx, target: Creature, dealt: number, lived: boolean): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run || !s.combat) return;
  const down = lived && (target.dead || target.hp <= 0);
  const tally = run.tally ?? { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 0 };
  if (target.id === run.heartId) run.tally = { ...tally, heartLost: tally.heartLost + dealt };
  else if (target.npcAlly && down) run.tally = { ...tally, guardsLost: tally.guardsLost + 1 };
  else if (target.id === run.heroId)
    run.tally = { ...tally, heroHurt: (tally.heroHurt ?? 0) + dealt };
  else if (target.structure && target.side === 'party' && down)
    run.tally = { ...tally, broken: (tally.broken ?? 0) + 1 };
  if (target.side !== 'enemy' || target.structure || dealt <= 0) return;
  const find = (id: string | undefined): Creature | undefined =>
    s.creatures.find((c) => c.id === id);
  let by = [find(ctx.hitter), find(s.combat.activeId)].find((c) => c?.side === 'party');
  if (by?.summon) by = find(by.summon.casterId) ?? by;
  // Sur la Route, un trait de baliste revient à qui l'a tiré.
  const manned = !!s.road && ctx.tolling === 'ballista';
  const [key, name] =
    ctx.tolling && !(manned && by)
      ? ['ouvrages', 'Pièges et engins']
      : !by
        ? ['autres', 'Réactions et brûlures']
        : by.npcAlly
          ? ['gardes', 'Gardes']
          : [by.id, by.name];
  if (down && key === run.heroId) feedHeart(ctx);
  if (down && key === run.heroId)
    run.tally = { ...(run.tally ?? tally), mageKills: (run.tally ?? tally).mageKills + 1 };
  const now = run.tally ?? tally;
  const mine = now.by?.[key] ?? { name, damage: 0, kills: 0 };
  run.tally = {
    ...now,
    by: {
      ...now.by,
      [key]: { name, damage: mine.damage + dealt, kills: mine.kills + (down ? 1 : 0) },
    },
    ...(dealt > (now.best?.amount ?? 0)
      ? { best: { name, amount: dealt, target: target.name } }
      : {}),
  };
  const stats = run.stats ?? { by: {}, waves: [] };
  const was = stats.by[key] ?? { name, damage: 0, kills: 0 };
  run.stats = {
    ...stats,
    by: {
      ...stats.by,
      [key]: { name, damage: was.damage + dealt, kills: was.kills + (down ? 1 : 0) },
    },
    ...(dealt > (stats.best?.amount ?? 0)
      ? { best: { name, amount: dealt, target: target.name, wave: run.wave } }
      : {}),
  };
}

function hurt(
  ctx: Ctx,
  target: Creature,
  amount0: number,
  critical: boolean,
  blocked = 0,
  /** Lot 7 : type de dégâts (immunités, résistances, faiblesses). */
  type?: string,
  /** Lot 7 : attaque non létale (assomme au lieu de tuer). */
  nonlethal = false,
): void {
  let amount = type === undefined ? amount0 : adjustDamage(ctx, target, amount0, type);
  // Lot 7 : ouvrages du fortin : immunisés aux attaques non létales (Player Core p. 269), et leur
  // Solidité est retranchée de chaque dégât.
  if (target.structure && nonlethal && amount > 0) {
    log(ctx, 'damage', `${target.name} est immunisé aux attaques non létales.`);
    amount = 0;
  }
  // Pacte « Sapeurs » (l'usure du siège et les rochers comptent à part).
  if (
    target.structure &&
    amount > 0 &&
    !ctx.quietDamage &&
    hasPact(ctx.s, 'sapeurs') &&
    ctx.s.creatures.find((c) => c.id === ctx.s.combat?.activeId)?.side === 'enemy'
  ) {
    log(ctx, 'damage', 'Sapeurs : +3 dégâts.');
    amount += SAPPER_DAMAGE;
  }
  // Le cœur que porte Cendre n'a plus son socle : sa Solidité ne compte pas.
  const bare = target.mapId === CARRIED_MAP;
  const hardness =
    (bare ? 0 : (templateOf(ctx.world, target).hardness ?? 0)) +
    (target.plated ? 3 : 0) +
    (target.structure === 'heart' && ctx.s.road && moodOf(ctx.s) === 'stubborn'
      ? STUBBORN_HARDNESS
      : 0) +
    (target.structure && hasRelic(ctx.s, 'macon') ? 2 : 0) +
    (['gate', 'door', 'palisade', 'barricade'].includes(target.structure ?? '') &&
    hasUpgrade(ctx.s, 'madriers')
      ? 3
      : 0);
  if (hardness > 0 && amount > 0) {
    const after = Math.max(0, amount - hardness);
    log(ctx, 'damage', `Solidité ${hardness} de ${target.name} : ${amount} → ${after}.`);
    amount = after;
  }
  amount = shareWithTreize(ctx, target, shareWithHeart(ctx, target, amount));
  const shielded = Math.min(target.tempHp, Math.max(0, amount));
  ctx.events.push({
    type: 'damage',
    creatureId: target.id,
    amount,
    critical,
    blocked,
    ...(shielded > 0 ? { absorbed: shielded } : {}),
  });
  if (shielded > 0 && !target.dead)
    log(ctx, 'damage', `${shielded} absorbés par les PV temporaires de ${target.name}.`);
  if (amount <= 0 || target.dead) return;
  if (target.shade) return hurtShade(ctx, target, amount);
  // Lot 9, étape 4 : confus blessé par une attaque ou un sort : test nu DD 11 pour en sortir.
  if (!ctx.quietDamage && isConfused(target)) confusionRecovery(ctx, target);
  // Lot 7 : une créature convoquée renvoyée à 0 PV (trait summoned).
  if (target.summon) {
    const absorbed0 = Math.min(target.tempHp, amount);
    target.tempHp -= absorbed0;
    target.hp = Math.max(0, target.hp - (amount - absorbed0));
    if (target.hp === 0) {
      banishCreature(ctx, target, `${target.name} est renvoyé (0 PV).`);
      if (target.summon.casterId === ctx.s.survival?.heroId && hasRelic(ctx.s, 'bombe'))
        burst(ctx, target);
    }
    return;
  }
  // Rogue Riders : déjà à terre et stable, un coup de plus ne le rapproche pas de la mort.
  if (target.hp === 0 && staysStable(ctx.s, target)) return;
  if (!diesAtZero(target) && target.hp === 0) {
    // Déjà à 0 PV : mourant +1 (+2 sur un critique) ; s'il était stabilisé, il redevient mourant.
    increaseDying(
      ctx,
      target,
      target.dying > 0 ? (critical ? 2 : 1) : (critical ? 2 : 1) + target.wounded,
    );
    return;
  }
  let rest = amount;
  const absorbed = Math.min(target.tempHp, rest);
  target.tempHp -= absorbed;
  rest -= absorbed;
  const before = target.hp;
  target.hp = Math.max(0, target.hp - rest);
  const run = ctx.s.survival;
  if (
    target.hp === 0 &&
    target.id === run?.heroId &&
    !run.phenixUsed &&
    hasRelic(ctx.s, 'phenix')
  ) {
    target.hp = 1;
    run.phenixUsed = true;
    ctx.events.push({ type: 'reaction', creatureId: target.id, name: 'Larme de phénix' });
    log(ctx, 'reaction', `Larme de phénix : ${target.name} reste debout à 1 PV.`);
  }
  if (target.hp === 0 && target.id === run?.heroId && comeBack(ctx, target)) return;
  if (target.hp === 0 && fourthTenant(ctx, target)) return;
  // Un boss ne meurt pas avant sa seconde phase : elle se déclenche juste après (combat/bosses.ts).
  if (target.hp === 0 && run?.boss?.creatureId === target.id && !run.boss.enraged) {
    target.hp = 1;
    log(ctx, 'info', `${target.name} chancelle…`);
  }
  if (target.hp === 0 && target.lastBreath) {
    delete target.lastBreath;
    target.hp = 1;
    log(ctx, 'reaction', `Dernier souffle : ${target.name} tient debout à 1 PV.`);
  }
  const over = rest - before;
  if ((run?.relics?.length || run?.hero?.kit) && !ctx.quietDamage) relicBacklash(ctx, target, rest);
  if (target.hp === 0) {
    if (over > 0 && target.side === 'enemy' && !target.structure) shockwave(ctx, target, over);
    // Lot 7, étape 3 : Férocité orque d'un héros (« pas tué sur le coup »).
    if (!diesAtZero(target) && !target.unconscious && tryFerocity(ctx, target)) return;
    if (!diesAtZero(target)) knockOut(ctx, target, critical);
    else if (tryFerocity(ctx, target)) return;
    else if (tryRegeneration(ctx, target)) return;
    else if (nonlethal && !target.structure && !target.unconscious && !destroyedAtZero(ctx, target))
      knockOutNpc(ctx, target);
    else die(ctx, target);
  } else if (target.asleep) {
    target.asleep = false;
    ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Réveillé' });
    log(ctx, 'info', `${target.name} se réveille sous le coup.`);
  }
}

/** Reliques « Miroir fêlé » et « Ronces vivantes » : l'ennemi qui frappe au contact est blessé. */
/** Relique « Cœur instable » : la créature convoquée explose. */
function burst(ctx: Ctx, c: Creature): void {
  const roll = rollDice(ctx, 3, 6);
  log(ctx, 'damage', `Cœur instable : ${c.name} explose, ${roll.text} = ${roll.total} de feu.`);
  ctx.events.push({
    type: 'bossZone',
    creatureId: c.id,
    name: 'Cœur instable',
    damage: 'fire',
    cells: zoneAround(ctx, c),
  });
  for (const x of ctx.s.creatures.filter(
    (y) => y.side === 'enemy' && !y.dead && y.mapId === c.mapId && distanceFeet(y.pos, c.pos) <= 10,
  ))
    applyDamage(ctx, x, roll.total, false, 0, 'fire');
}

/** Relique « Onde de choc » : les dégâts en trop d'un coup mortel du magicien passent au voisin. */
function shockwave(ctx: Ctx, target: Creature, over: number): void {
  const s = ctx.s;
  if (s.combat?.activeId !== s.survival?.heroId || ctx.tolling || !hasRelic(s, 'onde')) return;
  const next = s.creatures
    .filter(
      (x) =>
        x.id !== target.id &&
        x.side === 'enemy' &&
        !x.dead &&
        x.hp > 0 &&
        !x.structure &&
        x.mapId === target.mapId &&
        distanceFeet(x.pos, target.pos) <= 15,
    )
    .sort((a, b) => distanceFeet(a.pos, target.pos) - distanceFeet(b.pos, target.pos))[0];
  if (!next) return;
  log(ctx, 'damage', `Onde de choc : ${over} dégâts passent à ${next.name}.`);
  applyDamage(ctx, next, over, false, 0, 'force');
}

function relicBacklash(ctx: Ctx, target: Creature, hurt: number): void {
  const s = ctx.s;
  const by = s.creatures.find((c) => c.id === s.combat?.activeId);
  if (!by || by.dead || by.side !== 'enemy' || by.id === target.id) return;
  if (by.mapId !== target.mapId || distanceFeet(by.pos, target.pos) > 5) return;
  if (
    target.id === s.survival?.heroId &&
    hurt > 0 &&
    hasTrait(s, 'heaume') &&
    by.frightened < 1 &&
    !fearless(s, by)
  ) {
    by.frightened = 1;
    ctx.events.push({ type: 'conditionChanged', creatureId: by.id, text: 'Effrayé 1' });
    log(ctx, 'info', `${by.name} voit qu’il n’y a rien dans le heaume : effrayé 1.`);
  }
  if (target.id === s.survival?.heroId && hurt > 0 && hasRelic(s, 'miroir')) {
    log(ctx, 'damage', `Miroir fêlé : ${by.name} subit 4 dégâts de force.`);
    applyDamage(ctx, by, 4, false, 0, 'force');
  } else if (
    (target.structure === 'heart' || bearerOf(s)?.id === target.id) &&
    hurt > 0 &&
    hasRelic(s, 'epines')
  ) {
    log(ctx, 'damage', `Cœur d’épines : ${by.name} subit 8 dégâts de force.`);
    applyDamage(ctx, by, 8, false, 0, 'force');
  } else if (
    (target.structure === 'barricade' ||
      target.structure === 'palisade' ||
      target.structure === 'gate') &&
    hasRelic(s, 'ronces')
  ) {
    log(ctx, 'damage', `Ronces vivantes : ${by.name} subit 3 dégâts perforants.`);
    applyDamage(ctx, by, 3, false, 0, 'piercing');
  }
}

/** Étendard construit (survie) : à 15 ft, les défenseurs frappent mieux. */
function underStandard(s: GameState, c: Creature): boolean {
  return (
    c.side === 'party' &&
    s.creatures.some(
      (x) =>
        x.structure === 'standard' &&
        !x.dead &&
        x.mapId === c.mapId &&
        distanceFeet(x.pos, c.pos) <= (hasUpgrade(s, 'etoffe') ? 30 : 15),
    )
  );
}

/** Compte ce qu'un piège ou un engin inflige aux ennemis, pour le bilan de la vague. */
export function countToll(ctx: Ctx, source: TollSource, target: Creature, hurt: () => void): void {
  const run = ctx.s.survival;
  if (!run || target.side !== 'enemy' || target.dead) return hurt();
  const before = target.hp + target.tempHp;
  ctx.tolling = source;
  hurt();
  delete ctx.tolling;
  const was = run.toll?.[source] ?? { damage: 0, kills: 0 };
  run.toll = {
    ...run.toll,
    [source]: {
      damage: was.damage + Math.max(0, before - target.hp - target.tempHp),
      kills: was.kills + (target.dead ? 1 : 0),
    },
  };
}

/** Baril incendiaire détruit : explosion de 10 ft, amis, ennemis et ouvrages. */
function explode(ctx: Ctx, barrel: Creature): void {
  const s = ctx.s;
  const level = s.survival?.level ?? 3;
  const roll = rollDice(ctx, level + (hasUpgrade(s, 'poudre') ? 3 : 0), 6);
  log(ctx, 'damage', `${barrel.name} explose : ${roll.text} = ${roll.total} de feu.`);
  const hit = s.creatures.filter(
    (c) => !c.dead && c.mapId === barrel.mapId && distanceFeet(c.pos, barrel.pos) <= 10,
  );
  ctx.events.push({
    type: 'bossZone',
    creatureId: barrel.id,
    name: 'Baril incendiaire',
    damage: 'fire',
    cells: zoneAround(ctx, barrel),
  });
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  for (const c of hit) {
    // Une explosion en chaîne a pu l'emporter.
    if (c.dead || !s.creatures.includes(c) || isInert(c.structure)) continue;
    if (c.structure) {
      applyDamage(ctx, c, roll.total, false, 0, 'fire');
      continue;
    }
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), levelDc(level), {
      label: 'Baril incendiaire',
      sourceId: barrel.id,
    });
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0)
      countToll(ctx, 'barrel', c, () =>
        applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'fire'), degree === 'critFailure'),
      );
  }
  ctx.quietDamage = quiet ?? false;
}

function zoneAround(ctx: Ctx, at: Creature): Pos[] {
  const index = mapOf(ctx.world, at);
  return index.def.cells
    .filter((c) => c.walkable && c.layer === at.pos.layer && distanceFeet(c, at.pos) <= 10)
    .map((c) => ({ x: c.x, y: c.y, layer: c.layer }));
}

/** Pacte « Sapeurs » : dégâts ajoutés à chaque coup contre un ouvrage. */
export const SAPPER_DAMAGE = 3;

/** Pacte « Sang corrosif » : tuer au contact, pendant son tour, blesse le tueur. */
function corrosiveBlood(ctx: Ctx, c: Creature): void {
  if (c.side !== 'enemy' || !hasPact(ctx.s, 'corrosif') || templateOf(ctx.world, c).engine) return;
  const by = ctx.s.creatures.find((x) => x.id === ctx.s.combat?.activeId);
  if (!by || by.dead || by.side !== 'party' || by.mapId !== c.mapId) return;
  if (distanceFeet(by.pos, c.pos) > 5) return;
  log(ctx, 'damage', `Sang corrosif : ${by.name} subit 2 dégâts d’acide.`);
  applyDamage(ctx, by, 2, false, 0, 'acid');
}

/** Reliques « Crâne affamé » et « Éclat d'orage » : un ennemi vient de mourir. */
function relicsOnKill(ctx: Ctx, c: Creature): void {
  const s = ctx.s;
  const run = s.survival;
  if (c.side === 'enemy' && !c.structure && run && !ctx.tolling && ctx.hitter === run.heroId) {
    if (hasTrait(s, 'tire-laine')) {
      s.money += 200;
      ctx.events.push({ type: 'moneyChanged', delta: 200 });
    }
    if (hasTrait(s, 'ferraille') && run.works)
      run.works = { ...run.works, points: run.works.points + 1 };
  }
  if (c.side !== 'enemy' || c.structure || !s.survival?.relics?.length) return;
  const hero = s.creatures.find((x) => x.id === s.survival?.heroId);
  if (
    hero &&
    !hero.dead &&
    hero.hp > 0 &&
    hero.hp < maxHpOf(ctx.world, hero) &&
    hasRelic(s, 'crane')
  )
    heal(ctx, hero, 3, 'Crâne affamé');
  if (!hasRelic(s, 'orage')) return;
  const next = s.creatures
    .filter(
      (x) =>
        x.side === 'enemy' &&
        !x.dead &&
        !x.structure &&
        x.mapId === c.mapId &&
        distanceFeet(x.pos, c.pos) <= 10,
    )
    .sort((a, b) => distanceFeet(a.pos, c.pos) - distanceFeet(b.pos, c.pos))[0];
  if (!next) return;
  log(ctx, 'damage', `Éclat d’orage : un éclair saute sur ${next.name}.`);
  applyDamage(ctx, next, adjustDamage(ctx, next, 5, 'electricity'), false, 0);
}

/** Challenger : aucun sort ni geste ne soigne l'équipe pendant un combat ; seuls les élixirs le font. */
export const healBarred = (s: GameState, t: Creature): boolean =>
  isChallenger(s) && t.side === 'party' && !t.structure && !t.summon;
export const HEAL_BARRED = 'En combat, seuls les élixirs soignent l’équipe.';

/**
 * Soins : rend des PV (sans dépasser le maximum). Une créature à 0 PV qui en regagne perd
 * mourant (blessé +1) et l'inconscience, mais reste à terre ; un dormeur se réveille.
 * `kind` : « spell » : Bénédiction du guérisseur ajoute 2 PV ; « potion » : seul soin permis à un
 * défenseur en mode Challenger (avec l'infirmerie, survival/shop.ts).
 */
export function heal(
  ctx: Ctx,
  target: Creature,
  amount: number,
  source: string,
  kind?: 'spell' | 'potion',
): number {
  if (target.dead) return 0;
  if (target.shade) return 0;
  if (target.id === ctx.s.survival?.heroId && hasKit(ctx.s, 'ost')) {
    log(ctx, 'info', `${source} ne fait rien à ${target.name} : il n’y a personne à soigner.`);
    return 0;
  }
  if (kind !== 'potion' && healBarred(ctx.s, target)) {
    log(ctx, 'info', `Mode Challenger : ${source} ne soigne pas ${target.name}.`);
    return 0;
  }
  const combat = ctx.s.combat;
  let total = amount;
  if (
    kind === 'spell' &&
    target.healersBlessingEnds > 0 &&
    (combat?.round ?? 0) < target.healersBlessingEnds
  ) {
    total += 2;
  }
  // Lot 9, étape 4 : drainé : PV max réduits.
  const max = maxHpOf(ctx.world, target);
  const before = target.hp;
  target.hp = Math.min(max, target.hp + total);
  const gained = target.hp - before;
  ctx.events.push({ type: 'healed', creatureId: target.id, amount: gained });
  log(
    ctx,
    'damage',
    `${target.name} regagne ${gained} PV (${source}${total !== amount ? ', +2 Bénédiction du guérisseur' : ''}).`,
  );
  if (target.hp > 0) {
    if (target.dying > 0) {
      target.dying = 0;
      target.wounded += 1;
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: target.id,
        text: `Debout, blessé ${target.wounded}`,
      });
    }
    if (target.unconscious) {
      target.unconscious = false;
      log(ctx, 'info', `${target.name} reprend connaissance (à terre).`);
    }
    if (target.asleep) {
      target.asleep = false;
      log(ctx, 'info', `${target.name} se réveille.`);
    }
  }
  return gained;
}

/** Perd l'état mourant sans regagner de PV (Stabilisation, jet de récupération). */
export function stabilize(ctx: Ctx, c: Creature): void {
  if (c.dying === 0) return;
  c.dying = 0;
  c.wounded += 1;
  ctx.events.push({
    type: 'conditionChanged',
    creatureId: c.id,
    text: `Stabilisé, blessé ${c.wounded}`,
  });
  log(ctx, 'info', `${c.name} n’est plus mourant (blessé ${c.wounded}) mais reste inconscient.`);
}

export function setProne(ctx: Ctx, c: Creature, why: string): void {
  if (c.prone || c.dead) return;
  c.prone = true;
  c.cover = 'none';
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'À terre' });
  log(ctx, 'info', `${c.name} tombe à terre (${why}).`);
}

// ---------------------------------------------------------------------------
// Frappe

/** Lot 7 : Solidité du sort Bouclier au rang des tours de magie du lanceur. */
export function shieldSpellHardness(t: CreatureTemplate): number {
  const spell = spellById('shield');
  const rank = autoHeightenRank(t.level);
  return 5 + (spell.heighten?.hardness ?? 0) * heightenSteps(spell, rank);
}

/**
 * Blocage au bouclier (bouclier réel ou sort Bouclier) : réduit les dégâts de la Solidité.
 * Le bouclier réel et la créature subissent le reste ; le sort Bouclier prend fin.
 */
export function tryShieldBlock(
  ctx: Ctx,
  target: Creature,
  damage: number,
  physical: boolean,
  /** Gardien au bouclier : l'allié que ce bouclier protège. */
  ward?: Creature,
): number {
  const t = templateOf(ctx.world, target);
  const combat = ctx.s.combat;
  // Blocage rapide (guerrier 8) : une réaction de plus, pour le bouclier seulement.
  const quick = !!t.abilities.quickShieldBlock && !target.quickBlockSpent;
  if (!combat || !canAct(target) || !(combat.reactionAvailable[target.id] || quick)) return 0;
  const shield = SHIELDS[t.shieldId ?? ''];
  const real =
    !!shield &&
    !!t.abilities.shieldBlock &&
    target.shieldRaised &&
    !target.shieldBroken &&
    physical &&
    // Un petit coup ne vaut pas la réaction ; un bouclier très solide bloque quand même dès 5.
    damage >= Math.min(5, shield.hardness);
  // Lot 7 : Solidité du sort Bouclier intensifiée (+5 tous les 2 rangs).
  const spellHardness = shieldSpellHardness(t);
  const spell =
    !real &&
    !ward &&
    target.shieldSpell &&
    damage >= spellHardness &&
    !!combat.reactionAvailable[target.id];
  if (!real && !spell) return 0;
  const plus = target.id === ctx.s.survival?.heroId && hasTrait(ctx.s, 'ecu') ? 3 : 0;
  const hardness = real && shield ? shield.hardness + plus : spellHardness;
  const use = decide(ctx, {
    creatureId: target.id,
    reaction: 'shieldBlock',
    title: real ? 'Blocage au bouclier' : 'Blocage (sort Bouclier)',
    text:
      real && shield
        ? `${(ward ?? target).name} va subir ${damage} dégâts. ${ward ? `Le bouclier de ${target.name}` : 'Bloquer'} en évite ${Math.min(hardness, damage)} ; le bouclier perd ${Math.max(0, damage - hardness)} PV (il lui en reste ${target.shieldHp}/${shield.hp}).`
        : `${target.name} va subir ${damage} dégâts. Le sort Bouclier en évite ${Math.min(hardness, damage)}, puis prend fin.`,
    defaultYes: target.reactions.shieldBlock,
  });
  if (!use) return 0;
  if (real && quick) target.quickBlockSpent = true;
  else combat.reactionAvailable[target.id] = false;
  if (real && shield) {
    const blocked = Math.min(hardness, damage);
    const rest = damage - blocked;
    target.shieldHp = Math.max(0, target.shieldHp - rest);
    ctx.events.push({ type: 'reaction', creatureId: target.id, name: 'Blocage au bouclier' });
    log(
      ctx,
      'reaction',
      `${target.name} ${ward ? `couvre ${ward.name}` : 'bloque'} avec son bouclier : ${blocked} dégâts évités (bouclier ${target.shieldHp}/${shield.hp} PV).`,
    );
    if (target.shieldHp <= shield.brokenThreshold) {
      target.shieldBroken = true;
      target.shieldRaised = false;
      log(ctx, 'reaction', `Le bouclier de ${target.name} est brisé.`);
    }
    return blocked;
  }
  const blocked = Math.min(hardness, damage);
  target.shieldSpell = false;
  target.shieldSpellSpent = true;
  ctx.events.push({ type: 'reaction', creatureId: target.id, name: 'Blocage (sort Bouclier)' });
  log(
    ctx,
    'reaction',
    `${target.name} bloque avec le sort Bouclier : ${blocked} dégâts évités ; le sort prend fin.`,
  );
  return blocked;
}

/**
 * Gardien au bouclier (champion 6) : bouclier levé, son Blocage protège un allié voisin d'une
 * Frappe, au prix de sa propre réaction et des PV de son bouclier.
 */
function tryShieldWarden(ctx: Ctx, by: Creature, target: Creature, damage: number): number {
  if (damage <= 0 || target.structure) return 0;
  for (const c of ctx.s.creatures) {
    if (c.id === target.id || c.id === by.id || c.side !== target.side || c.mapId !== target.mapId)
      continue;
    if (!templateOf(ctx.world, c).abilities.shieldWarden || !c.shieldRaised) continue;
    if (distanceFeet(c.pos, target.pos) > 5) continue;
    const blocked = tryShieldBlock(ctx, c, damage, true, target);
    if (blocked > 0) return blocked;
  }
  return 0;
}

const NIMBLE: ModifierPart = { label: 'Esquive agile', value: 2 };
/** Esquive bondissante (acrobate, Player Core 2 p. 183). */
const SPRING: ModifierPart = { label: 'Esquive bondissante', value: 1 };
const DEFLECT: ModifierPart = { label: 'Dévier un projectile', value: 4 };

/** L'esquive possible contre cette Frappe : +4 contre un projectile pour le moine (niveau 4). */
function dodgeOf(ctx: Ctx, target: Creature, ev: StrikeEvaluation): ModifierPart {
  const w = ev.weapon;
  const t = templateOf(ctx.world, target);
  return t.abilities.deflectProjectile &&
    w.kind === 'ranged' &&
    ['piercing', 'slashing', 'bludgeoning'].includes(w.damageType) &&
    !ev.offGuard &&
    handsUsed(ctx.world, target) < 2
    ? DEFLECT
    : t.abilities.dodgeAway && !t.abilities.nimbleDodge && w.kind === 'melee' && !ev.offGuard
      ? SPRING
      : NIMBLE;
}

/** Esquive agile : +2 de circonstance à la CA contre l'attaque, au prix de la réaction. */
export function tryNimbleDodge(
  ctx: Ctx,
  target: Creature,
  by?: Creature,
  /** CA de la cible contre cette attaque, sans puis avec l'esquive (pour la question posée). */
  dc?: { without: number; with: number },
  /** Dévier un projectile (moine), à la place de l'esquive. */
  part: ModifierPart = NIMBLE,
): ModifierPart | null {
  const combat = ctx.s.combat;
  if (
    !combat ||
    (part === NIMBLE && !templateOf(ctx.world, target).abilities.nimbleDodge) ||
    !combat.reactionAvailable[target.id] ||
    !canAct(target)
  ) {
    return null;
  }
  const use = decide(ctx, {
    creatureId: target.id,
    ...(by ? { otherId: by.id } : {}),
    reaction: 'nimbleDodge',
    title: part.label,
    text: `${by ? `${by.name} attaque ${target.name}` : `${target.name} est attaqué`}. ${
      !dc
        ? `${part.label} donne +${part.value} à la CA contre cette attaque (avant le jet).`
        : dc.with > dc.without
          ? `${part.label} fait passer sa CA de ${dc.without} à ${dc.with} contre cette attaque (avant le jet).`
          : 'Cela ne changerait rien ici : un abri ou un bouclier donne déjà un bonus de circonstance au moins égal (ils ne se cumulent pas).'
    }`,
    defaultYes: target.reactions.nimbleDodge,
  });
  if (!use) return null;
  combat.reactionAvailable[target.id] = false;
  ctx.events.push({ type: 'reaction', creatureId: target.id, name: part.label });
  log(ctx, 'reaction', `${target.name} : ${part.label} (+${part.value} CA contre cette attaque).`);
  return part;
}

export function logAttack(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  what: string,
  natural: number,
  modifierParts: ModifierPart[],
  total: number,
  dc: number,
  dcParts: ModifierPart[],
  degree: Degree,
): void {
  const mods = modifierParts.map((p) => `${signed(p.value)} ${p.label}`).join(' ');
  // La première composante est la CA de base : « CA 16 », puis les modificateurs signés.
  const dcs = dcParts
    .map((p, i) => (i === 0 ? `${p.label} ${p.value}` : `${signed(p.value)} ${p.label}`))
    .join(' ');
  log(
    ctx,
    'roll',
    `${attacker.name} ${what} ${target.name} : d20 ${natural} ${mods} = ${total} contre ${dc} (${dcs}) → ${DEGREE_LABELS[degree]}.`,
  );
}

/**
 * Lot 8, étape 2 : test nu pour cibler une créature masquée, cachée ou (au hasard) non détectée.
 * Le résultat est consigné au journal ; contre une créature non détectée, il reste secret.
 */
export function passFlatCheck(
  ctx: Ctx,
  actor: Creature,
  target: Creature,
  awareness: Awareness,
  secret = false,
  dc = flatCheckDc(awareness),
): boolean {
  if (dc <= 0) return true;
  const natural = ctx.dice.die(20);
  const ok = natural >= dc;
  if (secret) {
    if (!ok) log(ctx, 'roll', `${actor.name} frappe au hasard… et ne touche rien.`);
    return ok;
  }
  if (awareness === 'concealed' || awareness === 'hidden')
    ctx.events.push({
      type: 'flatCheck',
      creatureId: actor.id,
      targetId: target.id,
      awareness,
      dc,
      natural,
      ok,
    });
  log(
    ctx,
    'roll',
    `Test nu de ${actor.name} (${target.name} ${AWARENESS_LABELS[awareness]}) : d20 ${natural} contre DD ${dc} → ${ok ? 'réussi' : 'raté, l’action est perdue'}.`,
  );
  return ok;
}

/** Lot 9 : décompte des effets « pris au dépourvu » à usage limité (Feinter). */
export function consumeOffGuardUse(target: Creature, attackerId: string): void {
  const e = (target.effects ?? []).find(
    (x) => x.kind === 'offGuard' && x.vs === attackerId && x.uses !== undefined,
  );
  if (!e || e.uses === undefined) return;
  // L'effet a déjà servi à cette attaque (évaluée juste avant) : on le retire après coup.
  e.uses -= 1;
  if (e.uses <= 0) target.effects = (target.effects ?? []).filter((x) => x !== e);
}

export function countAttack(ctx: Ctx, attacker: Creature, target: Creature): void {
  const combat = ctx.s.combat;
  if (combat && combat.activeId === attacker.id) {
    combat.attacksThisTurn += 1;
    if (!combat.targetsAttackedThisTurn.includes(target.id))
      combat.targetsAttackedThisTurn.push(target.id);
  }
  // Une action d'attaque met fin à Se mettre à l'abri.
  attacker.cover = 'none';
}

export function performStrike(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weaponId: string,
  opts: StrikeOptions = {},
): Degree | null {
  const degree = resolveStrike(ctx, attacker, target, weaponId, opts);
  if (weaponId === 'lance' && !opts.reaction) delete attacker.gallop;
  spiritBacklash(ctx, attacker, target);
  afterMissed(ctx, attacker, target, degree);
  return degree;
}

interface StrikeOptions {
  reaction?: boolean;
  guess?: boolean;
  thrown?: boolean;
  penalty?: number;
  extraDice?: number;
  finisher?: boolean;
  /** Botte empalante : l'ennemi juste derrière, que le même jet menace aussi. */
  second?: Creature;
}

function resolveStrike(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weaponId: string,
  opts: StrikeOptions,
): Degree | null {
  ctx.hitter = attacker.id;
  let ev = evaluateStrike(ctx.s, ctx.world, attacker, target, weaponId, opts);
  if (!ev.possible) fail(ev.reasonCode ?? 'not_allowed', ev.reason ?? 'Frappe impossible.');
  face(attacker, target.pos);
  spendDose(ctx, attacker, ev.weapon);
  // Lot 10 : Frappe assurée : pas de test nu, deux jets d'attaque.
  const sure = !opts.reaction && hasEffect(attacker, 'sureStrike');
  // Lot 8, étape 2 : test nu contre une cible masquée (DD 5), cachée ou non détectée (DD 11).
  if (
    ev.flatDc > 0 &&
    !sure &&
    !passFlatCheck(ctx, attacker, target, ev.awareness, opts.guess, ev.flatDc)
  ) {
    if (!opts.reaction) noteWeaponUse(ctx, attacker, weaponId, false);
    if (!opts.reaction) countAttack(ctx, attacker, target);
    else attacker.cover = 'none';
    if (ev.weapon.reload && !(attacker.unloaded ?? []).includes(weaponId))
      attacker.unloaded = [...(attacker.unloaded ?? []), weaponId];
    ctx.events.push({ type: 'strikeMissed', creatureId: attacker.id, cell: { ...target.pos } });
    return null;
  }
  // Esquive agile : déclenchée quand la créature est ciblée, avant le jet.
  const dodged = evaluateStrike(ctx.s, ctx.world, attacker, target, weaponId, {
    ...opts,
    extraAc: dodgeOf(ctx, target, ev),
  });
  const dodge = tryNimbleDodge(
    ctx,
    target,
    attacker,
    { without: ev.dc, with: dodged.dc },
    dodgeOf(ctx, target, ev),
  );
  if (dodge)
    ev = evaluateStrike(ctx.s, ctx.world, attacker, target, weaponId, { ...opts, extraAc: dodge });
  let natural = sure
    ? sureStrikeRoll(ctx, attacker)
    : (misledDie(ctx, attacker, target) ?? d20For(ctx, attacker, 'act'));
  let total = natural + ev.modifier;
  let degree = degreeOf(total, ev.dc, natural);
  if (dodge?.label === SPRING.label && !isSuccess(degree)) target.spring = true;
  consumeGuidance(ctx, attacker, ev.modifierParts);
  // Lot 9 : point d'héroïsme d'un héros qui rate sa Frappe (pas après Frappe assurée : fortune).
  if (
    !sure &&
    offerReroll(
      ctx,
      attacker,
      `Frappe (${ev.weapon.name}) contre ${target.name}`,
      `d20 ${natural} ${signed(ev.modifier)} = ${total} contre CA ${ev.dc}`,
      degree,
    )
  ) {
    natural = ctx.dice.die(20);
    total = natural + ev.modifier;
    degree = degreeOf(total, ev.dc, natural);
  }
  let dc = ev.dc;
  let dcParts = ev.dcParts;
  // Bouclier réactif : lever le bouclier au moment d'être touché au corps à corps.
  if (isSuccess(degree) && ev.weapon.kind === 'melee') {
    const shielded = tryReactiveShield(
      ctx,
      attacker,
      target,
      weaponId,
      opts,
      natural,
      total,
      degree,
    );
    if (shielded) ({ degree, dc, dcParts } = shielded);
  }
  // Lot 10, étape 4 : bracelets de déviation des projectiles (attaque à distance touchée).
  if (degree === 'success' && ev.weapon.kind === 'ranged' && !opts.guess) {
    const deflected = tryMissileDeflection(ctx, attacker, target, weaponId, opts, natural, total);
    if (deflected) ({ degree, dc, dcParts } = deflected);
  }
  if (isSuccess(degree) && !dodge && !opts.guess) {
    const parried = tryGuardParry(ctx, attacker, target, weaponId, opts, natural, total, degree);
    if (parried) ({ degree, dc, dcParts } = parried);
  }
  // Lot 8, étape 2 : Frappe au hasard ratée : on ne sait pas s'il y avait quelqu'un.
  if (opts.guess && !isSuccess(degree)) {
    log(ctx, 'roll', `${attacker.name} frappe au hasard… et ne touche rien.`);
    noteWeaponUse(ctx, attacker, weaponId, false);
    countAttack(ctx, attacker, target);
    bombBurst(ctx, attacker, target, ev.weapon, ev.attack, degree);
    ctx.events.push({ type: 'strikeMissed', creatureId: attacker.id, cell: { ...target.pos } });
    return degree;
  }
  if (opts.guess && (ev.awareness === 'undetected' || ev.awareness === 'unnoticed')) {
    // Touchée : l'attaquant sait désormais où elle est.
    target.stealth = { ...(target.stealth ?? {}), [attacker.id]: 'hidden' };
    log(ctx, 'info', `${attacker.name} a touché quelque chose : ${target.name} !`);
  }
  ctx.events.push({
    type: 'roll',
    creatureId: attacker.id,
    targetId: target.id,
    ...(ev.from ? { from: ev.from } : {}),
    detail: { label: ev.weapon.name, natural, modifier: ev.modifier, total, dc, degree },
  });
  logAttack(
    ctx,
    attacker,
    target,
    `${opts.thrown || (ev.weapon.kind === 'ranged' && ev.weapon.thrown) ? 'lance' : 'frappe'} (${ev.weapon.name})`,
    natural,
    ev.modifierParts,
    total,
    dc,
    dcParts,
    degree,
  );
  let rolled: { dmg: ReturnType<typeof rollDamage>; critical: boolean } | null = null;
  if (isSuccess(degree) && ev.attack.noDamage) {
    // Lot 7 : toile de l'araignée : pas de dégâts, la cible est immobilisée.
    if (ev.attack.effects?.includes('webTrap')) webTrap(ctx, target, ev.attack.webDc);
  } else if (isSuccess(degree)) {
    const critical = degree === 'critSuccess';
    const dmg = rollDamage(ctx, attacker, target, ev.weapon, ev.attack, ev.offGuard, critical);
    rolled = { dmg, critical };
    // Lot 7 : immunités, résistances et faiblesses, type par type, avant le blocage.
    const typed = ragingResist(
      ctx,
      target,
      ev.weapon,
      Object.entries(dmg.byType).reduce((t, [k, v]) => t + adjustDamage(ctx, target, v, k), 0),
    );
    const saved = tryRetribution(ctx, attacker, target, typed);
    const own = tryShieldBlock(ctx, target, typed - saved.spared, true);
    const blocked =
      saved.spared + (own || tryShieldWarden(ctx, attacker, target, typed - saved.spared));
    const taken = typed - blocked;
    log(
      ctx,
      'damage',
      `Dégâts : ${dmg.text} = ${dmg.total}${typed !== dmg.total ? ` → ${typed}` : ''}${blocked ? ` (−${blocked} bloqués)` : ''}.`,
    );
    applyDamage(ctx, target, taken, critical, blocked, undefined, !!ev.weapon.nonlethal);
    saved.strike?.();
    // Lot 7 : poison inoculé si la Frappe a fait des dégâts.
    const t = ctx.s.creatures.find((x) => x.id === target.id);
    if (t && !t.dead && taken > 0 && ev.attack.afflictionId)
      exposeToAffliction(ctx, t, ev.attack.afflictionId, attacker);
    if (t && !t.dead && taken > 0) {
      strikeRiders(ctx, attacker, t, ev);
      if (opts.thrown) daggerTricks(ctx, attacker, t, ev.offGuard, critical);
    }
    // Griffes du tigre : saignement 1d4 sur un critique.
    if (critical && t && !t.dead && !t.structure && taken > 0 && ev.weapon.id === 'bandelettes')
      if (hasEffect(attacker, 'tigerStance') && !t.persistent.some((p) => p.type === 'bleed')) {
        t.persistent.push({ amount: 0, type: 'bleed', dice: { count: 1, sides: 4 } });
        log(ctx, 'info', `${t.name} saigne (1d4 persistant, griffes du tigre).`);
      }
    // Lot 10, étape 3 : runes de propriété (saignement, vitalité, effets critiques).
    if (t && !t.dead) weaponRuneEffects(ctx, attacker, t, ev.weapon, critical, dmg.runeRolls);
    // Lot 12 : Battement d'ailes de la chauve-souris géante (réaction).
    if (t && !t.dead && taken > 0 && ev.weapon.kind === 'melee') wingThrash(ctx, t, attacker);
    // Lot 9, étape 3 : effet critique spécialisé (si l'attaquant y a droit).
    // Pacte « Lames dentelées ».
    if (
      critical &&
      t &&
      !t.dead &&
      !t.structure &&
      taken > 0 &&
      attacker.side === 'enemy' &&
      hasPact(ctx.s, 'lames') &&
      !t.persistent.some((p) => p.type === 'bleed')
    ) {
      t.persistent.push({ amount: 0, type: 'bleed', dice: { count: 1, sides: 4 } });
      log(ctx, 'info', `${t.name} saigne (1d4 persistant, Lames dentelées).`);
    }
    if (critical && t && !t.dead && inDreadStance(ctx.s, ctx.world, attacker))
      if (t.frightened < 1 && !fearless(ctx.s, t)) {
        t.frightened = 1;
        ctx.events.push({ type: 'conditionChanged', creatureId: t.id, text: 'Effrayé 1' });
      }
    if (critical && t && critSpecApplies(ctx.world, attacker, t, ev.weapon, ev.offGuard)) {
      ctx.events.push({ type: 'reaction', creatureId: attacker.id, name: 'Effet critique' });
      applyCritSpec(ctx, attacker, t, ev.weapon, total, dmg.weaponDie);
    }
  }
  if (opts.second) impale(ctx, attacker, opts.second, weaponId, { natural, total, rolled }, opts);
  if (!opts.reaction) noteWeaponUse(ctx, attacker, weaponId, isSuccess(degree));
  if (!opts.reaction) countAttack(ctx, attacker, target);
  else attacker.cover = 'none';
  if (!opts.reaction && attacker.id === ctx.s.survival?.heroId && ctx.s.survival.soulEdge)
    ctx.s.survival.soulEdge -= 1;
  afterCount(ctx, attacker, target, natural, isSuccess(degree), degree === 'critSuccess');
  bombBurst(ctx, attacker, target, ev.weapon, ev.attack, degree);
  // Tranchant (barbare 6) et Coup de poignard opportun (roublard 8).
  if (isSuccess(degree) && ev.weapon.kind === 'melee' && !target.structure) {
    if (target.dead || target.unconscious || !ctx.s.creatures.includes(target))
      cleave(ctx, attacker, target, weaponId);
    else opportuneBackstab(ctx, attacker, target);
  }
  // Lot 7 : arbalète, fronde : il faudra recharger (Interagir) avant le prochain tir.
  if (ev.weapon.reload && !(attacker.unloaded ?? []).includes(weaponId))
    attacker.unloaded = [...(attacker.unloaded ?? []), weaponId];
  // Lot 7 : renversement ou empoignade possibles juste après une Frappe réussie.
  const combat = ctx.s.combat;
  const effects = (ev.attack.effects ?? []).filter((e) => e === 'knockdown' || e === 'grab');
  if (combat && !opts.reaction && isSuccess(degree) && effects.length > 0)
    combat.lastStrike = { attackerId: attacker.id, targetId: target.id, effects };
  return degree;
}

/** Botte empalante : le même jet d'attaque contre la CA de l'ennemi de derrière. */
function impale(
  ctx: Ctx,
  attacker: Creature,
  second: Creature,
  weaponId: string,
  roll: {
    natural: number;
    total: number;
    rolled: { dmg: ReturnType<typeof rollDamage>; critical: boolean } | null;
  },
  opts: StrikeOptions,
): void {
  if (second.dead) return;
  const { natural, total, rolled } = roll;
  // Hors d'allonge pour une Frappe ordinaire : seuls la CA et les modificateurs servent ici.
  const ev = evaluateStrike(ctx.s, ctx.world, attacker, second, weaponId, { ...opts });
  const degree = degreeOf(total, ev.dc, natural);
  log(
    ctx,
    'roll',
    `La lame continue vers ${second.name} : ${total} contre ${ev.dc} → ${DEGREE_LABELS[degree]}.`,
  );
  if (!isSuccess(degree)) return;
  const critical = degree === 'critSuccess';
  // Un seul jet de dégâts pour les deux ; relancé si l'un des deux coups seulement est critique.
  const dmg =
    rolled?.critical === critical
      ? rolled.dmg
      : rollDamage(ctx, attacker, second, ev.weapon, ev.attack, ev.offGuard, critical);
  const typed = Object.entries(dmg.byType).reduce(
    (t, [k, v]) => t + adjustDamage(ctx, second, v, k),
    0,
  );
  const blocked = tryShieldBlock(ctx, second, typed, true);
  log(
    ctx,
    'damage',
    `Dégâts : ${dmg.text} = ${dmg.total}${blocked ? ` (−${blocked} bloqués)` : ''}.`,
  );
  applyDamage(ctx, second, typed - blocked, critical, blocked);
}

/** Résistance furieuse : les armes (pas les attaques naturelles), en rage. */
function ragingResist(ctx: Ctx, target: Creature, weapon: WeaponDef, amount: number): number {
  const t = templateOf(ctx.world, target);
  if (!target.raging || !t.abilities.ragingResistance || weapon.natural || amount <= 0)
    return amount;
  const res = 3 + (t.attributes?.con ?? 0);
  log(ctx, 'damage', `Résistance furieuse ${res} : ${amount} → ${Math.max(0, amount - res)}.`);
  return Math.max(0, amount - res);
}

/** Cartes de Grisk : ce que fait de plus une dague lancée qui touche. */
function daggerTricks(
  ctx: Ctx,
  attacker: Creature,
  t: Creature,
  offGuard: boolean,
  critical: boolean,
): void {
  if (attacker.id !== ctx.s.survival?.heroId || t.structure) return;
  if (offGuard && hasTrait(ctx.s, 'pointe-sale') && !t.persistent.some((p) => p.type === 'bleed')) {
    t.persistent.push({ amount: 0, type: 'bleed', dice: { count: 1, sides: 4 } });
    log(ctx, 'info', `${t.name} saigne (1d4 persistant, Pointe sale).`);
  }
  if (critical && !t.prone && hasTrait(ctx.s, 'croc')) setProne(ctx, t, 'Coupe-jarret');
}

/** Ce qu'un coup réussi ajoute : dégâts persistants, Frappe débilitante. */
function strikeRiders(ctx: Ctx, attacker: Creature, t: Creature, ev: StrikeEvaluation): void {
  const p = ev.attack.persistent;
  if (p && !t.structure && !t.persistent.some((x) => x.type === p.type)) {
    t.persistent.push({ amount: 0, type: p.type, dice: { count: p.count, sides: p.sides } });
    log(
      ctx,
      'info',
      `${t.name} : ${p.count}d${p.sides} ${DAMAGE_LABEL[p.type] ?? p.type} persistant.`,
    );
  }
  if (ev.offGuard && !t.structure && templateOf(ctx.world, attacker).abilities.debilitatingStrike)
    addEffect(ctx, t, {
      kind: 'enfeebled',
      value: 1,
      label: 'Affaibli 1',
      sourceId: attacker.id,
      endsRound: (ctx.s.combat?.round ?? 0) + 1,
      atTurnEnd: true,
    });
}

/**
 * Lot 9, étape 4 : un confus sans autre cible se frappe lui-même : touché d'office, sans
 * critique (Player Core p. 443).
 */
export function strikeSelf(ctx: Ctx, c: Creature, weaponId: string): void {
  const attack = attackOf(ctx.world, c, weaponId);
  const weapon = weaponById(weaponId);
  const dmg = rollDamage(ctx, c, c, weapon, attack, false, false);
  log(ctx, 'damage', `${c.name} se frappe lui-même (${weapon.name}) : ${dmg.text} = ${dmg.total}.`);
  const typed = Object.entries(dmg.byType).reduce((t, [k, v]) => t + adjustDamage(ctx, c, v, k), 0);
  applyDamage(ctx, c, typed, false);
}

/** Lot 7 : la cible touchée par une toile est immobilisée jusqu'à ce qu'elle s'Échappe (DD 17). */
function webTrap(ctx: Ctx, target: Creature, dc = 17): void {
  target.restraint = {
    kind: 'webbed',
    by: null,
    dc,
    endsAfterTurnOf: null,
    turnStarted: false,
  };
  ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Pris dans la toile' });
  log(ctx, 'info', `${target.name} est pris dans la toile (S’échapper : DD ${dc}).`);
}

/**
 * Lot 7 : exposition à un poison (Player Core p. 430). Vigueur contre le DD : réussite, aucun
 * effet ; échec : stade 1 ; échec critique : stade 2. Les immunisés au poison l'ignorent.
 */
export function exposeToAffliction(
  ctx: Ctx,
  target: Creature,
  id: string,
  source?: Creature,
): void {
  const def = AFFLICTIONS[id];
  if (!def) return;
  const t = templateOf(ctx.world, target);
  if (t.immunities?.includes('poison')) {
    log(ctx, 'info', `${target.name} est immunisé au poison.`);
    return;
  }
  if (target.afflictions.some((a) => a.id === id)) {
    // Déjà empoisonné : nouvelle exposition = nouveau jet, qui peut aggraver le stade.
    const cur = target.afflictions.find((a) => a.id === id);
    const degree = rollCheck(ctx, target, poisonSaveParts(ctx.world, target), def.dc, {
      label: `Vigueur contre ${def.name}`,
      ...(source ? { sourceId: source.id } : {}),
    });
    if (cur && (degree === 'failure' || degree === 'critFailure')) {
      setAfflictionStage(ctx, target, cur, cur.stage + (degree === 'critFailure' ? 2 : 1));
    }
    return;
  }
  const degree = rollCheck(ctx, target, poisonSaveParts(ctx.world, target), def.dc, {
    label: `Vigueur contre ${def.name}`,
    ...(source ? { sourceId: source.id } : {}),
  });
  if (degree === 'success' || degree === 'critSuccess') return;
  const a = { id, stage: 0, roundsLeft: def.maxRounds };
  target.afflictions.push(a);
  setAfflictionStage(ctx, target, a, degree === 'critFailure' ? 2 : 1);
}

/** Lot 7 : passe une affliction à un nouveau stade et applique ses effets (dégâts). */
export function setAfflictionStage(
  ctx: Ctx,
  target: Creature,
  a: { id: string; stage: number; roundsLeft: number },
  stage: number,
): void {
  const def = AFFLICTIONS[a.id];
  if (!def) return;
  const next = Math.min(def.stages.length, stage);
  if (next <= 0) {
    target.afflictions = target.afflictions.filter((x) => x.id !== a.id);
    ctx.events.push({
      type: 'conditionChanged',
      creatureId: target.id,
      text: `${def.name} : guéri`,
    });
    log(ctx, 'info', `${target.name} se remet du ${def.name.toLowerCase()}.`);
    return;
  }
  a.stage = next;
  const st = def.stages[next - 1];
  ctx.events.push({
    type: 'conditionChanged',
    creatureId: target.id,
    text: `${def.name} (stade ${next})`,
  });
  log(ctx, 'info', `${target.name} : ${def.name}, stade ${next}.`);
  if (st?.damage) {
    const roll = rollDice(ctx, st.damage.count, st.damage.sides);
    log(ctx, 'damage', `${def.name} : ${roll.text} poison.`);
    applyDamage(ctx, target, roll.total, false, 0, st.damage.type);
  }
}

function tryReactiveShield(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weaponId: string,
  opts: { reaction?: boolean },
  natural: number,
  total: number,
  degree: Degree,
): { degree: Degree; dc: number; dcParts: ModifierPart[] } | null {
  const combat = ctx.s.combat;
  const t = templateOf(ctx.world, target);
  if (
    !combat ||
    !t.abilities.reactiveShield ||
    !t.shieldId ||
    target.shieldRaised ||
    target.shieldBroken ||
    !combat.reactionAvailable[target.id] ||
    !canAct(target)
  ) {
    return null;
  }
  // Seulement si lever le bouclier change le résultat (sinon la réaction sert mieux à bloquer).
  target.shieldRaised = true;
  const ev = evaluateStrike(ctx.s, ctx.world, attacker, target, weaponId, opts);
  const better = degreeOf(total, ev.dc, natural);
  if (degreeRank(better) >= degreeRank(degree)) {
    target.shieldRaised = false;
    return null;
  }
  target.shieldRaised = false;
  const use = decide(ctx, {
    creatureId: target.id,
    otherId: attacker.id,
    reaction: 'reactiveShield',
    title: 'Bouclier réactif',
    text: `${attacker.name} touche ${target.name} (${total} contre CA ${ev.dc - (SHIELDS[t.shieldId]?.acBonus ?? 0)}). Lever le bouclier au dernier moment change le résultat en ${DEGREE_LABELS[better]}.`,
    defaultYes: target.reactions.reactiveShield,
  });
  if (!use) return null;
  target.shieldRaised = true;
  combat.reactionAvailable[target.id] = false;
  ctx.events.push({ type: 'reaction', creatureId: target.id, name: 'Bouclier réactif' });
  log(ctx, 'reaction', `${target.name} lève son bouclier au dernier moment (Bouclier réactif).`);
  return { degree: better, dc: ev.dc, dcParts: ev.dcParts };
}

/**
 * Lot 10, étape 4 : bracelets de déviation des projectiles (GM Core p. 286) : une attaque à
 * distance touche (sans critique) une créature qui la voit venir et n'est pas prise au dépourvu ;
 * +2 de circonstance à la CA contre elle. Proposé seulement si l'attaque rate alors.
 */
function tryMissileDeflection(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weaponId: string,
  opts: { reaction?: boolean; thrown?: boolean; penalty?: number },
  natural: number,
  total: number,
): { degree: Degree; dc: number; dcParts: ModifierPart[] } | null {
  const combat = ctx.s.combat;
  const bracers = wornOf(target).find((w) => w.reaction === 'missileDeflection');
  if (
    !combat ||
    !bracers ||
    wornUsed(target, bracers.id) ||
    !combat.reactionAvailable[target.id] ||
    !canAct(target)
  )
    return null;
  const plain = evaluateStrike(ctx.s, ctx.world, attacker, target, weaponId, opts);
  if (plain.offGuard) return null;
  const seen = detectionOf(ctx.s, ctx.world, target, attacker);
  if (seen !== 'observed' && seen !== 'concealed') return null;
  const ev = evaluateStrike(ctx.s, ctx.world, attacker, target, weaponId, {
    ...opts,
    extraAc: { label: bracers.name, value: 2 },
  });
  const better = degreeOf(total, ev.dc, natural);
  if (isSuccess(better)) return null;
  const use = decide(ctx, {
    creatureId: target.id,
    otherId: attacker.id,
    reaction: 'missileDeflection',
    title: 'Bracelets de déviation',
    text: `${attacker.name} touche ${target.name} à distance (${total} contre CA ${plain.dc}). Les bracelets dévient le projectile (+2 CA) : l’attaque rate. Une fois par combat.`,
    defaultYes: target.reactions.missileDeflection ?? true,
  });
  if (!use) return null;
  combat.reactionAvailable[target.id] = false;
  target.itemUses = [...(target.itemUses ?? []), bracers.id];
  ctx.events.push({ type: 'reaction', creatureId: target.id, name: bracers.name });
  log(ctx, 'reaction', `${target.name} dévie le projectile (${bracers.name}).`);
  return { degree: better, dc: ev.dc, dcParts: ev.dcParts };
}

/**
 * Porte-bouclier (garde spécialisé) : au contact d'un allié touché, il lui donne +2 de circonstance
 * à la CA. Mené par l'ordinateur : il ne pare que si cela change le résultat.
 */
function tryGuardParry(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weaponId: string,
  opts: { reaction?: boolean; thrown?: boolean; penalty?: number },
  natural: number,
  total: number,
  degree: Degree,
): { degree: Degree; dc: number; dcParts: ModifierPart[] } | null {
  const combat = ctx.s.combat;
  if (!combat || target.structure) return null;
  const ev = evaluateStrike(ctx.s, ctx.world, attacker, target, weaponId, {
    ...opts,
    extraAc: { label: 'parade du porte-bouclier', value: 2 },
  });
  const better = degreeOf(total, ev.dc, natural);
  if (better === degree) return null;
  const guard = ctx.s.creatures.find(
    (c) =>
      c.id !== target.id &&
      c.id !== attacker.id &&
      c.side === target.side &&
      !!templateOf(ctx.world, c).abilities.guardParry &&
      !!combat.reactionAvailable[c.id] &&
      canAct(c) &&
      inMeleeReach(ctx.world, c, target),
  );
  if (!guard) return null;
  combat.reactionAvailable[guard.id] = false;
  ctx.events.push({ type: 'reaction', creatureId: guard.id, name: 'Parade' });
  log(
    ctx,
    'reaction',
    `${guard.name} pare pour ${target.name} (+2 CA) : ${isSuccess(better) ? 'le coup n’est plus critique' : 'l’attaque rate'}.`,
  );
  return { degree: better, dc: ev.dc, dcParts: ev.dcParts };
}

// ---------------------------------------------------------------------------
// Réactions

/**
 * Frappe réactive : une créature à l'allonge du réacteur utilise une action de manipulation ou
 * de déplacement, fait une attaque à distance ou quitte une case pendant un déplacement.
 */
/** Créatures qui feraient une Frappe réactive contre `trigger` à sa position actuelle. */
export function reactiveStrikers(
  s: GameState,
  world: World,
  trigger: Creature,
  /** Réactions en direct : un héros dont la case est décochée peut quand même choisir de réagir. */
  ignoreHeroSettings = false,
): Creature[] {
  const combat = s.combat;
  if (!combat) return [];
  return creaturesOnMap(s, trigger.mapId).filter((r) => {
    const t = templateOf(world, r);
    return (
      r.side !== trigger.side &&
      !!t.abilities.reactiveStrike &&
      (r.reactions.reactiveStrike || (ignoreHeroSettings && r.side === 'party')) &&
      canAct(r) &&
      !!combat.reactionAvailable[r.id] &&
      attacksOf(world, r).some((a) => {
        const w = weaponById(a.weaponId);
        if (w.kind !== 'melee') return false;
        if (inMeleeReach(world, r, trigger)) return true;
        // Hallebarde : à 10 ft aussi, si rien n'arrête le coup.
        return (w.reach ?? 5) >= 10 && evaluateStrike(s, world, r, trigger, a.weaponId).possible;
      })
    );
  });
}

/** Renvoie true si la créature qui a déclenché la réaction peut encore agir. */
export function tryReactiveStrikes(
  ctx: Ctx,
  trigger: Creature,
  why = 'agit à son contact',
): boolean {
  const combat = ctx.s.combat;
  if (!combat) return canAct(trigger);
  for (const r of reactiveStrikers(ctx.s, ctx.world, trigger, askingReactions(ctx))) {
    if (!canAct(trigger)) break;
    // Lot 8, étape 2 : pas de réaction contre ce qu'on ne perçoit pas.
    if (!knowsWhere(detectionOf(ctx.s, ctx.world, r, trigger))) continue;
    const melee = attacksOf(ctx.world, r).find((a) => weaponById(a.weaponId).kind === 'melee');
    if (!melee) continue;
    const use = decide(ctx, {
      creatureId: r.id,
      otherId: trigger.id,
      reaction: 'reactiveStrike',
      title: 'Frappe réactive',
      text: `${trigger.name} ${why}. ${r.name} peut le frapper avec ${weaponById(melee.weaponId).name}, sans pénalité d’attaques multiples.`,
      defaultYes: r.reactions.reactiveStrike,
    });
    if (!use) continue;
    combat.reactionAvailable[r.id] = false;
    ctx.events.push({ type: 'reaction', creatureId: r.id, name: 'Frappe réactive' });
    log(ctx, 'reaction', `${r.name} utilise Frappe réactive contre ${trigger.name}.`);
    performStrike(ctx, r, trigger, melee.weaponId, { reaction: true });
  }
  return canAct(trigger);
}

/** Est-ce qu'une case est occupée par une créature vivante de cette carte ? */
/**
 * Lot 12 : peut ouvrir ou fermer une porte (Interagir, trait manipulation) : il faut des mains ;
 * un animal, ou une bête sans mains (`noHands`), ne le peut pas.
 */
export function canOpenDoors(world: World, c: Creature): boolean {
  const t = templateOf(world, c);
  return !t.noHands && !(t.traits ?? []).includes('animal');
}

/** Lot 12 : la créature se déplace en volant (vol simplifié). */
export function flies(world: World, c: Creature): boolean {
  // Sort Vol ; Lien terrestre cloue au sol.
  if (hasEffect(c, 'grounded')) return false;
  return !!templateOf(world, c).fly || hasEffect(c, 'flying');
}

export function occupant(
  s: GameState,
  mapId: string,
  p: Pos,
  exceptId?: string,
): Creature | undefined {
  return s.creatures.find(
    (c) =>
      c.mapId === mapId &&
      !c.dead &&
      !c.doorOpen &&
      c.id !== exceptId &&
      c.pos.x === p.x &&
      c.pos.y === p.y &&
      c.pos.layer === p.layer,
  );
}

/**
 * Lot 7 : la case bloque-t-elle le passage de `mover` ? Un ennemi vivant, ou un ouvrage du fortin
 * (palissade, porte, barricade, cœur), qui ne se traverse jamais, même par son propre camp.
 * Les alliés se traversent (sans s'arrêter sur leur case).
 */
export function blocksMovement(
  s: GameState,
  mover: Creature,
  cell: Pos,
  /** Lot 12 : un volant passe au-dessus des ouvrages (pas d'une porte fermée : elle est dans un mur). */
  flying = false,
): boolean {
  const o = occupant(s, mover.mapId, cell, mover.id);
  if (!o) return false;
  if (flying && o.structure && o.structure !== 'door') return false;
  // Une créature assommée (0 PV) ne barre pas la route : on l'enjambe, sans s'arrêter sur sa case
  // (Player Core : le MJ le permet ; sinon un corps dans une embrasure fermait le passage).
  if (!o.structure && o.unconscious && o.hp <= 0) return false;
  return o.side !== mover.side || !!o.structure;
}

/** Lot 7 : l'arme doit-elle être rechargée avant de tirer (arbalète, fronde) ? */
export function needsReload(c: Creature, weaponId: string): boolean {
  return (c.unloaded ?? []).includes(weaponId);
}

/**
 * Lot 7, étape 3 : arme de Force (affaibli s'applique) : corps à corps, sauf une arme de finesse
 * maniée avec une meilleure Dextérité.
 */
export function strBasedWeapon(t: CreatureTemplate, weapon: WeaponDef): boolean {
  if (weapon.kind !== 'melee') return false;
  return !(weapon.finesse && t.attributes.dex > t.attributes.str);
}
