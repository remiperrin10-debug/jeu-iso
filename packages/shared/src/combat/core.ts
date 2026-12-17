/**
 * Cœur de la résolution du combat : contexte de traitement, journal, attaques, dégâts,
 * mise hors de combat et réactions. Les fonctions de ce fichier travaillent sur une COPIE
 * de l'état (ctx.s), créée par applyIntent : l'état reçu n'est jamais modifié.
 */
import { SHIELDS, weaponById } from '../data/items.ts';
import type { WeaponDef } from '../data/items.ts';
import type { AttackProfile, CreatureTemplate } from '../data/templates.ts';
import { facingFromStep } from '../grid/directions.ts';
import type { Pos } from '../grid/types.ts';
import type { DegreeChances } from '../rules/checks.ts';
import { DEGREE_LABELS, degreeChances, degreeOf, isSuccess } from '../rules/checks.ts';
import type { Roller } from '../rules/dice.ts';
import type { CoverResult } from '../rules/geometry.ts';
import {
  canAct,
  coverBetween,
  creaturesOnMap,
  distanceFeet,
  inMeleeReach,
  isFlankedBy,
} from '../rules/geometry.ts';
import type {
  Creature,
  GameEvent,
  GameState,
  LogEntry,
  RejectReason,
  World,
} from '../state/types.ts';

export const LOG_LIMIT = 200;

export interface Ctx {
  s: GameState;
  world: World;
  dice: Roller;
  events: GameEvent[];
}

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

export function log(ctx: Ctx, kind: LogEntry['kind'], text: string): void {
  ctx.s.log.push({ kind, text });
  if (ctx.s.log.length > LOG_LIMIT) ctx.s.log.splice(0, ctx.s.log.length - LOG_LIMIT);
}

export function templateOf(world: World, c: Creature): CreatureTemplate {
  const t = world.templates[c.templateId];
  if (!t) throw new Error(`Profil inconnu : ${c.templateId}`);
  return t;
}

export function getCreature(s: GameState, id: string): Creature {
  const c = s.creatures.find((x) => x.id === id);
  if (!c) fail('unknown_character', `Créature inconnue : ${id}.`);
  return c;
}

export function attackOf(world: World, c: Creature, weaponId: string): AttackProfile {
  const a = templateOf(world, c).attacks.find((x) => x.weaponId === weaponId);
  if (!a) fail('not_allowed', `${c.name} n’a pas d’arme ${weaponId}.`);
  return a;
}

export function face(c: Creature, toward: Pos): void {
  const dx = Math.sign(toward.x - c.pos.x);
  const dy = Math.sign(toward.y - c.pos.y);
  c.facing = facingFromStep(dx, dy) ?? c.facing;
}

// ---------------------------------------------------------------------------
// Évaluation d'une Frappe (sans lancer de dé) : sert à la résolution, à l'IA et à l'affichage

export interface ModifierPart {
  label: string;
  value: number;
}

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
  cover: CoverResult;
  chances: DegreeChances;
  /** Dégâts moyens d'une Frappe, en tenant compte des chances de toucher et de critique. */
  expectedDamage: number;
  /** Dégâts moyens si la Frappe touche (réussite simple). */
  averageHit: number;
}

function sum(parts: ModifierPart[]): number {
  return parts.reduce((t, p) => t + p.value, 0);
}

/** Bonus de circonstance à la CA : le plus élevé entre bouclier levé et abri (ils ne se cumulent pas). */
function circumstanceAc(world: World, target: Creature, cover: CoverResult): ModifierPart | null {
  const shield =
    target.shieldRaised && !target.shieldBroken
      ? (SHIELDS[templateOf(world, target).shieldId ?? '']?.acBonus ?? 0)
      : 0;
  let coverBonus = cover === 'lesser' ? 1 : cover === 'standard' ? 2 : 0;
  if (target.cover === 'taken') coverBonus = cover === 'standard' ? 4 : Math.max(coverBonus, 2);
  if (shield === 0 && coverBonus === 0) return null;
  return shield >= coverBonus
    ? { label: 'bouclier levé', value: shield }
    : {
        label: coverBonus === 4 ? 'abri supérieur' : coverBonus === 2 ? 'abri' : 'abri inférieur',
        value: coverBonus,
      };
}

