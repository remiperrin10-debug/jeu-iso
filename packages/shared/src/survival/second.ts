/**
 * La deuxième moitié de la run (26/12/2026) : après la victoire de la vague 10, les vagues 11 à 20,
 * jusqu'à une seconde victoire ; puis le mode sans fin. Deux mécaniques lui sont propres :
 *
 *  - les malédictions : dès la vague 11, après chaque vague, une à choisir parmi trois. Elles
 *    restent, se cumulent, et multiplient le score (l'XP des ennemis abattus ensuite) ;
 *  - la pièce de maître : à chaque vague, un article cher chez l'intendant (objet du GM Core,
 *    relique, place de renfort ou ouvrage unique). On peut le faire garder pour la vague suivante.
 *
 * Les malédictions, les reliques et les ouvrages sont des inventions du jeu. Les objets viennent du
 * GM Core (data/runes.ts, data/worn.ts, data/equipment.ts : pages, niveaux et prix officiels).
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { formatMoney, itemById } from '../data/equipment.ts';
import type { GameState, Intent, SurvivalState } from '../state/types.ts';
import { MASTERWORKS, upgradeById } from './cards.ts';
import type { Reward } from './hero.ts';
import { hasUpgrade, maxRelics, relicById, relicsLeft } from './relics.ts';
import { deliver, haggle, maxCompanions, pick, runeUsers, tradeRelic } from './shop.ts';
import { hasPact } from './threats.ts';
import { SECOND_HALF, WAVE_COUNT } from './waves.ts';

// ---------------------------------------------------------------------------------------------
// Malédictions
// ---------------------------------------------------------------------------------------------

export interface CurseDef {
  id: string;
  name: string;
  /** Ce qu'elle fait, une fois ; prise deux fois, elle le fait deux fois. */
  effect: string;
  /** Ce qu'elle ajoute au multiplicateur du score, en pour cent. */
  score: number;
  /** Fois où l'on peut la prendre. */
  most: number;
}

export const CURSES: readonly CurseDef[] = [
  { id: 'nuee', name: 'Nuée', effect: '10 % d’ennemis en plus.', score: 20, most: 9 },
  {
    id: 'sang',
    name: 'Sang épais',
    effect: 'Chaque ennemi arrive avec 5 PV temporaires de plus.',
    score: 15,
    most: 9,
  },
  {
    id: 'griffes',
    name: 'Griffes longues',
    effect: 'Les coups des ennemis font 2 dégâts de plus.',
    score: 15,
    most: 5,
  },
  {
    id: 'instinct',
    name: 'Instinct de meute',
    effect: 'Les ennemis ont +1 à leurs jets d’attaque.',
    score: 20,
    most: 3,
  },
  { id: 'cuir', name: 'Cuir tanné', effect: 'Les ennemis ont +1 à la CA.', score: 20, most: 3 },
  {
    id: 'plomb',
    name: 'Sceaux de plomb',
    effect: 'Les ennemis ont +1 à leurs jets de sauvegarde.',
    score: 20,
    most: 3,
  },
  {
    id: 'hate',
    name: 'Tambours de marche',
    effect: 'Les ennemis se déplacent de 5 ft de plus.',
    score: 10,
    most: 3,
  },
  {
    id: 'colosse',
    name: 'Colosse',
    effect: 'L’ennemi le plus fort de chaque vague a 40 PV temporaires de plus.',
    score: 15,
    most: 4,
  },
  {
    id: 'lezarde',
    name: 'Cœur lézardé',
    effect: 'Le cœur perd 10 PV au début de chaque vague.',
    score: 15,
    most: 4,
  },
  {
    id: 'veille',
    name: 'Nuits blanches',
    effect: 'Vos héros perdent 5 PV au début de chaque vague.',
    score: 10,
    most: 3,
  },
  {
    id: 'coffre',
    name: 'Coffre percé',
    effect: 'Chaque vague rapporte 15 % d’or en moins.',
    score: 10,
    most: 4,
  },
  {
    id: 'rouille',
    name: 'Rouille',
    effect: 'Chaque vague rapporte 2 pièces de construction de moins.',
    score: 10,
    most: 2,
  },
];

export const curseById = (id: string): CurseDef | undefined => CURSES.find((c) => c.id === id);

