/**
 * Rogue Riders, après le test joueur, lot B : ce que l'on gagne et ce que l'on achète.
 *
 * Deux monnaies : les pièces d'or paient les gens, les soins, les armes et les cartes ; la
 * ferraille, les wagons. Après chaque combat gagné, un étal cadeau à la halte (road/stalls.ts) : une
 * carte, un objet ou de l'or. Les objets sont ceux de Pathfinder 2e, au prix du Player Core
 * et du GM Core (runes de haut niveau réduites, comme en survie) ; l'acte dit ce que l'on trouve.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log, templateOf } from '../combat/core.ts';
import { wieldBlocker } from '../inventory/hands.ts';
import { formatMoney, itemById, sellPrice } from '../data/equipment.ts';
import { takeFrom } from '../inventory/bag.ts';
import { cureById, isCureItem } from '../data/cures.ts';
import { WEAPONS } from '../data/items.ts';
import { ROAD_CARDS, roadCardById } from '../data/roadCards.ts';
import type { RoadCard, RoadCardId } from '../data/roadCards.ts';
import { FINDS, findById } from '../data/roadFinds.ts';
import type { FindId } from '../data/roadFinds.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import type { Rarity } from '../survival/cards.ts';
import type { Reward } from '../survival/hero.ts';
import {
  MIGHTY_SCROLLS,
  SHOP,
  addItem,
  aliveCompanions,
  goldReward,
  grantItem,
  offered,
  owns,
  pick,
  runeUseless,
  servesWhom,
} from '../survival/shop.ts';
import type { ShopEntry } from '../survival/shop.ts';
import { actOf } from './journey.ts';
import { wagonsOf, working } from './layout.ts';
import { hasCard, hasFind } from './owned.ts';
import type { RoadPrize } from './types.ts';

export type { RoadPrize } from './types.ts';

const act = (s: GameState): 1 | 2 | 3 => (s.road?.trip ? actOf(s.road.trip) : 1);

/** Pièces d'or au départ. */
export const START_GOLD = 30;
/** Ramassé après chaque combat gagné ; la bourse que l'on peut choisir en plus. */
export const LOOT_GOLD: Readonly<Record<1 | 2 | 3, number>> = { 1: 20, 2: 30, 3: 45 };
export const PURSE_GOLD: Readonly<Record<1 | 2 | 3, number>> = { 1: 30, 2: 55, 3: 90 };
/** Valeur de l'objet proposé, en po. */
const THING_WORTH: Readonly<Record<1 | 2 | 3, number>> = { 1: 40, 2: 75, 3: 130 };
/** Prix d'une carte chez un marchand, en po. */
export const CARD_GOLD: Readonly<Record<Rarity, number>> = { 1: 30, 2: 55, 3: 100 };
/** Chances d'une carte commune, puis rare ; le reste, épique (sur 100). */
const ODDS: Readonly<Record<1 | 2 | 3, readonly [number, number]>> = {
  1: [68, 28],
  2: [46, 42],
  3: [28, 47],
};
/** Vague de la survie qui donnerait les mêmes articles : l'acte en débloque de plus rares. */
const TIER: Readonly<Record<1 | 2 | 3, number>> = { 1: 2, 2: 6, 3: 11 };
export const CARDS_SOLD = 3;

// ---------------------------------------------------------------------------------------------
// L'or
// ---------------------------------------------------------------------------------------------

export const goldOwned = (s: GameState): number => Math.floor(s.money / 100);

/** Gagner ou dépenser de l'or, en po. */
export function moveGold(ctx: Ctx, po: number): void {
  const before = ctx.s.money;
  ctx.s.money = Math.max(0, before + Math.round(po * 100));
  if (ctx.s.money !== before)
    ctx.events.push({ type: 'moneyChanged', delta: ctx.s.money - before });
}

/** Un prix en po, une fois le tampon et la mauvaise réputation comptés. */
export const asked = (s: GameState, po: number): number =>
  Math.max(
    1,
    Math.round(po * (hasFind(s, 'tampon') ? 0.75 : 1) * (1 + 0.1 * (s.road?.robbed ?? 0))),
  );

