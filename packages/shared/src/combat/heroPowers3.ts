/**
 * Pouvoirs des héros du troisième lot (26/12/2026, survival/heroes3.ts) : le cœur que porte Cendre,
 * et les trois âmes du Locataire. Inventions du jeu.
 */
import { attacksOf } from '../inventory/hands.ts';
import { weaponById } from '../data/items.ts';
import { toPos } from '../grid/mapIndex.ts';
import { distanceFeet, canAct, coverBetween, inMeleeReach, mapOf } from '../rules/geometry.ts';
import { fearless } from '../survival/relics.ts';
import { hasKit, hasTrait, hasVariant, kitOf } from '../survival/heroes.ts';
import { buildHeroTemplate } from '../survival/hero.ts';
import type { CreatureTemplate } from '../data/templates.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { maxHpOf } from './conditions.ts';
import { remakeHero } from './heroPowers.ts';
import { addEffect, dropEffect, dropRageSpeed } from './effects.ts';
import type { Ctx } from './core.ts';
import {
  adjustDamage,
  applyDamage,
  fail,
  log,
  performStrike,
  rollCheck,
  rollDice,
  saveParts,
  templateOf,
} from './core.ts';
import { basicSaveFactor } from './spells.ts';
import { pushCreature } from './summons.ts';
import { enterRage } from './turns.ts';

const heroOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.id === s.survival?.heroId);

/** Ce qu'elle porte : le cœur de la place, ou, sur la Route, un éclat du dieu. */
export const heartOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.id === (s.survival?.emberId ?? s.survival?.heartId));

// --- Cendre ------------------------------------------------------------------------------------

/**
 * « Carte » du cœur porté : il garde ses PV et son nom, mais n'est plus sur le terrain. Tout ce qui
 * cherche une créature sur la carte (cases, cibles, zones) l'ignore donc.
 */
export const CARRIED_MAP = 'dans-sa-poitrine';

/** Cendre, si c'est elle qui porte le cœur. */
export const bearerOf = (s: GameState): Creature | undefined =>
  hasKit(s, 'cendre') ? heroOf(s) : undefined;

/** Où aller pour trouver le cœur : sur elle, ou sur son socle. */
export function heartCell(
  s: GameState,
  home: readonly [number, number],
): readonly [number, number] {
  const b = bearerOf(s);
  return b ? [b.pos.x, b.pos.y] : home;
}

/** Début de la run : elle ramasse le cœur. */
export function takeHeart(ctx: Ctx): void {
  const heart = heartOf(ctx.s);
  if (!heart || !hasKit(ctx.s, 'cendre')) return;
  heart.mapId = CARRIED_MAP;
  log(ctx, 'info', `${heart.name} : le socle est vide. Cendre a une main sur la poitrine.`);
}

export const EMBER_ID = 'eclat';

/** Rogue Riders : Grand-Mère tire le convoi ; Cendre, elle, porte un éclat. */
export function plantEmber(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  const t = ctx.world.templates[EMBER_ID];
  if (!run || !t || !hasKit(s, 'cendre')) return;
  const c = newCreature(t, EMBER_ID, t.name, CARRIED_MAP, { x: 0, y: 0, layer: 0 }, 'fortin');
  c.side = 'party';
  s.creatures.push(c);
  run.emberId = c.id;
}

/** Part d'un coup que Cendre ne sent pas. */
export const heartShare = (s: GameState): number =>
  hasVariant(s, 'cendre', 'a') ? 1 / 4 : hasVariant(s, 'cendre', 'b') ? 3 / 4 : 1 / 2;

