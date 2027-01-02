/**
 * Rogue Riders : les étals d'une halte (demandes de Rémi, 02/01/2027). À chaque fourche, deux pistes ;
 * au bout de chacune, un combat, puis un cadeau et deux étals que l'on connaît d'avance. Chaque étal
 * montre trois offres, dans une seule monnaie, et les renouvelle dans cette même monnaie, jamais
 * contre des crans.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { CURES, cureById, isCureItem } from '../data/cures.ts';
import type { CureId } from '../data/cures.ts';
import { DRILLS, DRILL_IDS } from '../data/drills.ts';
import type { DrillId } from '../data/drills.ts';
import { companionSpec } from '../data/pregens.ts';
import { PILOTS, PILOT_ID, pilotOfTemplate } from '../data/roadPilots.ts';
import { WAGONS } from '../data/wagons.ts';
import { takeFrom } from '../inventory/bag.ts';
import type { Creature, GameState } from '../state/types.ts';
import { guardProblem, hireMan, pilotAboard, pilotGold, seatPilot, wagonsAround } from './halt.ts';
import { actOf } from './journey.ts';
import { wagonsOf, working } from './layout.ts';
import {
  PURSE_GOLD,
  asked,
  cardOffers,
  drawCard,
  drawThing,
  goldProblem,
  goodOffers,
  moveGold,
} from './prizes.ts';
import type { MercOffer, RoadGift, RoadMarket, RoadPrize, StallId, WagonKind } from './types.ts';

export interface StallDef {
  name: string;
  /** Ce que l'on y fait, en une phrase. */
  text: string;
  coin: 'or' | 'ferraille' | null;
}

export const STALLS: Readonly<Record<StallId, StallDef>> = {
  cadeau: {
    name: 'Un cadeau',
    text: 'Une chose parmi trois, sans payer.',
    coin: null,
  },
  marchand: {
    name: 'Le marchand',
    text: 'Armes, runes et objets, contre de l’or. Il rachète aussi.',
    coin: 'or',
  },
  soigneur: {
    name: 'Le soigneur',
    text: 'Soins et élixirs, contre de l’or. Lui seul efface le poids des chutes.',
    coin: 'or',
  },
  atelier: {
    name: 'L’atelier',
    text: 'Wagons, améliorations, ouvrages et réparations, contre de la ferraille.',
    coin: 'ferraille',
  },
  entraineur: {
    name: 'L’entraîneur',
    text: 'Une carte parmi trois, offerte. Les suivantes se paient en or.',
    coin: 'or',
  },
  mercenaires: {
    name: 'Les mercenaires',
    text: 'Hommes d’armes, cochers, et leçons pour vos Riders, contre de l’or.',
    coin: 'or',
  },
};
/** Ceux d'une piste ; le cadeau peut prendre la place de l'un d'eux. */
export const TRADES: readonly Exclude<StallId, 'cadeau'>[] = [
  'marchand',
  'soigneur',
  'atelier',
  'entraineur',
  'mercenaires',
];
/** Offres par étal. */
export const OFFERS = 3;

/** Cet étal est-il ouvert ici ? Poursuites d'affilée (sans carte) : ils y sont tous. */
export function stallOpen(s: GameState, id: StallId): boolean {
  const market = s.road?.market;
  return !!market && (market.stalls ? market.stalls.includes(id) : id !== 'cadeau');
}

// ---------------------------------------------------------------------------------------------
// Les prix
// ---------------------------------------------------------------------------------------------

/** 10 PV rendus à l'un des vôtres. */
export const HEAL_GOLD = 5;
/** Une chute effacée ; une leçon ; un homme d'armes : en po, et de plus à chaque acte. */
export const MEND_GOLD = 15;
export const DRILL_GOLD = 30;
export const MAN_GOLD = 20;
const dearer = (s: GameState, po: number, by: number): number =>
  asked(s, po + by * (actOf(s.road?.trip) - 1));
