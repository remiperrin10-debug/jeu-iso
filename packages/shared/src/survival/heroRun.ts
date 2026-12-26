/**
 * Héros de la survie, entre deux vagues (26/12/2026) : serments et réparation d'Ost, cartes propres,
 * sorts à remettre à la place de ceux que Vesper a oubliés, question de la victoire.
 */
import { remakeHero } from '../combat/heroPowers.ts';
import { maxHpOf } from '../combat/conditions.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log, templateOf } from '../combat/core.ts';
import { spellById } from '../data/spells.ts';
import { preparableSpells } from '../state/initialState.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { fillHand } from '../combat/heroPowers2.ts';
import { withRunDice } from './daily.ts';
import { pardon } from './omens.ts';
import {
  OATHS,
  OST_HP_PER_PIECE,
  OST_HP_RIVETS,
  countOath,
  hasKit,
  hasTrait,
  hasVariant,
  kitOf,
  oathById,
  traitsLeft,
  variantDef,
} from './heroes.ts';
import type { TraitDef } from './heroes.ts';
import { pick } from './shop.ts';

const heroOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.id === s.survival?.heroId);

/** Profil recalculé ; les PV max gagnés s'ajoutent aux PV du moment. */
function grown(ctx: Ctx): void {
  const hero = heroOf(ctx.s);
  if (!hero) return;
  const before = maxHpOf(ctx.world, hero);
  remakeHero(ctx);
  const max = maxHpOf(ctx.world, hero);
  hero.hp = Math.min(max, hero.hp + Math.max(0, max - before));
  hero.speedFeet = templateOf(ctx.world, hero).speedFeet;
}

/** Ost a un serment à recevoir : trois au choix. */
export function offerOath(ctx: Ctx): void {
  const run = ctx.s.survival;
  if (!run?.hero || !hasKit(ctx.s, 'ost') || run.oathOffer?.length) return;
  if ((run.oathDue ?? 0) <= 0) return;
  let left = OATHS.filter((o) => countOath(run.hero, o.id) < o.most);
  const out: string[] = [];
  withRunDice(ctx, `serment ${(run.hero.oaths ?? []).length}`, () => {
    while (out.length < 3) {
      const o = pick(ctx, left);
      if (!o) break;
      left = left.filter((x) => x !== o);
      out.push(o.id);
    }
  });
  run.oathOffer = out;
}

export function chooseOath(ctx: Ctx, intent: Extract<Intent, { type: 'chooseOath' }>): void {
  const run = ctx.s.survival;
  const o = oathById(run?.oathOffer?.[intent.index] ?? '');
  if (!run?.hero || ctx.s.combat || !o) fail('not_allowed', 'Aucun serment à recevoir.');
  run.hero = { ...run.hero, oaths: [...(run.hero.oaths ?? []), o.id] };
  run.oathDue = Math.max(0, (run.oathDue ?? 1) - 1);
  run.oathOffer = null;
  grown(ctx);
  log(ctx, 'info', `${o.name} : ${o.effect}`);
  offerOath(ctx);
}

/** PV rendus à Ost par pièce de construction. */
export const ostHpPerPiece = (s: GameState): number =>
  hasTrait(s, 'rivets') ? OST_HP_RIVETS : OST_HP_PER_PIECE;

/** Pièces qu'il faudrait pour le remettre à neuf, dans la limite de ce qu'on a. */
export function ostRepair(s: GameState, world: World): { missing: number; pieces: number } {
  const hero = heroOf(s);
  if (!hero || hero.dead || !hasKit(s, 'ost')) return { missing: 0, pieces: 0 };
  const missing = Math.max(0, maxHpOf(world, hero) - hero.hp);
  return {
    missing,
    pieces: Math.min(s.survival?.works?.points ?? 0, Math.ceil(missing / ostHpPerPiece(s))),
  };
}

export function mendHero(ctx: Ctx, intent: Extract<Intent, { type: 'mendHero' }>): void {
  const s = ctx.s;
  const run = s.survival;
  const hero = heroOf(s);
  if (!run?.works || !hero || s.combat || run.phase !== 'prep' || !hasKit(s, 'ost'))
    fail('not_allowed', 'On répare Ost entre deux vagues.');
  const { missing, pieces } = ostRepair(s, ctx.world);
  if (missing === 0) fail('not_allowed', `${hero.name} n’a pas une bosse.`);
  const qty = Math.min(pieces, intent.qty);
  if (!Number.isInteger(intent.qty) || qty < 1)
    fail('not_allowed', 'Pas assez de pièces de construction.');
  const gained = Math.min(missing, qty * ostHpPerPiece(s));
  run.works = { ...run.works, points: run.works.points - qty };
  hero.hp += gained;
  ctx.events.push({ type: 'healed', creatureId: hero.id, amount: gained });
  log(
    ctx,
    'info',
    `${hero.name} : ${gained} PV redressés au marteau (${qty} pièce${qty > 1 ? 's' : ''}).`,
  );
}

