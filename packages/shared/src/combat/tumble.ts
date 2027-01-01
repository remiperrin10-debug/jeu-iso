/**
 * Traverser (Tumble Through, Player Core p. 234 ; demande de Rémi, 01/01/2027) : Marcher jusqu'à sa
 * Vitesse en passant par la case d'un ennemi, qui compte comme un terrain difficile. Acrobaties contre
 * son DD de Réflexes en y entrant ; ratée, on s'arrête devant lui. Passer ne protège pas des réactions.
 *
 * Acrobate (archétype, Player Core 2 p. 183) : sur une réussite critique, sa case ne ralentit plus. Il
 * peut donc viser plus loin, à ses risques : une simple réussite ne suffit alors pas.
 *
 * Ici, le calcul de ce qui est possible ; l'action elle-même est dans actions.ts.
 */
import { rawSkill } from '../data/wornOut.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { samePos } from '../grid/mapIndex.ts';
import { shortestPathTree } from '../pathfinding/dijkstra.ts';
import { distanceFeet } from '../rules/geometry.ts';
import { mapOf } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { detectionOf, knowsWhere } from '../vision/detection.ts';
import type { ModifierPart } from './core.ts';
import { blocksMovement, occupant, skillCheckParts, templateOf } from './core.ts';
import { d20Chances } from './maneuvers.ts';

export interface TumbleOption {
  to: Pos;
  path: Pos[];
  targetId: string;
  feet: number;
  /** Trop loin si sa case ralentit : il faut une réussite critique. */
  critOnly: boolean;
}

/** Ennemis dont on peut traverser la case. */
function passable(s: GameState, world: World, c: Creature): Creature[] {
  return s.creatures.filter(
    (o) =>
      o.side !== c.side &&
      !o.dead &&
      !o.structure &&
      !(o.unconscious && o.hp <= 0) &&
      o.mapId === c.mapId &&
      !templateOf(world, o).engine &&
      distanceFeet(c.pos, o.pos) <= c.speedFeet &&
      knowsWhere(detectionOf(s, world, c, o)),
  );
}

/** Toutes les arrivées possibles, la moins chère pour chaque case. */
export function tumbleOptions(s: GameState, world: World, c: Creature): TumbleOption[] {
  const combat = s.combat;
  if (!combat || c.prone || c.restraint || c.saddle) return [];
  const index = mapOf(world, c);
  const quick = !!templateOf(world, c).abilities.tumbler;
  const best = new Map<number, TumbleOption>();
  for (const o of passable(s, world, c)) {
    for (const eased of quick ? [false, true] : [false]) {
      const tree = shortestPathTree(index, c.pos, {
        startParity: combat.diagonalParity,
        isBlocked: (cell) => !samePos(cell, o.pos) && blocksMovement(s, c, cell),
        terrainOf: (cell) =>
          !eased && samePos(cell, o.pos) && cell.terrain === 'normal' ? 'difficult' : cell.terrain,
      });
      for (const cell of around(index.cellsAt.bind(index), c)) {
        if (!cell.walkable || samePos(cell, c.pos) || occupant(s, c.mapId, cell, c.id)) continue;
        const feet = tree.costTo(cell);
        if (feet > c.speedFeet) continue;
        const path = tree.pathTo(cell);
        if (!path?.some((p) => samePos(p, o.pos))) continue;
        const key = index.keyOf(cell);
        const old = best.get(key);
        if (old && (!old.critOnly || eased) && old.feet <= feet) continue;
        if (old && !old.critOnly && eased) continue;
        best.set(key, {
          to: { x: cell.x, y: cell.y, layer: cell.layer },
          path,
          targetId: o.id,
          feet,
          critOnly: eased,
        });
      }
    }
  }
  return [...best.values()];
}

/** Les cases à portée de Vitesse, à vol d'oiseau. */
function* around(at: (x: number, y: number) => readonly Cell[], c: Creature): Generator<Cell> {
  const r = Math.floor(c.speedFeet / 5);
  for (let y = c.pos.y - r; y <= c.pos.y + r; y++)
    for (let x = c.pos.x - r; x <= c.pos.x + r; x++) yield* at(x, y);
}

export interface TumbleCheck {
  parts: ModifierPart[];
  dc: number;
  success: number;
  crit: number;
}

export function tumbleCheck(s: GameState, world: World, c: Creature, o: Creature): TumbleCheck {
  const t = templateOf(world, c);
  const parts = skillCheckParts(
    s,
    c,
    { label: 'Acrobaties', value: t.skills?.acrobatics ?? rawSkill(t, 'dex') },
    { dexBased: true },
  );
  const dc = 10 + templateOf(world, o).reflex - o.frightened;
  const ch = d20Chances(
    parts.reduce((n, p) => n + p.value, 0),
    dc,
  );
  return { parts, dc, success: ch.success, crit: ch.crit };
}
