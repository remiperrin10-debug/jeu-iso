/**
 * Pouvoirs des héros du deuxième lot (26/12/2026, survival/heroes2.ts) : le fil de la Couturière et
 * la main de dés de Décompte. Inventions du jeu, sauf la Frappe stratégique de l'enquêteur (Player
 * Core 2 p. 100), simplifiée : elle vaut pour sa première Frappe du tour.
 */
import { hasKit, hasTrait, hasVariant } from '../survival/heroes.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { detectionOf, knowsWhere } from '../vision/detection.ts';
import { addEffect, dropEffect } from './effects.ts';
import type { Ctx } from './core.ts';
import { applyDamage, fail, log, rollDice, templateOf } from './core.ts';

const heroOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.id === s.survival?.heroId);

// --- La Couturière -----------------------------------------------------------------------------

const TIGHT_LABEL = 'Point serré (−10 ft)';

/** Jusqu'où elle coud. */
export const sewRange = (s: GameState): number => (hasTrait(s, 'soie') ? 60 : 30);
/** Au-delà, le fil casse. */
export const threadLength = (s: GameState): number => (hasTrait(s, 'soie') ? 40 : 20);
/** Combien d'ennemis un fil peut tenir. */
export const threadEnds = (s: GameState): number => (hasVariant(s, 'couturiere', 'b') ? 3 : 2);
/** Combien de fils elle tient à la fois. */
export const maxThreads = (s: GameState): number => (hasTrait(s, 'bobine') ? 2 : 1);
/** Dé à coudre en os : le premier fil de la vague ne coûte rien. */
export const sewCost = (s: GameState): number => (s.survival?.sewn ? 1 : 0);

const alive = (s: GameState, id: string): Creature | undefined =>
  s.creatures.find((c) => c.id === id && !c.dead && c.hp > 0);

/** Le fil qui tient cette créature. */
export const threadOf = (s: GameState, id: string): string[] | undefined =>
  s.combat?.threads?.find((t) => t.includes(id));

/** Peut-elle coudre cet ennemi, avec ceux déjà choisis ? Sinon, pourquoi. */
export function sewProblem(
  s: GameState,
  world: World,
  hero: Creature,
  target: Creature,
  picks: readonly string[] = [],
): string | null {
  if (target.side !== 'enemy' || target.dead || target.hp <= 0) return 'Elle ne coud que l’ennemi.';
  if (target.structure || templateOf(world, target).engine) return 'Il n’y a rien à coudre là.';
  if (picks.includes(target.id)) return 'Déjà choisi.';
  if (!knowsWhere(detectionOf(s, world, hero, target))) return 'Cible introuvable (non détectée).';
  if (target.mapId !== hero.mapId || distanceFeet(hero.pos, target.pos) > sewRange(s))
    return `${target.name} est à plus de ${sewRange(s)} ft.`;
  // Le plus vieux fil sera coupé s'il n'y a plus de bobine : ses bouts sont donc libres.
  const threads = s.combat?.threads ?? [];
  const kept = threads.length >= maxThreads(s) ? threads.slice(1) : threads;
  if (kept.some((t) => t.includes(target.id))) return `${target.name} est déjà cousu.`;
  for (const id of picks) {
    const other = alive(s, id);
    if (other && distanceFeet(other.pos, target.pos) > threadLength(s))
      return `${target.name} est à plus de ${threadLength(s)} ft de ${other.name} : le fil casserait.`;
  }
  return null;
}

function mark(ctx: Ctx, c: Creature, hero: Creature): void {
  if (hasTrait(ctx.s, 'point-serre'))
    addEffect(ctx, c, {
      kind: 'speed',
      value: -Math.min(10, Math.max(0, c.speedFeet - 5)),
      label: TIGHT_LABEL,
      sourceId: hero.id,
      endsRound: 9999,
    });
}

function unmark(ctx: Ctx, id: string): void {
  const c = ctx.s.creatures.find((x) => x.id === id);
  const e = c?.effects?.find((x) => x.label === TIGHT_LABEL);
  if (c && e) dropEffect(ctx, c, e);
}

