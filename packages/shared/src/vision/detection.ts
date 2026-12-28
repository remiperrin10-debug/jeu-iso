/**
 * Lot 8, étape 2 : détection des créatures (Player Core, « Detecting Creatures », p. 434-435).
 *
 * Pour un observateur, une créature est :
 *  - observée : vue nettement ;
 *  - masquée (concealed) : vue en lumière faible sans vision nocturne : test nu DD 5 pour la cibler ;
 *  - cachée (hidden) : l'observateur connaît sa case sans la voir (il l'entend) : test nu DD 11
 *    pour la cibler, et il est pris au dépourvu face à elle ;
 *  - non détectée (undetected) : il ne sait pas où elle est : il ne peut pas la cibler (il peut
 *    frapper une case au hasard), et il est pris au dépourvu face à elle ;
 *  - inaperçue (unnoticed) : il ignore même sa présence (non détectée, en plus).
 *
 * Sans état de discrétion particulier, la vue (vision/view.ts) décide ; une créature qu'on ne voit
 * pas est entendue, donc cachée, jusqu'à 60 ft (hypothèse), et non détectée au-delà.
 * Se cacher, Être furtif et Éviter d'être remarqué donnent un état propre à chaque observateur
 * (Creature.stealth), qui tient tant que la créature garde un abri (standard ou important) ou
 * reste masquée ou invisible pour cet observateur.
 */
import { profileOf, rawSkill } from '../data/wornOut.ts';
import { hasEffect, isBlinded, isDeafened, isFascinated, inMist } from '../combat/flags.ts';
import { hasArmorProperty } from '../data/runes.ts';
import { distanceFeet } from '../rules/geometry.ts';
import { coverBetween } from '../rules/geometry.ts';
import type { Creature, GameState, StealthState, World } from '../state/types.ts';
import { SEEN_CONCEALED, SEEN_NONE, sees } from './view.ts';

export type Awareness = 'observed' | 'concealed' | StealthState;

/** Portée de l'ouïe (hypothèse) : au-delà, une créature qu'on ne voit pas est non détectée. */
export const HEARING_FEET = 60;

export const AWARENESS_LABELS: Record<Awareness, string> = {
  observed: 'observé',
  concealed: 'masqué',
  hidden: 'caché',
  undetected: 'non détecté',
  unnoticed: 'inaperçu',
};

/** L'observateur perçoit-il quoi que ce soit (éveillé, conscient) ? */
export function canPerceive(c: Creature): boolean {
  return !c.dead && !c.unconscious && !c.asleep;
}

/**
 * La créature a-t-elle de quoi rester discrète face à cet observateur : abri standard ou
 * important, ou bien masquée ou hors de vue ?
 */
export function stealthCover(
  s: GameState,
  world: World,
  observer: Creature,
  target: Creature,
): boolean {
  const seen = sees(s, world, observer, target);
  if (seen === SEEN_NONE || seen === SEEN_CONCEALED) return true;
  const cover = coverBetween(s, world, observer, target);
  return cover === 'standard' || cover === 'greater' || cover === 'blocked';
}

/** Comment l'observateur détecte la cible. */
export function detectionOf(
  s: GameState,
  world: World,
  observer: Creature,
  target: Creature,
): Awareness {
  if (observer.id === target.id) return 'observed';
  // Les ouvrages du fortin (palissade, porte…) sont connus de tous.
  if (target.structure) return 'observed';
  // Hypothèse : les membres d'un même camp savent toujours où sont leurs alliés.
  if (observer.side === target.side) return 'observed';
  if (target.mapId !== observer.mapId) return 'undetected';
  const a = perceived(s, world, observer, target);
  // Survie : le dernier ennemi d'une vague est repéré par toute la défense.
  return target.exposed && observer.side === 'party' && (a === 'hidden' || a === 'undetected')
    ? 'observed'
    : a;
}