export const goldProblem = (s: GameState, cp: number): string | null =>
  s.money < cp ? `Il faut ${formatMoney(cp)}.` : null;

// ---------------------------------------------------------------------------------------------
// Les cartes
// ---------------------------------------------------------------------------------------------

export const cardsOf = (s: GameState): RoadCard[] =>
  (s.road?.cards ?? []).flatMap((id) => roadCardById(id) ?? []);

/** Les cartes que l'on a déjà et qui se renforcent avec celle-ci. */
export const answersTo = (s: GameState, card: RoadCard): RoadCard[] =>
  cardsOf(s).filter((x) => x.id !== card.id && x.tags.some((t) => card.tags.includes(t)));

const rollRarity = (ctx: Ctx, least: Rarity): Rarity => {
  const [common, rare] = ODDS[act(ctx.s)];
  const n = ctx.dice.die(100);
  const r: Rarity = n <= common ? 1 : n <= common + rare ? 2 : 3;
  return r < least ? least : r;
};

/** Une carte que l'on n'a pas ; celles qui répondent aux vôtres sortent deux fois plus. */
export function drawCard(
  ctx: Ctx,
  least: Rarity = 1,
  not: readonly string[] = [],
): RoadCard | null {
  const s = ctx.s;
  const left = ROAD_CARDS.filter(
    (x) => !hasCard(s, x.id) && !not.includes(x.id) && (!needsGun(x) || armed(s)),
  );
  const want = rollRarity(ctx, least);
  // Plus rien de cette rareté : la plus proche.
  const near = [...new Set(left.map((x) => x.rarity))].sort(
    (a, b) => Math.abs(a - want) - Math.abs(b - want),
  )[0];
  const pool = left
    .filter((x) => x.rarity === near)
    .flatMap((x) => (answersTo(s, x).length > 0 ? [x, x] : [x]));
  return pick(ctx, pool) ?? null;
}

/** Sans Tour, une carte de baliste pure ne sert à rien. */
const needsGun = (x: RoadCard): boolean =>
  x.tags.length > 0 && x.tags[0] === 'baliste' && x.id !== 'sifflet';
const armed = (s: GameState): boolean => wagonsOf(s).some((w) => w.kind === 'tour');

/** PV de plus que chaque wagon doit à « Planches neuves ». */
export const PLANKS_HP = 15;
export const HIDE_HP = 25;

export function giveCard(ctx: Ctx, id: RoadCardId): void {
  const s = ctx.s;
  const road = s.road;
  const card = roadCardById(id);
  if (!road || !card || hasCard(s, id)) return;
  road.cards = [...(road.cards ?? []), id];
  if (id === 'planches')
    for (const w of wagonsOf(s)) {
      w.hpMax += PLANKS_HP;
      if (w.hp > 0) w.hp += PLANKS_HP;
    }
  if (id === 'cuir') {
    const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
    if (beast) {
      beast.bonusHp = (beast.bonusHp ?? 0) + HIDE_HP;
      if (!beast.dead) beast.hp += HIDE_HP;
    }
  }
  log(ctx, 'info', `Carte « ${card.name} » : ${card.effect}`);
}

export function giveFind(ctx: Ctx, id: FindId): void {
  const road = ctx.s.road;
  const x = findById(id);
  if (!road || !x || hasFind(ctx.s, id)) return;
  road.finds = [...(road.finds ?? []), id];
  log(ctx, 'info', `${x.name} : ${x.effect}`);
}

export const findsOf = (s: GameState): typeof FINDS => FINDS.filter((x) => hasFind(s, x.id));

// ---------------------------------------------------------------------------------------------
// Les objets
// ---------------------------------------------------------------------------------------------

const team = (s: GameState): Creature[] => {
  const hero = s.creatures.find((c) => c.id === s.survival?.heroId && !c.dead);
  return [...(hero ? [hero] : []), ...aliveCompanions(s)];
};