/** Coudre ensemble deux ennemis (trois avec le Point double). Le coût est payé par l'appelant. */
export function sew(ctx: Ctx, hero: Creature, intent: Extract<Intent, { type: 'sew' }>): void {
  const s = ctx.s;
  const run = s.survival;
  const combat = s.combat;
  if (!combat || !run || hero.id !== run.heroId || !hasKit(s, 'couturiere'))
    fail('not_allowed', `${hero.name} ne sait pas coudre.`);
  const ids = intent.targetIds;
  if (!Array.isArray(ids) || ids.length < 2 || ids.length > threadEnds(s))
    fail('invalid_target', 'Choisissez deux ennemis à coudre ensemble.');
  const picked: Creature[] = [];
  for (const id of ids) {
    const c = s.creatures.find((x) => x.id === id);
    if (!c) fail('invalid_target', 'Cible inconnue.');
    const problem = sewProblem(
      s,
      ctx.world,
      hero,
      c,
      picked.map((x) => x.id),
    );
    if (problem) fail('invalid_target', problem);
    picked.push(c);
  }
  const threads = combat.threads ?? [];
  if (threads.length >= maxThreads(s)) {
    for (const id of threads[0] ?? []) unmark(ctx, id);
    combat.threads = threads.slice(1);
    log(ctx, 'info', `${hero.name} coupe l’ancien fil avec les dents.`);
  }
  run.sewn = true;
  combat.threads = [...(combat.threads ?? []), picked.map((c) => c.id)];
  for (const c of picked) {
    mark(ctx, c, hero);
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Cousu' });
  }
  log(ctx, 'info', `${hero.name} coud ensemble ${picked.map((c) => c.name).join(' et ')}.`);
  if (hasTrait(s, 'a-vif'))
    for (const c of picked) {
      if (c.dead) continue;
      const roll = rollDice(ctx, 1, 8);
      log(ctx, 'damage', `Couture à vif : ${c.name} subit ${roll.total} dégâts perforants.`);
      applyDamage(ctx, c, roll.total, false, 0, 'piercing');
    }
}

/** Un bout du fil vient de perdre des PV : les autres en perdent leur part. */
export function pullThread(ctx: Ctx, target: Creature, lost: number): void {
  const s = ctx.s;
  const thread = threadOf(s, target.id);
  if (!thread || lost <= 0 || ctx.pulling || target.side !== 'enemy') return;
  const share = hasTrait(s, 'ame')
    ? lost
    : Math.floor(lost / (hasVariant(s, 'couturiere', 'a') ? 3 : 2));
  ctx.pulling = true;
  const quiet = ctx.quietDamage;
  // Ni une attaque ni un sort : rien ne se déclenche au contact.
  ctx.quietDamage = true;
  for (const id of thread) {
    const c = id === target.id ? undefined : alive(s, id);
    if (!c || share <= 0) continue;
    log(ctx, 'damage', `Le fil tire : ${c.name} perd ${share} PV avec ${target.name}.`);
    applyDamage(ctx, c, share, false);
  }
  if (quiet) ctx.quietDamage = quiet;
  else delete ctx.quietDamage;
  ctx.pulling = false;
  tidyThreads(ctx);
}

/** Les morts tombent du fil, et un fil trop tendu casse. Rappelé après chaque action. */
export function tidyThreads(ctx: Ctx): void {
  const s = ctx.s;
  const combat = s.combat;
  const hero = heroOf(s);
  if (!combat?.threads?.length || !hero || ctx.pulling) return;
  const out: string[][] = [];
  for (const thread of combat.threads) {
    const left = thread.filter((id) => alive(s, id));
    const gone = thread.length - left.length;
    if (gone > 0) seamDeaths(ctx, hero, left, gone);
    if (gone > 0 && left.length > 0 && hasTrait(s, 'reprise')) {
      const joined = nearestFree(ctx, left);
      if (joined) {
        left.push(joined.id);
        mark(ctx, joined, hero);
        ctx.events.push({ type: 'conditionChanged', creatureId: joined.id, text: 'Cousu' });
        log(ctx, 'info', `Reprise : le fil se recoud tout seul à ${joined.name}.`);
      }
    }
    if (left.length < 2) {
      for (const id of left) unmark(ctx, id);
      continue;
    }
    if (tooLong(s, left)) snap(ctx, hero, left);
    else out.push(left);
  }
  combat.threads = out;
}

function tooLong(s: GameState, ids: readonly string[]): boolean {
  const cs = ids.flatMap((id) => alive(s, id) ?? []);
  return cs.some((a) => cs.some((b) => distanceFeet(a.pos, b.pos) > threadLength(s)));
}

function nearestFree(ctx: Ctx, ends: readonly string[]): Creature | undefined {
  const s = ctx.s;
  const from = alive(s, ends[0] ?? '');
  if (!from) return undefined;
  return s.creatures
    .filter(
      (c) =>
        c.side === 'enemy' &&
        !c.dead &&
        c.hp > 0 &&
        !c.structure &&
        !templateOf(ctx.world, c).engine &&
        c.mapId === from.mapId &&
        !ends.includes(c.id) &&
        !threadOf(s, c.id) &&
        !tooLong(s, [...ends, c.id]),
    )
    .sort((a, b) => distanceFeet(a.pos, from.pos) - distanceFeet(b.pos, from.pos))[0];
}

