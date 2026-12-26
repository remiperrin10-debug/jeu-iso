/**
 * Lot 8, étape 2 : Chercher, Se cacher, Être furtif (Player Core p. 236, 250, 418) et la fin
 * de la discrétion.
 *
 *  - Se cacher (1 action) : avec un abri (standard ou important) ou en étant masqué ou hors de
 *    vue d'un observateur, test de Discrétion contre son DD de Perception : réussite, caché.
 *  - Être furtif (1 action) : Marcher à la moitié de sa Vitesse ; face à chaque observateur dont on
 *    était caché ou non détecté au départ : sans abri ni camouflage à l'arrivée, on est observé ;
 *    sinon test de Discrétion (+2 / +4 d'abri) : réussite, non détecté ; échec, caché ; échec
 *    critique, observé (caché si l'observateur ne peut pas voir la case : dans le noir).
 *  - Chercher (1 action) : explosion de 15 ft centrée sur une case en vue (hypothèse : la forme en
 *    cône de 30 ft n'est pas proposée) ; test de Perception contre le DD de Discrétion de chaque
 *    créature cachée ou non détectée : réussite critique, observée (cachée si on ne peut pas la
 *    voir) ; réussite, non détectée → cachée, cachée → observée.
 *  - On reste caché tant qu'on ne fait rien d'autre que Se cacher, Être furtif ou Faire un pas ;
 *    une Frappe garde l'avantage (cible prise au dépourvu) puis révèle l'attaquant.
 *
 * Hypothèse : les jets sont visibles du joueur (le MJ les ferait en secret) ; on sait donc si son
 * personnage est caché.
 */
import { d20For } from './heroPowers2.ts';
import { perceptionBonus, perceptionStatusPenalty } from './conditions.ts';
import { hasEffect } from './flags.ts';
import { degreeOf } from '../rules/checks.ts';
import type { Degree } from '../rules/checks.ts';
import { canAct, coverBetween, coverOnLine, distanceFeet, mapOf, zOf } from '../rules/geometry.ts';
import type { Pos } from '../grid/types.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import {
  canPerceive,
  detectionOf,
  dropStealth,
  knowsWhere,
  perceptionDc,
  setStealth,
  stealthCover,
  stealthDc,
  stealthModifier,
} from '../vision/detection.ts';
import { SEEN_NONE, sees } from '../vision/view.ts';
import type { Ctx } from './core.ts';
import { fail, log, occupant, templateOf } from './core.ts';

/** Rayon de l'explosion de Chercher. */
export const SEEK_RADIUS_FEET = 15;

/** Intentions qui laissent la créature cachée (les autres la révèlent). */
const QUIET = new Set<Intent['type']>([
  'hide',
  'sneak',
  'step',
  'endTurn',
  'endMinion',
  'engage',
  'react',
  'seek',
]);

/** Observateurs qui comptent : le camp adverse, vivant, sur la carte (pas les ouvrages). */
export function observersOf(ctx: Pick<Ctx, 's'>, c: Creature): Creature[] {
  return ctx.s.creatures.filter(
    (o) => o.side !== c.side && o.mapId === c.mapId && !o.dead && !o.structure && o.id !== c.id,
  );
}

/** Un d20 + modificateur, comparé à plusieurs DD. */
function rollAgainst(ctx: Ctx, c: Creature, modifier: number): { natural: number; total: number } {
  const natural = d20For(ctx, c, 'act');
  return { natural, total: natural + modifier };
}

function degreeAgainst(r: { natural: number; total: number }, dc: number): Degree {
  return degreeOf(r.total, dc, r.natural);
}

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

/** Se cacher. */
export function hide(ctx: Ctx, c: Creature): void {
  const observers = observersOf(ctx, c).filter(canPerceive);
  const eligible = observers.filter((o) => stealthCover(ctx.s, ctx.world, o, c));
  if (eligible.length === 0)
    fail('not_allowed', 'Pour se cacher, il faut un abri ou être masqué (pénombre, hors de vue).');
  const mod = stealthModifier(ctx.world, c);
  const r = rollAgainst(ctx, c, mod);
  let won = 0;
  for (const o of eligible) {
    const before = detectionOf(ctx.s, ctx.world, o, c);
    const degree = degreeAgainst(r, perceptionDc(ctx.world, o));
    if (degree === 'success' || degree === 'critSuccess') {
      if (before !== 'undetected' && before !== 'unnoticed') setStealth(c, o.id, 'hidden');
      won++;
    }
  }
  // Le journal ne nomme pas les adversaires : certains peuvent être hors de vue du joueur.
  log(
    ctx,
    'roll',
    `${c.name} se cache : Discrétion d20 ${r.natural} ${signed(mod)} = ${r.total} — caché de ${won} adversaire(s) sur ${eligible.length}.`,
  );
  const rest = observers.length - eligible.length;
  if (rest > 0)
    log(ctx, 'info', `${rest} adversaire(s) le voient sans obstacle : il reste observé.`);
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Se cache' });
}

