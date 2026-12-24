/**
 * Zones de sort qui durent (Player Core, relevé sur Archives of Nethys le 24/12/2026) : Brume,
 * Toile, Mur d'épines, Mur de feu, Flamme flottante, Blizzard hurlant, Nuage toxique, Invocation
 * d'esprits. Elles vivent dans `GameState.zones`, avec la Graisse et les Ténèbres.
 *
 * Simplifications : un volant passe au-dessus des murs et de la toile ; une case rendue difficile
 * raccourcit le déplacement en cours (la créature s'arrête plus tôt) au lieu de rendre le chemin
 * impossible ; une zone maintenue va d'elle-même vers l'ennemi le plus proche.
 */
import { isSuccess } from '../rules/checks.ts';
import { distanceFeet } from '../rules/geometry.ts';
import { burstRadiusColumns } from '../rules/areas.ts';
import { pathCost } from '../rules/movement.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { DAMAGE_TYPE_LABELS } from '../data/spells.ts';
import type { Creature, GameState, World, Zone } from '../state/types.ts';
import type { Ctx } from './core.ts';
import {
  applyDamage,
  fail,
  log,
  occupant,
  rollCheck,
  rollDice,
  saveParts,
  templateOf,
} from './core.ts';
import { addEffect } from './effects.ts';
import { zoneAt } from './flags.ts';
import { basicSaveFactor } from './spells.ts';

export const ZONE_NAMES: Readonly<Record<Zone['kind'], string>> = {
  grease: 'la Graisse',
  darkness: 'les Ténèbres',
  mist: 'la Brume',
  web: 'la Toile',
  thorns: 'le Mur d’épines',
  fire: 'le Mur de feu',
  flame: 'la Flamme flottante',
  snow: 'le Blizzard',
  cloud: 'le Nuage toxique',
  spirits: 'les Esprits',
};

type P = { x: number; y: number };

const ROUGH: readonly Zone['kind'][] = ['web', 'thorns', 'snow'];

/** Terrain rendu difficile par un sort : le déplacement s'arrête plus tôt (une case au moins). */
export function slowedByZones(ctx: Ctx, c: Creature, cells: Cell[], parity: 0 | 1): Cell[] {
  if (cells.length < 2 || ctx.s.zones.length === 0) return cells;
  const rough = (cell: Cell): boolean =>
    cell.terrain === 'normal' && !!zoneAt(ctx.s, c.mapId, cell, ROUGH);
  const first = cells.slice(1).find(rough);
  if (!first) return cells;
  const speed = Math.max(5, c.speedFeet);
  const strides = Math.max(1, Math.ceil(pathCost(cells, parity).feet / speed));
  let extra = 0;
  let end = 0;
  for (let i = 1; i < cells.length; i++) {
    const cell = cells[i] as Cell;
    if (rough(cell)) extra += 5;
    if (i > 1 && pathCost(cells.slice(0, i + 1), parity).feet + extra > strides * speed) break;
    if (!occupant(ctx.s, c.mapId, cell, c.id)) end = i;
  }
  if (end === 0 || end === cells.length - 1) return cells;
  log(ctx, 'info', `${c.name} est ralenti par ${zoneName(ctx.s, c.mapId, first)}.`);
  return cells.slice(0, end + 1);
}

function zoneName(s: GameState, mapId: string, p: P): string {
  const z = zoneAt(s, mapId, p, ROUGH);
  return z ? ZONE_NAMES[z.kind] : 'le terrain';
}

function hurt(ctx: Ctx, c: Creature, z: Zone, what: string): void {
  if (!z.damage) return;
  const roll = rollDice(ctx, z.damage.count, z.damage.sides);
  log(
    ctx,
    'damage',
    `${what} : ${roll.text} ${DAMAGE_TYPE_LABELS[z.damage.type] ?? z.damage.type}.`,
  );
  applyDamage(ctx, c, roll.total, false, 0, z.damage.type);
}

/**
 * Ce que la case `to` inflige à qui y entre en marchant depuis `from`. `seen` : zones déjà subies
 * pendant ce déplacement (une fois par action). Renvoie vrai si le déplacement s'arrête là.
 */
export function enterZones(
  ctx: Ctx,
  c: Creature,
  to: P,
  from: P | null,
  seen: Set<string>,
): boolean {
  for (const z of [...ctx.s.zones]) {
    if (z.mapId !== c.mapId || seen.has(z.id)) continue;
    if (!z.cells.some((k) => k.x === to.x && k.y === to.y)) continue;
    if (z.kind === 'fire') {
      // Franchir le mur ; longer ses cases sans en sortir ne brûle qu'une fois.
      if (from && z.cells.some((k) => k.x === from.x && k.y === from.y)) continue;
      seen.add(z.id);
      hurt(ctx, c, z, `${c.name} traverse le Mur de feu`);
    } else if (z.kind === 'thorns') {
      seen.add(z.id);
      hurt(ctx, c, z, `${c.name} se déchire aux épines`);
    } else if (z.kind === 'web') {
      seen.add(z.id);
      if (webCheck(ctx, c, z)) return true;
    }
    if (c.dead) return true;
  }
  return false;
}