/** Elle est blessée : le cœur prend le coup en entier. Renvoie ce qu'elle en perd, elle. */
export function shareWithHeart(ctx: Ctx, target: Creature, amount: number): number {
  const s = ctx.s;
  const run = s.survival;
  const heart = heartOf(s);
  if (!run || amount <= 0 || target.id !== run.heroId || !hasKit(s, 'cendre')) return amount;
  if (!heart || heart.dead) return amount;
  let kept = amount - Math.floor(amount * heartShare(s));
  if (hasTrait(s, 'dernier-battement') && !run.lastBeat && kept >= target.hp + target.tempHp) {
    run.lastBeat = true;
    kept = 0;
    ctx.events.push({ type: 'reaction', creatureId: target.id, name: 'Dernier battement' });
  }
  log(ctx, 'damage', `Le cœur prend ${amount} dégâts, ${target.name} en garde ${kept}.`);
  applyDamage(ctx, heart, amount, false);
  return kept;
}

export const beatRange = (s: GameState): number => (hasTrait(s, 'onde-large') ? 20 : 10);
export const beatCost = (s: GameState): number =>
  hasVariant(s, 'cendre', 'a') ? 0 : hasVariant(s, 'cendre', 'b') ? 10 : 5;
export const beatsLeft = (s: GameState): number =>
  Math.max(0, (hasTrait(s, 'deux-battements') ? 2 : 1) - (s.combat?.beats ?? 0));
/** 2d6, puis 1d6 de plus tous les deux niveaux après le 3e. */
export const beatDice = (s: GameState): number =>
  2 + Math.floor(((s.survival?.level ?? 3) - 3) / 2) + (hasTrait(s, 'tison') ? 1 : 0);

/** Ennemis que le battement toucherait maintenant. */
export function beatTargets(s: GameState, world: World): Creature[] {
  const hero = bearerOf(s);
  if (!hero) return [];
  return s.creatures.filter(
    (c) =>
      c.side === 'enemy' &&
      !c.dead &&
      c.hp > 0 &&
      c.mapId === hero.mapId &&
      distanceFeet(c.pos, hero.pos) <= beatRange(s) &&
      coverBetween(s, world, hero, c) !== 'blocked',
  );
}

/** Pourquoi le cœur ne peut pas battre maintenant, ou null. */
export function beatProblem(s: GameState): string | null {
  const heart = heartOf(s);
  if (!hasKit(s, 'cendre') || !s.combat) return 'Le cœur n’est pas en elle.';
  if (beatsLeft(s) < 1) return 'Le cœur a déjà battu ce tour-ci.';
  if ((heart?.hp ?? 0) + (heart?.tempHp ?? 0) <= beatCost(s)) return 'Le cœur n’y survivrait pas.';
  return null;
}

/** Battement : du feu tout autour d'elle. Le coût en actions est payé par l'appelant. */
export function heartbeat(ctx: Ctx, hero: Creature): void {
  const s = ctx.s;
  const combat = s.combat;
  const heart = heartOf(s);
  const problem = beatProblem(s);
  if (problem || !combat || !heart || hero.id !== s.survival?.heroId)
    fail('not_allowed', problem ?? `${hero.name} n’a pas de cœur à faire battre.`);
  combat.beats = (combat.beats ?? 0) + 1;
  const dc = templateOf(ctx.world, hero).spellcasting?.dc ?? 10;
  const roll = rollDice(ctx, beatDice(s), 6);
  const hit = beatTargets(s, ctx.world);
  ctx.events.push({
    type: 'bossZone',
    creatureId: hero.id,
    name: 'Battement',
    damage: 'fire',
    cells: mapOf(ctx.world, hero)
      .def.cells.filter((c) => c.walkable && distanceFeet(c, hero.pos) <= beatRange(s))
      .map(toPos),
  });
  log(
    ctx,
    'damage',
    `Le cœur de ${hero.name} bat : ${roll.text} = ${roll.total} de feu à ${beatRange(s)} ft (Réflexes DD ${dc}).`,
  );
  for (const c of hit) {
    if (c.dead) continue;
    const degree = c.structure
      ? 'failure'
      : rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), dc, {
          label: 'Réflexes (Battement)',
          sourceId: hero.id,
        });
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'fire'), degree === 'critFailure');
    if (c.dead || c.structure || (degree !== 'failure' && degree !== 'critFailure')) continue;
    if (hasTrait(s, 'escarbilles'))
      addEffect(ctx, c, {
        kind: 'dazzled',
        value: 1,
        label: 'Ébloui (escarbilles)',
        sourceId: hero.id,
        endsRound: combat.round + 1,
        atTurnEnd: true,
      });
    if (hasTrait(s, 'coup-de-sang')) pushCreature(ctx, hero, c, 10);
  }
  const cost = beatCost(s);
  if (cost > 0) applyDamage(ctx, heart, cost, false);
}

