/**
 * Rogue Riders, lot 2 : la halte entre deux poursuites. Rien n'y est gratuit (Challenger) : les pièces
 * d'or paient les gens, les soins, les armes et les cartes ; les pièces, les wagons ; la braise fait
 * avancer et nourrit Grand-Mère.
 */
import { SPIKES, spikesProblem } from './spikes.ts';
import { UNLOCKS } from '../data/starts.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { liftFallen } from './worn.ts';
import { scout, scoutProblem } from './signs.ts';
import { gainHeroPoints } from '../combat/heroPoints.ts';
import { companionSpec, companionTemplateId } from '../data/pregens.ts';
import { PILOTS, PILOT_ID, isPilot, pilotOfTemplate } from '../data/roadPilots.ts';
import { MAX_WAGONS, UPGRADE_COST, VOWS, WAGONS } from '../data/wagons.ts';
import type { VowId } from '../data/wagons.ts';
import { distanceFeet } from '../rules/geometry.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, EventRoll, GameState, World } from '../state/types.ts';
import { restParty } from '../survival/run.ts';
import { offered } from '../survival/shop.ts';
import { addWagon, arrange, isLoosed, mountFlamer, upgrade, upgradeProblem } from './convoy.ts';
import { BEASTBACK, BENCH_X, ROAD_MAP, onConvoy, wagonsOf, working } from './layout.ts';
import { actOf, linger, lingerProblem, travelProblem } from './journey.ts';
import { hasCard, hasFind } from './owned.ts';
import {
  LOOT_GOLD,
  asked,
  buyCard,
  craft,
  craftProblem,
  buyGood,
  cardProblem,
  goldProblem,
  goodProblem,
  sellGood,
  sellProblem,
  moveGold,
  stockShop,
} from './prizes.ts';
import { onDeck, sceneSpoils } from './scene.ts';
import { pursuitOf } from './stages.ts';
import { isRefugee } from '../data/scenes.ts';
import type { FootOption } from '../data/foot.ts';
import { castFate } from './fate.ts';
import { applyFx, outcome } from './fx.ts';
import { BUGGY } from './buggy.ts';
import { GEAR, gearProblem } from './gear.ts';
import { rides } from './passengers.ts';
import { roadMoved } from './vehicles.ts';
import type { FactionId } from '../data/scenes.ts';
import type { HaltAct, RoadState, RoadTally, WagonKind } from './types.ts';

export const WAGON_MEND = 10;
export const HEAL_HP = 10;
/** Prix des gens, en po : une recrue au premier acte, puis de plus à chaque acte. */
export const RECRUIT_GOLD = 40;
export const RECRUIT_ACT = 15;
export const GUARD_GOLD = 15;
export const TRAIN_GOLD = 30;
/** 10 PV rendus à l'un des vôtres. */
export const HEAL_GOLD = 4;
export const FEED_FUEL = 1;
/** La marmite des Brandon. */
export const POT_HP = 12;
/** Change : ce que l'on donne, ce que l'on reçoit. */
export const SWAP = {
  works: { give: 3, get: 1 },
  fuel: { give: 1, get: 2 },
  gold: { give: 8, get: 1 },
  scrap: { give: 1, get: 4 },
} as const;
export const ROAD_GUARDS = 2;

/** Les wagons que l'on peut trouver : pas ceux qu'une victoire doit encore ouvrir. */
export const wagonsAround = (s: GameState): WagonKind[] =>
  (Object.keys(WAGONS) as WagonKind[]).filter(
    (k) => !(s.road?.locked as readonly string[] | undefined)?.includes(k),
  );

/** Recrues que le convoi peut loger. */
export function berths(s: GameState): number {
  const dorm = s.road?.vehicles.find((v) => v.kind === 'dortoir');
  return 1 + (dorm ? 1 : 0) + (dorm?.up === 'a' ? 1 : 0);
}

const repIs = (s: GameState, f: FactionId): number => s.road?.rep?.[f] ?? 0;
/** Prix d'un wagon : la Compagnie tient les marchands. */
export const wagonPrice = (s: GameState, kind: WagonKind): number =>
  WAGONS[kind].cost -
  Math.sign(repIs(s, 'compagnie')) +
  (s.road?.robbed ?? 0) -
  (hasFind(s, 'tampon') ? 2 : 0);