/** Toile : Réflexes ou Athlétisme (le meilleur). Vrai si la créature y reste collée. */
function webCheck(ctx: Ctx, c: Creature, z: Zone): boolean {
  const t = templateOf(ctx.world, c);
  const athletics = t.athletics;
  const parts =
    athletics !== undefined && athletics > t.reflex
      ? [{ label: 'Athlétisme', value: athletics }]
      : saveParts(ctx.world, c, 'reflex');
  const degree = rollCheck(ctx, c, parts, z.dc, { label: 'Toile' });
  if (isSuccess(degree)) return false;
  // « Jusqu'au début de son prochain tour » : ce round-ci s'il n'a pas encore joué, sinon le suivant.
  const round = ctx.s.combat?.round ?? 0;
  const until = { sourceId: c.id, endsRound: round + 1 };
  const value = Math.min(10, c.speedFeet - 5);
  if (value > 0)
    addEffect(ctx, c, { kind: 'speed', value: -value, label: 'Englué (−10 ft)', ...until });
  if (degree !== 'critFailure') return false;
  addEffect(ctx, c, {
    kind: 'immobilized',
    value: 1,
    label: 'Collé à la toile',
    dc: z.dc,
    ...until,
  });
  return true;
}

/** Début du tour de `c` : le mur de feu et le nuage toxique le blessent ; les zones bougent. */
export function zonesAtTurnStart(ctx: Ctx, c: Creature): void {
  const s = ctx.s;
  if (s.zones.length === 0) return;
  // Le nuage toxique de ce lanceur s'éloigne de lui de 10 ft.
  for (const z of s.zones) {
    if (z.kind !== 'cloud' || z.casterId !== c.id || !z.center) continue;
    const step = (a: number): number => Math.sign(Math.round(a / 2));
    const dx = z.center.x - c.pos.x;
    const dy = z.center.y - c.pos.y;
    const m = Math.max(Math.abs(dx), Math.abs(dy), 1);
    const move = { x: step((dx / m) * 3) * 2, y: step((dy / m) * 3) * 2 };
    z.center = { x: z.center.x + move.x, y: z.center.y + move.y, layer: 0 };
    z.cells = z.cells.map((k) => ({ x: k.x + move.x, y: k.y + move.y, layer: 0 }));
    log(ctx, 'info', 'Le Nuage toxique dérive de 10 ft.');
  }
  if (c.structure) return;
  for (const z of [...s.zones]) {
    if (c.dead || !s.creatures.includes(c)) return;
    if (z.mapId !== c.mapId || !z.cells.some((k) => k.x === c.pos.x && k.y === c.pos.y)) continue;
    if (z.kind === 'fire') hurt(ctx, c, z, `${c.name} commence son tour dans le Mur de feu`);
    if (z.kind === 'cloud' && z.damage) {
      const roll = rollDice(ctx, z.damage.count, z.damage.sides);
      const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'fortitude'), z.dc, {
        label: 'Vigueur contre le Nuage toxique',
        sourceId: z.casterId,
      });
      const amount = Math.floor(roll.total * basicSaveFactor(degree));
      log(ctx, 'damage', `Nuage toxique : ${roll.text}, ${amount} poison.`);
      if (amount > 0) applyDamage(ctx, c, amount, degree === 'critFailure', 0, 'poison');
    }
  }
}

/** Dégâts d'une zone maintenue (Flamme flottante, Invocation d'esprits), à l'arrivée. */
export function burnZone(ctx: Ctx, z: Zone, first = false): void {
  if (!z.damage) return;
  const here = ctx.s.creatures.filter(
    (c) =>
      !c.dead &&
      !c.structure &&
      c.mapId === z.mapId &&
      z.cells.some((k) => k.x === c.pos.x && k.y === c.pos.y) &&
      (z.kind !== 'spirits' || !(templateOf(ctx.world, c).traits ?? []).includes('undead')),
  );
  if (here.length === 0) return;
  const roll = rollDice(ctx, z.damage.count, z.damage.sides);
  const extra = z.extraDamage ? rollDice(ctx, z.extraDamage.count, z.extraDamage.sides) : null;
  const save = z.kind === 'flame' ? 'reflex' : 'will';
  const name = z.kind === 'flame' ? 'Flamme flottante' : 'Invocation d’esprits';
  log(
    ctx,
    'damage',
    `${name} : ${roll.text}${extra ? ` et ${extra.text} ${DAMAGE_TYPE_LABELS[z.extraDamage?.type ?? ''] ?? ''}` : ''}.`,
  );
  for (const c of here) {
    if (c.dead || !ctx.s.creatures.includes(c)) continue;
    const degree = rollCheck(
      ctx,
      c,
      saveParts(ctx.world, c, save, 0, false, save === 'will'),
      z.dc,
      {
        label: `${save === 'will' ? 'Volonté' : 'Réflexes'} contre ${name}`,
        sourceId: z.casterId,
      },
    );
    const k = basicSaveFactor(degree);
    const crit = degree === 'critFailure';
    if (k > 0) applyDamage(ctx, c, Math.floor(roll.total * k), crit, 0, z.damage.type);
    if (extra && z.extraDamage && k > 0 && !c.dead)
      applyDamage(ctx, c, Math.floor(extra.total * k), crit, 0, z.extraDamage.type);
    // Échec critique : effrayé 2 (la fuite n'est pas codée).
    if (first && z.kind === 'spirits' && crit && !c.dead) c.frightened = Math.max(c.frightened, 2);
  }
}

