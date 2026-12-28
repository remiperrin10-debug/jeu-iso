/** Rogue Riders : mouvement des véhicules. */
import type { Ctx } from '../combat/core.ts';
import type { Pos } from '../grid/types.ts';
import { worldFor } from '../state/world.ts';
import { forgetSight } from '../vision/sight.ts';
import { forgetVision } from '../vision/view.ts';
import { ROAD_MAP, vehicleAt } from './layout.ts';
import type { RoadVehicle } from './types.ts';

/** Les véhicules ont bougé : la carte et la vue sont à refaire. */
export function roadMoved(ctx: Ctx): void {
  ctx.world = worldFor(ctx.world, ctx.s);
  forgetVision(ctx.s);
  forgetSight(ctx.s);
}

/** Déplace un véhicule avec tout ce qu'il porte. */
export function moveVehicle(ctx: Ctx, v: RoadVehicle, x: number, y: number): void {
  if (v.x === x && v.y === y) return;
  const s = ctx.s;
  const dx = x - v.x;
  const dy = y - v.y;
  const aboard = s.creatures.filter((c) => c.mapId === ROAD_MAP && vehicleAt(s, c.pos) === v);
  const from = { x: v.x, y: v.y };
  const shift = (p: Pos): Pos => ({ x: p.x + dx, y: p.y + dy, layer: p.layer });
  for (const c of aboard) c.pos = shift(c.pos);
  s.zones = s.zones.map((z) =>
    z.mapId === ROAD_MAP && z.cells.length > 0 && z.cells.every((k) => vehicleAt(s, k) === v)
      ? { ...z, cells: z.cells.map(shift) }
      : z,
  );
  v.x = x;
  v.y = y;
  roadMoved(ctx);
  ctx.events.push({
    type: 'vehicleMoved',
    vehicleId: v.id,
    from,
    to: { x, y },
    riders: aboard.map((c) => c.id),
  });
}