/**
 * Être furtif, après le déplacement : `before` donne, pour chaque observateur, l'état au départ.
 * Bonus d'abri : celui de la case d'arrivée (hypothèse : l'abri « tout au long » du trajet n'est
 * pas vérifié case par case).
 */
export function sneakResolve(ctx: Ctx, c: Creature, before: Map<string, string>): void {
  const mod = stealthModifier(ctx.world, c);
  const r = rollAgainst(ctx, c, mod);
  const count = { undetected: 0, hidden: 0, seen: 0 };
  for (const o of observersOf(ctx, c)) {
    const start = before.get(o.id);
    if (!canPerceive(o)) continue;
    if (start !== 'hidden' && start !== 'undetected' && start !== 'unnoticed') {
      dropStealth(c, o.id);
      continue;
    }
    if (!stealthCover(ctx.s, ctx.world, o, c)) {
      dropStealth(c, o.id);
      count.seen++;
      continue;
    }
    const cover = coverBetween(ctx.s, ctx.world, o, c);
    const bonus = cover === 'greater' ? 4 : cover === 'standard' ? 2 : 0;
    const dc = perceptionDc(ctx.world, o);
    let degree = degreeOf(r.total + bonus, dc, r.natural);
    const cantSee = sees(ctx.s, ctx.world, o, c) === SEEN_NONE;
    if (degree === 'critFailure' && cantSee) degree = 'failure';
    if (degree === 'success' || degree === 'critSuccess') {
      setStealth(c, o.id, start === 'unnoticed' ? 'unnoticed' : 'undetected');
      count.undetected++;
    } else if (degree === 'failure') {
      setStealth(c, o.id, 'hidden');
      count.hidden++;
    } else {
      dropStealth(c, o.id);
      count.seen++;
    }
  }
  const parts = [
    count.undetected ? `non détecté de ${count.undetected}` : '',
    count.hidden ? `caché de ${count.hidden}` : '',
    count.seen ? `repéré par ${count.seen}` : '',
  ].filter(Boolean);
  log(
    ctx,
    'roll',
    `${c.name} est furtif : Discrétion d20 ${r.natural} ${signed(mod)} = ${r.total}${parts.length ? ` — ${parts.join(', ')} adversaire(s)` : ''}.`,
  );
}

/** État de départ d'Être furtif, face à chaque observateur. */
export function sneakStart(ctx: Ctx, c: Creature): Map<string, string> {
  const out = new Map<string, string>();
  for (const o of observersOf(ctx, c)) out.set(o.id, detectionOf(ctx.s, ctx.world, o, c));
  return out;
}

/** Chercher. */
export function seek(ctx: Ctx, c: Creature, intent: Extract<Intent, { type: 'seek' }>): void {
  const index = mapOf(ctx.world, c);
  const cell =
    index.cellAtPos(intent.point) ?? index.cellsAt(intent.point.x, intent.point.y)[0] ?? null;
  if (!cell) fail('unknown_cell', 'Case inexistante.');
  const own = cell.x === c.pos.x && cell.y === c.pos.y;
  if (
    !own &&
    coverOnLine(ctx.s, ctx.world, c.mapId, c.pos, zOf(ctx.world, c), cell, cell.z, [c.id]) ===
      'blocked'
  )
    fail('no_line_of_sight', 'Cette case n’est pas en vue.');
  const t = templateOf(ctx.world, c);
  // Lot 9, étape 4 : aveuglé, fasciné : malus de statut à la Perception.
  const mod = t.perception - perceptionStatusPenalty(c) + perceptionBonus(c);
  const r = rollAgainst(ctx, c, mod);
  const results: string[] = [];
  for (const o of ctx.s.creatures) {
    if (o.side === c.side || o.mapId !== c.mapId || o.dead || o.structure) continue;
    if (distanceFeet(o.pos, cell) > SEEK_RADIUS_FEET) continue;
    const before = detectionOf(ctx.s, ctx.world, c, o);
    if (before === 'observed' || before === 'concealed') continue;
    const dc = stealthDc(ctx.world, o);
    const degree = degreeAgainst(r, dc);
    const visible = sees(ctx.s, ctx.world, c, o) !== SEEN_NONE;
    if (degree === 'critSuccess' || (degree === 'success' && before === 'hidden')) {
      if (visible) dropStealth(o, c.id);
      else setStealth(o, c.id, 'hidden');
      results.push(`${o.name} : ${visible ? 'repéré' : 'localisé (caché)'}`);
    } else if (degree === 'success') {
      setStealth(o, c.id, 'hidden');
      results.push(`${o.name} : localisé (caché)`);
    }
  }
  log(
    ctx,
    'roll',
    `${c.name} cherche (${SEEK_RADIUS_FEET} ft autour d’une case) : Perception d20 ${r.natural} ${signed(mod)} = ${r.total}${results.length ? ` — ${results.join(' ; ')}` : ' — rien de nouveau'}.`,
  );
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Cherche' });
}