/** Prix d'une recrue, en po : les Dételés connaissent tout le monde. */
export const recruitGold = (s: GameState): number =>
  asked(
    s,
    RECRUIT_GOLD + RECRUIT_ACT * (actOf(s.road?.trip) - 1) - (repIs(s, 'deteles') >= 1 ? 10 : 0),
  );
export const guardGold = (s: GameState): number => asked(s, GUARD_GOLD);
export const trainGold = (s: GameState): number => asked(s, TRAIN_GOLD);
export const healGold = (s: GameState): number => asked(s, HEAL_GOLD);
export const repairHp = (s: GameState): number =>
  WAGON_MEND * (working(s, 'forge') ? 2 : 1) + (repIs(s, 'ferrailleurs') >= 1 ? 5 : 0);
export const healHp = (s: GameState): number =>
  HEAL_HP * (working(s, 'dortoir')?.up === 'b' ? 2 : 1);
export const vowsAllowed = (s: GameState): number => {
  const c = working(s, 'chapelle');
  return (c ? (c.up === 'a' ? 2 : 1) : 0) + (s.road?.site?.kind === 'autel' ? 1 : 0);
};
/** Prix d'un pilote, en po ; à une halte, même un simple cocher se paie. */
export const COCHER_GOLD = 8;
export const pilotGold = (s: GameState, id: string): number =>
  s.road?.step === 'halt'
    ? asked(s, pilotOfTemplate(id).cost || COCHER_GOLD)
    : pilotOfTemplate(id).cost;

const works = (s: GameState): number => s.survival?.works?.points ?? 0;
const fuel = (s: GameState): number => s.road?.fuel ?? 0;
const guards = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) => c.npcAlly && !c.helper && !c.dead && !isPilot(c.templateId) && !isLoosed(c),
  );
export const pilotAboard = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => isPilot(c.templateId) && !c.dead);

/** Case libre du plancher, la plus proche de là. */
export function freeDeck(ctx: Ctx, from: Pos): Pos | undefined {
  const s = ctx.s;
  const index = ctx.world.maps[ROAD_MAP];
  if (!index) return undefined;
  // Une cuve, une caisse à cet endroit : on part de la case praticable la plus proche.
  const open = index.def.cells
    .filter((c) => c.walkable && onConvoy(c))
    .sort((a, b) => distanceFeet(from, a) - distanceFeet(from, b))[0];
  return cellsByDistance(
    index,
    index.cellAtPos(from)?.walkable || !open ? from : toPos(open),
    (c) =>
      onConvoy(c) &&
      !s.creatures.some(
        (o) => o.mapId === ROAD_MAP && !o.dead && o.pos.x === c.x && o.pos.y === c.y,
      ) &&
      !(s.traps ?? []).some((t) => t.pos.x === c.x && t.pos.y === c.y),
  ).map(toPos)[0];
}

const SADDLE: Pos = { x: BENCH_X, y: 9, layer: 0 };
/** Endurance d'un pilote ordinaire : plus fragile, il ménage moins bien Grand-Mère ; plus solide, mieux. */
const PLAIN_HP = 32;
/** Ce qu'un pilote formé lui ajoute. */
const TRAIN_HP = 10;
export const pilotHide = (hpMax: number): number => Math.round((hpMax - PLAIN_HP) / 5) * 5;

/** Le pilote enfourche Grand-Mère, et son endurance compte dans la sienne. */
export function mountPilot(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const c = s.creatures.find((x) => isPilot(x.templateId) && !x.dead);
  if (c) {
    c.mapId = BEASTBACK;
    c.pos = { ...SADDLE };
    c.guardOrder = 'hold';
  }
  const beast = s.creatures.find((x) => x.id === s.survival?.heartId);
  if (!road || !beast) return;
  const want = c
    ? pilotHide(ctx.world.templates[c.templateId]?.hpMax ?? PLAIN_HP) +
      (road.trained ? TRAIN_HP : 0)
    : 0;
  const more = want - (road.hide ?? 0);
  if (more === 0) return;
  road.hide = want;
  beast.bonusHp = (beast.bonusHp ?? 0) + more;
  if (!beast.dead) beast.hp = Math.max(1, beast.hp + more);
}