/** Maintenir une zone (1 action, une fois par round) : elle va vers l'ennemi le plus proche. */
export function sustainZone(ctx: Ctx, caster: Creature, spellId: string): void {
  const combat = ctx.s.combat;
  const z = ctx.s.zones.find((x) => x.casterId === caster.id && x.spellId === spellId);
  if (!combat || !z || !z.center) fail('not_allowed', 'Aucun sort à maintenir.');
  if ((z.sustainedRound ?? 0) >= combat.round)
    fail('not_allowed', 'Déjà lancé ou maintenu ce round-ci.');
  combat.actionsLeft -= 1;
  z.sustainedRound = combat.round;
  const reach = z.kind === 'flame' ? 10 : 30;
  const from = z.center;
  const foe = ctx.s.creatures
    .filter((c) => c.side !== caster.side && !c.dead && !c.structure && c.mapId === z.mapId)
    .sort(
      (a, b) => distanceFeet(from, a.pos) - distanceFeet(from, b.pos) || a.id.localeCompare(b.id),
    )[0];
  if (foe) {
    // Case par case vers la cible, sans dépasser la portée du mouvement.
    let at = { x: from.x, y: from.y };
    for (;;) {
      const next = {
        x: at.x + Math.sign(foe.pos.x - at.x),
        y: at.y + Math.sign(foe.pos.y - at.y),
      };
      if (next.x === at.x && next.y === at.y) break;
      if (distanceFeet(from, { ...next, layer: 0 }) > reach) break;
      at = next;
    }
    moveZone(z, at);
  }
  ctx.events.push({
    type: 'spellCast',
    creatureId: caster.id,
    spellId,
    cells: z.cells,
    targetIds: [],
  });
  log(ctx, 'info', `${caster.name} maintient ${ZONE_NAMES[z.kind]}.`);
  burnZone(ctx, z);
}

function moveZone(z: Zone, to: P): void {
  z.center = { x: to.x, y: to.y, layer: 0 };
  z.cells =
    z.kind === 'flame'
      ? [{ x: to.x, y: to.y, layer: 0 }]
      : burstRadiusColumns(to, 10).map((k): Pos => ({ x: k.x, y: k.y, layer: 0 }));
}

/** Fin du tour du lanceur : une zone maintenue qui ne l'a pas été ce round-ci disparaît. */
export function zonesAtTurnEnd(ctx: Ctx, c: Creature): void {
  const round = ctx.s.combat?.round ?? 0;
  const gone = ctx.s.zones.filter(
    (z) => z.casterId === c.id && z.sustainedRound !== undefined && z.sustainedRound < round,
  );
  if (gone.length === 0) return;
  ctx.s.zones = ctx.s.zones.filter((z) => !gone.includes(z));
  for (const z of gone)
    log(ctx, 'info', `${ZONE_NAMES[z.kind]} : plus maintenu, le sort prend fin.`);
}

/** Le mur qu'un sort dresse : cases en travers de la visée, à partir de la case choisie. */
export function wallColumns(from: P, at: P, cells: number, turned = false): P[] {
  const across = Math.abs(at.x - from.x) >= Math.abs(at.y - from.y);
  // Visée surtout en x : le mur suit y (et l'inverse) ; « tourné » : le contraire.
  const alongY = across !== turned;
  const out: P[] = [{ x: at.x, y: at.y }];
  for (let i = 1; out.length < cells; i++) {
    out.push(alongY ? { x: at.x, y: at.y + i } : { x: at.x + i, y: at.y });
    if (out.length < cells) out.push(alongY ? { x: at.x, y: at.y - i } : { x: at.x - i, y: at.y });
  }
  return out;
}

/**
 * Cases où le mur se dresse vraiment. Épines et pierre demandent un espace libre d'un seul tenant :
 * le mur s'arrête de chaque côté au premier obstacle.
 */
export function raisedColumns(
  s: GameState,
  world: World,
  mapId: string,
  columns: readonly P[],
  open: boolean,
): P[] {
  const index = world.maps[mapId];
  if (!index) return [];
  const free = (p: P): boolean => {
    const cell = index.cellsAt(p.x, p.y).find((c) => c.walkable);
    if (!cell) return false;
    return !open || !occupant(s, mapId, { x: p.x, y: p.y, layer: cell.layer });
  };
  const first = columns[0];
  if (!first || !free(first)) return [];
  if (!open) return columns.filter(free);
  const out: P[] = [first];
  // Les colonnes alternent d'un côté puis de l'autre.
  for (const side of [1, 2]) {
    for (let i = side; i < columns.length; i += 2) {
      const p = columns[i];
      if (!p || !free(p)) break;
      out.push(p);
    }
  }
  return out;
}
