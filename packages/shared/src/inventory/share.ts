/**
 * « Répartir les potions » (hors combat) : tout ce qui soigne est mis en commun, puis distribué une
 * potion à la fois, les plus fortes d'abord, en commençant par le héros le plus blessé.
 */
import { maxHpOf } from '../combat/conditions.ts';
import { itemById } from '../data/equipment.ts';
import type { Creature, Intent, World } from '../state/types.ts';

type Gift = Extract<Intent, { type: 'giveItem' }>;

/** Les dons à faire pour que chacun ait sa part ; vide : c'est déjà réparti. */
export function potionShares(
  world: World,
  heroes: readonly Creature[],
  /** Ceux qu'aucun soin ne touche (Ost) : ils donnent les leurs, sans rien recevoir. */
  useless: (id: string) => boolean = () => false,
): Gift[] {
  const team = heroes.filter((c) => !c.dead);
  if (team.length < 2) return [];
  const power = (id: string): number => {
    const x = itemById(id).heal;
    return x ? (x.dice * (x.die + 1)) / 2 + x.bonus : 0;
  };
  const health = (c: Creature): number => c.hp / Math.max(1, maxHpOf(world, c));
  // Le plus blessé d'abord ; à santé égale, l'ordre de l'équipe.
  const order = team.filter((c) => !useless(c.id)).sort((a, b) => health(a) - health(b));
  if (order.length === 0) return [];
  const pool = team
    .flatMap((c) => c.inventory.filter((i) => power(i.itemId) > 0))
    .reduce((m, i) => m.set(i.itemId, (m.get(i.itemId) ?? 0) + i.qty), new Map<string, number>());
  const want = new Map(team.map((c) => [c.id, new Map<string, number>()]));
  let turn = 0;
  for (const [id, n] of [...pool].sort((a, b) => power(b[0]) - power(a[0])))
    for (let k = 0; k < n; k++) {
      const share = want.get(order[turn++ % order.length]?.id ?? '');
      share?.set(id, (share.get(id) ?? 0) + 1);
    }
  const out: Gift[] = [];
  for (const id of pool.keys()) {
    const extra = (c: Creature): number =>
      (c.inventory.find((i) => i.itemId === id)?.qty ?? 0) - (want.get(c.id)?.get(id) ?? 0);
    const givers = team.map((c) => ({ c, n: extra(c) })).filter((x) => x.n > 0);
    const takers = team.map((c) => ({ c, n: -extra(c) })).filter((x) => x.n > 0);
    for (const g of givers)
      for (const t of takers) {
        const qty = Math.min(g.n, t.n);
        if (qty === 0) continue;
        g.n -= qty;
        t.n -= qty;
        out.push({ type: 'giveItem', creatureId: g.c.id, itemId: id, qty, targetId: t.c.id });
      }
  }
  return out;
}
