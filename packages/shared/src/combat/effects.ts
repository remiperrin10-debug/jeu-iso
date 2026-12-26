/**
 * Lot 7, étape 3 : états à durée (Player Core, « Conditions ») posés par les nouveaux sorts.
 *  - affaibli N : −N (statut) aux jets, DD et dégâts fondés sur la Force ;
 *  - nauséeux N : −N (statut) à tous les tests et DD ; une action pour vomir (Vigueur contre le
 *    DD de l'effet) : réussite −1, réussite critique −2 ;
 *  - lent N : N actions de moins par tour ;
 *  - immobilisé : ne peut pas se déplacer ;
 *  - Vitesse : malus ou bonus en pieds (Liane entravante : −10 ft) ;
 *  - armure mystique : +1 d'objet à la CA (ne se cumule pas avec une armure magique) ;
 *  - fortifié : +1 de statut à tous les tests et DD (Fortification de convocation).
 * Durée : jusqu'au début du tour de la source une fois le round `endsRound` atteint, ou jusqu'à
 * la fin de la rencontre.
 */
import { AFFLICTIONS } from '../data/afflictions.ts';
import { isSuccess } from '../rules/checks.ts';
import type { Creature, Intent, TimedEffect } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { fail, getCreature, log, rollCheck, saveParts } from './core.ts';

/** Plus forte valeur d'un état (0 si absent). */
export function effectValue(c: Creature, kind: TimedEffect['kind']): number {
  let n = 0;
  for (const e of c.effects ?? []) if (e.kind === kind) n = Math.max(n, e.value);
  return n;
}

export function sickenedOf(c: Creature): number {
  return effectValue(c, 'sickened');
}

/** Affaibli : état posé par un sort, ou stade d'un venin (le plus fort). */
export function enfeebledOf(c: Creature): number {
  let n = effectValue(c, 'enfeebled');
  for (const a of c.afflictions ?? []) {
    n = Math.max(n, AFFLICTIONS[a.id]?.stages[a.stage - 1]?.enfeebled ?? 0);
  }
  return n;
}

/** Lent dû à un sort (la lenteur permanente des zombis est dans le profil). */
export function slowedOf(c: Creature): number {
  let n = 0;
  for (const e of c.effects ?? []) {
    if (e.kind !== 'slowed') continue;
    if (e.whileSickened && sickenedOf(c) === 0) continue;
    n = Math.max(n, e.value);
  }
  return n;
}

export function fortifiedOf(c: Creature): number {
  return effectValue(c, 'fortified');
}

export function immobilizedByEffect(c: Creature): boolean {
  return (c.effects ?? []).some((e) => e.kind === 'immobilized');
}

/** États dont la valeur change la Vitesse : bonus ou malus, panache du bretteur. */
const movesFaster = (e: TimedEffect): boolean => e.kind === 'speed' || e.kind === 'panache';

/** Pose un état ; une Vitesse modifiée l'est tout de suite (et rendue à la fin). */
export function addEffect(ctx: Ctx, c: Creature, e: TimedEffect): void {
  // Le même effet relancé remplace l'ancien (pas de cumul, durée rafraîchie).
  const same = (c.effects ?? []).find((x) => x.kind === e.kind && x.label === e.label);
  if (same) {
    if (movesFaster(same)) c.speedFeet -= same.value;
    c.effects = (c.effects ?? []).filter((x) => x !== same);
  }
  c.effects = [...(c.effects ?? []), e];
  if (movesFaster(e)) c.speedFeet = Math.max(5, c.speedFeet + e.value);
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: e.label });
}

export function dropEffect(ctx: Ctx, c: Creature, e: TimedEffect): void {
  c.effects = (c.effects ?? []).filter((x) => x !== e);
  if (movesFaster(e)) c.speedFeet -= e.value;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `${e.label} : fin` });
}

/** Début du tour de `sourceId` : les états qu'il a posés et qui arrivent à échéance prennent fin. */
export function expireTimedEffects(ctx: Ctx, sourceId: string, round: number): void {
  for (const c of ctx.s.creatures) {
    for (const e of [...(c.effects ?? [])]) {
      if (e.atTurnEnd) continue;
      if (e.sourceId === sourceId && (e.endsRound ?? 0) <= round) dropEffect(ctx, c, e);
    }
  }
}

/** Lot 9 : fin du tour de `sourceId` : les effets « jusqu'à la fin de son tour » arrivés à échéance. */
export function expireTimedEffectsAtTurnEnd(ctx: Ctx, sourceId: string, round: number): void {
  for (const c of ctx.s.creatures) {
    for (const e of [...(c.effects ?? [])]) {
      if (!e.atTurnEnd) continue;
      if (e.sourceId === sourceId && (e.endsRound ?? 0) <= round) dropEffect(ctx, c, e);
    }
  }
}

/** Lot 11 : Pas furieux (barbare 3) : la Vitesse en plus de la rage. */
export const FURIOUS_FOOTFALLS_LABEL = 'Pas furieux (rage)';

/** Lot 11 : la rage prend fin (ou le barbare tombe) : le bonus de Vitesse de la rage aussi. */
export function dropRageSpeed(ctx: Ctx, c: Creature): void {
  const e = (c.effects ?? []).find((x) => x.label === FURIOUS_FOOTFALLS_LABEL);
  if (e) dropEffect(ctx, c, e);
}

/** Fin de la rencontre : plus aucun état (ni d'armure mystique : préparatifs). */
export function clearEffects(c: Creature): void {
  for (const e of c.effects ?? []) if (movesFaster(e)) c.speedFeet -= e.value;
  c.effects = [];
  c.spellshape = null;
}

/**
 * Vomir (1 action) : nauséeux N se réduit de 1 (2 sur une réussite critique) avec un jet de
 * Vigueur contre le DD de l'effet.
 */
export function retch(ctx: Ctx, intent: Extract<Intent, { type: 'retch' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (combat.actionsLeft < 1) fail('no_actions_left', `${c.name} n’a plus d’action.`);
  const e = (c.effects ?? []).find((x) => x.kind === 'sickened');
  if (!e) fail('not_allowed', `${c.name} n’est pas nauséeux.`);
  combat.actionsLeft -= 1;
  const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'fortitude'), e.dc ?? 15, {
    label: 'Vigueur pour vomir (nauséeux)',
  });
  if (!isSuccess(degree)) {
    log(ctx, 'info', `${c.name} n’arrive pas à se remettre.`);
    return;
  }
  const value = e.value - (degree === 'critSuccess' ? 2 : 1);
  if (value <= 0) {
    dropEffect(ctx, c, e);
    log(ctx, 'info', `${c.name} n’est plus nauséeux.`);
  } else {
    e.value = value;
    e.label = `Nauséeux ${value}`;
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: e.label });
    log(ctx, 'info', `${c.name} : nauséeux ${value}.`);
  }
}

/**
 * Dégâts persistants d'un sort : ceux du même type ne se cumulent pas, on garde le plus fort
 * (Player Core p. 445).
 */
export function addPersistent(ctx: Ctx, c: Creature, amount: number, type: string): void {
  if (amount <= 0 || c.dead) return;
  const same = c.persistent.find((p) => p.type === type && !p.dice);
  if (same && same.amount >= amount) return;
  if (same) same.amount = amount;
  else c.persistent.push({ amount, type });
  ctx.events.push({
    type: 'conditionChanged',
    creatureId: c.id,
    text: `${amount} ${type === 'bleed' ? 'saignement' : type === 'fire' ? 'feu' : type} persistant`,
  });
}
