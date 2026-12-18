/**
 * Lot 5 : sacs des personnages et bourse commune. Fonctions qui modifient la copie de travail
 * (ctx.s) et annoncent les changements (événements, journal, drapeaux « objet:… »).
 */
import { formatMoney, itemById } from '../data/equipment.ts';
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import type { Creature, GameState, ItemStack } from '../state/types.ts';
import { setFlag } from '../story/progress.ts';

export function countIn(stacks: readonly ItemStack[], itemId: string): number {
  return stacks.find((s) => s.itemId === itemId)?.qty ?? 0;
}

/** Nombre d'exemplaires dans les sacs de tout le groupe (vivants ou non). */
export function partyCount(s: GameState, itemId: string): number {
  return s.creatures
    .filter((c) => c.side === 'party' && !c.summon)
    .reduce((n, c) => n + countIn(c.inventory, itemId), 0);
}

export function addStack(stacks: ItemStack[], itemId: string, qty: number): void {
  if (qty <= 0) return;
  const s = stacks.find((x) => x.itemId === itemId);
  if (s) s.qty += qty;
  else stacks.push({ itemId, qty });
}

/** Retire jusqu'à `qty` exemplaires ; renvoie le nombre retiré. */
export function removeStack(stacks: ItemStack[], itemId: string, qty: number): number {
  const i = stacks.findIndex((x) => x.itemId === itemId);
  const s = stacks[i];
  if (!s) return 0;
  const n = Math.min(qty, s.qty);
  s.qty -= n;
  if (s.qty <= 0) stacks.splice(i, 1);
  return n;
}

/** Ajoute au sac ; le premier objet de quête trouvé pose le drapeau « objet:<id> ». */
export function giveTo(ctx: Ctx, c: Creature, itemId: string, qty: number, announce = true): void {
  if (qty <= 0) return;
  const item = itemById(itemId);
  addStack(c.inventory, itemId, qty);
  if (announce) {
    ctx.events.push({
      type: 'itemsChanged',
      creatureId: c.id,
      text: `+${qty} ${item.name}`,
    });
  }
  if (item.kind === 'quest') setFlag(ctx, `objet:${itemId}`);
}

/** Retire du sac (et des mains si l'arme tenue n'y est plus) ; renvoie le nombre retiré. */
export function takeFrom(
  ctx: Ctx,
  c: Creature,
  itemId: string,
  qty: number,
  announce = true,
): number {
  const n = removeStack(c.inventory, itemId, qty);
  if (n > 0 && countIn(c.inventory, itemId) === 0) c.held = c.held.filter((id) => id !== itemId);
  if (n > 0 && announce) {
    ctx.events.push({
      type: 'itemsChanged',
      creatureId: c.id,
      text: `−${n} ${itemById(itemId).name}`,
    });
  }
  return n;
}

export function changeMoney(ctx: Ctx, delta: number, why: string): void {
  if (delta === 0) return;
  ctx.s.money = Math.max(0, ctx.s.money + delta);
  ctx.events.push({ type: 'moneyChanged', delta });
  log(ctx, 'info', `${delta > 0 ? '+' : '−'}${formatMoney(Math.abs(delta))} (${why}).`);
}
