/**
 * Boucliers spirituels (Shields of the Spirit, Player Core 2 p. 255), le sort de dévotion d'Aldis en
 * Challenger, où rien ne soigne : 1 action, elle lève son bouclier ; jusqu'à son prochain tour, et tant
 * qu'il reste levé, ses alliés à 15 ft gagnent +1 de statut à la CA, et un ennemi qui en attaque un
 * subit 1d4 dégâts d'esprit, même s'il le rate (+1d4 tous les 2 rangs).
 * Hypothèse du jeu : seulement contre les Frappes ; un ouvrage n'est pas un allié.
 */
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { adjustDamage, applyDamage, log, rollDice } from './core.ts';
import { addEffect } from './effects.ts';

const AURA_FEET = 15;

/** Qui protège cette créature de ses boucliers spirituels, et de combien de d4. */
export function spiritGuard(s: GameState, target: Creature): { by: Creature; dice: number } | null {
  if (target.structure) return null;
  for (const c of s.creatures) {
    if (c.id === target.id || c.side !== target.side || c.mapId !== target.mapId) continue;
    if (c.dead || c.hp <= 0 || !c.shieldRaised) continue;
    const e = (c.effects ?? []).find((x) => x.kind === 'spiritShields');
    if (e && distanceFeet(c.pos, target.pos) <= AURA_FEET) return { by: c, dice: e.value };
  }
  return null;
}

export function raiseSpirits(ctx: Ctx, c: Creature, rank: number): void {
  c.shieldRaised = true;
  addEffect(ctx, c, {
    kind: 'spiritShields',
    value: 1 + Math.floor((rank - 1) / 2),
    label: 'Boucliers spirituels',
    sourceId: c.id,
    endsRound: (ctx.s.combat?.round ?? 0) + 1,
  });
  log(ctx, 'info', `${c.name} lève son bouclier ; des boucliers d’esprit entourent ses alliés.`);
}

/** Après une Frappe d'un ennemi sur un allié protégé : l'esprit le brûle. */
export function spiritBacklash(ctx: Ctx, attacker: Creature, target: Creature): void {
  if (attacker.dead || attacker.structure || attacker.side === target.side) return;
  const guard = spiritGuard(ctx.s, target);
  if (!guard) return;
  const amount = adjustDamage(ctx, attacker, rollDice(ctx, guard.dice, 4).total, 'spirit');
  if (amount <= 0) return;
  log(ctx, 'damage', `Boucliers spirituels de ${guard.by.name} : ${amount} à ${attacker.name}.`);
  applyDamage(ctx, attacker, amount, false, 0, 'spirit');
}
