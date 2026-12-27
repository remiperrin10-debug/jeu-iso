/**
 * Ravin (carte des ponts) : chute, et pont qu'on coupe.
 *
 * Une créature repoussée dans le vide tente de se rattraper au bord (Agripper le bord, Player Core :
 * Réflexes). Ratée : elle tombe de 60 ft (30 dégâts contondants, moitié de la hauteur). Hypothèses
 * du jeu : DD 20 (paroi rocheuse) ; se rattraper ne coûte pas la réaction ; si elle survit, elle
 * remonte aussitôt, à terre, sur la case libre la plus proche de son côté du ravin.
 */
import type { Ctx } from './core.ts';
import {
  applyDamage,
  fail,
  flies,
  log,
  occupant,
  rollCheck,
  saveParts,
  setProne,
  templateOf,
} from './core.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import type { CuttableBridge } from '../maps/survivalMaps.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature } from '../state/initialState.ts';
import { heartReachable } from '../survival/works.ts';
import { fallOffRoad } from '../road/falls.ts';
import type { Creature } from '../state/types.ts';

export const CHASM_FEET = 60;
export const GRAB_EDGE_DC = 20;
/** Distance (cases) à laquelle un défenseur peut couper un pont. */
export const CUT_REACH = 2;

/** La case (x, y) est-elle du vide (sans pont au-dessus) ? */
export function isChasm(index: MapIndex, x: number, y: number): boolean {
  const cells = index.cellsAt(x, y);
  return cells.some((c) => c.decor === 'chasm') && !cells.some((c) => c.walkable);
}

/** Case libre la plus proche de `from`, du côté de `t` : dehors pour un ennemi, dedans sinon. */
function ownSide(ctx: Ctx, t: Creature, from: Pos): Pos | undefined {
  const index = ctx.world.maps[t.mapId];
  if (!index) return undefined;
  const map = survivalMapOf(ctx.s);
  const home = (p: { x: number; y: number }): boolean =>
    t.side === 'enemy' ? !map.walls(p) : map.walls(p);
  return cellsByDistance(
    index,
    from,
    (c) => c.walkable && c.layer === 0 && home(c) && !occupant(ctx.s, t.mapId, c, t.id),
    () => false,
  ).map(toPos)[0];
}

/** `t` bascule dans le vide depuis `edge` (sa dernière case sûre). */
export function fallIntoChasm(ctx: Ctx, t: Creature, edge: Pos): void {
  if (ctx.s.road) return fallOffRoad(ctx, t, edge);
  if (flies(ctx.world, t)) {
    log(ctx, 'info', `${t.name} bat des ailes et ne tombe pas.`);
    return;
  }
  const canGrab = !t.unconscious && !t.asleep;
  const degree = canGrab
    ? rollCheck(ctx, t, saveParts(ctx.world, t, 'reflex', 0, true), GRAB_EDGE_DC, {
        label: 'Se rattraper au bord',
      })
    : 'failure';
  const from = toPos(t.pos);
  if ((degree === 'success' || degree === 'critSuccess') && !occupant(ctx.s, t.mapId, edge, t.id)) {
    t.pos = toPos(edge);
    if (from.x !== edge.x || from.y !== edge.y)
      ctx.events.push({ type: 'pushed', creatureId: t.id, path: [from, t.pos] });
    if (degree === 'success') setProne(ctx, t, 'se rattrape au bord du ravin');
    else log(ctx, 'info', `${t.name} se rattrape au bord du ravin.`);
    return;
  }
  if (templateOf(ctx.world, t).engine) {
    log(ctx, 'damage', `${t.name} bascule dans le ravin et s’y brise.`);
    ctx.events.push({ type: 'fell', creatureId: t.id, from, to: null });
    t.tempHp = 0;
    applyDamage(ctx, t, t.hp + 5, false);
    if (t.dead) t.fallen = true;
    return;
  }
  // Survivant : il remonte de son côté (dehors pour un ennemi, dedans pour un défenseur).
  const spot = ownSide(ctx, t, edge);
  const fell = { type: 'fell' as const, creatureId: t.id, from, to: spot ?? null };
  ctx.events.push(fell);
  const feet = CHASM_FEET - (templateOf(ctx.world, t).abilities.catFallFeet ?? 0);
  const amount = Math.max(0, Math.floor(feet / 2));
  log(
    ctx,
    'damage',
    `${t.name} tombe dans le ravin (${CHASM_FEET} ft) : ${amount} dégâts contondants.`,
  );
  if (amount > 0) applyDamage(ctx, t, amount, false);
  if (t.dead) {
    t.fallen = true;
    fell.to = null;
    return;
  }
  if (spot) t.pos = spot;
  if (t.hp > 0) setProne(ctx, t, 'chute');
}