/** Ceux à qui cet article sert ; toute l'équipe quand il va à tout le monde. */
export function usersOf(s: GameState, world: World, id: string): Creature[] {
  const names = servesWhom(s, world, id);
  return names ? team(s).filter((c) => names.includes(c.name)) : team(s);
}

/** Pourquoi cet article ne servirait pas, ou null. */
export function thingUseless(s: GameState, world: World, id: string): string | null {
  const def = itemById(id);
  const rune = runeUseless(s, id);
  if (rune) return rune;
  if ((def.wand || def.permanent || def.worn) && owns(s, id)) return 'Vous l’avez déjà.';
  return usersOf(s, world, id).length > 0 ? null : 'Ne sert à personne chez vous.';
}

/** Ce que l'on peut trouver dans cet acte. */
const onRoad = (ctx: Ctx, keep: (e: ShopEntry) => boolean): ShopEntry[] =>
  SHOP.filter(
    (e) =>
      e.kind === 'item' &&
      offered(ctx.s, e.id) &&
      e.minWave <= TIER[act(ctx.s)] &&
      keep(e) &&
      !thingUseless(ctx.s, ctx.world, e.id),
  );

const isCure = (id: string): boolean => /^(potion-soins|elixir|antidote)/.test(id);
const isArm = (e: ShopEntry): boolean => !!WEAPONS[e.id];

/** Plusieurs articles différents, au hasard ; dès l'acte II, la moitié au moins sont nouveaux. */
function several(ctx: Ctx, from: readonly ShopEntry[], n: number): ShopEntry[] {
  let left = [...from];
  const a = act(ctx.s);
  const out: ShopEntry[] = [];
  while (out.length < n) {
    const fresh =
      a > 1 && out.length < n / 2 ? left.filter((e) => e.minWave > TIER[(a - 1) as 1 | 2]) : [];
    const e = pick(ctx, fresh.length > 0 ? fresh : left);
    if (!e) break;
    left = left.filter((x) => x !== e);
    out.push(e);
  }
  return out;
}

const lot = (e: ShopEntry, qty: number): Reward => ({
  kind: e.category === 'consumable' ? 'consumable' : 'permanent',
  id: e.id,
  qty,
  label: qty > 1 ? `${e.name} ×${qty}` : e.name,
  description: e.description,
  worth: e.price * qty,
});

/** Un parchemin de boule de feu ou de convocation, `over` rangs au-dessus de ce que l'on sait lancer. */
function mightyScroll(ctx: Ctx, over: 1 | 2): ShopEntry | null {
  const s = ctx.s;
  const rank = Math.ceil((s.survival?.level ?? 3) / 2) + over;
  if (rank !== 3 && rank !== 4 && rank !== 5) return null;
  const pool = MIGHTY_SCROLLS[rank].filter((id) => !thingUseless(s, ctx.world, id));
  const id = pick(ctx, pool);
  return SHOP.find((e) => e.id === id) ?? null;
}

