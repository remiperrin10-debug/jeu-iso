/**
 * Bretteur, style escrimeur (Player Core 2 p. 158-167) :
 *  - Panache (p. 159) : s'obtient en réussissant une action de bravoure (ici Feinter et la Riposte
 *    opportune) ; sur un échec, seulement jusqu'à la fin du prochain tour. Il donne de la Vitesse et,
 *    avec une arme agile ou de finesse, la Frappe précise : +2 dégâts, ou 2d6 sur une botte ;
 *  - Botte assurée (p. 161) : 1 action, il faut le panache et on le perd ; ratée (sans échec critique),
 *    la moitié des dés de Frappe précise passe quand même (tous avec Botte précise, don 6) ;
 *    ensuite, plus aucune attaque jusqu'à la fin du tour ;
 *  - Dans la foulée (Finishing Follow-Through, don 2) : achever un ennemi d'une botte rend le panache ;
 *  - Riposte opportune (niveau 3) : réaction, un ennemi à portée rate une Frappe d'un échec critique ;
 *  - Parade extravagante (don 1) : 1 action, +2 à la CA (+1 sans main libre) jusqu'au prochain tour ;
 *    une Frappe ratée contre lui donne le panache ;
 *  - Botte empalante (don 4) : un seul jet contre l'ennemi au contact et celui juste derrière ;
 *  - Botte sanglante (don 8) : saignement persistant égal aux dés de Frappe précise ;
 *  - Botte exemplaire de l'escrimeur (niveau 9) : la cible touchée est prise au dépourvu.
 *
 * Hypothèses du jeu : Traverser (Tumble Through) et Faire diversion n'existent pas ici ; la botte
 * empalante demande qu'il y ait vraiment quelqu'un derrière ; la riposte est toujours une Frappe.
 */
import { weaponById } from '../data/items.ts';
import type { WeaponDef } from '../data/items.ts';
import { attacksOf, handsUsed } from '../inventory/hands.ts';
import type { Degree } from '../rules/checks.ts';
import { canAct, inMeleeReach } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import {
  adjustDamage,
  applyDamage,
  decide,
  evaluateStrike,
  fail,
  getCreature,
  log,
  performStrike,
  rollDice,
  templateOf,
} from './core.ts';
import { addEffect, dropEffect } from './effects.ts';

export type Finisher = 'confident' | 'impaling' | 'bleeding';

export const FINISHER_NAMES: Readonly<Record<Finisher, string>> = {
  confident: 'Botte assurée',
  impaling: 'Botte empalante',
  bleeding: 'Botte sanglante',
};

export const hasPanache = (c: Creature): boolean =>
  (c.effects ?? []).some((e) => e.kind === 'panache');

/** Le panache tient-il jusqu'à ce qu'il serve ? (sinon : fin du prochain tour) */
const firm = (c: Creature): boolean =>
  (c.effects ?? []).some((e) => e.kind === 'panache' && e.endsRound === undefined);

/** Arme qui profite de la Frappe précise : corps à corps, agile ou de finesse. */
export const isPreciseWeapon = (w: WeaponDef): boolean =>
  w.kind === 'melee' && (!!w.agile || !!w.finesse);

/** L'arme de ses bottes. */
export function finisherWeapon(world: World, c: Creature): string | null {
  return attacksOf(world, c).find((a) => isPreciseWeapon(weaponById(a.weaponId)))?.weaponId ?? null;
}

export function finishersOf(world: World, c: Creature): Finisher[] {
  const a = templateOf(world, c).abilities;
  if (!a.preciseStrike) return [];
  return [
    'confident',
    ...(a.impalingFinisher ? (['impaling'] as const) : []),
    ...(a.bleedingFinisher ? (['bleeding'] as const) : []),
  ];
}

export function finisherBlocked(s: GameState, world: World, c: Creature): string | null {
  if (!templateOf(world, c).abilities.preciseStrike) return 'Il ne connaît pas de botte.';
  if (s.combat?.finisherDone) return 'Une seule botte par tour';
  if (!hasPanache(c)) return 'Il faut du panache : Feinter, parer ou riposter';
  return finisherWeapon(world, c) ? null : 'Il faut une arme agile ou de finesse';
}