/** « Transfusion » : un ennemi abattu par elle. */
export function feedHeart(ctx: Ctx): void {
  const heart = heartOf(ctx.s);
  if (!heart || heart.dead || !hasTrait(ctx.s, 'transfusion')) return;
  if (heart.tempHp < 20) heart.tempHp = Math.min(20, heart.tempHp + 4);
}

/** « Attisée » : dégâts de plus à ses sorts de feu. */
export function stoked(s: GameState, fire: boolean): number {
  const hero = bearerOf(s);
  if (!hero || !fire || !hasTrait(s, 'attisee')) return 0;
  return Math.min(
    5,
    s.creatures.filter(
      (c) =>
        c.side === 'enemy' &&
        !c.dead &&
        !c.structure &&
        c.mapId === hero.mapId &&
        distanceFeet(c.pos, hero.pos) <= 10,
    ).length,
  );
}

// --- Le Locataire ------------------------------------------------------------------------------

export type SoulId = 0 | 1 | 2;
export const SOUL_IDS: readonly SoulId[] = [0, 1, 2];
/** L'âme qui tient le corps entre deux vagues : celle qui a le grimoire. */
const HOME_SOUL: SoulId = 1;

export const soulName = (id: SoulId): string =>
  ['Gourde', 'Maître Sourcil', 'Mouche'][id] ?? 'Personne';

export const SOUL_GIFTS: readonly string[] = [
  'Elle entre en rage.',
  'Il a une action de plus.',
  'La cible de sa première Frappe est prise au dépourvu.',
];

/** L'âme aux commandes, ou null pour un autre héros. */
export const soulOf = (s: GameState): SoulId | null =>
  hasKit(s, 'locataire') ? (s.survival?.hero?.soul ?? HOME_SOUL) : null;

/** Celle qui jouera au prochain round ; null : tirée au hasard, ou aucune âme. */
export function nextSoul(s: GameState): SoulId | null {
  const now = soulOf(s);
  const run = s.survival;
  if (now === null || !run) return null;
  if (!s.combat || run.soulRound === undefined) return run.soulFirst ?? 0;
  if (run.soulStay) return now;
  return hasVariant(s, 'locataire', 'b') ? null : (((now + 1) % 3) as SoulId);
}

/** Profil de chaque âme à ce niveau (événements, fiches). */
export function soulTemplates(s: GameState): CreatureTemplate[] {
  const run = s.survival;
  if (!run?.hero || soulOf(s) === null) return [];
  const spec = run.hero;
  return SOUL_IDS.map((soul) => buildHeroTemplate({ ...spec, soul }, run.level ?? 3));
}

/** Une autre âme prend le corps : son profil, ses armes, ses sorts. */
function switchSoul(ctx: Ctx, hero: Creature, to: SoulId): void {
  const run = ctx.s.survival;
  const from = soulOf(ctx.s);
  if (!run?.hero || from === null || from === to) return;
  const before = templateOf(ctx.world, hero);
  if (before.spellcasting) run.soulSpells = hero.spellcasting;
  run.soulHeld = { ...run.soulHeld, [from]: hero.held };
  dropRageSpeed(ctx, hero);
  hero.raging = false;
  hero.rageRoundsLeft = 0;
  hero.spellshape = null;
  run.hero = { ...run.hero, soul: to };
  remakeHero(ctx);
  const t = templateOf(ctx.world, hero);
  hero.speedFeet = Math.max(5, hero.speedFeet + t.speedFeet - before.speedFeet);
  hero.spellcasting = t.spellcasting ? (run.soulSpells ?? null) : null;
  // Chacun retrouve ses armes là où il les a laissées.
  const own = run.soulHeld[to] ?? t.kit?.held ?? [];
  hero.held = own.filter((id) => hero.inventory.some((i) => i.itemId === id && i.qty > 0));
}