/** Un objet ou une arme, d'une valeur proche de celle de l'acte ; l'or complète. */
export function drawThing(ctx: Ctx): Reward {
  const target = THING_WORTH[act(ctx.s)] * 100;
  const topUp = (r: Reward): Reward => {
    const gold = Math.max(0, Math.round((target - (r.worth ?? 0)) / 500) * 500);
    return gold ? { ...r, gold, label: `${r.label} et ${gold / 100} po` } : r;
  };
  const roll = ctx.dice.die(6);
  if (roll === 3) {
    // Un sort plus grand que soi, une seule fois.
    const e = mightyScroll(ctx, 1);
    if (e && e.price <= target * 1.3) return topUp(lot(e, 1));
  }
  if (roll === 1) {
    // Des soins ou des parchemins, en nombre.
    const e = pick(
      ctx,
      onRoad(
        ctx,
        (x) => x.category === 'consumable' && x.price <= target / 2 && x.price >= target / 6,
      ),
    );
    if (e) return topUp(lot(e, Math.max(2, Math.min(4, Math.floor(target / e.price)))));
  }
  if (roll === 2) {
    // Une arme que personne n'a, et sa rune.
    const have = new Set(team(ctx.s).flatMap((c) => c.inventory.map((i) => i.itemId)));
    const e = pick(
      ctx,
      onRoad(ctx, (x) => isArm(x) && !have.has(x.id)),
    );
    const rune = itemById(act(ctx.s) === 1 ? 'rune-puissance-arme-1' : 'rune-frappe');
    if (e)
      return topUp({
        ...lot(e, 1),
        label: `${e.name}, avec ${rune.name.replace(/^R/, 'une r')}`,
        more: [{ id: rune.id, qty: 1 }],
        worth: e.price + rune.price,
      });
  }
  const things = onRoad(ctx, (x) => x.category === 'permanent');
  const near = things.filter((x) => x.price >= target * 0.5 && x.price <= target * 1.4);
  const e =
    pick(ctx, near) ??
    [...things]
      .filter((x) => x.price <= target * 1.4)
      .sort((x, y) => Math.abs(x.price - target) - Math.abs(y.price - target))[0];
  return e ? topUp(lot(e, 1)) : { ...goldReward('permanent', target / 100), worth: target };
}

/** À qui l'on donne cet article : votre héros s'il lui sert, sinon le premier à qui il sert. */
export function holderOf(
  s: GameState,
  world: World,
  id: string,
  forId?: string,
): Creature | undefined {
  // Une arme choisie pour quelqu'un va à lui, du moment qu'il sait la tenir.
  const named = team(s).find((c) => c.id === forId);
  if (named && isBasicArm(id)) return named;
  const users = usersOf(s, world, id);
  return users.find((c) => c.id === forId) ?? users[0] ?? team(s)[0];
}

function giveItem(ctx: Ctx, id: string, qty: number, forId?: string): Creature | undefined {
  const who = holderOf(ctx.s, ctx.world, id, forId);
  if (!who) return undefined;
  if (itemById(id).permanent) grantItem(ctx, id);
  else addItem(ctx, who, id, qty);
  return who;
}

export function giveThing(ctx: Ctx, r: Reward): string {
  if (r.id === 'or') {
    moveGold(ctx, r.qty / 100);
    return r.label;
  }
  const who = giveItem(ctx, r.id, r.qty);
  for (const x of r.more ?? []) giveItem(ctx, x.id, x.qty, who?.id);
  if (r.gold) moveGold(ctx, r.gold / 100);
  const at = isCureItem(r.id) ? ', dans la réserve' : who ? `, dans le sac de ${who.name}` : '';
  return `${r.label}${at}`;
}

// ---------------------------------------------------------------------------------------------
// Une récompense parmi trois
// ---------------------------------------------------------------------------------------------

/** Ce que l'on garde, d'un cadeau ou (parties d'avant 2027) d'une récompense de combat. */
export function takePrize(ctx: Ctx, x: RoadPrize): void {
  const s = ctx.s;
  if (x.kind === 'card') giveCard(ctx, x.card);
  else if (x.kind === 'thing') log(ctx, 'info', `Cadeau : ${giveThing(ctx, x.reward)}.`);
  else if (x.kind === 'works') {
    if (s.survival?.works)
      s.survival.works = { ...s.survival.works, points: s.survival.works.points + x.n };
    log(ctx, 'info', `Cadeau : ${x.n} ferraille.`);
  } else if (x.kind === 'cures') {
    if (s.road) s.road.cures = { ...s.road.cures, [x.cure]: (s.road.cures?.[x.cure] ?? 0) + x.qty };
    log(ctx, 'info', `Cadeau : ${x.qty} × ${cureById(x.cure)?.name ?? ''}, dans la réserve.`);
  } else {
    moveGold(ctx, x.po);
    log(ctx, 'info', `Cadeau : ${x.po} po.`);
  }
}