/** Combien de fois cette malédiction pèse sur la run. */
export function curseCount(s: GameState, id: string): number {
  return (s.survival?.curses ?? []).filter((x) => x === id).length;
}

/** Multiplicateur du score : 1, puis ce qu'ajoute chaque malédiction. */
export function scoreFactor(run: SurvivalState): number {
  return 1 + (run.curses ?? []).reduce((n, id) => n + (curseById(id)?.score ?? 0), 0) / 100;
}

/** « ×1,45 ». */
export const factorText = (run: SurvivalState): string =>
  `×${scoreFactor(run).toFixed(2).replace('.', ',').replace(/,?0+$/, '')}`;

/** Trois malédictions au choix, différentes, après une vague de la deuxième moitié. */
export function rollCurses(ctx: Ctx): void {
  const run = ctx.s.survival;
  if (!run || run.wave <= WAVE_COUNT) return;
  const out: string[] = [];
  while (out.length < 3) {
    const c = pick(
      ctx,
      CURSES.filter((x) => !out.includes(x.id) && curseCount(ctx.s, x.id) < x.most),
    );
    if (!c) break;
    out.push(c.id);
  }
  run.curseOffer = out;
}

export function chooseCurse(ctx: Ctx, intent: Extract<Intent, { type: 'chooseCurse' }>): void {
  const run = ctx.s.survival;
  const id = run?.curseOffer?.[intent.index];
  const c = curseById(id ?? '');
  if (!run || run.phase !== 'prep' || ctx.s.combat || !c)
    fail('not_allowed', 'Aucune malédiction à choisir.');
  run.curses = [...(run.curses ?? []), c.id];
  run.curseOffer = null;
  log(ctx, 'info', `Malédiction « ${c.name} » : ${c.effect} Score ${factorText(run)}.`);
}

// ---------------------------------------------------------------------------------------------
// La pièce de maître
// ---------------------------------------------------------------------------------------------

export interface Prize {
  kind: 'item' | 'relic' | 'crew' | 'work';
  id: string;
  qty: number;
  /** Prix de base, en cuivre. */
  price: number;
  /** Mise de côté pour la vague suivante. */
  kept?: boolean;
}

/** Objets chers du GM Core, et la vague après laquelle l'intendant peut en trouver un. */
const PRIZE_ITEMS: readonly { id: string; from: number; qty?: number }[] = [
  { id: 'baguette-boule-de-feu', from: 10 },
  { id: 'baguette-rapidite', from: 10 },
  { id: 'baguette-lenteur', from: 10 },
  { id: 'baguette-mur-feu', from: 10 },
  { id: 'baguette-vol', from: 10 },
  { id: 'baguette-mur-pierre', from: 14 },
  { id: 'baguette-blizzard', from: 14 },
  { id: 'sandales-ailees', from: 10 },
  { id: 'bottes-bond-superieures', from: 13 },
  { id: 'rune-frappe-superieure', from: 10 },
  { id: 'rune-resilience-superieure', from: 13 },
  { id: 'potion-soins-superieure', from: 10, qty: 2 },
];

/** Ce que l'on paie pour une relique, un ouvrage unique ou une place de renfort (cuivre). */
const relicPrice = (wave: number): number => (60 + 6 * wave) * 100;
const WORK_PRICE = 20_000;
const CREW_PRICE = 15_000;

function ownsItem(s: GameState, id: string): boolean {
  return s.creatures.some(
    (c) => c.side === 'party' && !c.dead && c.inventory.some((i) => i.itemId === id),
  );
}