/** Un pilote prend les rênes ; celui d'avant descend. */
export function seatPilot(ctx: Ctx, id: string): void {
  const s = ctx.s;
  const road = s.road;
  const t = ctx.world.templates[id];
  if (!road || !t) fail('not_allowed', 'Pilote inconnu.');
  const old = s.creatures.find((c) => isPilot(c.templateId));
  if (old) s.creatures = s.creatures.filter((c) => c.id !== old.id);
  road.pilot = id;
  delete road.trained;
  delete road.pilotDown;
  s.creatures.push(newCreature(t, old?.id ?? 'garde-1', t.name, ROAD_MAP, SADDLE, 'fortin'));
  mountPilot(ctx);
  log(ctx, 'info', `${t.name} prend les rênes. ${pilotOfTemplate(id).strong}`);
}

// ---------------------------------------------------------------------------------------------
// Arriver
// ---------------------------------------------------------------------------------------------

const addUp = (a: RoadTally | undefined, b: RoadTally): RoadTally => ({
  seen: [...(a?.seen ?? []), ...b.seen],
  unseen: [...(a?.unseen ?? []), ...b.unseen],
  thrown: (a?.thrown ?? 0) + b.thrown,
  lost: [...(a?.lost ?? []), ...b.lost],
  wagons: [...(a?.wagons ?? []), ...b.wagons],
  chariots: (a?.chariots ?? 0) + b.chariots,
});
export const freshTally = (): RoadTally => ({
  seen: [],
  unseen: [],
  thrown: 0,
  lost: [],
  wagons: [],
  chariots: 0,
});
/** Tout ce qui s'est passé depuis le départ. */
export const wholeTally = (road: RoadState): RoadTally => addUp(road.total, road.tally);

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n > 1 ? many : one}`;

/** `n` articles différents ; répété dans la liste, un article sort plus souvent. */
function draw<T>(ctx: Ctx, from: readonly T[], n: number): T[] {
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

/** La poursuite est derrière : on compte, on répare, on achète. */
export function enterHalt(ctx: Ctx, kills: number, paid: boolean): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  if (!road || !run?.works) return;
  const p = pursuitOf(s);
  const gains: string[] = [];
  const earn = (w: number, f: number, why: string, po = 0): void => {
    if (!run.works || (w === 0 && f === 0 && po === 0)) return;
    run.works = { ...run.works, points: run.works.points + w };
    road.fuel += f;
    moveGold(ctx, po);
    gains.push(
      `${why} : ${[...(po ? [`+${po} po`] : []), ...(w ? [`+${plural(w, 'pièce')}`] : []), ...(f ? [`+${f} braise`] : [])].join(', ')}`,
    );
  };
  if (!paid) {
    earn(p.loot.works, p.loot.fuel, 'Trouvé sur la route', LOOT_GOLD[actOf(road.trip)]);
    if (hasCard(s, 'caisse')) earn(0, 0, 'Double fond', 10);
    if (hasCard(s, 'contrebande')) earn(0, 1, 'Contrebande');
    if (hasCard(s, 'prime')) earn(0, 0, 'Prime à la chute', 3 * road.tally.thrown);
    const scrap = Math.min(4, road.tally.chariots);
    if (scrap)
      earn(scrap, 0, `${plural(road.tally.chariots, 'char')} démonté${scrap > 1 ? 's' : ''}`);
  }
  for (const x of paid ? [] : sceneSpoils(s)) earn(x.works, x.fuel, x.why);
  if (road.scene) {
    // Le décor s'en va : ce qui restait au sol aussi.
    s.traps = (s.traps ?? []).filter((t) => t.mapId !== ROAD_MAP || onDeck(s, t.pos));
    s.creatures = s.creatures.filter((c) => !isRefugee(c));
    delete road.scene;
    roadMoved(ctx);
  }
  if (!paid && rides(s, 'charronne')) {
    const worst = [...wagonsOf(s)].sort((a, b) => a.hp / a.hpMax - b.hp / b.hpMax)[0];
    if (worst && worst.hp < worst.hpMax) {
      worst.hp = Math.min(worst.hpMax, worst.hp + 20);
      gains.push(`Odile Brême : 20 PV rendus à ${worst.name.replace(/^L/, 'l')}`);
    }
  }
  const water = working(s, 'citerne');
  if (water) earn(0, 0, 'Eau vendue', water.up === 'b' ? 24 : 12);
  const shrine = working(s, 'chapelle');
  if (shrine?.up === 'b') earn(0, Math.floor(kills / 5), 'Ossuaire');

  const lifted = liftFallen(ctx);
  if (lifted.length > 0)
    gains.push(`Affaibli, jusqu’à la défaite du boss de l’acte : ${lifted.join(', ')}`);
  // Le repos : sorts, états ; pas un PV, sauf ce que donne la Serre.
  s.creatures = s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      !c.helper &&
      !isLoosed(c) &&
      !(c.npcAlly && c.dead && !isPilot(c.templateId)),
  );
  s.zones = [];
  restParty(ctx);
  mountPilot(ctx);
  gainHeroPoints(ctx, 'halte atteinte');
  for (const c of s.creatures) {
    if (c.dead || c.structure || c.mapId !== ROAD_MAP) continue;
    if (ctx.world.maps[ROAD_MAP]?.cellAtPos(c.pos)?.walkable && onConvoy(c.pos)) continue;
    const spot = freeDeck(ctx, { x: 10, y: 9, layer: 0 });
    if (spot) c.pos = spot;
  }
  const garden = working(s, 'serre');
  if (garden) {
    const hp = garden.up === 'a' ? 20 : 10;
    for (const c of s.creatures) {
      if (c.dead || c.structure || c.side !== 'party') continue;
      c.hp = Math.min(maxHpOf(ctx.world, c), c.hp + hp);
    }
    gains.push(`La Serre : ${hp} PV rendus à chacun`);
  }

  if (!paid && hasFind(s, 'marmite')) {
    for (const c of s.creatures)
      if (!c.dead && c.side === 'party' && (!c.structure || c.id === run.heartId))
        c.hp = Math.min(maxHpOf(ctx.world, c), c.hp + POT_HP);
    gains.push(`La marmite des Brandon : ${POT_HP} PV rendus à chacun`);
  }

  road.total = wholeTally(road);
  road.tally = freshTally();
  if (!road.trip) road.stage = (road.stage ?? 1) + 1;
  road.step = 'halt';
  road.pace = 'steady';
  road.arrived = [];
  road.fuses = [];
  road.doubt = 0;
  road.missed = 0;
  road.parley = {
    // Il a déjà baissé son prix pour ceux qu'il apprécie.
    ...(repIs(s, 'cavaliers') >= 1
      ? { price: 'braise' as const, bargained: true }
      : { price: 'wagon' as const }),
    ...(road.paid ? { count: 2 } : {}),
  };
  for (const k of [
    'order',
    'given',
    'weaving',
    'pilotDown',
    'extra',
    'grudge',
    'zeal',
    'midiGone',
    'passed',
    'mood',
    'loosed',
    'forged',
    'vows',
    'beastHp',
    'dark',
    'risen',
    'site',
    'market',
    'yielded',
    'trophy',
    'unmasked',
    'bound',
    'elite',
    'called',
    'salvo',
    'tripped',
    'climbers',
    'catUsed',
    'steedDown',
  ] as const)
    delete road[k];
  for (const v of road.vehicles) {
    delete v.leaving;
    delete v.cut;
    delete v.rigged;
  }
  const beast = s.creatures.find((c) => c.id === run.heartId);
  if (garden?.up === 'b' && beast) {
    beast.hp = Math.min(maxHpOf(ctx.world, beast), beast.hp + 15);
    road.tender = true;
    gains.push('Fourrage : Grand-Mère regagne 15 PV et repart tendre');
  }
  arrange(
    ctx,
    wagonsOf(s).map((w) => w.id),
  );
  road.gains = gains;
  // Avec une carte, on ne trouve un marchand que là où elle le dit.
  if (!road.trip) openShop(ctx);
  log(ctx, 'turn', `Une halte.${gains.length ? ` ${gains.join('. ')}.` : ''}`);
}

/** Le marchand déballe : wagons, recrues, pilotes, cartes, armes et objets. */
export function openShop(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  const level = s.survival?.level ?? 3;
  const owned = new Set(wagonsOf(s).map((w) => w.kind));
  const known = new Set(s.creatures.flatMap((c) => (c.companion ? [c.companion] : [])));
  road.market = {
    wagons: draw(
      ctx,
      // Un commun a quatre billets, un peu commun deux, un rare un seul.
      wagonsAround(s)
        .filter((k) => !owned.has(k))
        .flatMap((k) => Array.from({ length: { 1: 4, 2: 2, 3: 1 }[WAGONS[k].rarity] }, () => k)),
      3,
    ),
    recruits: draw(
      ctx,
      Object.keys(ctx.world.templates)
        .flatMap((id) => /^renfort-(.+)-3$/.exec(id)?.[1] ?? [])
        .filter((id) => offered(s, `renfort-${id}`) && (s.road?.riders?.includes(id) ?? true))
        .filter((id) => !known.has(id) && !!ctx.world.templates[companionTemplateId(id, level)]),
      3,
    ),
    pilots: [
      PILOT_ID,
      ...draw(
        ctx,
        PILOTS.map((x) => x.id).filter(
          (id) => id !== PILOT_ID && id !== pilotAboard(s)?.templateId,
        ),
        2,
      ),
    ],
    ...stockShop(ctx),
  };
}

// ---------------------------------------------------------------------------------------------
// Acheter
// ---------------------------------------------------------------------------------------------

/** Un wagon, ou la Guêpe. */
const mendable = (
  s: GameState,
  id: string,
): { name: string; hp: number; hpMax: number } | undefined => {
  const own = s.road?.buggy;
  if (id !== 'guepe' || !own) return wagonsOf(s).find((v) => v.id === id);
  return Object.assign(own, { name: BUGGY.name });
};

/** Avant le départ : on équipe et on améliore ses premiers wagons, sans marchand. */
const PACKING: readonly HaltAct['do'][] = ['upgrade', 'gear', 'spikes', 'buggy', 'order'];

/** Munitions qu'un convoi emporte, et leur prix en po. */
export const MAX_SHELLS = 4;
export const SHELL_GOLD = 10;
export const shellGold = (s: GameState): number =>
  asked(s, working(s, 'catapulte')?.up === 'b' ? SHELL_GOLD / 2 : SHELL_GOLD);

/** Ce qui ne se fait que chez un marchand. */
const TRADE: readonly HaltAct['do'][] = [
  'buy',
  'recruit',
  'guard',
  'pilot',
  'train',
  'swap',
  'buggy',
  'shell',
  'extort',
  'good',
  'sell',
  'card',
];

/** Pourquoi ce n'est pas possible à cette halte, ou null. */
export function haltProblem(s: GameState, act: HaltAct, world?: World): string | null {
  const road = s.road;
  const market = road?.market;
  const packing = road?.step === 'crew' && !!road.trip && PACKING.includes(act.do);
  if (!road || (road.step !== 'halt' && !packing)) return 'Ce n’est pas une halte.';
  if (packing && act.do === 'buggy' && road.locked?.includes('guepe'))
    return UNLOCKS.find((u) => u.id === 'guepe')?.opens ?? 'Pas encore.';
  if (!packing && !market && TRADE.includes(act.do)) return 'Il faut un marchand.';
  if (!packing && !market && ['upgrade', 'gear', 'spikes'].includes(act.do) && !working(s, 'forge'))
    return 'Il faut un marchand, ou une Forge.';
  const pay = (n: number, what: 'works' | 'fuel'): string | null =>
    (what === 'works' ? works(s) : fuel(s)) < n
      ? what === 'works'
        ? `Il faut ${plural(n, 'pièce')}.`
        : `Il faut ${n} braise.`
      : null;
  const gold = (po: number): string | null => goldProblem(s, po * 100);
  switch (act.do) {
    case 'buy':
      if (!market?.wagons.includes(act.wagon)) return 'Ce wagon n’est pas à vendre.';
      if (wagonsOf(s).length >= MAX_WAGONS) return `${MAX_WAGONS} wagons au plus.`;
      return pay(wagonPrice(s, act.wagon), 'works');
    case 'upgrade':
      return upgradeProblem(s, act.wagon);
    case 'gear':
      return gearProblem(s, act.wagon, act.gear);
    case 'spikes':
      return spikesProblem(s, act.wagon);
    case 'shell':
      if (!wagonsOf(s).some((w) => w.kind === 'catapulte')) return 'Il faut une Catapulte.';
      return (road.shells ?? 0) >= MAX_SHELLS
        ? `${MAX_SHELLS} munitions au plus : cela explose.`
        : gold(shellGold(s));
    case 'extort':
      if (road.site?.kind !== 'marchand')
        return 'Trop de monde, ici, pour ce genre de conversation.';
      return market?.used ? 'Trop tard : il a déjà votre argent, et il vous a souri.' : null;
    case 'buggy':
      return road.buggy ? 'Une Guêpe suffit.' : pay(BUGGY.cost, 'works');
    case 'repair': {
      const w = mendable(s, act.id);
      if (!w) return 'Wagon inconnu.';
      return w.hp >= w.hpMax ? 'Rien à réparer.' : pay(1, 'works');
    }
    case 'heal': {
      const c = s.creatures.find((x) => x.id === act.id);
      if (!c || c.side !== 'party' || c.dead || (c.structure && c.structure !== 'heart'))
        return 'Personne à soigner.';
      // Grand-Mère et le cœur porté se réparent ; les gens se paient.
      return c.structure ? pay(1, 'works') : gold(healGold(s));
    }
    case 'order': {
      const have = wagonsOf(s).map((w) => w.id);
      return act.ids.length === have.length && have.every((id) => act.ids.includes(id))
        ? null
        : 'Ordre incomplet.';
    }
    case 'recruit':
      if (!market?.recruits.includes(act.companion)) return 'Ce Rider n’est pas là.';
      if (s.creatures.filter((c) => !!c.companion && !c.dead).length >= berths(s))
        return 'Plus une couchette libre : il faut un Dortoir, ou des Couchettes.';
      return gold(recruitGold(s));
    case 'guard':
      return guards(s).length >= ROAD_GUARDS
        ? `${ROAD_GUARDS} gardes au plus.`
        : gold(guardGold(s));
    case 'pilot':
      if (!market?.pilots.includes(act.pilot)) return 'Ce pilote n’est pas là.';
      if (pilotAboard(s)?.templateId === act.pilot) return 'Il tient déjà les rênes.';
      return gold(pilotGold(s, act.pilot));
    case 'train':
      if (!pilotAboard(s)) return 'Aucun pilote à former.';
      return road.trained ? 'Votre pilote est déjà formé.' : gold(trainGold(s));
    case 'feed':
      return road.tender ? 'Elle est déjà tendre.' : pay(FEED_FUEL, 'fuel');
    case 'swap':
      return act.give === 'gold'
        ? gold(SWAP.gold.give)
        : pay(SWAP[act.give].give, act.give === 'fuel' ? 'fuel' : 'works');
    case 'good':
      return world ? goodProblem(s, world, act.item) : null;
    case 'sell':
      return sellProblem(s, act.item, act.who);
    case 'craft':
      return world ? craftProblem(s, world, act.item) : null;
    case 'card':
      return cardProblem(s, act.card);
    case 'vow':
      if (!(act.vow in VOWS)) return 'Vœu inconnu.';
      if (road.vows?.includes(act.vow)) return 'Déjà prononcé.';
      return (road.vows?.length ?? 0) >= vowsAllowed(s)
        ? vowsAllowed(s) === 0
          ? 'Il faut une Chapelle noire.'
          : 'Plus de vœu à cette halte.'
        : null;
    case 'scout':
      return scoutProblem(s);
    case 'linger':
      return lingerProblem(s, act.what);
    case 'travel':
      return travelProblem(s, act.to);
    case 'leave':
      if (road.trip && road.trip.pending === undefined) return 'Choisissez une route sur la carte.';
      return s.survival?.pendingLevel
        ? `Montez d’abord au niveau ${s.survival.pendingLevel}.`
        : null;
  }
}

/** Un garde de plus, s'il reste une place : vrai s'il est monté. */
export function addGuard(ctx: Ctx): boolean {
  const s = ctx.s;
  const t = ctx.world.templates['garde-fortin'];
  const spot = freeDeck(ctx, { x: 10, y: 9, layer: 0 });
  if (!t || !spot || guards(s).length >= ROAD_GUARDS) {
    log(ctx, 'info', 'Plus de lit pour un garde : il salue, et reste sur place.');
    return false;
  }
  let n = 2;
  while (s.creatures.some((c) => c.id === `garde-${n}`)) n++;
  s.creatures.push(newCreature(t, `garde-${n}`, `Garde ${n}`, ROAD_MAP, spot, 'fortin'));
  log(ctx, 'info', 'Un garde de plus monte à bord.');
  return true;
}

/** Une affaire à la halte (repartir se règle dans setup.ts). */
export function deal(ctx: Ctx, act: Exclude<HaltAct, { do: 'leave' | 'travel' }>): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  const why = haltProblem(s, act, ctx.world);
  if (why || !road || !run?.works) fail('not_allowed', why ?? 'Ce n’est pas une halte.');
  const market = road.market ?? { wagons: [], recruits: [], pilots: [] };
  if (road.market && TRADE.includes(act.do) && act.do !== 'extort') road.market.used = true;
  const spend = (w: number, f: number, po = 0): void => {
    if (run.works) run.works = { ...run.works, points: run.works.points - w };
    road.fuel -= f;
    if (po) moveGold(ctx, -po);
  };
  switch (act.do) {
    case 'buy':
      spend(wagonPrice(s, act.wagon), 0);
      market.wagons = market.wagons.filter((k) => k !== act.wagon);
      addWagon(ctx, act.wagon);
      log(ctx, 'info', `${WAGONS[act.wagon].name} est attelé au convoi.`);
      return;
    case 'upgrade':
      spend(UPGRADE_COST, 0);
      upgrade(ctx, act.wagon, act.pick);
      return;
    case 'gear': {
      const v = wagonsOf(s).find((w) => w.id === act.wagon);
      if (!v) return;
      spend(GEAR[act.gear].cost, 0);
      v.gear = act.gear;
      if (act.gear === 'flamer') mountFlamer(ctx, v);
      log(ctx, 'info', `${v.name} : ${GEAR[act.gear].name.toLowerCase()} monté.`);
      return;
    }
    case 'spikes': {
      const v = wagonsOf(s).find((w) => w.id === act.wagon);
      if (!v) return;
      spend(SPIKES.cost, 0);
      v.spikes = true;
      log(ctx, 'info', `${v.name} : entouré de barbelés.`);
      return;
    }
    case 'shell':
      spend(0, 0, shellGold(s));
      road.shells = (road.shells ?? 0) + 1;
      log(ctx, 'info', `Une munition de catapulte de plus : ${road.shells}. On marche doucement.`);
      return;
    case 'extort':
      extort(ctx, act.who);
      return;
    case 'buggy':
      spend(BUGGY.cost, 0);
      road.buggy = { hp: BUGGY.hp, hpMax: BUGGY.hp };
      log(
        ctx,
        'info',
        'La Guêpe est arrimée au convoi. Elle est petite, et elle a mauvais caractère.',
      );
      return;
    case 'repair': {
      const w = mendable(s, act.id);
      if (!w) return;
      spend(1, 0);
      w.hp = Math.min(w.hpMax, w.hp + repairHp(s));
      log(ctx, 'info', `${w.name} : réparé (${w.hp}/${w.hpMax}).`);
      return;
    }
    case 'heal': {
      const c = s.creatures.find((x) => x.id === act.id);
      if (!c) return;
      const max = maxHpOf(ctx.world, c);
      if (c.hp >= max) fail('not_allowed', `${c.name} se porte bien.`);
      if (c.structure) spend(1, 0);
      else spend(0, 0, healGold(s));
      c.hp = Math.min(max, c.hp + (c.structure ? HEAL_HP : healHp(s)));
      log(ctx, 'info', `${c.name} : soins (${c.hp}/${max}).`);
      return;
    }
    case 'order':
      arrange(ctx, act.ids);
      return;
    case 'recruit': {
      const t = ctx.world.templates[companionTemplateId(act.companion, s.survival?.level ?? 3)];
      const spot = freeDeck(ctx, { x: 10, y: 9, layer: 0 });
      if (!t || !spot) fail('not_allowed', 'Plus de place à bord.');
      spend(0, 0, recruitGold(s));
      market.recruits = market.recruits.filter((id) => id !== act.companion);
      const name = companionSpec(act.companion).name;
      const c = newCreature(t, act.companion, name, ROAD_MAP, spot);
      c.companion = act.companion;
      c.frail = true;
      s.creatures.push(c);
      log(ctx, 'info', `${c.name} monte à bord.`);
      return;
    }
    case 'guard':
      spend(0, 0, guardGold(s));
      if (!addGuard(ctx)) fail('not_allowed', 'Plus de place à bord.');
      return;
    case 'pilot':
      spend(0, 0, pilotGold(s, act.pilot));
      market.pilots = market.pilots.filter((id) => id !== act.pilot);
      seatPilot(ctx, act.pilot);
      return;
    case 'train': {
      const c = pilotAboard(s);
      if (!c) return;
      spend(0, 0, trainGold(s));
      road.trained = true;
      mountPilot(ctx);
      log(
        ctx,
        'info',
        `${c.name} apprend la route : ordres plus faciles (DD −2), +${TRAIN_HP} PV pour Grand-Mère.`,
      );
      return;
    }
    case 'feed':
      spend(0, FEED_FUEL);
      road.tender = true;
      log(ctx, 'info', 'Grand-Mère mange dans votre main. Elle s’en souviendra une fois.');
      return;
    case 'swap': {
      const { give, get } = SWAP[act.give];
      if (act.give === 'works') spend(give, -get);
      else if (act.give === 'fuel') spend(-get, give);
      else if (act.give === 'gold') spend(-get, 0, give);
      else spend(give, 0, -get);
      return;
    }
    case 'good':
      buyGood(ctx, act.item, act.forId);
      return;
    case 'sell':
      sellGood(ctx, act.item, act.who);
      return;
    case 'craft':
      craft(ctx, act.item, act.forId);
      return;
    case 'card':
      buyCard(ctx, act.card);
      return;
    case 'scout':
      scout(ctx, act.who);
      return;
    case 'linger':
      linger(ctx, act.what);
      return;
    case 'vow':
      vow(ctx, road, act.vow);
  }
}

export const EXTORT_DC = 20;
/** Ce que l'on risque en racketant : les effets sont montrés avant. */
export const EXTORT: FootOption = {
  id: 'racket',
  name: 'Le racketter',
  check: { skill: 'intimidation', dc: EXTORT_DC },
  ok: {
    text: 'Il vide sa caisse sur la table, très calmement. Il vous regarde comme on apprend un visage.',
    gold: 30,
    fuel: 2,
    rep: ['compagnie', -1],
  },
  ko: {
    text: 'Il siffle entre ses dents. Derrière la tente, quelqu’un démarre un char.',
    trouble: true,
    rep: ['compagnie', -1],
  },
};

/** On s'avance, et l'on parle bas. */
function extort(ctx: Ctx, whoId?: string): void {
  const s = ctx.s;
  const team = s.creatures.filter(
    (c) => (c.id === s.survival?.heroId || !!c.companion) && !c.dead && !c.structure,
  );
  const who = team.find((c) => c.id === whoId) ?? team[0];
  if (!who) fail('not_allowed', 'Personne ne s’avance.');
  const roll = castFate(ctx, who, 'intimidation', EXTORT_DC, 'Le racket', {
    do: 'extort',
    who: who.id,
  });
  if (roll) endExtort(ctx, who, roll);
}

/** Le marchand ne vend plus rien ici, et les autres sauront. */
export function endExtort(ctx: Ctx, who: Creature, cast: EventRoll): void {
  const { road } = ctx.s;
  if (!road) return;
  const { fx, roll } = outcome(EXTORT, who, cast);
  const lines = applyFx(ctx, road, fx, who);
  delete road.market;
  road.robbed = (road.robbed ?? 0) + 1;
  road.gains = [
    fx.text,
    ...(roll ? [roll] : []),
    ...lines.map(([t]) => t),
    'Il remballe. Chez les marchands suivants, chaque wagon coûte 1 pièce de plus, et le reste 10 % de plus',
  ];
}

function vow(ctx: Ctx, road: RoadState, id: VowId): void {
  road.vows = [...(road.vows ?? []), id];
  if (id === 'braise') {
    road.fuel += 2;
    road.extra = true;
  }
  log(ctx, 'info', `${VOWS[id].name} : ${VOWS[id].gain} ; ${VOWS[id].price}.`);
}