export function choosePrize(ctx: Ctx, index: number): void {
  const road = ctx.s.road;
  const x: RoadPrize | undefined = road?.prize?.options[index];
  if (!road || !x) fail('not_allowed', 'Aucune récompense à choisir.');
  delete road.prize;
  takePrize(ctx, x);
}

// ---------------------------------------------------------------------------------------------
// Chez le marchand
// ---------------------------------------------------------------------------------------------

/** Ce que l'entraîneur sait : trois cartes que l'on n'a pas. */
export function cardOffers(ctx: Ctx): RoadCardId[] {
  const cards: RoadCardId[] = [];
  while (cards.length < CARDS_SOLD) {
    const x = drawCard(ctx, 1, cards);
    if (!x) break;
    cards.push(x.id);
  }
  return cards;
}

/** Trois articles du marchand : un objet, un objet ou une arme, un parchemin ou un consommable. */
export function goodOffers(ctx: Ctx): string[] {
  const lasting = onRoad(
    ctx,
    (e) => e.category === 'permanent' && !isBasicRune(e.id) && !isBasicArm(e.id),
  );
  const things = several(
    ctx,
    lasting.filter((e) => !isArm(e)),
    1,
  );
  const more = several(
    ctx,
    lasting.filter((e) => !things.includes(e)),
    1,
  );
  const scrolls = [mightyScroll(ctx, 1), mightyScroll(ctx, 2)].flatMap((e) => e ?? []);
  const used = several(
    ctx,
    [...scrolls, ...onRoad(ctx, (e) => e.category === 'consumable' && !isCureItem(e.id))],
    1,
  );
  return [...new Set([...things, ...more, ...used].map((e) => e.id))];
}

/**
 * Armes de base (demande de Rémi, 28/12/2026) : chez tout marchand, sans limite, au prix du Player
 * Core ; ou faites à bord avec des pièces, à toute halte. Les arcs composites demandent une Forge.
 */
export const BASIC_ARMS = [
  'fronde',
  'javelin',
  'dagger',
  'spear',
  'hatchet',
  'shortbow',
  'arbaletePoing',
  'arbalete',
  'longbow',
  'warhammer',
  'compositeShortbow',
  'compositeLongbow',
] as const;
/** Runes de base (demande de Rémi, 01/01/2027) : chez tout marchand, tant qu'elles servent. */
export const BASIC_RUNES = [
  'rune-puissance-arme-1',
  'rune-frappe',
  'rune-puissance-armure-1',
  'rune-resilience',
] as const;
export const isBasicRune = (id: string): boolean => (BASIC_RUNES as readonly string[]).includes(id);
export const isBasicArm = (id: string): boolean => (BASIC_ARMS as readonly string[]).includes(id);
/** Tous ceux qui savent la manier et ont les mains pour. */
export const armUsers = (s: GameState, world: World, id: string): Creature[] => {
  const w = WEAPONS[id];
  return team(s).filter((c) => {
    const t = templateOf(world, c);
    return (
      !!w &&
      (t.weaponProficiency?.[w.category] ?? 0) > 0 &&
      !wieldBlocker(world, c, id) &&
      !(w.hands === '1+' && t.shieldId)
    );
  });
};
const needsForge = (id: string): boolean => id.startsWith('composite');
export const craftCost = (s: GameState): number => (working(s, 'forge') ? 1 : 2);

export function craftProblem(s: GameState, world: World, id: string): string | null {
  if (!isBasicArm(id)) return 'On ne sait pas faire cela à bord.';
  if (needsForge(id) && !working(s, 'forge')) return 'Il faut une Forge.';
  const n = craftCost(s);
  if ((s.survival?.works?.points ?? 0) < n) return `Il faut ${n} ferraille.`;
  return armUsers(s, world, id).length > 0 ? null : 'Personne chez vous ne sait s’en servir.';
}

export function craft(ctx: Ctx, id: string, forId?: string): void {
  const works = ctx.s.survival?.works;
  if (!works || !ctx.s.survival) return;
  ctx.s.survival.works = { ...works, points: works.points - craftCost(ctx.s) };
  const who = giveItem(ctx, id, 1, forId);
  log(ctx, 'info', `Fabriqué : ${itemById(id).name}${who ? `, pour ${who.name}` : ''}.`);
}