export const healGold = (s: GameState): number => asked(s, HEAL_GOLD);
export const mendGold = (s: GameState): number => dearer(s, MEND_GOLD, 5);
export const packGold = (s: GameState, x: { cure: CureId; qty: number }): number =>
  asked(s, (cureById(x.cure)?.gold ?? 0) * x.qty);
export function offerGold(s: GameState, x: MercOffer): number {
  if (x.kind === 'pilot') return pilotGold(s, x.id);
  // Les Dételés connaissent tout le monde.
  const less = (s.road?.rep?.deteles ?? 0) >= 1 ? 5 : 0;
  return x.kind === 'man' ? dearer(s, MAN_GOLD - less, 5) : dearer(s, DRILL_GOLD - less, 15);
}
/** D'autres offres : de plus en plus cher à la même halte. */
export function stallPrice(s: GameState, id: StallId): { gold: number; works: number } {
  const n = s.road?.market?.rolls?.[id] ?? 0;
  return STALLS[id].coin === 'ferraille'
    ? { gold: 0, works: 1 + n }
    : { gold: asked(s, 6 + 4 * n), works: 0 };
}

// ---------------------------------------------------------------------------------------------
// Ce qu'ils proposent
// ---------------------------------------------------------------------------------------------

/** `n` choses différentes ; répétée dans la liste, une chose sort plus souvent. */
export function draw<T>(ctx: Ctx, from: readonly T[], n: number): T[] {
  let left = [...from];
  const out: T[] = [];
  while (out.length < n && left.length > 0) {
    const x = left[ctx.dice.die(left.length) - 1];
    if (x === undefined) break;
    out.push(x);
    left = left.filter((y) => y !== x);
  }
  return out;
}

function wagonOffers(ctx: Ctx): WagonKind[] {
  const owned = new Set(wagonsOf(ctx.s).map((w) => w.kind));
  return draw(
    ctx,
    // Un commun a quatre billets, un peu commun deux, un rare un seul.
    wagonsAround(ctx.s)
      .filter((k) => !owned.has(k))
      .flatMap((k) => Array.from({ length: { 1: 4, 2: 2, 3: 1 }[WAGONS[k].rarity] }, () => k)),
    OFFERS,
  );
}

const PACKS: Readonly<Record<1 | 2 | 3, readonly { cure: CureId; qty: number }[]>> = {
  1: [
    { cure: 'elixir-vie-mineur', qty: 4 },
    { cure: 'potion-soins-mineure', qty: 3 },
    { cure: 'potion-soins-inferieure', qty: 1 },
    { cure: 'potion-soins-inferieure', qty: 2 },
    { cure: 'elixir-vie-inferieur', qty: 1 },
  ],
  2: [
    { cure: 'potion-soins-mineure', qty: 4 },
    { cure: 'potion-soins-inferieure', qty: 2 },
    { cure: 'potion-soins-inferieure', qty: 3 },
    { cure: 'elixir-vie-inferieur', qty: 2 },
    { cure: 'potion-soins-moderee', qty: 1 },
  ],
  3: [
    { cure: 'potion-soins-inferieure', qty: 3 },
    { cure: 'elixir-vie-inferieur', qty: 3 },
    { cure: 'potion-soins-moderee', qty: 1 },
    { cure: 'potion-soins-moderee', qty: 2 },
    { cure: 'potion-soins-superieure', qty: 1 },
  ],
};
const packOffers = (ctx: Ctx): { cure: CureId; qty: number }[] =>
  draw(ctx, PACKS[actOf(ctx.s.road?.trip)], OFFERS).map((x) => ({ ...x }));

const MEN = ['garde-bouclier', 'garde-hallebarde', 'garde-archer'] as const;
export const ridersAboard = (s: GameState): Creature[] =>
  s.creatures.filter((c) => !!c.companion && !c.dead);
/** Les leçons qu'il peut encore prendre. */
export const drillsLeft = (ctx: Pick<Ctx, 's' | 'world'>, c: Creature): DrillId[] =>
  DRILL_IDS.filter(
    (id) =>
      !c.drills?.includes(id) &&
      (!DRILLS[id].strikes || !ctx.world.templates[c.templateId]?.spellcasting),
  );

