/**
 * Rogue Riders : ce que l'ordre du pilote change pour ceux qui sont à bord.
 *
 * Aborder un véhicule lancé demande un jet d'Acrobaties ou d'Athlétisme contre sa CA (GM Core
 * p. 212). À l'allure normale, le jeu s'en passe ; quand le convoi louvoie, le jet revient, pour tout
 * le monde, au DD 18 (choix du jeu).
 */
import { atSpeed } from './speed.ts';
import type { ModifierPart } from '../combat/core.ts';
import { eventBonus } from '../survival/shop.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { pilotOfTemplate } from '../data/roadPilots.ts';
import type { Pilot } from '../data/roadPilots.ts';
import { onConvoy } from './layout.ts';
import { hasCard, hasFind } from './owned.ts';

export const BOARD_DC = 18;

/** Le talent de qui a donné l'ordre du round. */
const driverTalent = (s: GameState): Pilot => {
  const by = s.road?.order?.by;
  return pilotOfTemplate(s.creatures.find((c) => c.id === by)?.templateId);
};

/** DD des sauts d'un bord à l'autre, ce round-ci : 14, 18 ou 22 selon la qualité de l'ordre, puis la vitesse. */
export const weaveDc = (s: GameState): number => {
  const grade = s.road?.order?.kind === 'weave' ? s.road.order.grade : undefined;
  return atSpeed(s, BOARD_DC + (grade === 'strong' ? 4 : grade === 'weak' ? -4 : 0));
};

/** Ce que l'allure tenue donne aux nôtres sur le convoi, ce round-ci. */
export const heldBonus = (s: GameState): { attack: number; ac: number } =>
  isHeld(s) ? steadyGift(s, driverTalent(s)) : { attack: 0, ac: 0 };

/** « Tenir droit », talent, carte et tambour compris. */
export function steadyGift(s: GameState, p: Pilot): { attack: number; ac: number } {
  // Deux rounds de suite, ils ont compris l'allure : plus de bonus aux attaques.
  const stale = (s.road?.given ?? []).some(
    (o) => o.kind === 'steady' && o.round === (s.combat?.round ?? 0) - 1,
  );
  const { attack, ac } = p.steady ?? { attack: 1, ac: 0 };
  return {
    attack: (stale ? 0 : attack) + (hasFind(s, 'tambour') ? 1 : 0),
    ac: ac + (hasCard(s, 'mesure') ? 1 : 0),
  };
}

export const isWeaving = (s: GameState): boolean =>
  !!s.road && !!s.combat && s.road.weaving === s.combat.round;

/** Sauter de `from` à `to` demande-t-il un jet ? */
export const riskyLeap = (
  s: GameState,
  from: { x: number; y: number },
  to: { x: number; y: number },
): boolean => isWeaving(s) && onConvoy(from) !== onConvoy(to);

/** Sa meilleure façon de sauter. */
export function boardSkill(world: World, c: Creature): { label: string; bonus: number } {
  const acro = eventBonus(world, c, 'acrobatics');
  const ath = eventBonus(world, c, 'athletics');
  return acro >= ath ? { label: 'Acrobaties', bonus: acro } : { label: 'Athlétisme', bonus: ath };
}

/** Le pilote tient Grand-Mère bien droite, ce round-ci. */
export const isHeld = (s: GameState): boolean =>
  s.road?.step === 'chase' &&
  !!s.combat &&
  s.road.order?.kind === 'steady' &&
  s.road.order.round === s.combat.round;

/** Allure tenue : +2 de circonstance aux Réflexes des nôtres, sur le convoi. */
export const braced = (s: GameState, c: Creature): ModifierPart[] =>
  isHeld(s) && c.side === 'party' && onConvoy(c.pos) ? [{ label: 'allure tenue', value: 2 }] : [];
