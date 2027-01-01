/**
 * Combat à distance et armes de lancer (demande de Rémi, 26/12/2026).
 *
 *  - Posture à bout portant (Point Blank Stance, guerrier 1, Player Core p. 140) : pas de malus de
 *    salve ; avec une arme sans salve, +2 de circonstance aux dégâts dans le premier facteur de portée.
 *  - Double tir (Double Shot, guerrier 4, p. 143) : 2 actions, déluge : une Frappe contre deux cibles
 *    différentes, à −2 ; le malus d'attaques multiples n'augmente qu'après les deux.
 *  - Triple tir (Triple Shot, guerrier 6, p. 145) : le Double tir peut viser deux fois la même cible,
 *    ou devenir trois Frappes pour 3 actions, à −4.
 *  - Lanceur enragé (Raging Thrower, barbare 1, Player Core 2 p. 77) : les dégâts de la rage valent
 *    aussi pour une arme lancée (core.ts, damageParts).
 *  - Rune de retour (GM Core p. 238) : l'arme lancée revient en main.
 *  - Bandoulière du lanceur (Treasure Vault p. 146) : voir runes.ts et recallThrown.
 */
import { weaponById } from '../data/items.ts';
import { weaponRunesOf } from '../data/runes.ts';
import { attacksOf } from '../inventory/hands.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { needsReload } from './core.ts';
import type { Ctx } from './core.ts';
import {
  evaluateStrike,
  fail,
  getCreature,
  log,
  performStrike,
  templateOf,
  tryReactiveStrikes,
} from './core.ts';
import { canAct } from '../rules/geometry.ts';
import { takeDreadStance } from './pathPowers.ts';
import { addEffect } from './effects.ts';

export const RETURNING = 'rune-retour';
export const STANCE_LABEL = 'Posture à bout portant';

export const inStance = (c: Creature): boolean =>
  (c.effects ?? []).some(
    (e) => e.kind === 'pointBlank' || e.kind === 'tigerStance' || e.kind === 'dreadStance',
  );

/** L'arme lancée revient-elle dans la main (dagues de Grisk, rune de retour) ? */
export function comesBack(world: World, c: Creature, weaponId: string): boolean {
  return (
    !!weaponById(weaponId).shelf ||
    !!templateOf(world, c).abilities.thrownReturns ||
    weaponRunesOf(c, weaponId).property.includes(RETURNING)
  );
}

/** Une arme à distance tenue, prête à tirer plusieurs fois (rechargement 0) : un arc, pas un javelot. */
const steadyBow = (weaponId: string): boolean => {
  const w = weaponById(weaponId);
  return w.kind === 'ranged' && !w.reload && !w.thrown;
};

/** Malus de chaque tir. */
export const shotPenalty = (n: number): number => (n >= 3 ? -4 : -2);

/** Pourquoi ce tir multiple est impossible (cibles déjà choisies comprises), ou null. */
export function multishotProblem(
  s: GameState,
  world: World,
  c: Creature,
  weaponId: string,
  count: number,
  targets: readonly string[],
): string | null {
  const a = templateOf(world, c).abilities;
  if (!a.doubleShot || (count === 3 && !a.tripleShot)) return 'Il ne connaît pas ce tir.';
  if (s.combat?.flourishUsed) return 'Une seule action de déluge par tour.';
  if (!attacksOf(world, c).some((x) => x.weaponId === weaponId) || !steadyBow(weaponId))
    return 'Il faut un arc en main.';
  if (!a.tripleShot && new Set(targets).size < targets.length)
    return 'Deux cibles différentes (jusqu’au niveau 6).';
  for (const id of targets) {
    const t = s.creatures.find((x) => x.id === id);
    if (!t) return 'Cible inconnue.';
    const ev = evaluateStrike(s, world, c, t, weaponId, { penalty: shotPenalty(count) });
    if (!ev.possible) return ev.reason ?? 'Cible impossible.';
  }
  return null;
}