/** Toujours un homme d'armes et une leçon, quand il y en a ; le troisième change. */
function mercOffers(ctx: Ctx): MercOffer[] {
  const men: MercOffer[] = MEN.map((id) => ({ kind: 'man', id }));
  const pilots: MercOffer[] = PILOTS.map((x) => x.id)
    .filter((id) => id !== pilotAboard(ctx.s)?.templateId && id !== PILOT_ID)
    .map((id) => ({ kind: 'pilot', id }));
  const drills: MercOffer[] = ridersAboard(ctx.s).flatMap((c) =>
    drillsLeft(ctx, c).map((drill) => ({
      kind: 'drill' as const,
      rider: c.companion ?? '',
      drill,
    })),
  );
  const man = draw(ctx, men, 1);
  const drill = draw(ctx, drills, 1);
  const more = draw(
    ctx,
    [...men, ...pilots, ...pilots, ...drills].filter((x) => !man.includes(x) && !drill.includes(x)),
    OFFERS - man.length - drill.length,
  );
  const first: MercOffer[] = pilotAboard(ctx.s) ? [] : [{ kind: 'pilot', id: PILOT_ID }];
  return [...first, ...man, ...drill, ...more].slice(0, OFFERS);
}

/** Le cadeau d'après un combat : une carte, un objet, ou de l'or. */
function fightGift(ctx: Ctx, why: string, rich: boolean): RoadGift {
  const card = drawCard(ctx, rich ? 2 : 1);
  const po = PURSE_GOLD[actOf(ctx.s.road?.trip)] * (rich ? 1.5 : 1);
  return {
    why,
    options: [
      ...(card ? [{ kind: 'card' as const, card: card.id }] : []),
      { kind: 'thing', reward: drawThing(ctx) },
      { kind: 'gold', po: Math.round(po / 5) * 5 },
    ],
  };
}

/** Personne ne s'est battu : de quoi ne pas repartir les mains vides, et guère plus. */
function smallGift(ctx: Ctx, why: string): RoadGift {
  const act = actOf(ctx.s.road?.trip);
  return {
    why,
    options: [
      { kind: 'cures', cure: 'potion-soins-mineure', qty: 1 + act },
      { kind: 'works', n: 1 + act },
      { kind: 'gold', po: 5 + 5 * act },
    ],
  };
}

/** Celui d'une piste : de la ferraille, des soins, ou une carte rare. */
function roadGift(ctx: Ctx): RoadGift {
  const act = actOf(ctx.s.road?.trip);
  const card = drawCard(ctx, 2);
  const cures = (
    {
      1: { cure: 'potion-soins-inferieure', qty: 4 },
      2: { cure: 'elixir-vie-inferieur', qty: 5 },
      3: { cure: 'potion-soins-moderee', qty: 5 },
    } as const
  )[act];
  const options: RoadPrize[] = [
    ...(card ? [{ kind: 'card' as const, card: card.id }] : []),
    { kind: 'cures', ...cures },
    { kind: 'works', n: 5 + act },
  ];
  return { why: 'Quelqu’un a laissé cela pour les prochains à passer', options };
}

/** Le cadeau d'une étape : plus riche si un chef est tombé, maigre si l'on est passé sans se battre. */
export interface StepGift {
  why: string;
  size: 'rich' | 'plain' | 'small';
}

/** Les étals ouvrent : `win`, le cadeau de l'étape. */
export function openStalls(ctx: Ctx, stalls: readonly StallId[] | undefined, win?: StepGift): void {
  const { s } = ctx;
  const road = s.road;
  if (!road) return;
  const gifts: RoadGift[] = [
    ...(win
      ? [
          win.size === 'small'
            ? smallGift(ctx, win.why)
            : fightGift(ctx, win.why, win.size === 'rich'),
        ]
      : []),
    ...Array.from({ length: road.spoils ?? 0 }, () =>
      fightGift(ctx, 'Pris à ceux que vous avez battus à pied', false),
    ),
    ...(stalls ?? []).filter((x) => x === 'cadeau').map(() => roadGift(ctx)),
  ];
  delete road.spoils;
  const market: RoadMarket = { wagons: [] };
  if (stalls)
    market.stalls = [
      ...(gifts.length > 0 ? (['cadeau'] as const) : []),
      ...stalls.filter((x) => x !== 'cadeau'),
    ];
  if (gifts.length > 0) market.gifts = gifts;
  road.market = market;
  for (const id of TRADES) if (stallOpen(s, id)) stock(ctx, id);
}

