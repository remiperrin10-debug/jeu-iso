/**
 * Pouvoirs des deux héros de Rogue Riders (27/12/2026, survival/heroes4.ts) : Tropiqueur, dont le
 * moulinet laisse à découvert et qui se relève si on l'a vu ; Treize, qui parle à Grand-Mère et partage ses blessures. Inventions du jeu.
 */
import { toPos } from '../grid/mapIndex.ts';
import { canAct, coverBetween, distanceFeet, mapOf } from '../rules/geometry.ts';
import { hasKit, hasTrait, hasVariant } from '../survival/heroes.ts';
import { sees } from '../vision/view.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { maxHpOf } from './conditions.ts';
import type { Ctx } from './core.ts';
import {
  adjustDamage,
  applyDamage,
  die,
  fail,
  log,
  rollCheck,
  rollDice,
  saveParts,
} from './core.ts';
import { basicSaveFactor } from './spells.ts';
import { pushCreature } from './summons.ts';

const heroOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.id === s.survival?.heroId);

// --- Tropiqueur ----------------------------------------------------------------------------------

const WITNESS = 60;
export const blazeRange = (s: GameState): number => (hasTrait(s, 'cendres-chaudes') ? 15 : 10);
/** DD de classe du barbare : 10 + niveau + formé (2) + Force (4). */
export const blazeDc = (s: GameState): number => 16 + (s.survival?.level ?? 3);
/** 3d6, 1d6 de plus tous les deux niveaux, et 1d6 par tranche de 10 PV laissés. */
export const blazeDice = (s: GameState, burnt: number): number =>
  3 +
  Math.floor(((s.survival?.level ?? 3) - 3) / 2) +
  (hasTrait(s, 'bonne-meche') ? 1 : 0) +
  Math.floor(burnt / 10);

/** Ceux des vôtres qui le voient. */
export function onlookers(s: GameState, world: World): Creature[] {
  const hero = heroOf(s);
  if (!hero || !hasKit(s, 'tropiqueur')) return [];
  return s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      c.id !== hero.id &&
      !c.structure &&
      (!c.npcAlly || hasTrait(s, 'galerie')) &&
      c.mapId === hero.mapId &&
      canAct(c) &&
      distanceFeet(c.pos, hero.pos) <= WITNESS &&
      sees(s, world, c, hero) > 0,
  );
}

const lightsLeft = (s: GameState): number => {
  const round = s.combat?.round ?? 0;
  const lit = s.survival?.lit ?? [];
  if (hasVariant(s, 'tropiqueur', 'a') && lit.some((r) => r === round - 1)) return 0;
  return (hasTrait(s, 'rappel') ? 2 : 1) - lit.filter((r) => r === round).length;
};

/** Pourquoi il ne peut pas faire son numéro maintenant, ou null. */
export function litProblem(s: GameState): string | null {
  if (!hasKit(s, 'tropiqueur') || !s.combat) return 'Pas de numéro ici.';
  return lightsLeft(s) > 0 ? null : 'Il reprend son souffle ce round-ci.';
}

/** Ennemis que son moulinet toucherait. */
export function blazeTargets(s: GameState, world: World): Creature[] {
  const hero = heroOf(s);
  if (!hero) return [];
  return s.creatures.filter(
    (c) =>
      c.side === 'enemy' &&
      !c.dead &&
      c.hp > 0 &&
      !c.structure &&
      c.mapId === hero.mapId &&
      distanceFeet(c.pos, hero.pos) <= blazeRange(s) &&
      coverBetween(s, world, hero, c) !== 'blocked',
  );
}

