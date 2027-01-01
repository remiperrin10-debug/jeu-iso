/**
 * Lucien, l'Escamoteur (demande de Rémi, 01/01/2027) : l'épée courte dans une main, l'arbalète de poing
 * dans l'autre. Inventions du jeu, à partir de la Double taille du guerrier (Double Slice, Player Core) :
 *
 *  - Lame et carreau, 2 actions : une Frappe d'épée, puis un tir, sur la même cible ou sur une autre ;
 *    le malus d'attaques multiples ne vient qu'après les deux, et le tir ne le découvre pas ;
 *  - Tour de main : au début de son tour, l'arbalète est rechargée, sans action ni main libre.
 */
import { weaponById } from '../data/items.ts';
import { attacksOf } from '../inventory/hands.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import {
  evaluateStrike,
  fail,
  getCreature,
  log,
  needsReload,
  performStrike,
  templateOf,
} from './core.ts';
import { cryOnce } from './heroPowers4.ts';

/** Sa lame et son arbalète, s'il les a en main. */
export function twinArms(world: World, c: Creature): { blade: string; bolt: string } | null {
  if (!templateOf(world, c).abilities.twinShot) return null;
  const arms = attacksOf(world, c).map((a) => weaponById(a.weaponId));
  const blade = arms.find((w) => w.kind === 'melee' && w.category !== 'unarmed' && w.hands === 1);
  const bolt = arms.find((w) => w.group === 'crossbow' && w.hands === 1);
  return blade && bolt ? { blade: blade.id, bolt: bolt.id } : null;
}

/** Pourquoi c'est impossible (cibles déjà choisies comprises : la lame, puis le carreau), ou null. */
export function twinProblem(
  s: GameState,
  world: World,
  c: Creature,
  targets: readonly string[],
): string | null {
  const arms = twinArms(world, c);
  if (!arms) return 'Il faut une lame dans une main et l’arbalète de poing dans l’autre.';
  if (s.combat?.flourishUsed) return 'Une seule action de déluge par tour.';
  if (needsReload(c, arms.bolt)) return 'L’arbalète est à recharger.';
  for (const [i, id] of targets.entries()) {
    const t = s.creatures.find((x) => x.id === id);
    if (!t) return 'Cible inconnue.';
    const ev = evaluateStrike(s, world, c, t, i === 0 ? arms.blade : arms.bolt);
    if (!ev.possible) return ev.reason ?? 'Cible impossible.';
  }
  return null;
}

export function twinStrike(ctx: Ctx, c: Creature, targetIds: readonly string[]): void {
  const { s, world } = ctx;
  const combat = s.combat;
  const arms = twinArms(world, c);
  const why = twinProblem(s, world, c, targetIds);
  if (why || !arms || !combat) fail('not_allowed', why ?? 'Impossible.');
  if (targetIds.length !== 2)
    fail('invalid_target', 'Une cible pour la lame, une pour le carreau.');
  combat.flourishUsed = true;
  cryOnce(ctx, c, 'La lame, c’est juste pour distraire.');
  log(ctx, 'info', `${c.name} : lame et carreau.`);
  const before = combat.attacksThisTurn;
  let made = 0;
  for (const [i, id] of targetIds.entries()) {
    const weaponId = i === 0 ? arms.blade : arms.bolt;
    let t: Creature | undefined = getCreature(s, id);
    combat.attacksThisTurn = before;
    // Celui que visait le carreau est déjà tombé : il part vers le plus proche.
    if (t.dead || t.unconscious) t = i === 1 ? nextMark(s, world, c, weaponId) : undefined;
    if (!t || !canAct(c) || !evaluateStrike(s, world, c, t, weaponId).possible) continue;
    performStrike(ctx, c, t, weaponId);
    made += 1;
  }
  combat.attacksThisTurn = before + made;
}

const nextMark = (
  s: GameState,
  world: World,
  c: Creature,
  weaponId: string,
): Creature | undefined =>
  s.creatures
    .filter(
      (x) =>
        x.side !== c.side &&
        !x.structure &&
        !x.dead &&
        !x.unconscious &&
        x.mapId === c.mapId &&
        evaluateStrike(s, world, c, x, weaponId).possible,
    )
    .sort(
      (a, b) =>
        Math.hypot(a.pos.x - c.pos.x, a.pos.y - c.pos.y) -
        Math.hypot(b.pos.x - c.pos.x, b.pos.y - c.pos.y),
    )[0];

/** Début de son tour : l'arbalète est déjà chargée. */
export function sleightOfHand(ctx: Ctx, c: Creature): void {
  if (!templateOf(ctx.world, c).abilities.sleightReload || !canAct(c)) return;
  const empty = (c.unloaded ?? []).filter((id) => c.held.includes(id));
  if (empty.length === 0) return;
  c.unloaded = (c.unloaded ?? []).filter((id) => !empty.includes(id));
  log(ctx, 'info', `Tour de main : ${c.name} a rechargé, et personne n’a rien vu.`);
}