function seamDeaths(ctx: Ctx, hero: Creature, left: readonly string[], gone: number): void {
  const s = ctx.s;
  if (hasTrait(s, 'ourlet') && !hero.dead) hero.tempHp = Math.max(hero.tempHp, 6);
  if (!hasTrait(s, 'noeud')) return;
  for (const id of left) {
    const c = alive(s, id);
    if (!c) continue;
    c.stunned = Math.max(c.stunned ?? 0, gone);
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `Étourdi ${c.stunned}` });
    log(ctx, 'info', `Nœud coulant : ${c.name} perd une action.`);
  }
}

/** Le fil casse : elle saigne. */
function snap(ctx: Ctx, hero: Creature, ids: readonly string[]): void {
  const s = ctx.s;
  const names = ids.flatMap((id) => alive(s, id)?.name ?? []).join(' et ');
  for (const id of ids) unmark(ctx, id);
  ctx.events.push({ type: 'reaction', creatureId: hero.id, name: 'Le fil casse' });
  log(ctx, 'reaction', `Le fil casse entre ${names}.`);
  const bleed = (c: Creature, count: number, sides: number): void => {
    if (c.persistent.some((p) => p.type === 'bleed')) return;
    c.persistent.push({ amount: 0, type: 'bleed', dice: { count, sides } });
    log(ctx, 'info', `${c.name} saigne (${count}d${sides} persistant).`);
  };
  if (!hasVariant(s, 'couturiere', 'a') && !hero.dead)
    bleed(hero, hasVariant(s, 'couturiere', 'b') ? 2 : 1, 4);
  if (hasTrait(s, 'aiguille'))
    for (const id of ids) {
      const c = alive(s, id);
      if (c && !templateOf(ctx.world, c).immunities?.includes('bleed')) bleed(c, 1, 6);
    }
}

// --- Décompte ----------------------------------------------------------------------------------

/** Combien de dés il tient. */
export const handSize = (s: GameState): number =>
  (hasVariant(s, 'decompte', 'a') ? 4 : hasVariant(s, 'decompte', 'b') ? 2 : 3) +
  (hasTrait(s, 'dernier-de') ? 1 : 0);

/** Boulier du juge : combien de fois il peut encore rejeter sa main cette vague. */
export const throwsLeft = (s: GameState): number =>
  hasKit(s, 'decompte')
    ? Math.max(0, (hasTrait(s, 'rechange') ? 2 : 1) - (s.survival?.handThrows ?? 0))
    : 0;

/** Ce que ses cartes font d'un dé tiré. */
function read(s: GameState, die: number): number {
  const n = hasTrait(s, 'preuve') && die === 9 ? 19 : die;
  return hasTrait(s, 'arrondi') ? Math.max(4, n) : n;
}

/** Sa main, remplie : il en manque au début de la run, et quand une carte l'agrandit. */
export function fillHand(ctx: Ctx, anew = false): number[] {
  const s = ctx.s;
  const run = s.survival;
  if (!run || !hasKit(s, 'decompte')) return [];
  const hand = anew ? [] : (run.hand ?? []).map((n) => read(s, n));
  while (hand.length < handSize(s)) hand.push(read(s, ctx.dice.die(20)));
  run.hand = hand;
  return hand;
}

/** Rang du dé qui sortira pour ce jet. */
export function dieAt(s: GameState, kind: 'act' | 'save'): number {
  const hand = s.survival?.hand ?? [];
  const byValue = hand.map((n, i) => ({ n, i })).sort((a, b) => a.n - b.n);
  if (kind === 'save') return byValue[hasTrait(s, 'retenue') && hand.length > 1 ? 1 : 0]?.i ?? 0;
  const picked = s.survival?.handPick;
  return picked !== undefined && picked < hand.length ? picked : (byValue.at(-1)?.i ?? 0);
}

/** Le dé que ce personnage jouera, connu d'avance (aperçu des jets) ; null : un dé ordinaire. */
export function foreseen(s: GameState, c: Creature, kind: 'act' | 'save' = 'act'): number | null {
  if (!s.combat || c.id !== s.survival?.heroId || !hasKit(s, 'decompte')) return null;
  return s.survival.hand?.[dieAt(s, kind)] ?? null;
}