/** Il fait son numéro. Vu, il se relève ; sinon, il est mort. */
export function lightUp(ctx: Ctx, hero: Creature): void {
  const s = ctx.s;
  const run = s.survival;
  const problem = litProblem(s);
  if (problem || !run || !s.combat || hero.id !== run.heroId)
    fail('not_allowed', problem ?? `${hero.name} n’a pas de numéro.`);
  const seen = onlookers(s, ctx.world);
  const alone = hasVariant(s, 'tropiqueur', 'b');
  const burnt = Math.max(0, hero.hp - 1);
  run.lit = [...(run.lit ?? []), s.combat.round];
  const dice = rollDice(ctx, blazeDice(s, burnt), 6);
  const total = alone ? Math.floor(dice.total / 2) : dice.total;
  const dc = blazeDc(s);
  const hit = blazeTargets(s, ctx.world);
  ctx.events.push({ type: 'shout', creatureId: hero.id, text: 'Regardez-moi bien !' });
  ctx.events.push({
    type: 'bossZone',
    creatureId: hero.id,
    name: 'Le moulinet',
    damage: 'slashing',
    cells: mapOf(ctx.world, hero)
      .def.cells.filter((c) => c.walkable && distanceFeet(c, hero.pos) <= blazeRange(s))
      .map(toPos),
  });
  log(
    ctx,
    'damage',
    `${hero.name} fait son numéro : ${dice.text} = ${dice.total}${alone ? `, moitié : ${total}` : ''} tranchants à ${blazeRange(s)} ft (Réflexes DD ${dc}).`,
  );
  // Relevé d'abord : un ennemi qui meurt en touchant quelqu'un ne le trouve pas à terre.
  hero.tempHp = 0;
  hero.persistent = [];
  const max = maxHpOf(ctx.world, hero);
  const up = seen.length > 0 || alone;
  hero.hp = hasVariant(s, 'tropiqueur', 'a') ? Math.max(1, Math.floor(max / 4)) : 1;
  for (const c of hit) {
    if (c.dead) continue;
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), dc, {
      label: 'Réflexes (moulinet de Tropiqueur)',
      sourceId: hero.id,
    });
    const amount = Math.floor(total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'slashing'), degree === 'critFailure');
    if (c.dead || (degree !== 'failure' && degree !== 'critFailure')) continue;
    if (hasTrait(s, 'souffle-court')) pushCreature(ctx, hero, c, 10);
  }
  if (!up) {
    hero.hp = 0;
    log(ctx, 'reaction', `Personne ne regardait. ${hero.name} ne se relève pas.`);
    die(ctx, hero);
    return;
  }
  if (hasTrait(s, 'cuir-bouilli')) hero.tempHp = 10;
  if (hasTrait(s, 'on-l-a-vu')) for (const c of seen) c.tempHp = Math.max(c.tempHp, 8);
  const by = seen[0]?.name;
  ctx.events.push({
    type: 'reaction',
    creatureId: hero.id,
    name: by ? `Vu par ${by} : il se relève` : 'Il se relève',
  });
  log(ctx, 'reaction', `${by ? `${by} l’a vu. ` : ''}${hero.name} se relève avec ${hero.hp} PV.`);
}

/** Il tombe à 0 PV : il fait son numéro tout seul. Vrai : il est encore debout, ou bel et bien mort. */
export function lastSpark(ctx: Ctx, hero: Creature): boolean {
  const s = ctx.s;
  if (hero.id !== s.survival?.heroId || litProblem(s) || hero.leftBehind) return false;
  // Personne ne regarde : autant ne pas le faire, on peut encore le soigner.
  if (onlookers(s, ctx.world).length === 0 && !hasVariant(s, 'tropiqueur', 'b')) return false;
  lightUp(ctx, hero);
  return true;
}

/** Début d'un combat. */
export function readyRoadHero(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  const hero = heroOf(s);
  if (!run || !hero) return;
  delete run.lit;
  delete run.horn;
  if (hasKit(s, 'tropiqueur')) hero.tempHp = Math.max(hero.tempHp, 10);
  if (hasKit(s, 'treize') && hasTrait(s, 'carotte') && s.road) s.road.tender = true;
}

// --- Treize ------------------------------------------------------------------------------------

/** Est-ce elle, et peut-elle parler à Grand-Mère d'où elle est ? */
export const isBound = (s: GameState, c: Creature): boolean =>
  hasKit(s, 'treize') && c.id === s.survival?.heroId && !c.leftBehind;

/** Ordres qu'elle peut encore donner ce round-ci. */
export const wordsLeft = (s: GameState): number =>
  (hasTrait(s, 'deux-mots') ? 2 : 1) -
  (s.road?.bound?.round === s.combat?.round ? (s.road?.bound?.count ?? 0) : 0);

/** Un ordre lui coûte 1 action (2 avec « Chacune sa peau »). */
export const wordCost = (s: GameState): number => (hasVariant(s, 'treize', 'b') ? 2 : 1);

/** Grand-Mère est blessée : ce qui lui reste, une fois la part de Treize passée. */
export function shareWithTreize(ctx: Ctx, target: Creature, amount: number): number {
  const s = ctx.s;
  if (amount <= 0 || !s.road || target.id !== s.survival?.heartId || !hasKit(s, 'treize'))
    return amount;
  if (hasVariant(s, 'treize', 'b')) return amount;
  const hero = heroOf(s);
  if (!hero || hero.dead || hero.hp <= 0) return amount;
  const part = Math.floor(amount * (hasVariant(s, 'treize', 'a') ? 3 / 4 : 1 / 2));
  if (part <= 0) return amount;
  const felt = hasTrait(s, 'moins-lourd') ? Math.ceil(part / 2) : part;
  log(ctx, 'damage', `${hero.name} prend sur elle ${felt} des ${amount} dégâts de Grand-Mère.`);
  applyDamage(ctx, hero, felt, false);
  return amount - part;
}