function perceived(s: GameState, world: World, observer: Creature, target: Creature): Awareness {
  const seen = sees(s, world, observer, target);
  const own = target.stealth?.[observer.id];
  if (
    own &&
    (seen === SEEN_NONE || seen === SEEN_CONCEALED || stealthCover(s, world, observer, target))
  )
    return own;
  // Lot 10, étape 2 : invisible : non détectée de tous, tant qu'on ne l'a pas Cherchée.
  if (seen === SEEN_NONE && hasEffect(target, 'invisible') && !hasEffect(observer, 'seeUnseen'))
    return 'undetected';
  // Lot 9, étape 4 : assourdi : une créature qu'on ne voit pas n'est plus entendue.
  if (seen === SEEN_NONE)
    return distanceFeet(observer.pos, target.pos) <= HEARING_FEET &&
      canPerceive(observer) &&
      !isDeafened(observer)
      ? 'hidden'
      : 'undetected';
  // Lot 10 : Flou : la cible est masquée (on sait où elle est : pas de quoi se Cacher).
  return seen === SEEN_CONCEALED ||
    hasEffect(target, 'blur') ||
    inMist(s, target) ||
    inMist(s, observer)
    ? 'concealed'
    : 'observed';
}

/** L'observateur connaît-il la case de la cible ? */
export function knowsWhere(a: Awareness): boolean {
  return a === 'observed' || a === 'concealed' || a === 'hidden';
}

/** Test nu pour cibler une créature ainsi détectée (0 : aucun). */
export function flatCheckDc(a: Awareness): number {
  if (a === 'concealed') return 5;
  if (a === 'observed') return 0;
  return 11;
}

/** Chances de réussir un test nu de ce DD (sur 1d20, réussite à partir du DD). */
export function flatCheckChance(dc: number): number {
  if (dc <= 1) return 1;
  return Math.max(0, (21 - dc) / 20);
}

/** Libellé du test nu (« test nu DD 11, cible cachée »). */
export function flatCheckLabel(a: Awareness): string {
  const dc = flatCheckDc(a);
  return dc > 0 ? `test nu DD ${dc} (${AWARENESS_LABELS[a]})` : '';
}

/** DD de Perception d'une créature (10 + Perception). */
export function perceptionDc(world: World, c: Creature): number {
  const t = profileOf(world, c);
  // Lot 9, étape 4 : aveuglé (−4), fasciné (−2) : malus de statut (le plus fort compte).
  const penalty = Math.max(c.frightened, isBlinded(c) ? 4 : 0, isFascinated(c) ? 2 : 0);
  return 10 + (t?.perception ?? 0) - penalty;
}

/** Modificateur de Discrétion (Dextérité si non entraînée). */
export function stealthModifier(world: World, c: Creature): number {
  const t = profileOf(world, c);
  if (!t) return 0;
  // Lot 9, étape 4 : fasciné : −2 de statut aux compétences.
  // Lot 10, étape 3 : rune d'ombre : +1 d'objet en Discrétion.
  return (
    (t.skills?.stealth ?? rawSkill(t, 'dex')) -
    Math.max(c.frightened, isFascinated(c) ? 2 : 0) +
    (hasArmorProperty(c, 'rune-ombre') ? 1 : 0)
  );
}

/** DD de Discrétion (10 + Discrétion), opposé à Chercher. */
export function stealthDc(world: World, c: Creature): number {
  return 10 + stealthModifier(world, c);
}

/** Retire l'état de discrétion d'une créature face à cet observateur (ou à tous). */
export function dropStealth(c: Creature, observerId?: string): void {
  if (!c.stealth) return;
  if (observerId === undefined) {
    delete c.stealth;
    return;
  }
  const rest = { ...c.stealth };
  delete rest[observerId];
  if (Object.keys(rest).length === 0) delete c.stealth;
  else c.stealth = rest;
}

/** Donne un état de discrétion face à un observateur. */
export function setStealth(c: Creature, observerId: string, state: StealthState): void {
  c.stealth = { ...(c.stealth ?? {}), [observerId]: state };
}