const entryOf = (id: string): ShopEntry | undefined =>
  SHOP.find((e) => e.id === id && e.kind === 'item');

/** Prix d'un article, en cuivre : à partir d'une pièce d'or, des pièces entières. */
export function goodPrice(s: GameState, id: string): number {
  const cp = entryOf(id)?.price ?? 0;
  return cp >= 100 ? asked(s, cp / 100) * 100 : cp;
}
export const cardPrice = (s: GameState, id: RoadCardId): number =>
  asked(s, CARD_GOLD[roadCardById(id)?.rarity ?? 1]) * 100;

/** Se rachète-t-il autant de fois que l'on veut ? */
export const restocks = (id: string): boolean =>
  isCure(id) || entryOf(id)?.category === 'consumable' || !!WEAPONS[id]?.thrown;

export function goodProblem(s: GameState, world: World, id: string): string | null {
  if (!(isBasicArm(id) || isBasicRune(id) || s.road?.market?.goods?.includes(id)))
    return 'Il n’en a pas.';
  if (isBasicArm(id)) return goldProblem(s, goodPrice(s, id));
  return thingUseless(s, world, id) ?? goldProblem(s, goodPrice(s, id));
}
export function cardProblem(s: GameState, id: RoadCardId): string | null {
  if (!s.road?.market?.cards?.includes(id)) return 'Il n’en a pas.';
  if (hasCard(s, id)) return 'Vous l’avez déjà.';
  // La première est offerte.
  return s.road.market.taught ? goldProblem(s, cardPrice(s, id)) : null;
}

export function buyGood(ctx: Ctx, id: string, forId?: string): void {
  const market = ctx.s.road?.market;
  if (!market) return;
  moveGold(ctx, -goodPrice(ctx.s, id) / 100);
  const who = giveItem(ctx, id, 1, forId);
  if (!restocks(id)) market.goods = (market.goods ?? []).filter((x) => x !== id);
  log(ctx, 'info', `Acheté : ${itemById(id).name}${who ? `, dans le sac de ${who.name}` : ''}.`);
}
/** Ce que l'un des vôtres peut vendre : pas ce qu'il tient ou porte, ni une arme de base. */
export const sellable = (c: Creature): { id: string; qty: number; po: number }[] =>
  c.inventory.flatMap((x) => {
    const def = itemById(x.itemId);
    const busy = c.held.includes(x.itemId) ? 1 : 0;
    const po = Math.floor(sellPrice(def) / 100);
    const runes = !!c.runes?.weapons?.[x.itemId];
    return def.fixed ||
      def.kind === 'quest' ||
      isBasicArm(x.itemId) ||
      runes ||
      po < 1 ||
      x.qty <= busy
      ? []
      : [{ id: x.itemId, qty: x.qty - busy, po }];
  });
export function sellProblem(s: GameState, id: string, who: string): string | null {
  const c = team(s).find((x) => x.id === who);
  return c && sellable(c).some((x) => x.id === id) ? null : 'Rien à vendre.';
}
/** Vendu à la moitié de son prix. */
export function sellGood(ctx: Ctx, id: string, who: string): void {
  const c = team(ctx.s).find((x) => x.id === who);
  const x = c && sellable(c).find((y) => y.id === id);
  if (!c || !x) return;
  takeFrom(ctx, c, id, 1);
  moveGold(ctx, x.po);
  log(ctx, 'info', `Vendu : ${itemById(id).name}, ${x.po} po.`);
}
export function buyCard(ctx: Ctx, id: RoadCardId): void {
  const market = ctx.s.road?.market;
  if (!market) return;
  if (market.taught) moveGold(ctx, -cardPrice(ctx.s, id) / 100);
  market.taught = true;
  market.cards = (market.cards ?? []).filter((x) => x !== id);
  giveCard(ctx, id);
}
