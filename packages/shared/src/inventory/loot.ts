/**
 * Lot 5 : quand un groupe d'ennemis est vaincu, son butin forme un seul tas à l'endroit du
 * combat (sur la case d'un ennemi tombé, au plus près du centre de la mêlée).
 */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { GROUP_LOOT } from '../content/containers.ts';
import { toPos } from '../grid/mapIndex.ts';
import { setFlag } from '../story/progress.ts';

export function groupDefeated(ctx: Ctx, group: string): void {
  setFlag(ctx, `vaincu:${group}`);
  const loot = GROUP_LOOT[group];
  const fallen = ctx.s.creatures.filter((c) => c.side === 'enemy' && c.group === group);
  const first = fallen[0];
  const id = `butin-${group}`;
  if (!loot || !first || ctx.s.containers.some((x) => x.id === id)) return;
  const cx = fallen.reduce((n, c) => n + c.pos.x, 0) / fallen.length;
  const cy = fallen.reduce((n, c) => n + c.pos.y, 0) / fallen.length;
  const spot = fallen
    .filter((c) => c.mapId === first.mapId)
    .reduce((best, c) =>
      Math.hypot(c.pos.x - cx, c.pos.y - cy) < Math.hypot(best.pos.x - cx, best.pos.y - cy)
        ? c
        : best,
    );
  ctx.s.containers.push({
    id,
    name: loot.name,
    kind: 'butin',
    mapId: spot.mapId,
    pos: toPos(spot.pos),
    items: loot.items.map((i) => ({ ...i })),
    money: loot.money,
  });
  ctx.events.push({ type: 'lootDropped', containerId: id });
  log(ctx, 'info', `${loot.name} : on peut fouiller les restes du combat.`);
}