/** Ce que ses cartes ajoutent à un changement d'âme, pendant la vague. */
function doorOpens(ctx: Ctx, hero: Creature): void {
  const s = ctx.s;
  if (hasTrait(s, 'clefs')) hero.tempHp = Math.max(hero.tempHp, 5);
  if (hasTrait(s, 'etat-des-lieux')) {
    hero.frightened = 0;
    const bad = (hero.effects ?? []).find((e) =>
      ['slowed', 'enfeebled', 'clumsy', 'sickened', 'dazzled', 'blinded'].includes(e.kind),
    );
    if (hero.persistent.length > 0) hero.persistent = hero.persistent.slice(1);
    else if (bad) dropEffect(ctx, hero, bad);
  }
  if (hasTrait(s, 'tapage'))
    for (const c of s.creatures)
      if (
        c.side === 'enemy' &&
        !c.dead &&
        !c.structure &&
        c.mapId === hero.mapId &&
        distanceFeet(c.pos, hero.pos) <= 10 &&
        !fearless(s, c)
      )
        c.frightened = Math.max(c.frightened, 1);
}

function announce(ctx: Ctx, hero: Creature, to: SoulId, why: string): void {
  ctx.events.push({ type: 'reaction', creatureId: hero.id, name: `${soulName(to)} ${why}` });
  log(ctx, 'reaction', `${hero.name} : ${soulName(to)} ${why}.`);
}

/** Les cadeaux d'arrivée. */
function gift(ctx: Ctx, hero: Creature, which: SoulId, soul: SoulId): void {
  const run = ctx.s.survival;
  const combat = ctx.s.combat;
  if (!run || !combat) return;
  const twice = hasVariant(ctx.s, 'locataire', 'b');
  if (which === 0) {
    const t = templateOf(ctx.world, hero);
    if (soul === 0 && !hero.raging) enterRage(ctx, hero);
    const extra = t.level + (t.attributes?.con ?? 0);
    if (soul !== 0 || twice) hero.tempHp = Math.max(hero.tempHp, twice ? 2 * extra : extra);
  } else if (which === 1) {
    combat.actionsLeft += twice ? 2 : 1;
    log(ctx, 'info', `${hero.name} a ${twice ? 'deux actions' : 'une action'} de plus.`);
  } else run.soulEdge = twice ? 99 : 1;
}

/** Début de son tour : l'âme suivante, et ce qu'elle apporte. Un tour retardé ne la change pas. */
export function soulTurn(ctx: Ctx, hero: Creature): void {
  const s = ctx.s;
  const run = s.survival;
  const combat = s.combat;
  const now = soulOf(s);
  if (!run || !combat || now === null || hero.id !== run.heroId || !canAct(hero)) return;
  const first = run.soulRound === undefined;
  if (run.soulRound !== combat.round) {
    const known = nextSoul(s);
    const others = SOUL_IDS.filter((x) => x !== now);
    const to = known ?? others[ctx.dice.die(others.length) - 1] ?? now;
    run.soulRound = combat.round;
    delete run.soulStay;
    if (to !== now) {
      switchSoul(ctx, hero, to);
      if (!first) doorOpens(ctx, hero);
    }
    announce(ctx, hero, to, 'prend la suite');
  }
  delete run.soulEdge;
  delete combat.soulMoved;
  const soul = soulOf(s) ?? HOME_SOUL;
  if (hasVariant(s, 'locataire', 'a')) return;
  const all = first && hasTrait(s, 'fete');
  for (const which of SOUL_IDS) if (all || which === soul) gift(ctx, hero, which, soul);
}