export function evaluateStrike(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
  weaponId: string,
  opts: { reaction?: boolean } = {},
): StrikeEvaluation {
  const attack = attackOf(world, attacker, weaponId);
  const weapon = weaponById(weaponId);
  const tAtt = templateOf(world, attacker);
  const tTgt = templateOf(world, target);
  const modifierParts: ModifierPart[] = [{ label: 'attaque', value: attack.bonus }];
  const dcParts: ModifierPart[] = [{ label: 'CA', value: tTgt.ac }];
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
  if (target.dead) deny('invalid_target', `${target.name} est déjà mort.`);
  if (target.side === attacker.side) deny('invalid_target', 'On n’attaque pas un allié.');
  if (target.mapId !== attacker.mapId) deny('invalid_target', 'Cible sur une autre carte.');

  const combat = s.combat;
  const isActive = !opts.reaction && combat?.activeId === attacker.id;
  if (isActive && combat) {
    const n = combat.attacksThisTurn;
    if (n >= 1) {
      const map = n === 1 ? (weapon.agile ? -4 : -5) : weapon.agile ? -8 : -10;
      modifierParts.push({ label: 'attaques multiples', value: map });
    }
    if (weapon.sweep && combat.targetsAttackedThisTurn.some((id) => id !== target.id)) {
      modifierParts.push({ label: 'balayage', value: 1 });
    }
  }
  if (attacker.frightened > 0)
    modifierParts.push({ label: 'effrayé', value: -attacker.frightened });

  let cover: CoverResult = 'none';
  let offGuard = false;
  if (weapon.kind === 'melee') {
    if (!inMeleeReach(world, attacker, target)) {
      deny(
        'out_of_range',
        `${target.name} est hors d’allonge (case voisine, 1 niveau d’écart au plus).`,
      );
    }
    offGuard = possible && isFlankedBy(s, world, target, attacker);
  } else {
    cover = coverBetween(s, world, attacker, target);
    if (cover === 'blocked') deny('no_line_of_sight', `Pas de ligne de vue vers ${target.name}.`);
    const inc = Math.max(
      1,
      Math.ceil(distanceFeet(attacker.pos, target.pos) / (weapon.rangeIncrement ?? 1)),
    );
    if (inc > 6) deny('out_of_range', `${target.name} est au-delà de 6 facteurs de portée.`);
    let penalty = -2 * (inc - 1);
    if (inc === 2 && attacker.preyId === target.id && tAtt.abilities.huntPrey) penalty = 0;
    if (penalty < 0) modifierParts.push({ label: `portée (${inc} facteurs)`, value: penalty });
  }

  const circ = circumstanceAc(world, target, cover);
  if (circ) dcParts.push(circ);
  if (offGuard) dcParts.push({ label: 'pris au dépourvu (tenaille)', value: -2 });
  if (target.frightened > 0) dcParts.push({ label: 'effrayé', value: -target.frightened });

  const modifier = sum(modifierParts);
  const dc = sum(dcParts);
  const chances = degreeChances(modifier, dc);
  const avg = averageDamage(s, world, attacker, target, weapon, attack, offGuard);
  const expectedDamage = possible ? chances.success * avg.hit + chances.critSuccess * avg.crit : 0;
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
    cover,
    chances,
    expectedDamage,
    averageHit: avg.hit,
  };
}

// ---------------------------------------------------------------------------
// Dégâts

interface DamageParts {
  /** Dés et bonus doublés sur un critique (dé d'arme, bonus fixes, précision). */
  dice: { count: number; sides: number; label: string }[];
  flat: { value: number; label: string }[];
}

function damageParts(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
  weapon: WeaponDef,
  attack: AttackProfile,
  offGuard: boolean,
): DamageParts {
  const t = templateOf(world, attacker);
  const dice: DamageParts['dice'] = [{ count: 1, sides: weapon.die, label: weapon.name }];
  const flat: DamageParts['flat'] = [];
  if (attack.damageBonus !== 0) flat.push({ value: attack.damageBonus, label: 'modificateur' });
  if (attacker.raging && weapon.kind === 'melee')
    flat.push({ value: weapon.agile ? 1 : 2, label: 'rage' });
  const sneakWeapon = weapon.kind === 'ranged' || weapon.agile || weapon.finesse;
  if (offGuard && sneakWeapon && (t.abilities.sneakAttackDice ?? 0) > 0) {
    dice.push({ count: t.abilities.sneakAttackDice ?? 0, sides: 6, label: 'attaque sournoise' });
  }
  if (
    t.abilities.precisionEdge &&
    attacker.preyId === target.id &&
    !(s.combat?.precisionUsedThisRound[attacker.id] ?? false)
  ) {
    dice.push({ count: 1, sides: 8, label: 'précision (proie)' });
  }
  if (offGuard && weapon.backstabber) flat.push({ value: 1, label: 'poignardeur' });
  return { dice, flat };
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
  const parts = damageParts(s, world, attacker, target, weapon, attack, offGuard);
  const base =
    parts.dice.reduce((t, d) => t + (d.count * (d.sides + 1)) / 2, 0) +
    parts.flat.reduce((t, f) => t + f.value, 0);
  const hit = Math.max(1, base);
  const crit = Math.max(1, 2 * base) + (weapon.deadly ? (weapon.deadly + 1) / 2 : 0);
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
): { total: number; text: string } {
  const parts = damageParts(ctx.s, ctx.world, attacker, target, weapon, attack, offGuard);
  const texts: string[] = [];
  let base = 0;
  for (const d of parts.dice) {
    const rolls = ctx.dice.dice(d.count, d.sides);
    const v = rolls.reduce((a, b) => a + b, 0);
    base += v;
    texts.push(`${d.count}d${d.sides} ${d.label} (${rolls.join('+')})`);
    if (d.label === 'précision (proie)' && ctx.s.combat)
      ctx.s.combat.precisionUsedThisRound[attacker.id] = true;
  }
  for (const f of parts.flat) {
    base += f.value;
    texts.push(`${f.value >= 0 ? '+' : ''}${f.value} ${f.label}`);
  }
  let total = Math.max(1, base);
  let text = texts.join(', ');
  if (critical) {
    total = Math.max(1, 2 * base);
    text = `2 × [${text}]`;
    if (weapon.deadly) {
      const d = ctx.dice.die(weapon.deadly);
      total += d;
      text += ` + mortel 1d${weapon.deadly} (${d})`;
    }
  }
  return { total, text };
}