/** L'ennemi juste derrière la cible, dans l'alignement (Botte empalante). */
export function behind(s: GameState, world: World, c: Creature, target: Creature): Creature | null {
  const x = 2 * target.pos.x - c.pos.x;
  const y = 2 * target.pos.y - c.pos.y;
  return (
    s.creatures.find(
      (o) =>
        o.side !== c.side &&
        !o.dead &&
        !o.structure &&
        o.mapId === c.mapId &&
        o.pos.x === x &&
        o.pos.y === y &&
        inMeleeReach(world, target, o),
    ) ?? null
  );
}

/** Le panache, jusqu'à ce qu'il serve (`lasting`), ou jusqu'à la fin de son prochain tour. */
export function gainPanache(ctx: Ctx, c: Creature, lasting: boolean): void {
  const combat = ctx.s.combat;
  const feet = templateOf(ctx.world, c).abilities.panacheSpeed;
  if (!combat || feet === undefined || firm(c)) return;
  const order = combat.order;
  // Il n'a pas encore joué ce round-ci : son prochain tour est dans ce round.
  const soon = order.indexOf(combat.activeId) < order.indexOf(c.id);
  addEffect(ctx, c, {
    kind: 'panache',
    value: feet,
    label: 'Panache',
    sourceId: c.id,
    ...(lasting ? {} : { endsRound: combat.round + (soon ? 0 : 1), atTurnEnd: true }),
  });
  log(
    ctx,
    'info',
    `${c.name} a du panache${lasting ? '' : ' jusqu’à la fin de son prochain tour'}.`,
  );
}

/** Résultat d'une action de bravoure : réussie, le panache reste ; ratée, il est bref. */
export function bravado(ctx: Ctx, c: Creature, degree: Degree | null): void {
  if (!degree || degree === 'critFailure' || !canAct(c)) return;
  gainPanache(ctx, c, degree === 'success' || degree === 'critSuccess');
}

export function finisher(ctx: Ctx, c: Creature, kind: Finisher, targetId: string): void {
  const { s, world } = ctx;
  const combat = s.combat;
  const a = templateOf(world, c).abilities;
  const why = finisherBlocked(s, world, c);
  const weaponId = finisherWeapon(world, c);
  if (why || !weaponId || !combat) fail('not_allowed', why ?? 'Impossible.');
  const name = FINISHER_NAMES[kind];
  if (!finishersOf(world, c).includes(kind))
    fail('not_allowed', `${c.name} ne connaît pas ${name}.`);
  const target = getCreature(s, targetId);
  const ev = evaluateStrike(s, world, c, target, weaponId, { finisher: true });
  if (!ev.possible) fail(ev.reasonCode ?? 'invalid_target', ev.reason ?? 'Cible impossible.');
  const second = kind === 'impaling' ? behind(s, world, c, target) : null;
  if (kind === 'impaling' && !second)
    fail('invalid_target', `Personne derrière ${target.name} : gardez la Botte assurée.`);
  combat.actionsLeft -= 1;
  log(ctx, 'info', `${c.name} : ${name}.`);
  const dice = a.preciseStrike ?? 0;
  const hurt = target.hp + target.tempHp;
  const degree = performStrike(ctx, c, target, weaponId, {
    finisher: true,
    ...(second ? { second } : {}),
  });
  // La botte est portée : le panache s'en va, et plus d'attaque jusqu'à la fin du tour.
  combat.finisherDone = true;
  for (const e of [...(c.effects ?? [])]) if (e.kind === 'panache') dropEffect(ctx, c, e);
  const down = (x: Creature): boolean => x.dead || x.hp <= 0;
  if (degree === 'failure' && kind === 'confident') grazed(ctx, c, target, weaponId, dice);
  if (degree === 'success' || degree === 'critSuccess') {
    if (a.exemplaryFinisher && !down(target) && !target.structure)
      addEffect(ctx, target, {
        kind: 'offGuard',
        value: 1,
        label: 'Botte exemplaire',
        sourceId: c.id,
        endsRound: combat.round + 1,
      });
    if (kind === 'bleeding' && !down(target) && target.hp + target.tempHp < hurt)
      bleed(ctx, target, dice * (degree === 'critSuccess' ? 2 : 1));
  }
  if (a.finishingFollowThrough && [target, second].some((x) => x && !x.structure && down(x)))
    gainPanache(ctx, c, true);
}