/** Un critique reçu : une autre âme se réveille, au hasard, et garde le prochain round. */
export function startledAwake(ctx: Ctx, hero: Creature): void {
  const s = ctx.s;
  const run = s.survival;
  const now = soulOf(s);
  if (!run || !s.combat || now === null || hero.id !== run.heroId) return;
  if (!canAct(hero) || hero.hp <= 0) return;
  const others = SOUL_IDS.filter((x) => x !== now);
  const to = others[ctx.dice.die(others.length) - 1] ?? now;
  switchSoul(ctx, hero, to);
  run.soulStay = true;
  delete run.soulEdge;
  announce(ctx, hero, to, 'se réveille en sursaut');
  doorOpens(ctx, hero);
  const by = s.creatures.find((c) => c.id === s.combat?.activeId);
  if (!hasTrait(s, 'insomnie') || !by || by.side !== 'enemy' || by.dead) return;
  const melee = attacksOf(ctx.world, hero).find((a) => weaponById(a.weaponId).kind === 'melee');
  if (melee && inMeleeReach(ctx.world, hero, by))
    performStrike(ctx, hero, by, melee.weaponId, { reaction: true });
}

/** Trousseau de clés (avant la vague), ou Colocation (pendant, 1 action). */
export function pickSoul(ctx: Ctx, intent: Extract<Intent, { type: 'soul' }>): void {
  const s = ctx.s;
  const run = s.survival;
  const hero = heroOf(s);
  const now = soulOf(s);
  if (!run || !hero || now === null || !SOUL_IDS.includes(intent.to))
    fail('not_allowed', 'Il n’y a personne d’autre dans ce corps.');
  if (!s.combat) {
    run.soulFirst = intent.to;
    return;
  }
  if (!hasVariant(s, 'locataire', 'a')) fail('not_allowed', 'Il ne choisit pas : chacun son tour.');
  if (s.combat.soulMoved) fail('not_allowed', 'La main a déjà été passée ce tour-ci.');
  if (intent.to === now) fail('not_allowed', `${soulName(now)} est déjà là.`);
  s.combat.soulMoved = true;
  switchSoul(ctx, hero, intent.to);
  announce(ctx, hero, intent.to, 'prend la suite');
  doorOpens(ctx, hero);
}

/** Vague finie : le notaire reprend les comptes, avant le repos et les sorts. */
export function soulHome(ctx: Ctx): void {
  const hero = heroOf(ctx.s);
  const run = ctx.s.survival;
  if (!hero || !run || soulOf(ctx.s) === null) return;
  switchSoul(ctx, hero, HOME_SOUL);
  delete run.soulRound;
  delete run.soulStay;
  delete run.soulEdge;
  delete run.soulHeld;
}

/** Première Frappe de Mouche : sa cible est prise au dépourvu. */
export const caughtOut = (s: GameState, attacker: Creature): boolean =>
  attacker.id === s.survival?.heroId &&
  (s.survival.soulEdge ?? 0) > 0 &&
  s.combat?.activeId === attacker.id;

/** « Le quatrième locataire » : il tient debout à 0 PV. Vrai : il est resté. */
export function fourthTenant(ctx: Ctx, hero: Creature): boolean {
  const s = ctx.s;
  const run = s.survival;
  if (!run || hero.id !== run.heroId || run.fourth || !hasTrait(s, 'quatrieme')) return false;
  run.fourth = true;
  hero.hp = Math.min(15, maxHpOf(ctx.world, hero));
  ctx.events.push({ type: 'reaction', creatureId: hero.id, name: 'Un inconnu tient le corps' });
  log(ctx, 'reaction', `${hero.name} se redresse avec ${hero.hp} PV. Personne ne le connaît.`);
  return true;
}

/** Dégâts que ses cartes ajoutent : couperet (Gourde, au contact), clause (sorts du notaire). */
export function soulDamage(s: GameState, spell: boolean): number {
  const soul = soulOf(s);
  if (spell) return soul === 1 && hasTrait(s, 'clause') ? 2 : 0;
  return soul === 0 && hasTrait(s, 'couperet') ? 3 : 0;
}

/** Le héros a-t-il plusieurs âmes à montrer ? */
export const hasSouls = (s: GameState): boolean => !!kitOf(s)?.souls;