// ---------------------------------------------------------------------------
// Application des dégâts, mise hors de combat, mort

function die(ctx: Ctx, c: Creature): void {
  c.dead = true;
  c.unconscious = true;
  c.hp = 0;
  c.dying = 0;
  c.raging = false;
  c.tempHp = 0;
  // La créature reste dans l'ordre d'initiative : son tour est simplement sauté.
  ctx.events.push({ type: 'creatureDown', creatureId: c.id, dead: true });
  log(ctx, 'damage', `${c.name} meurt.`);
}

/** Mourant : augmentation, avec mort à mourant 4. */
export function increaseDying(ctx: Ctx, c: Creature, by: number): void {
  c.dying += by;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `Mourant ${c.dying}` });
  if (c.dying >= 4) die(ctx, c);
}

function knockOut(ctx: Ctx, c: Creature, critical: boolean): void {
  c.hp = 0;
  c.unconscious = true;
  c.raging = false;
  c.rageRoundsLeft = 0;
  c.tempHp = 0;
  c.shieldRaised = false;
  c.cover = 'none';
  const combat = ctx.s.combat;
  // Sa place d'initiative passe juste avant le tour de la créature qui l'a abattu.
  if (combat && combat.activeId !== c.id) {
    combat.order = combat.order.filter((x) => x !== c.id);
    const i = combat.order.indexOf(combat.activeId);
    combat.order.splice(Math.max(0, i), 0, c.id);
  }
  ctx.events.push({ type: 'creatureDown', creatureId: c.id, dead: false });
  log(ctx, 'damage', `${c.name} tombe inconscient.`);
  increaseDying(ctx, c, (critical ? 2 : 1) + c.wounded);
}