/** Vesper retrouve ses derniers sorts oubliés ; leurs noms. */
export function recallSpells(ctx: Ctx, n: number): string[] {
  const run = ctx.s.survival;
  const lost = run?.hero?.forgotten ?? [];
  if (!run?.hero || lost.length === 0) return [];
  const back = lost.slice(-n).map((x) => spellById(x).name);
  run.hero = { ...run.hero, forgotten: lost.slice(0, -n) };
  grown(ctx);
  log(ctx, 'info', `Retrouvés : ${back.join(', ')}.`);
  return back;
}

/** Une carte propre au héros. Faux : elle n'est pas à lui, ou il l'a déjà. */
export function gainTrait(ctx: Ctx, id: string): boolean {
  const run = ctx.s.survival;
  const t = kitOf(ctx.s)?.traits.find((x) => x.id === id);
  if (!run?.hero || !t || hasTrait(ctx.s, id)) return false;
  run.hero = { ...run.hero, traits: [...(run.hero.traits ?? []), id] };
  if (id === 'autre') recallSpells(ctx, 3);
  if (id === 'amnistie') pardon(ctx);
  if (id === 'grave') run.oathDue = (run.oathDue ?? 0) + 1;
  grown(ctx);
  fillHand(ctx);
  offerOath(ctx);
  return true;
}

/** Montée de niveau d'un héros à sa propre fiche : trois de ses cartes, une à garder. */
export function drawLevelTraits(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.pendingLevel || !kitOf(s)?.fighter) return;
  let left = traitsLeft(s);
  const out: TraitDef[] = [];
  withRunDice(ctx, `niveau ${run.pendingLevel}`, () => {
    while (out.length < 3) {
      const t = pick(ctx, left);
      if (!t) break;
      left = left.filter((x) => x !== t);
      out.push(t);
    }
  });
  run.levelTraits = out.map((t) => t.id);
}

/** Vesper : un autre sort à la place de chaque sort oublié, dans ce qui lui reste. */
export function refillForgotten(ctx: Ctx): void {
  const s = ctx.s;
  const gone = s.survival?.hero?.forgotten ?? [];
  const hero = heroOf(s);
  const sc = hero ? templateOf(ctx.world, hero).spellcasting : undefined;
  if (!hero?.spellcasting || !sc || gone.length === 0) return;
  const news: string[] = [];
  hero.spellcasting.slots = hero.spellcasting.slots.map((x, i, all) => {
    if (!gone.includes(x.spellId)) return x;
    const options = x.kind === 'font' ? [] : preparableSpells(sc, { rank: x.rank, kind: x.kind });
    const used = all.map((y) => y.spellId);
    const next =
      options.find(
        (id) => !used.includes(id) && !news.includes(id) && spellById(id).rank === x.rank,
      ) ??
      options.find((id) => !used.includes(id) && !news.includes(id)) ??
      options[0];
    if (!next) return x;
    news.push(next);
    return { ...x, spellId: next };
  });
  if (news.length > 0)
    log(
      ctx,
      'info',
      `À la place de ce qu’elle a oublié, ${hero.name} prépare : ${news.map((x) => spellById(x).name).join(', ')}. Le grimoire permet de changer.`,
    );
}

/** « Vesper entière » : tout lui revient à chaque niveau. */
export const keepsForgotten = (s: GameState): boolean => !hasVariant(s, 'vesper', 'a');

/** La question de la victoire : la réponse ouvre une variante pour les runs suivantes. */
export function answerHero(ctx: Ctx, intent: Extract<Intent, { type: 'answerHero' }>): void {
  const run = ctx.s.survival;
  const k = kitOf(ctx.s);
  const v = k ? variantDef(k, intent.variant) : undefined;
  if (!run?.victory || !k || !v) fail('not_allowed', 'Personne ne vous a posé de question.');
  if (run.heroAnswer) fail('not_allowed', 'Vous avez déjà répondu.');
  run.heroAnswer = v.id;
  log(ctx, 'turn', `« ${v.answer} » Variante ouverte : ${v.name}.`);
}
