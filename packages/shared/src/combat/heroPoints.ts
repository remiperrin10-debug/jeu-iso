/**
 * Lot 9, étape 2 : points d'héroïsme (Player Core p. 413).
 *
 * - Chaque héros en a 1 au départ, 3 au plus ; +1 par vague repoussée (survie) ou par étape de
 *   quête réussie (campagne) — choix de jeu à la place de « par séance ».
 * - Dépenser 1 point : relancer un jet (fortune) et garder le second résultat. Le jeu le propose
 *   après un jet raté du héros (attaque, sauvegarde, compétence), par la fenêtre des réactions.
 * - Rétablissement héroïque : quand l'état mourant augmenterait (ou au début de son tour s'il est
 *   mourant), dépenser tous ses points (au moins 1) : plus mourant, stabilisé à 0 PV, sans
 *   gagner l'état blessé.
 */
import type { Degree } from '../rules/checks.ts';
import { DEGREE_LABELS } from '../rules/checks.ts';
import type { Creature } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { decide, log } from './core.ts';
import { moduleOn } from '../road/foeConvoy.ts';

export const HERO_POINTS_MAX = 3;

/** Les héros joués par les joueurs (pas les gardes, les créatures convoquées ni les ouvrages). */
export function heroPointsEligible(c: Creature): boolean {
  return c.side === 'party' && !c.noFate && !c.summon && !c.npcAlly && !c.structure;
}

/** Points d'héroïsme d'un héros (1 tant qu'il n'en a jamais dépensé ni gagné). */
export function heroPointsOf(c: Creature): number {
  return heroPointsEligible(c) ? (c.heroPoints ?? 1) : 0;
}

/** +1 point (3 au plus) à chaque héros vivant. */
export function gainHeroPoints(ctx: Ctx, why: string): void {
  const names: string[] = [];
  for (const c of ctx.s.creatures) {
    if (!heroPointsEligible(c) || c.dead) continue;
    const n = heroPointsOf(c);
    if (n >= HERO_POINTS_MAX) continue;
    c.heroPoints = n + 1;
    names.push(c.name);
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: '+1 point d’héroïsme' });
  }
  if (names.length > 0) log(ctx, 'info', `Point d’héroïsme (${why}) : ${names.join(', ')}.`);
}

/**
 * Après un jet raté d'un héros : propose de dépenser 1 point pour relancer. `first` décrit le
 * premier jet (« d20 7 +7 = 14 contre 18 »). Renvoie true si le héros relance.
 */
export function offerReroll(
  ctx: Ctx,
  c: Creature,
  what: string,
  first: string,
  degree: Degree,
): boolean {
  const points = moduleOn(ctx.s, 'doom') ? 0 : heroPointsOf(c);
  if (points < 1 || c.dead || c.reactions.heroPoint === false) return false;
  if (degree !== 'failure' && degree !== 'critFailure') return false;
  // Une seule question par action : deux flèches ratées n'ouvrent pas deux fenêtres.
  ctx.askedReroll ??= new Set();
  if (ctx.askedReroll.has(c.id)) return false;
  ctx.askedReroll.add(c.id);
  const yes = decide(ctx, {
    creatureId: c.id,
    reaction: 'heroPoint',
    title: `Point d’héroïsme (${points} restant${points > 1 ? 's' : ''})`,
    text: `${c.name} — ${what} : ${first} → ${DEGREE_LABELS[degree]}. Relancer ? (il faudra garder le second jet)`,
    defaultYes: false,
  });
  if (!yes) return false;
  c.heroPoints = points - 1;
  ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Point d’héroïsme' });
  log(
    ctx,
    'reaction',
    `${c.name} dépense un point d’héroïsme et relance (${what} : ${first} → ${DEGREE_LABELS[degree]}).`,
  );
  return true;
}

/**
 * Rétablissement héroïque : `wouldDie` quand l'état mourant atteindrait la mort. Renvoie true si
 * le héros dépense tous ses points (il n'est plus mourant, stabilisé à 0 PV, sans blessé de plus).
 */
export function offerHeroicRecovery(
  ctx: Ctx,
  c: Creature,
  dyingAfter: number,
  wouldDie: boolean,
): boolean {
  const points = heroPointsOf(c);
  if (points < 1 || c.dead) return false;
  const yes = decide(ctx, {
    creatureId: c.id,
    reaction: 'heroPoint',
    title: `Rétablissement héroïque (${points} point${points > 1 ? 's' : ''})`,
    text: wouldDie
      ? `${c.name} va mourir (mourant ${dyingAfter}). Dépenser tous ses points d’héroïsme pour se stabiliser à 0 PV ?`
      : `${c.name} serait mourant ${dyingAfter}. Dépenser tous ses points d’héroïsme pour se stabiliser à 0 PV (sans devenir blessé) ?`,
    defaultYes: wouldDie,
  });
  if (!yes) return false;
  c.heroPoints = 0;
  c.dying = 0;
  c.hp = 0;
  ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Rétablissement héroïque' });
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Stabilisé (héroïsme)' });
  log(
    ctx,
    'reaction',
    `${c.name} dépense ${points} point${points > 1 ? 's' : ''} d’héroïsme : plus mourant, stabilisé à 0 PV (inconscient).`,
  );
  return true;
}
