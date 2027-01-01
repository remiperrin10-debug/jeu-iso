/**
 * Garance, Capitaine (01/01/2027, survival/heroes5.ts) : elle sonne la charge. Invention du jeu. Son
 * cheval vit dans road/steed.ts.
 */
import { canAct, distanceFeet } from '../rules/geometry.ts';
import { hasKit, hasTrait, hasVariant } from '../survival/heroes.ts';
import type { Creature, GameState } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { HORN_LABEL, fail, log } from './core.ts';
import { addEffect } from './effects.ts';

/** Ceux qui l'entendent. */
export const hornRange = (s: GameState): number => (hasVariant(s, 'garance', 'a') ? 15 : 60);
export const hornBonus = (s: GameState): number => (hasVariant(s, 'garance', 'a') ? 2 : 1);
export const hornRounds = (s: GameState): number => (hasTrait(s, 'poumons') ? 3 : 2);
/** Le premier round, son cor fêlé ne lui coûte rien. */
export const hornCost = (s: GameState): number => ((s.combat?.round ?? 1) <= 1 ? 0 : 1);

/** Pourquoi elle ne peut pas sonner maintenant, ou null. */
export function hornProblem(s: GameState): string | null {
  if (!hasKit(s, 'garance') || !s.combat) return 'Pas de charge à sonner.';
  if (s.road?.steedDown) return 'Tocsin est à terre : le cœur n’y est pas.';
  return (s.survival?.horn ?? 0) < (hasTrait(s, 'second-appel') ? 2 : 1)
    ? null
    : 'Déjà sonnée pendant ce combat.';
}

/** Les vôtres qu'elle entraîne. */
export function hornTargets(s: GameState): Creature[] {
  const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
  if (!hero) return [];
  return s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      !c.structure &&
      !c.mount &&
      c.mapId === hero.mapId &&
      canAct(c) &&
      (c.id !== hero.id || !hasVariant(s, 'garance', 'b')) &&
      distanceFeet(c.pos, hero.pos) <= hornRange(s),
  );
}

export function soundHorn(ctx: Ctx, hero: Creature): void {
  const s = ctx.s;
  const run = s.survival;
  const problem = hornProblem(s);
  if (problem || !run || !s.combat || hero.id !== run.heroId)
    fail('not_allowed', problem ?? `${hero.name} n’a pas de cor.`);
  run.horn = (run.horn ?? 0) + 1;
  const all = hornTargets(s);
  const temp = (hasVariant(s, 'garance', 'b') ? 8 : 0) + (hasTrait(s, 'exemple') ? 5 : 0);
  for (const c of all) {
    addEffect(ctx, c, {
      kind: 'charge',
      value: hornBonus(s),
      label: HORN_LABEL,
      sourceId: hero.id,
      endsRound: s.combat.round + hornRounds(s),
    });
    if (temp > 0) c.tempHp = Math.max(c.tempHp, temp);
  }
  ctx.events.push({ type: 'shout', creatureId: hero.id, text: 'En avant !' });
  log(
    ctx,
    'info',
    `${hero.name} sonne la charge : +${hornBonus(s)} aux attaques et aux dégâts pendant ${hornRounds(s)} rounds${temp ? `, ${temp} PV temporaires` : ''} (${all.map((c) => c.name).join(', ') || 'personne n’entend'}).`,
  );
}