/** Botte assurée ratée : la moitié des dés de Frappe précise, ou tous (Botte précise). */
function grazed(ctx: Ctx, c: Creature, target: Creature, weaponId: string, dice: number): void {
  if (target.dead) return;
  const type = weaponById(weaponId).damageType;
  const roll = rollDice(ctx, dice, 6).total;
  const full = !!templateOf(ctx.world, c).abilities.preciseFinisher;
  const amount = adjustDamage(ctx, target, full ? roll : Math.floor(roll / 2), type);
  if (amount <= 0) return;
  log(ctx, 'damage', `Ratée, la botte entame quand même ${target.name} : ${amount}.`);
  applyDamage(ctx, target, amount, false, 0, type);
}

function bleed(ctx: Ctx, target: Creature, count: number): void {
  if (target.structure || templateOf(ctx.world, target).immunities?.includes('bleed')) return;
  const old = target.persistent.find((p) => p.type === 'bleed');
  // Un seul saignement à la fois : le plus fort.
  const mean = (p: { amount: number; dice?: { count: number; sides: number } }): number =>
    p.amount + (p.dice ? (p.dice.count * (p.dice.sides + 1)) / 2 : 0);
  const next = { amount: 0, type: 'bleed', dice: { count, sides: 6 } };
  if (old) {
    if (mean(old) >= mean(next)) return;
    old.amount = 0;
    old.dice = next.dice;
  } else target.persistent.push(next);
  log(ctx, 'info', `${target.name} saigne (${count}d6 persistant).`);
}

export function parryBlocked(world: World, c: Creature): string | null {
  if (!templateOf(world, c).abilities.extravagantParry) return 'Il ne connaît pas cette parade.';
  if ((c.effects ?? []).some((e) => e.kind === 'parry')) return 'Déjà en garde';
  const armed = c.held.some((id) => {
    const w = weaponById(id);
    return w.kind === 'melee' && w.hands !== 2;
  });
  return armed ? null : 'Il faut une arme à une main';
}

export function extravagantParry(ctx: Ctx, c: Creature): void {
  const combat = ctx.s.combat;
  const why = parryBlocked(ctx.world, c);
  if (why || !combat) fail('not_allowed', why ?? 'Impossible.');
  combat.actionsLeft -= 1;
  const value = handsUsed(ctx.world, c) < 2 ? 2 : 1;
  addEffect(ctx, c, {
    kind: 'parry',
    value,
    label: `Parade extravagante (+${value} CA)`,
    sourceId: c.id,
    endsRound: combat.round + 1,
  });
  log(ctx, 'info', `${c.name} se met en garde (+${value} CA).`);
}

/** Après une Frappe d'un ennemi contre lui : la parade donne le panache, l'échec critique la riposte. */
export function afterMissed(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  degree: Degree | null,
): void {
  if ((degree !== 'failure' && degree !== 'critFailure') || attacker.side === target.side) return;
  if (!canAct(target)) return;
  if ((target.effects ?? []).some((e) => e.kind === 'parry')) gainPanache(ctx, target, false);
  if (degree === 'critFailure') riposte(ctx, target, attacker);
}

function riposte(ctx: Ctx, c: Creature, foe: Creature): void {
  const { s, world } = ctx;
  const combat = s.combat;
  const a = templateOf(world, c).abilities;
  if (!combat || !a.opportuneRiposte || foe.dead || foe.structure) return;
  // Riposte réflexe (don 10) : une réaction de plus, pour riposter seulement.
  const spare = !!a.reflexiveRiposte && !c.riposteSpent;
  if (!spare && !combat.reactionAvailable[c.id]) return;
  const weaponId = finisherWeapon(world, c);
  if (!weaponId) return;
  const ev = evaluateStrike(s, world, c, foe, weaponId, { reaction: true });
  if (!ev.possible) return;
  const chance = Math.round(100 * (ev.chances.success + ev.chances.critSuccess));
  const use = decide(ctx, {
    creatureId: c.id,
    otherId: foe.id,
    reaction: 'reactiveStrike',
    title: 'Riposte opportune',
    text: `${foe.name} a complètement raté son attaque. ${c.name} peut le frapper (${chance} % de toucher), et y gagner du panache.`,
    defaultYes: c.reactions.reactiveStrike,
  });
  if (!use) return;
  if (spare) c.riposteSpent = true;
  else combat.reactionAvailable[c.id] = false;
  ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Riposte opportune' });
  log(ctx, 'reaction', `${c.name} riposte.`);
  bravado(ctx, c, performStrike(ctx, c, foe, weaponId, { reaction: true }));
}