/** Un étal déballe ses trois offres. */
function stock(ctx: Ctx, id: StallId): void {
  const market = ctx.s.road?.market;
  if (!market) return;
  if (id === 'atelier') market.wagons = wagonOffers(ctx);
  if (id === 'mercenaires') market.offers = mercOffers(ctx);
  if (id === 'soigneur') market.cures = packOffers(ctx);
  if (id === 'marchand') market.goods = goodOffers(ctx);
  if (id === 'entraineur') market.cards = cardOffers(ctx);
}

export function rerollProblem(s: GameState, id: StallId): string | null {
  if (id === 'cadeau') return 'Un cadeau ne se discute pas.';
  if (!stallOpen(s, id)) return 'Cet étal n’est pas ici.';
  const { gold, works } = stallPrice(s, id);
  if ((s.survival?.works?.points ?? 0) < works) return `Il faut ${works} ferraille.`;
  return gold ? goldProblem(s, gold * 100) : null;
}

export function reroll(ctx: Ctx, id: StallId): void {
  const market = ctx.s.road?.market;
  const run = ctx.s.survival;
  if (!market || !run?.works) return;
  const { gold, works } = stallPrice(ctx.s, id);
  if (works) run.works = { ...run.works, points: run.works.points - works };
  if (gold) moveGold(ctx, -gold);
  market.rolls = { ...market.rolls, [id]: (market.rolls?.[id] ?? 0) + 1 };
  stock(ctx, id);
  log(ctx, 'info', `${STALLS[id].name} remballe, et déballe autre chose.`);
}

// ---------------------------------------------------------------------------------------------
// Les mercenaires
// ---------------------------------------------------------------------------------------------

export function hireProblem(s: GameState, index: number): string | null {
  const x = s.road?.market?.offers?.[index];
  if (!x) return 'Ils n’ont pas cela.';
  if (x.kind === 'man' && guardProblem(s)) return guardProblem(s);
  if (x.kind === 'pilot' && pilotAboard(s)?.templateId === x.id) return 'Il tient déjà les rênes.';
  if (x.kind === 'drill') {
    const c = ridersAboard(s).find((r) => r.companion === x.rider);
    if (!c) return 'Ce Rider n’est pas à bord.';
    if (c.drills?.includes(x.drill)) return 'Il le sait déjà.';
  }
  return goldProblem(s, offerGold(s, x) * 100);
}

/** Une leçon, apprise pour toute la Route. */
export function teach(ctx: Ctx, c: Creature, id: DrillId): void {
  if (c.drills?.includes(id)) return;
  c.drills = [...(c.drills ?? []), id];
  const { hp = 0, name, effect } = DRILLS[id];
  if (hp) {
    c.bonusHp = (c.bonusHp ?? 0) + hp;
    if (c.hp > 0) c.hp += hp;
  }
  log(ctx, 'info', `${c.name} apprend « ${name} » : ${effect}.`);
}

export function hire(ctx: Ctx, index: number): void {
  const s = ctx.s;
  const market = s.road?.market;
  const x = market?.offers?.[index];
  if (!market?.offers || !x) return;
  moveGold(ctx, -offerGold(s, x));
  market.offers = market.offers.filter((_, i) => i !== index);
  if (x.kind === 'pilot') return seatPilot(ctx, x.id);
  if (x.kind === 'man') {
    if (!hireMan(ctx, x.id)) fail('not_allowed', 'Plus de place à bord.');
    return;
  }
  const c = ridersAboard(s).find((r) => r.companion === x.rider);
  if (c) teach(ctx, c, x.drill);
}