/** Après une action autre que discrète, la créature se révèle. */
export function revealAfter(ctx: Ctx, intent: Intent): void {
  if (QUIET.has(intent.type) || !('creatureId' in intent)) return;
  const c = ctx.s.creatures.find((x) => x.id === intent.creatureId);
  if (!c?.stealth) return;
  // Lot 10, étape 2 : invisible, elle reste non détectée (ou cachée) : il faut la Chercher.
  if (hasEffect(c, 'invisible')) return;
  dropStealth(c);
  if (canAct(c)) log(ctx, 'info', `${c.name} n’est plus caché.`);
}

/**
 * Fin de la discrétion qui ne tient plus : l'observateur voit la créature sans abri ni
 * camouflage, ou il est mort. Appelé après chaque action.
 */
export function refreshStealth(ctx: Ctx): void {
  for (const c of ctx.s.creatures) {
    if (!c.stealth) continue;
    if (c.dead) {
      dropStealth(c);
      continue;
    }
    for (const id of Object.keys(c.stealth)) {
      const o = ctx.s.creatures.find((x) => x.id === id);
      if (!o || o.dead || o.mapId !== c.mapId) {
        dropStealth(c, id);
        continue;
      }
      if (!stealthCover(ctx.s, ctx.world, o, c)) dropStealth(c, id);
    }
  }
}

/**
 * Début de combat : Éviter d'être remarqué (initiative en Discrétion). Face à chaque adversaire
 * dont le DD de Perception est battu, et qui ne la voit pas sans obstacle, la créature commence
 * inaperçue.
 */
export function avoidNoticeAtStart(
  ctx: Ctx,
  participants: Creature[],
  totals: Record<string, number>,
  skills: Record<string, 'perception' | 'stealth'>,
): void {
  for (const c of participants) {
    dropStealth(c);
    if (skills[c.id] !== 'stealth') continue;
    const total = totals[c.id] ?? 0;
    const won: string[] = [];
    for (const o of participants) {
      if (o.side === c.side || !canPerceive(o)) continue;
      if (!stealthCover(ctx.s, ctx.world, o, c)) continue;
      if (total > perceptionDc(ctx.world, o)) {
        setStealth(c, o.id, 'unnoticed');
        won.push(o.name);
      }
    }
    if (won.length > 0)
      log(ctx, 'info', `${c.name} passe inaperçu de ${won.join(', ')} (Éviter d’être remarqué).`);
  }
}

/** Fin du combat : plus de discrétion à suivre. */
export function clearAllStealth(ctx: Ctx): void {
  for (const c of ctx.s.creatures) if (c.stealth) dropStealth(c);
}

/**
 * Lot 8, étape 2 : occupant d'une case tel que le connaît `who` (une créature non détectée n'y
 * est pas, pour lui). Sert aux aperçus de déplacement du joueur et aux chemins de l'IA.
 */
export function knownOccupant(
  s: GameState,
  world: World,
  who: Creature,
  p: Pos,
): Creature | undefined {
  const o = occupant(s, who.mapId, p, who.id);
  if (!o || o.structure || o.side === who.side) return o;
  return knowsWhere(detectionOf(s, world, who, o)) ? o : undefined;
}

/** Comme blocksMovement, mais seulement pour ce que `mover` sait être là. */
export function blocksMovementKnown(s: GameState, world: World, mover: Creature, p: Pos): boolean {
  const o = knownOccupant(s, world, mover, p);
  if (!o) return false;
  // Lot 12 : un volant passe au-dessus des ouvrages (pas d'une porte fermée).
  if (o.structure && o.structure !== 'door' && templateOf(world, mover).fly) return false;
  return o.side !== mover.side || !!o.structure;
}