/** Pont qu'on ne peut pas couper : pourquoi, ou null. */
export function cutBridgeProblem(
  ctx: Pick<Ctx, 's' | 'world'>,
  c: Creature,
  id: string,
): string | null {
  const map = survivalMapOf(ctx.s);
  const b = ctx.s.survival ? map.bridges.find((x) => x.id === id) : undefined;
  if (!b) return 'Pas de pont à couper.';
  if (isCut(ctx.s, b.cells)) return 'Ce pont est déjà coupé.';
  if (!map.walls(c.pos)) return 'On coupe un pont depuis le côté défendu.';
  const away = Math.min(
    ...b.cells.map(([x, y]) => Math.max(Math.abs(c.pos.x - x), Math.abs(c.pos.y - y))),
  );
  if (away > CUT_REACH) return `Trop loin : ${away} cases, il faut être à ${CUT_REACH} au plus.`;
  const left = map.bridges.filter((x) => x.id !== id && !isCut(ctx.s, x.cells));
  if (left.length === 0) return 'Il faut garder un pont.';
  const index = ctx.world.maps[map.id];
  const gone = b.cells.map(([x, y]): Pos => ({ x, y, layer: 1 }));
  if (index && !heartReachable(ctx.s, index, gone))
    return 'Il doit rester un chemin jusqu’au cœur.';
  return null;
}

/** Ce pont est-il coupé ? */
export function isCut(s: Ctx['s'], cells: readonly (readonly [number, number])[]): boolean {
  return s.creatures.some(
    (c) =>
      c.structure === 'gap' && !c.dead && cells.some(([x, y]) => c.pos.x === x && c.pos.y === y),
  );
}

/** Créatures debout sur ce pont : elles tomberont avec lui. */
export function onBridge(s: Ctx['s'], b: CuttableBridge): Creature[] {
  return s.creatures.filter(
    (x) =>
      !x.dead &&
      !x.structure &&
      x.mapId === survivalMapOf(s).id &&
      x.pos.layer === 1 &&
      b.cells.some(([bx, by]) => x.pos.x === bx && x.pos.y === by),
  );
}

/** Le pont tombe : qui s'y trouve bascule ; ses cases deviennent infranchissables à pied. */
export function dropBridge(ctx: Ctx, c: Creature, id: string): void {
  const problem = cutBridgeProblem(ctx, c, id);
  const b = survivalMapOf(ctx.s).bridges.find((x) => x.id === id);
  if (problem || !b) fail('not_allowed', problem ?? 'Pas de pont à couper.');
  log(ctx, 'info', `${c.name} coupe le ${b.name} !`);
  ctx.events.push({ type: 'bridgeCut', bridgeId: b.id, creatureId: c.id });
  const on = onBridge(ctx.s, b);
  b.cells.forEach(([x, y], i) => ctx.s.creatures.push(gapAt(ctx, b.id, i, x, y, c.mapId)));
  for (const x of on) {
    // Le tablier coupé pend de l'autre berge : on se rattrape du côté d'où l'on vient. Un ennemi ne
    // se retrouve pas dans la cour, derrière une porte fermée.
    const edge = ownSide(ctx, x, x.pos);
    fallIntoChasm(ctx, x, edge ?? toPos(x.pos));
  }
}

function gapAt(ctx: Ctx, id: string, i: number, x: number, y: number, mapId: string): Creature {
  const t = ctx.world.templates['pont-coupe'];
  if (!t) fail('not_allowed', 'Profil du pont coupé absent.');
  return newCreature(t, `coupe-${id}-${i + 1}`, t.name, mapId, { x, y, layer: 1 }, 'fortin');
}