/** Applique des dégâts : PV temporaires d'abord, puis PV ; gère mourant, mort et inconscience. */
export function applyDamage(
  ctx: Ctx,
  target: Creature,
  amount: number,
  critical: boolean,
  blocked = 0,
): void {
  ctx.events.push({ type: 'damage', creatureId: target.id, amount, critical, blocked });
  if (amount <= 0) return;
  if (target.side === 'party' && target.hp === 0 && !target.dead) {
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
  target.hp = Math.max(0, target.hp - rest);
  if (target.hp === 0) {
    if (target.side === 'enemy') die(ctx, target);
    else knockOut(ctx, target, critical);
  }
}

// ---------------------------------------------------------------------------
// Frappe

/** Blocage au bouclier : réduit les dégâts de la Solidité ; le bouclier et la créature subissent le reste. */
function tryShieldBlock(ctx: Ctx, target: Creature, damage: number): number {
  const t = templateOf(ctx.world, target);
  const shield = SHIELDS[t.shieldId ?? ''];
  const combat = ctx.s.combat;
  if (
    !shield ||
    !t.abilities.shieldBlock ||
    !target.reactions.shieldBlock ||
    !target.shieldRaised ||
    target.shieldBroken ||
    !canAct(target) ||
    !combat ||
    !combat.reactionAvailable[target.id] ||
    damage < shield.hardness
  ) {
    return 0;
  }
  combat.reactionAvailable[target.id] = false;
  const blocked = Math.min(shield.hardness, damage);
  const rest = damage - blocked;
  target.shieldHp = Math.max(0, target.shieldHp - rest);
  ctx.events.push({ type: 'reaction', creatureId: target.id, name: 'Blocage au bouclier' });
  log(
    ctx,
    'reaction',
    `${target.name} bloque avec son bouclier : ${blocked} dégâts évités (bouclier ${target.shieldHp}/${shield.hp} PV).`,
  );
  if (target.shieldHp <= shield.brokenThreshold) {
    target.shieldBroken = true;
    target.shieldRaised = false;
    log(ctx, 'reaction', `Le bouclier de ${target.name} est brisé.`);
  }
  return blocked;
}

export function performStrike(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weaponId: string,
  opts: { reaction?: boolean } = {},
): void {
  const ev = evaluateStrike(ctx.s, ctx.world, attacker, target, weaponId, opts);
  if (!ev.possible) fail(ev.reasonCode ?? 'not_allowed', ev.reason ?? 'Frappe impossible.');
  face(attacker, target.pos);
  const natural = ctx.dice.die(20);
  const total = natural + ev.modifier;
  const degree = degreeOf(total, ev.dc, natural);
  ctx.events.push({
    type: 'roll',
    creatureId: attacker.id,
    targetId: target.id,
    detail: { label: ev.weapon.name, natural, modifier: ev.modifier, total, dc: ev.dc, degree },
  });
  const mods = ev.modifierParts
    .map((p) => `${p.value >= 0 ? '+' : ''}${p.value} ${p.label}`)
    .join(' ');
  // La première composante est la CA de base : « CA 16 », puis les modificateurs signés.
  const dcs = ev.dcParts
    .map((p, i) =>
      i === 0 ? `${p.label} ${p.value}` : `${p.value >= 0 ? '+' : ''}${p.value} ${p.label}`,
    )
    .join(' ');
  log(
    ctx,
    'roll',
    `${attacker.name} frappe ${target.name} (${ev.weapon.name}) : d20 ${natural} ${mods} = ${total} contre ${ev.dc} (${dcs}) → ${DEGREE_LABELS[degree]}.`,
  );
  if (isSuccess(degree)) {
    const critical = degree === 'critSuccess';
    const dmg = rollDamage(ctx, attacker, target, ev.weapon, ev.attack, ev.offGuard, critical);
    const blocked = tryShieldBlock(ctx, target, dmg.total);
    const taken = dmg.total - blocked;
    log(
      ctx,
      'damage',
      `Dégâts : ${dmg.text} = ${dmg.total}${blocked ? ` (−${blocked} bloqués)` : ''}.`,
    );
    applyDamage(ctx, target, taken, critical, blocked);
  }
  const combat = ctx.s.combat;
  if (!opts.reaction && combat && combat.activeId === attacker.id) {
    combat.attacksThisTurn += 1;
    if (!combat.targetsAttackedThisTurn.includes(target.id))
      combat.targetsAttackedThisTurn.push(target.id);
  }
  // Une action d'attaque met fin à Se mettre à l'abri.
  attacker.cover = 'none';
}

// ---------------------------------------------------------------------------
// Réactions

/**
 * Frappe réactive : une créature à l'allonge du réacteur utilise une action de déplacement,
 * fait une attaque à distance ou quitte une case pendant un déplacement.
 * Renvoie true si la créature qui a déclenché la réaction peut encore agir.
 */
/** Créatures qui feraient une Frappe réactive contre `trigger` à sa position actuelle. */
export function reactiveStrikers(s: GameState, world: World, trigger: Creature): Creature[] {
  const combat = s.combat;
  if (!combat) return [];
  return creaturesOnMap(s, trigger.mapId).filter((r) => {
    const t = templateOf(world, r);
    return (
      r.side !== trigger.side &&
      !!t.abilities.reactiveStrike &&
      r.reactions.reactiveStrike &&
      canAct(r) &&
      !!combat.reactionAvailable[r.id] &&
      inMeleeReach(world, r, trigger) &&
      t.attacks.some((a) => weaponById(a.weaponId).kind === 'melee')
    );
  });
}

export function tryReactiveStrikes(ctx: Ctx, trigger: Creature): boolean {
  const combat = ctx.s.combat;
  if (!combat) return canAct(trigger);
  for (const r of reactiveStrikers(ctx.s, ctx.world, trigger)) {
    if (!canAct(trigger)) break;
    const melee = templateOf(ctx.world, r).attacks.find(
      (a) => weaponById(a.weaponId).kind === 'melee',
    );
    if (!melee) continue;
    combat.reactionAvailable[r.id] = false;
    ctx.events.push({ type: 'reaction', creatureId: r.id, name: 'Frappe réactive' });
    log(ctx, 'reaction', `${r.name} utilise Frappe réactive contre ${trigger.name}.`);
    performStrike(ctx, r, trigger, melee.weaponId, { reaction: true });
  }
  return canAct(trigger);
}

/** Est-ce qu'une case est occupée par une créature vivante de cette carte ? */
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
      c.id !== exceptId &&
      c.pos.x === p.x &&
      c.pos.y === p.y &&
      c.pos.layer === p.layer,
  );
}