export function offerText(ctx: Pick<Ctx, 's' | 'world'>, x: MercOffer): string {
  if (x.kind === 'drill') return `${companionSpec(x.rider).name} : ${DRILLS[x.drill].name}`;
  return x.kind === 'pilot'
    ? pilotOfTemplate(x.id).name
    : (ctx.world.templates[x.id]?.name ?? 'Un garde');
}

// ---------------------------------------------------------------------------------------------
// Les soins
// ---------------------------------------------------------------------------------------------

/** Ce que l'Infirmerie ajoute à chaque élixir. */
export const WARD_HP = 5;
export const cureHp = (s: GameState, id: CureId): number =>
  (cureById(id)?.hp ?? 0) + (working(s, 'dortoir')?.up === 'b' ? WARD_HP : 0);
export const curesOf = (s: GameState): { cure: CureId; qty: number }[] =>
  CURES.flatMap((x) => {
    const qty = s.road?.cures?.[x.id] ?? 0;
    return qty > 0 ? [{ cure: x.id, qty }] : [];
  });
/** PV que toute la réserve rendrait. */
export const curesTotal = (s: GameState): number =>
  curesOf(s).reduce((n, x) => n + x.qty * cureHp(s, x.cure), 0);

export function addCures(ctx: Ctx, id: CureId, qty: number): void {
  const road = ctx.s.road;
  if (!road) return;
  const n = (road.cures?.[id] ?? 0) + qty;
  road.cures = { ...road.cures, [id]: n };
  if (n <= 0) delete road.cures[id];
}

/** Tout soin en bouteille va dans la réserve commune, d'où qu'il vienne. */
export function poolCures(ctx: Ctx): void {
  const s = ctx.s;
  if (!s.road || s.combat) return;
  for (const c of s.creatures) {
    if (c.side !== 'party' || c.npcAlly || c.structure) continue;
    for (const x of [...c.inventory]) {
      if (!isCureItem(x.itemId) || x.qty < 1) continue;
      const { itemId, qty } = x;
      takeFrom(ctx, c, itemId, qty, false);
      addCures(ctx, itemId, qty);
    }
  }
}

/** Ceux qui peuvent boire, ou se faire soigner : le Capitaine, ses Riders et ses hommes d'armes. */
const patient = (s: GameState, id: string): Creature | undefined =>
  s.creatures.find((c) => c.id === id && c.side === 'party' && !c.dead && !c.structure);

export function drinkProblem(s: GameState, id: CureId, who: string): string | null {
  if (s.road?.step !== 'halt') return 'On boit à la halte.';
  if (!patient(s, who)) return 'Personne à soigner.';
  return (s.road.cures?.[id] ?? 0) < 1 ? 'Il n’en reste plus.' : null;
}

/** Un clic, une fiole, toujours la même somme. */
export function drinkCure(ctx: Ctx, id: CureId, who: string): void {
  const road = ctx.s.road;
  const c = patient(ctx.s, who);
  if (!road?.cures || !c) return;
  const max = maxHpOf(ctx.world, c);
  if (c.hp >= max) fail('not_allowed', `${c.name} se porte bien.`);
  addCures(ctx, id, -1);
  c.hp = Math.min(max, c.hp + cureHp(ctx.s, id));
  log(ctx, 'info', `${c.name} boit : ${cureById(id)?.name ?? ''} (${c.hp}/${max}).`);
}

export function fallProblem(s: GameState, who: string): string | null {
  const c = patient(s, who);
  if (!c || (!c.worn && !c.falls)) return 'Rien à effacer.';
  return goldProblem(s, mendGold(s) * 100);
}

/** Une chute de moins. */
export function mendFall(ctx: Ctx, who: string): void {
  const c = patient(ctx.s, who);
  if (!c) return;
  moveGold(ctx, -mendGold(ctx.s));
  const left = Math.max(0, (c.falls ?? c.worn ?? 0) - 1);
  if (left > 0) {
    c.falls = left;
    c.worn = Math.min(c.worn ?? 0, left);
  } else {
    delete c.falls;
    delete c.worn;
  }
  log(ctx, 'info', `${c.name} se redresse : une chute de moins à porter.`);
}