/** Un dé quitte sa main, un autre y entre. */
function play(ctx: Ctx, i: number, what: string): number {
  const s = ctx.s;
  const run = s.survival;
  const hero = heroOf(s);
  const hand = [...(run?.hand ?? [])];
  const die = hand[i] ?? ctx.dice.die(20);
  if (!run) return die;
  hand[i] = read(s, ctx.dice.die(20));
  run.hand = hand;
  delete run.handPick;
  log(ctx, 'info', `${what} : le ${die} sort de sa main, un ${hand[i]} y entre.`);
  if (die <= 5 && hero && !hero.dead && hasTrait(s, 'marge-erreur'))
    hero.tempHp = Math.max(hero.tempHp, 5);
  return die;
}

/** Le d20 d'une attaque, d'une action ou d'une sauvegarde : de la main de Décompte, ou lancé. */
export function d20For(ctx: Ctx, c: Creature, kind: 'act' | 'save'): number {
  const s = ctx.s;
  if (!s.combat || c.id !== s.survival?.heroId || !hasKit(s, 'decompte')) return ctx.dice.die(20);
  fillHand(ctx);
  return play(ctx, dieAt(s, kind), kind === 'save' ? 'Sauvegarde' : c.name);
}

/** « L'erreur volontaire » : le premier ennemi du round qui l'attaque joue son plus mauvais dé. */
export function misledDie(ctx: Ctx, attacker: Creature, target: Creature): number | null {
  const s = ctx.s;
  const run = s.survival;
  const combat = s.combat;
  if (!run || !combat || attacker.side !== 'enemy' || target.id !== run.heroId) return null;
  if (!hasVariant(s, 'decompte', 'b') || combat.misled === combat.round) return null;
  combat.misled = combat.round;
  fillHand(ctx);
  const hand = run.hand ?? [];
  return play(ctx, hand.indexOf(Math.min(...hand)), `${attacker.name} se trompe exprès`);
}

/** Choisir le dé qui sortira à la prochaine action, ou rejeter toute la main (Boulier du juge). */
export function setHand(ctx: Ctx, intent: Extract<Intent, { type: 'hand' }>): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run || !s.combat || !hasKit(s, 'decompte')) fail('not_allowed', 'Pas de dés en main.');
  if (s.combat.activeId !== run.heroId) fail('not_your_turn', 'Ce n’est pas son tour.');
  if (intent.anew) {
    if (throwsLeft(s) < 1) fail('not_allowed', 'Le boulier a déjà servi cette vague.');
    run.handThrows = (run.handThrows ?? 0) + 1;
    delete run.handPick;
    log(ctx, 'info', `Boulier du juge : une main neuve, ${fillHand(ctx, true).join(', ')}.`);
    return;
  }
  const i = intent.pick;
  if (i === undefined || !Number.isInteger(i) || i < 0 || i >= (run.hand ?? []).length)
    fail('invalid_target', 'Choisissez un dé de sa main.');
  run.handPick = i;
}

/** Une Frappe de Décompte est résolue : ce que ses cartes en font. */
export function afterCount(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  natural: number,
  hit: boolean,
  critical: boolean,
): void {
  const s = ctx.s;
  if (attacker.id !== s.survival?.heroId || !hasKit(s, 'decompte')) return;
  if (critical && hasTrait(s, 'facture')) {
    s.money += 300;
    ctx.events.push({ type: 'moneyChanged', delta: 300 });
    log(ctx, 'info', 'La facture : 3 po.');
  }
  if (natural <= 5 && hasTrait(s, 'cause') && !target.dead && s.creatures.includes(target)) {
    const roll = rollDice(ctx, 2, 6);
    log(ctx, 'damage', `Cause et effet : ${target.name} subit ${roll.total} dégâts de force.`);
    applyDamage(ctx, target, roll.total, false, 0, 'force');
  }
  if (!hit && s.combat && s.combat.activeId === attacker.id && hasTrait(s, 'report'))
    s.combat.attacksThisTurn = Math.max(0, s.combat.attacksThisTurn - 1);
}

/** Frappe stratégique : dés de précision de sa première Frappe du tour. */
export function strategicDice(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
  weapon: { kind: string; agile?: boolean; finesse?: boolean },
): number {
  const n = templateOf(world, attacker).abilities.strategicStrikeDice ?? 0;
  if (!n || target.structure || s.combat?.activeId !== attacker.id) return 0;
  if (s.combat.attacksThisTurn > 0) return 0;
  return weapon.kind === 'ranged' || weapon.agile || weapon.finesse ? n : 0;
}
