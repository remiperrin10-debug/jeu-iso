/**
 * Pouvoirs des deux héros de Rogue Riders (27/12/2026, survival/heroes4.ts) : Tropiqueur, son moulinet
 * et son grand bond (guerrier depuis le 01/01/2027) ; Treize, qui parle à Grand-Mère et partage ses
 * blessures. Inventions du jeu.
 */
import { toPos } from '../grid/mapIndex.ts';
import { canAct, coverBetween, distanceFeet, mapOf } from '../rules/geometry.ts';
import { hasKit, hasTrait, hasVariant } from '../survival/heroes.ts';
import { sees } from '../vision/view.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { adjustDamage, applyDamage, fail, log, rollCheck, rollDice, saveParts } from './core.ts';
import { basicSaveFactor } from './spells.ts';
import { addEffect } from './effects.ts';
import { pushCreature } from './summons.ts';

const heroOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.id === s.survival?.heroId);

// --- Tropiqueur ----------------------------------------------------------------------------------

const WITNESS = 60;
export const blazeRange = (s: GameState): number => (hasTrait(s, 'cendres-chaudes') ? 15 : 10);
/** DD de classe du guerrier : 10 + niveau + formé (2) + Force (4). */
export const blazeDc = (s: GameState): number => 16 + (s.survival?.level ?? 3);
export const blazeCost = (s: GameState): number => (hasTrait(s, 'rappel') ? 1 : 2);

/** Ceux des vôtres à cette distance. */
const mates = (s: GameState, hero: Creature, feet: number): Creature[] =>
  s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      c.id !== hero.id &&
      !c.structure &&
      !c.mount &&
      c.mapId === hero.mapId &&
      canAct(c) &&
      distanceFeet(c.pos, hero.pos) <= feet,
  );

/** 3d6, 1d6 de plus tous les deux niveaux, et ce que changent ses cartes et sa variante. */
export function blazeDice(s: GameState): number {
  const hero = heroOf(s);
  const alone = !!hero && mates(s, hero, 10).length === 0;
  return Math.max(
    1,
    3 +
      Math.floor(((s.survival?.level ?? 3) - 3) / 2) +
      (hasTrait(s, 'bonne-meche') ? 1 : 0) -
      (hasVariant(s, 'tropiqueur', 'a') ? 1 : 0) +
      (hasVariant(s, 'tropiqueur', 'b') ? (alone ? 2 : -1) : 0),
  );
}

/** Pourquoi il ne peut pas faire son moulinet maintenant, ou null. */
export function litProblem(s: GameState): string | null {
  if (!hasKit(s, 'tropiqueur') || !s.combat) return 'Pas de moulinet ici.';
  return (s.survival?.lit ?? []).includes(s.combat.round)
    ? 'Il reprend son souffle ce round-ci.'
    : null;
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

/** Le grand moulinet. */
export function lightUp(ctx: Ctx, hero: Creature): void {
  const s = ctx.s;
  const run = s.survival;
  const problem = litProblem(s);
  if (problem || !run || !s.combat || hero.id !== run.heroId)
    fail('not_allowed', problem ?? `${hero.name} ne fait pas de moulinet.`);
  run.lit = [...(run.lit ?? []), s.combat.round];
  const dice = rollDice(ctx, blazeDice(s), 6);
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
    `${hero.name} fait son moulinet : ${dice.text} = ${dice.total} tranchants à ${blazeRange(s)} ft (Réflexes DD ${dc}).`,
  );
  let hurt = 0;
  for (const c of hit) {
    if (c.dead) continue;
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), dc, {
      label: 'Réflexes (moulinet de Tropiqueur)',
      sourceId: hero.id,
    });
    const amount = Math.floor(dice.total * basicSaveFactor(degree));
    if (amount > 0) {
      hurt += 1;
      applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'slashing'), degree === 'critFailure');
    }
    if (c.dead || (degree !== 'failure' && degree !== 'critFailure')) continue;
    if (hasTrait(s, 'souffle-court')) pushCreature(ctx, hero, c, 10);
  }
  if (hurt >= 2 && hasTrait(s, 'on-l-a-vu'))
    for (const c of mates(s, hero, WITNESS))
      if (sees(s, ctx.world, c, hero) > 0) c.tempHp = Math.max(c.tempHp, 8);
  if (!hasTrait(s, 'cuir-bouilli'))
    addEffect(ctx, hero, {
      kind: 'offGuard',
      value: 0,
      label: 'Découvert',
      sourceId: hero.id,
      endsRound: s.combat.round + 1,
    });
}

/** Il vient d'atterrir d'un grand bond. */
export function landed(ctx: Ctx, hero: Creature): void {
  const s = ctx.s;
  if (hero.id !== s.survival?.heroId || !hasKit(s, 'tropiqueur')) return;
  cryOnce(ctx, hero, 'Poussez-vous, j’arrive par les airs !');
  if (hasVariant(s, 'tropiqueur', 'a'))
    for (const c of mates(s, hero, 30)) c.tempHp = Math.max(c.tempHp, 5);
}

/** Une phrase que l'on ne crie qu'une fois par combat. */
export function cryOnce(ctx: Ctx, c: Creature, text: string): void {
  const run = ctx.s.survival;
  if (!run || run.cried?.includes(text)) return;
  run.cried = [...(run.cried ?? []), text];
  ctx.events.push({ type: 'shout', creatureId: c.id, text });
}

/** « La galerie » : celui qui regardait prend peur aussi. */
export const gallery = (s: GameState, c: Creature, target: Creature): Creature | undefined =>
  c.id === s.survival?.heroId && hasTrait(s, 'galerie')
    ? s.creatures
        .filter(
          (x) =>
            x.side === target.side &&
            x.id !== target.id &&
            !x.dead &&
            !x.structure &&
            !x.mount &&
            x.mapId === target.mapId &&
            x.frightened === 0 &&
            distanceFeet(x.pos, target.pos) <= 10,
        )
        .sort((a, b) => distanceFeet(a.pos, target.pos) - distanceFeet(b.pos, target.pos))[0]
    : undefined;

/** Début d'un combat. */
export function readyRoadHero(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  const hero = heroOf(s);
  if (!run || !hero) return;
  delete run.lit;
  delete run.cried;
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