/** Tirer la pièce de maître de la vague (une pièce mise de côté reste là). */
export function rollPrize(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.endless || !run.works) return;
  if (run.prize?.kept) {
    run.prize = { ...run.prize };
    delete run.prize.kept;
    return;
  }
  const items = PRIZE_ITEMS.filter((x) => {
    if (run.wave < x.from || x.id === run.prize?.id) return false;
    const def = itemById(x.id);
    if (def.rune) return runeUsers(s, x.id).length > 0 && !ownsItem(s, x.id);
    return !!def.heal || !ownsItem(s, x.id);
  });
  const works = MASTERWORKS.filter((x) => !hasUpgrade(s, x.id) && x.id !== run.prize?.id);
  const relics = relicsLeft(s).filter((x) => x.id !== run.prize?.id);
  const kinds: Prize['kind'][] = [
    ...(items.length ? (['item', 'item', 'item'] as const) : []),
    ...(relics.length ? (['relic', 'relic'] as const) : []),
    ...(works.length ? (['work', 'work'] as const) : []),
    ...(!run.extraCrew && maxCompanions(s) > 0 && run.prize?.kind !== 'crew'
      ? (['crew', 'crew'] as const)
      : []),
  ];
  const kind = pick(ctx, kinds);
  const item = kind === 'item' ? pick(ctx, items) : undefined;
  const other = kind === 'relic' ? pick(ctx, relics) : kind === 'work' ? pick(ctx, works) : null;
  run.prize = item
    ? {
        kind: 'item',
        id: item.id,
        qty: item.qty ?? 1,
        price: itemById(item.id).price * (item.qty ?? 1),
      }
    : other && kind
      ? { kind, id: other.id, qty: 1, price: kind === 'relic' ? relicPrice(run.wave) : WORK_PRICE }
      : kind === 'crew'
        ? { kind, id: 'place', qty: 1, price: CREW_PRICE }
        : null;
}

/** Nom et description de la pièce de maître. */
export function prizeText(p: Prize): { name: string; text: string } {
  if (p.kind === 'crew')
    return {
      name: 'Troisième renfort',
      text: 'Une place de renfort de plus jusqu’à la fin de la run, et le prochain engagé à moitié prix.',
    };
  if (p.kind === 'item') {
    const def = itemById(p.id);
    return { name: p.qty > 1 ? `${def.name} ×${p.qty}` : def.name, text: def.description };
  }
  const x = p.kind === 'relic' ? relicById(p.id) : upgradeById(p.id);
  return { name: x?.name ?? p.id, text: x?.effect ?? '' };
}

/** Prix du moment : les mêmes remises et hausses que le reste de la boutique. */
export function prizePrice(s: GameState, p: Prize): number {
  return Math.round((p.price * haggle(s)) / 100) * 100;
}

/** Faut-il rendre une relique pour prendre celle-ci ? */
export function prizeSwaps(s: GameState, p: Prize): boolean {
  return p.kind === 'relic' && (s.survival?.relics ?? []).length >= maxRelics(s);
}

export function buyPrize(ctx: Ctx, intent: Extract<Intent, { type: 'buyPrize' }>): void {
  const s = ctx.s;
  const run = s.survival;
  const p = run?.prize;
  if (!run || run.phase !== 'prep' || s.combat || !p)
    fail('not_allowed', 'Pas de pièce de maître en ce moment.');
  const price = prizePrice(s, p);
  if (s.money < price) fail('not_allowed', `Pas assez d’or : il faut ${formatMoney(price)}.`);
  const { name, text } = prizeText(p);
  if (p.kind === 'crew' && hasPact(s, 'ermite'))
    fail('not_allowed', 'Vœu de l’ermite : plus aucun renfort.');
  // L'échange se vérifie avant de payer.
  if (prizeSwaps(s, p)) tradeRelic(ctx, intent.drop);
  s.money -= price;
  ctx.events.push({ type: 'moneyChanged', delta: -price });
  run.prize = null;
  log(ctx, 'info', `Pièce de maître achetée : ${name} (${formatMoney(price)}).`);
  if (p.kind === 'crew') {
    run.extraCrew = 1;
    run.voucher = true;
    return;
  }
  const r: Reward = {
    kind: p.kind === 'relic' ? 'relic' : 'permanent',
    id: p.kind === 'work' ? `ouvrage-${p.id}` : p.id,
    qty: p.qty,
    label: name,
    description: text,
  };
  deliver(ctx, r, intent.forId);
}

/** Faire mettre la pièce de maître de côté (ou y renoncer). */
export function keepPrize(ctx: Ctx, intent: Extract<Intent, { type: 'keepPrize' }>): void {
  const run = ctx.s.survival;
  if (!run?.prize || run.phase !== 'prep' || ctx.s.combat)
    fail('not_allowed', 'Pas de pièce de maître en ce moment.');
  if (intent.keep) run.prize = { ...run.prize, kept: true };
  else {
    run.prize = { ...run.prize };
    delete run.prize.kept;
  }
}

/** La seconde victoire est-elle celle de cette vague ? */
export function isTriumph(run: SurvivalState): boolean {
  return !!run.endless && run.wave === SECOND_HALF && !run.triumph;
}
