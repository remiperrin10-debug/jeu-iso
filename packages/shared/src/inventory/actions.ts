/**
 * Lot 5 : actions d'inventaire. En combat, Interagir coûte 1 action (prendre ou ranger une arme,
 * donner un objet à un allié au contact) et une potion 2 actions (la sortir puis l'activer) ;
 * ce sont des actions de manipulation, qui provoquent la Frappe réactive. Hors combat, tout est
 * gratuit. Fouiller un coffre et commercer ne se font que hors combat.
 */
import { maxHpOf } from '../combat/conditions.ts';
import { requireActive, spend } from '../combat/actions.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, getCreature, heal, log, rollDice, tryReactiveStrikes } from '../combat/core.ts';
import { settle } from '../combat/turns.ts';
import { formatMoney, itemById, sellPrice } from '../data/equipment.ts';
import { weaponById } from '../data/items.ts';
import { npcDef } from '../content/npcs.ts';
import { nextTo } from '../dialogue/engine.ts';
import { canAct, inMeleeReach } from '../rules/geometry.ts';
import type { Creature, Intent } from '../state/types.ts';
import { addStack, changeMoney, countIn, giveTo, removeStack, takeFrom } from './bag.ts';
import { handsUsed, heldAfterWield, usesHands, wieldBlocker } from './hands.ts';

type ItemIntent = Extract<
  Intent,
  { type: 'wield' | 'grip' | 'stow' | 'useItem' | 'giveItem' | 'takeItems' | 'buy' | 'sell' }
>;

/** En combat, le personnage agit-il pendant son tour (et dépense-t-il des actions) ? */
function inCombat(ctx: Ctx, c: Creature): boolean {
  return !!ctx.s.combat && ctx.s.combat.order.includes(c.id);
}

/** Dépense les actions d'une manipulation en combat ; false si une Frappe réactive l'a abattu. */
function manipulate(ctx: Ctx, c: Creature, actions: number): boolean {
  if (!inCombat(ctx, c)) return true;
  // Lot 9, étape 4 : l'action d'accéléré ne sert pas à manipuler un objet.
  requireActive(ctx, c.id, actions + (ctx.s.combat?.quickenedLeft ?? 0));
  spend(ctx, actions);
  if (ctx.s.combat) ctx.s.combat.turnFresh = false;
  return tryReactiveStrikes(ctx, c, 'manipule un objet à son contact');
}

function hero(ctx: Ctx, id: string): Creature {
  const c = getCreature(ctx.s, id);
  if (c.side !== 'party' || c.summon) fail('not_allowed', `${c.name} n’a pas de sac.`);
  if (c.dead) fail('not_allowed', `${c.name} est mort.`);
  return c;
}

function owned(c: Creature, itemId: string, qty = 1): void {
  if (countIn(c.inventory, itemId) < qty)
    fail('not_allowed', `${c.name} n’a pas ${qty > 1 ? `${qty} × ` : ''}${itemById(itemId).name}.`);
}