export function multishot(
  ctx: Ctx,
  intent: Extract<Intent, { type: 'multishot' }>,
  spend: (n: number) => void,
): void {
  const c = getCreature(ctx.s, intent.creatureId);
  const combat = ctx.s.combat;
  const n = intent.targetIds.length;
  if (!combat) return;
  if (n !== 2 && n !== 3) fail('invalid_target', 'Deux ou trois tirs.');
  if (combat.actionsLeft < n) fail('no_actions_left', `Il faut ${n} actions.`);
  const why = multishotProblem(ctx.s, ctx.world, c, intent.weaponId, n, intent.targetIds);
  if (why) fail('not_allowed', why);
  spend(n);
  combat.flourishUsed = true;
  log(ctx, 'info', `${c.name} : ${n === 3 ? 'Triple tir' : 'Double tir'}.`);
  const penalty = shotPenalty(n);
  // Le malus d'attaques multiples reste celui d'avant pour tous les tirs.
  const before = combat.attacksThisTurn;
  let shots = 0;
  for (const id of intent.targetIds) {
    const t = getCreature(ctx.s, id);
    if (t.dead || !canAct(c)) continue;
    combat.attacksThisTurn = before;
    if (!evaluateStrike(ctx.s, ctx.world, c, t, intent.weaponId, { penalty }).possible) continue;
    if (!tryReactiveStrikes(ctx, c, 'tire à distance à son contact')) break;
    performStrike(ctx, c, t, intent.weaponId, { penalty });
    shots += 1;
  }
  combat.attacksThisTurn = before + shots;
}

export function stanceProblem(world: World, c: Creature): string | null {
  const a = templateOf(world, c).abilities;
  if (!a.pointBlank && !a.tigerStance && !a.dreadStance) return 'Il ne connaît pas cette posture.';
  if (inStance(c)) return 'Déjà dans cette posture';
  if (a.tigerStance || a.dreadStance) return null;
  return attacksOf(world, c).some((a) => weaponById(a.weaponId).kind === 'ranged')
    ? null
    : 'Il faut une arme à distance en main';
}

/** Entrer dans la posture : elle dure jusqu'à la fin du combat (ou jusqu'à ce qu'il tombe). */
export function takeStance(ctx: Ctx, c: Creature): void {
  const why = stanceProblem(ctx.world, c);
  if (why) fail('not_allowed', why);
  if (templateOf(ctx.world, c).abilities.tigerStance) {
    addEffect(ctx, c, { kind: 'tigerStance', value: 0, label: 'Posture du tigre' });
    log(ctx, 'info', `${c.name} prend la Posture du tigre.`);
    return;
  }
  if (templateOf(ctx.world, c).abilities.dreadStance) return takeDreadStance(ctx, c);
  addEffect(ctx, c, { kind: 'pointBlank', value: 0, label: STANCE_LABEL });
  log(ctx, 'info', `${c.name} se met en posture à bout portant.`);
}

/** Recharger sans tirer (Interagir). */
export function reloadWeapon(ctx: Ctx, c: Creature, weaponId: string): void {
  if (!needsReload(c, weaponId)) fail('not_allowed', 'L’arme est déjà chargée.');
  if (!attacksOf(ctx.world, c).some((a) => a.weaponId === weaponId))
    fail('not_allowed', 'Il faut l’arme en main.');
  c.unloaded = (c.unloaded ?? []).filter((w) => w !== weaponId);
  log(ctx, 'info', `${c.name} recharge (${weaponById(weaponId).name}).`);
}

/** Bandoulière du lanceur : les armes de lancer à une main tombées au sol y retournent. */
export function recallThrown(ctx: Ctx, c: Creature): void {
  const back = (c.dropped ?? []).filter((d) => isThrowable(d.itemId));
  if (back.length === 0) fail('not_allowed', 'Aucune arme de lancer au sol.');
  c.dropped = (c.dropped ?? []).filter((d) => !back.includes(d));
  for (const d of back) {
    const e = c.inventory.find((x) => x.itemId === d.itemId);
    if (e) e.qty += 1;
    else c.inventory.push({ itemId: d.itemId, qty: 1 });
  }
}

export function isThrowable(weaponId: string): boolean {
  const w = weaponById(weaponId);
  return !!w.thrown && w.hands === 1;
}