function wield(ctx: Ctx, intent: Extract<Intent, { type: 'wield' }>): void {
  const c = hero(ctx, intent.creatureId);
  owned(c, intent.itemId);
  const item = itemById(intent.itemId);
  // Lot 8 : une lanterne ou une torche se tient aussi en main.
  if ((item.kind !== 'weapon' && !item.light) || !usesHands(ctx.world, c))
    fail('not_allowed', `${item.name} ne se tient pas en main.`);
  if (
    c.held.includes(intent.itemId) &&
    (!item.light ? weaponById(intent.itemId).hands !== '1+' : true)
  )
    fail('not_allowed', `${c.name} tient déjà ${item.name}.`);
  const blocker = wieldBlocker(ctx.world, c, intent.itemId);
  if (blocker) fail('not_allowed', blocker);
  if (!inCombat(ctx, c) && !canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  const before = c.held.filter((id) => id !== intent.itemId);
  const ok = manipulate(ctx, c, 1);
  if (ok) {
    c.held = heldAfterWield(ctx.world, c, intent.itemId);
    // Lot 9 : une arme prise en main l'est à deux mains si elle en demande deux.
    c.oneHanded = (c.oneHanded ?? []).filter((id) => id !== intent.itemId && c.held.includes(id));
    const stowed = before.filter((id) => !c.held.includes(id)).map((id) => itemById(id).name);
    ctx.events.push({ type: 'itemsChanged', creatureId: c.id, text: `${item.name} en main` });
    log(
      ctx,
      'info',
      `${c.name} prend ${item.name} en main${stowed.length ? ` (range ${stowed.join(', ')})` : ''}${inCombat(ctx, c) ? ' (Interagir).' : '.'}`,
    );
  }
  settle(ctx);
}

/**
 * Lot 9 : Lâcher une main (action libre, Player Core p. 419) pour garder une main libre avec une
 * arme à deux mains, puis la reprendre à deux mains (Interagir, 1 action ; gratuit hors combat).
 */
function grip(ctx: Ctx, intent: Extract<Intent, { type: 'grip' }>): void {
  const c = hero(ctx, intent.creatureId);
  if (!usesHands(ctx.world, c) || !c.held.includes(intent.itemId))
    fail('not_allowed', `${c.name} ne tient pas cet objet.`);
  const w = weaponById(intent.itemId);
  if (w.hands !== 2) fail('not_allowed', `${w.name} se tient déjà d’une main.`);
  const one = (c.oneHanded ?? []).includes(intent.itemId);
  if (intent.hands === 1) {
    if (one) fail('not_allowed', `${c.name} ne tient déjà ${w.name} que d’une main.`);
    // Action libre : pendant son tour en combat, ou à tout moment hors combat.
    if (inCombat(ctx, c)) requireActive(ctx, c.id, 0);
    if (ctx.s.combat) ctx.s.combat.turnFresh = false;
    c.oneHanded = [...(c.oneHanded ?? []), intent.itemId];
    ctx.events.push({ type: 'itemsChanged', creatureId: c.id, text: `${w.name} d’une main` });
    log(ctx, 'info', `${c.name} lâche une main de ${w.name} (action libre).`);
    return settle(ctx);
  }
  if (!one) fail('not_allowed', `${c.name} tient déjà ${w.name} à deux mains.`);
  if (handsUsed(ctx.world, c, intent.itemId) > 0)
    fail('not_allowed', `Il faut l’autre main libre pour reprendre ${w.name}.`);
  if (!inCombat(ctx, c) && !canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (manipulate(ctx, c, 1)) {
    c.oneHanded = (c.oneHanded ?? []).filter((id) => id !== intent.itemId);
    ctx.events.push({ type: 'itemsChanged', creatureId: c.id, text: `${w.name} à deux mains` });
    log(
      ctx,
      'info',
      `${c.name} reprend ${w.name} à deux mains${inCombat(ctx, c) ? ' (Interagir).' : '.'}`,
    );
  }
  settle(ctx);
}

function stow(ctx: Ctx, intent: Extract<Intent, { type: 'stow' }>): void {
  const c = hero(ctx, intent.creatureId);
  const item = itemById(intent.itemId);
  if (!c.held.includes(intent.itemId)) fail('not_allowed', `${c.name} ne tient pas ${item.name}.`);
  if (manipulate(ctx, c, 1)) {
    c.held = c.held.filter((id) => id !== intent.itemId);
    c.oneHanded = (c.oneHanded ?? []).filter((id) => id !== intent.itemId);
    log(ctx, 'info', `${c.name} range ${item.name}.`);
  }
  settle(ctx);
}

function useItem(ctx: Ctx, intent: Extract<Intent, { type: 'useItem' }>): void {
  const c = hero(ctx, intent.creatureId);
  owned(c, intent.itemId);
  const item = itemById(intent.itemId);
  if (!item.heal) fail('not_allowed', `${item.name} ne s’utilise pas ainsi.`);
  const target = getCreature(ctx.s, intent.targetId);
  if (target.dead || target.mapId !== c.mapId)
    fail('invalid_target', `${target.name} est hors d’atteinte.`);
  const combat = inCombat(ctx, c);
  if (combat && target.id !== c.id && !inMeleeReach(ctx.world, c, target))
    fail(
      'out_of_range',
      `Il faut être au contact de ${target.name} pour lui faire boire la potion.`,
    );
  if (!combat && !canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  const max = maxHpOf(ctx.world, target);
  if (!combat && target.hp >= max) fail('not_allowed', `${target.name} est déjà en pleine santé.`);
  if (!manipulate(ctx, c, 2)) {
    settle(ctx);
    return;
  }
  takeFrom(ctx, c, intent.itemId, 1, false);
  const roll = rollDice(ctx, item.heal.dice, item.heal.die, item.heal.bonus);
  log(
    ctx,
    'info',
    target.id === c.id
      ? `${c.name} boit ${item.name} (${roll.text}).`
      : `${c.name} fait boire ${item.name} à ${target.name} (${roll.text}).`,
  );
  heal(ctx, target, roll.total, item.name);
  settle(ctx);
}

function giveItem(ctx: Ctx, intent: Extract<Intent, { type: 'giveItem' }>): void {
  const c = hero(ctx, intent.creatureId);
  const target = hero(ctx, intent.targetId);
  const qty = Math.floor(intent.qty);
  if (qty < 1) fail('not_allowed', 'Quantité invalide.');
  owned(c, intent.itemId, qty);
  const item = itemById(intent.itemId);
  if (item.fixed) fail('not_allowed', `${item.name} est porté : il ne se donne pas.`);
  if (target.id === c.id) fail('invalid_target', 'On ne se donne pas un objet à soi-même.');
  if (target.mapId !== c.mapId) fail('out_of_range', `${target.name} n’est pas sur cette carte.`);
  const combat = inCombat(ctx, c);
  if (combat && (!inMeleeReach(ctx.world, c, target) || !canAct(target)))
    fail('out_of_range', `En combat, on ne donne qu’à un allié conscient, au contact.`);
  if (!manipulate(ctx, c, combat ? 1 : 0)) {
    settle(ctx);
    return;
  }
  takeFrom(ctx, c, intent.itemId, qty, false);
  giveTo(ctx, target, intent.itemId, qty);
  log(ctx, 'info', `${c.name} donne ${qty} × ${item.name} à ${target.name}.`);
  settle(ctx);
}

function takeItems(ctx: Ctx, intent: Extract<Intent, { type: 'takeItems' }>): void {
  if (ctx.s.combat) fail('not_allowed', 'On fouillera après le combat.');
  const c = hero(ctx, intent.creatureId);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  const box = ctx.s.containers.find((x) => x.id === intent.containerId);
  if (!box) fail('not_allowed', 'Il n’y a rien à fouiller ici.');
  if (!nextTo(c, box)) fail('out_of_range', `Il faut s’approcher de ${box.name}.`);
  const wanted = intent.itemIds ?? box.items.map((i) => i.itemId);
  const got: string[] = [];
  for (const id of wanted) {
    const n = countIn(box.items, id);
    if (n === 0) fail('not_allowed', `Plus de ${itemById(id).name} dans ${box.name}.`);
    removeStack(box.items, id, n);
    giveTo(ctx, c, id, n);
    got.push(`${n} × ${itemById(id).name}`);
  }
  if (intent.money && box.money > 0) {
    got.push(formatMoney(box.money));
    changeMoney(ctx, box.money, box.name);
    box.money = 0;
  }
  if (got.length === 0) fail('not_allowed', `${box.name} est vide.`);
  log(ctx, 'info', `${c.name} prend dans ${box.name} : ${got.join(', ')}.`);
  // Un tas de butin vide disparaît ; un coffre reste à sa place.
  if (box.kind === 'butin' && box.items.length === 0 && box.money === 0)
    ctx.s.containers = ctx.s.containers.filter((x) => x.id !== box.id);
}

/** Commerce : seulement avec le marchand à qui l'on parle, boutique ouverte. */
function shop(ctx: Ctx, creatureId: string): { c: Creature; npcId: string } {
  const d = ctx.s.dialogue;
  if (!d || !d.shop || d.speakerId !== creatureId)
    fail('not_allowed', 'Il faut d’abord parler à un marchand et voir ses marchandises.');
  return { c: hero(ctx, creatureId), npcId: d.npcId };
}

function buy(ctx: Ctx, intent: Extract<Intent, { type: 'buy' }>): void {
  const { c, npcId } = shop(ctx, intent.creatureId);
  const npc = ctx.s.npcs.find((n) => n.id === npcId);
  const qty = Math.floor(intent.qty);
  const item = itemById(intent.itemId);
  if (!npc || qty < 1 || countIn(npc.stock, intent.itemId) < qty)
    fail('not_allowed', `${npcDef(npcId).name} n’a plus ${item.name} à vendre.`);
  const cost = item.price * qty;
  if (ctx.s.money < cost)
    fail(
      'not_allowed',
      `Il faut ${formatMoney(cost)} ; le groupe n’a que ${formatMoney(ctx.s.money)}.`,
    );
  removeStack(npc.stock, intent.itemId, qty);
  changeMoney(ctx, -cost, `achat : ${qty} × ${item.name}`);
  giveTo(ctx, c, intent.itemId, qty);
}

function sell(ctx: Ctx, intent: Extract<Intent, { type: 'sell' }>): void {
  const { c, npcId } = shop(ctx, intent.creatureId);
  const npc = ctx.s.npcs.find((n) => n.id === npcId);
  const qty = Math.floor(intent.qty);
  const item = itemById(intent.itemId);
  if (qty < 1) fail('not_allowed', 'Quantité invalide.');
  owned(c, intent.itemId, qty);
  if (item.fixed) fail('not_allowed', `${item.name} est porté : il ne se vend pas.`);
  if (sellPrice(item) <= 0) fail('not_allowed', `${npcDef(npcId).name} n’achète pas cet objet.`);
  takeFrom(ctx, c, intent.itemId, qty);
  if (npc) addStack(npc.stock, intent.itemId, qty);
  changeMoney(ctx, sellPrice(item) * qty, `vente : ${qty} × ${item.name}`);
}

export function applyItemIntent(ctx: Ctx, intent: ItemIntent): void {
  switch (intent.type) {
    case 'wield':
      return wield(ctx, intent);
    case 'grip':
      return grip(ctx, intent);
    case 'stow':
      return stow(ctx, intent);
    case 'useItem':
      return useItem(ctx, intent);
    case 'giveItem':
      return giveItem(ctx, intent);
    case 'takeItems':
      return takeItems(ctx, intent);
    case 'buy':
      return buy(ctx, intent);
    case 'sell':
      return sell(ctx, intent);
  }
}
