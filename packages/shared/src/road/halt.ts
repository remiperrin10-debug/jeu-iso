/**
 * Rogue Riders, lot 2 : la halte entre deux poursuites. L'or paie les gens, les soins, les armes et
 * les cartes ; la ferraille, les wagons et la mangeoire de Grand-Mère. Depuis le 02/01/2027 (demande
 * de Rémi), chaque affaire se fait à son étal (road/stalls.ts), et nulle part ailleurs.
 */
import { ransom } from './morale.ts';
import { SPIKES, spikesProblem } from './spikes.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { liftFallen } from './worn.ts';
import { cureById } from '../data/cures.ts';
import {
  STALLS,
  addCures,
  drinkProblem,
  drinkCure,
  healGold,
  hire,
  hireProblem,
  mendFall,
  fallProblem,
  openStalls,
  packGold,
  reroll,
  rerollProblem,
  stallOpen,
} from './stalls.ts';
import { gainHeroPoints } from '../combat/heroPoints.ts';
import { companionSpec, companionTemplateId } from '../data/pregens.ts';
import { isPilot, pilotOfTemplate } from '../data/roadPilots.ts';
import { MAX_WAGONS, UPGRADE_COST, VOWS, WAGONS } from '../data/wagons.ts';
import type { VowId } from '../data/wagons.ts';
import { distanceFeet } from '../rules/geometry.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, EventRoll, GameState, World } from '../state/types.ts';
import { restParty } from '../survival/run.ts';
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
  takePrize,
} from './prizes.ts';
import { onDeck, sceneSpoils } from './scene.ts';
import { pursuitOf } from './stages.ts';
import { isRefugee } from '../data/scenes.ts';
import type { FootOption } from '../data/foot.ts';
import { castFate } from './fate.ts';
import { applyFx, outcome } from './fx.ts';
import { GEAR, gearProblem } from './gear.ts';
import { rides } from './passengers.ts';
import { roadMoved } from './vehicles.ts';
import type { FactionId } from '../data/scenes.ts';
import type { HaltAct, RoadState, RoadTally, StallId, WagonKind } from './types.ts';

export const WAGON_MEND = 10;
export const HEAL_HP = 10;
export const TRAIN_GOLD = 30;
/** Nourrir Grand-Mère, en ferraille (avant le 01/01/2027 : 1 braise). */
export const FEED_WORKS = 2;
/** La marmite des Brandon. */
export const POT_HP = 12;
/** Décoctions que la Serre donne après chaque poursuite. */
export const SERRE_CURES = 2;
/** Change : ce que l'on donne, ce que l'on reçoit. */
export const SWAP = {
  gold: { give: 8, get: 1 },
  scrap: { give: 1, get: 4 },
} as const;
/** Hommes d'armes à bord : deux, et un de plus par couchette du Dortoir. */
export const ROAD_GUARDS = 2;
/** Riders avec le Capitaine (Rémi, 02/01/2027) : un au départ, un à chacune des deux haltes suivantes. */
export const RIDERS_ABOARD = 3;

/** Les wagons que l'on peut trouver : pas ceux qu'une victoire doit encore ouvrir. */
export const wagonsAround = (s: GameState): WagonKind[] =>
  (Object.keys(WAGONS) as WagonKind[]).filter(
    (k) => !(s.road?.locked as readonly string[] | undefined)?.includes(k),
  );

/** Hommes d'armes que le convoi peut loger. */
export function guardsMax(s: GameState): number {
  const dorm = s.road?.vehicles.find((v) => v.kind === 'dortoir' && v.hp > 0);
  return ROAD_GUARDS + (dorm ? 1 : 0) + (dorm?.up === 'a' ? 1 : 0);
}

const repIs = (s: GameState, f: FactionId): number => s.road?.rep?.[f] ?? 0;
/** Prix d'un wagon : la Compagnie tient les marchands. */
export const wagonPrice = (s: GameState, kind: WagonKind): number =>
  WAGONS[kind].cost -
  Math.sign(repIs(s, 'compagnie')) +
  (s.road?.robbed ?? 0) -
  (hasFind(s, 'tampon') ? 2 : 0);
export const trainGold = (s: GameState): number => asked(s, TRAIN_GOLD);
export const repairHp = (s: GameState): number =>
  WAGON_MEND * (working(s, 'forge') ? 2 : 1) + (repIs(s, 'ferrailleurs') >= 1 ? 5 : 0);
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

/** La poursuite est derrière : on compte, on répare, on achète. */
export function enterHalt(ctx: Ctx, kills: number, paid: boolean): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  if (!road || !run?.works) return;
  const p = pursuitOf(s);
  const gains: string[] = [];
  const earn = (w: number, why: string, po = 0): void => {
    if (!run.works || (w === 0 && po === 0)) return;
    run.works = { ...run.works, points: run.works.points + w };
    moveGold(ctx, po);
    gains.push(
      `${why} : ${[...(po ? [`+${po} po`] : []), ...(w ? [`+${w} ferraille`] : [])].join(', ')}`,
    );
  };
  if (!paid) {
    earn(p.loot.works, 'Trouvé sur la route', LOOT_GOLD[actOf(road.trip)]);
    if (hasCard(s, 'caisse')) earn(0, 'Double fond', 10);
    if (hasCard(s, 'contrebande')) earn(2, 'Contrebande');
    if (hasCard(s, 'prime')) earn(0, 'Prime à la chute', 3 * road.tally.thrown);
    const scrap = Math.min(4, road.tally.chariots);
    if (scrap) earn(scrap, `${plural(road.tally.chariots, 'char')} démonté${scrap > 1 ? 's' : ''}`);
  }
  for (const x of paid ? [] : sceneSpoils(s)) earn(x.works, x.why);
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
  if (water) earn(0, 'Eau vendue', water.up === 'b' ? 24 : 12);
  const shrine = working(s, 'chapelle');
  if (shrine?.up === 'b') earn(2 * Math.floor(kills / 5), 'Ossuaire');

  const lifted = liftFallen(ctx);
  if (lifted.length > 0)
    gains.push(`Affaibli, jusqu’à ce qu’un soigneur s’en occupe : ${lifted.join(', ')}`);
  // Le repos : sorts, états ; pas un PV.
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
    const n = garden.up === 'a' ? 2 * SERRE_CURES : SERRE_CURES;
    addCures(ctx, 'decoction', n);
    gains.push(`La Serre : ${n} décoctions de plus dans la réserve`);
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
  // La Guêpe a quitté le jeu (Rémi, 02/01/2027) : les parties d'avant la perdent ici.
  delete road.buggy;
  road.arrived = [];
  road.fuses = [];
  road.doubt = 0;
  road.missed = 0;
  road.parley = {
    // Il a déjà baissé son prix pour ceux qu'il apprécie.
    ...(repIs(s, 'cavaliers') >= 1
      ? { price: 'ferraille' as const, bargained: true }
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
    'tripped',
    'climbers',
    'catUsed',
    'steedDown',
    'speed',
    'hunt',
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
  // Avec une carte, la piste dit quels étals l'on trouve.
  if (!road.trip) openStalls(ctx, undefined);
  log(ctx, 'turn', `Une halte.${gains.length ? ` ${gains.join('. ')}.` : ''}`);
}

// ---------------------------------------------------------------------------------------------
// Acheter
// ---------------------------------------------------------------------------------------------

/** Un wagon. */
const mendable = (
  s: GameState,
  id: string,
): { name: string; hp: number; hpMax: number } | undefined => {
  return wagonsOf(s).find((v) => v.id === id);
};

/** Avant le départ : on équipe et on améliore ses premiers wagons, sans marchand. */
const PACKING: readonly HaltAct['do'][] = ['upgrade', 'gear', 'spikes', 'order'];

/** Munitions qu'un convoi emporte, et leur prix en po. */
export const MAX_SHELLS = 4;
export const SHELL_GOLD = 10;
export const shellGold = (s: GameState): number =>
  asked(s, working(s, 'catapulte')?.up === 'b' ? SHELL_GOLD / 2 : SHELL_GOLD);

/** À quel étal cela se fait. Avec une Forge, on répare et l'on fabrique aussi loin de l'atelier. */
const AT: Readonly<Partial<Record<HaltAct['do'], Exclude<StallId, 'cadeau'>>>> = {
  buy: 'atelier',
  upgrade: 'atelier',
  gear: 'atelier',
  spikes: 'atelier',
  repair: 'atelier',
  feed: 'atelier',
  craft: 'atelier',
  hire: 'mercenaires',
  train: 'mercenaires',
  enlist: 'mercenaires',
  pack: 'soigneur',
  mend: 'soigneur',
  good: 'marchand',
  sell: 'marchand',
  swap: 'marchand',
  shell: 'marchand',
  extort: 'marchand',
  card: 'entraineur',
};
const WITH_FORGE: readonly HaltAct['do'][] = ['repair', 'craft'];
/** Soigner quelqu'un est l'affaire du soigneur ; Grand-Mère, celle de l'atelier. */
const placeOf = (s: GameState, act: HaltAct): Exclude<StallId, 'cadeau'> | undefined =>
  act.do === 'heal'
    ? s.creatures.find((c) => c.id === act.id)?.structure
      ? 'atelier'
      : 'soigneur'
    : AT[act.do];
/** Il manque cet étal, ou null. */
export function stallMissing(s: GameState, act: HaltAct): string | null {
  const at = placeOf(s, act);
  if (!at || stallOpen(s, at)) return null;
  if (WITH_FORGE.includes(act.do) && working(s, 'forge')) return null;
  return `Il faut trouver ${STALLS[at].name.replace(/^L/, 'l')}${WITH_FORGE.includes(act.do) ? ', ou avoir une Forge' : ''}.`;
}

/** Pourquoi ce n'est pas possible à cette halte, ou null. */
export function haltProblem(s: GameState, act: HaltAct, world?: World): string | null {
  const road = s.road;
  const market = road?.market;
  const packing = road?.step === 'crew' && !!road.trip && PACKING.includes(act.do);
  if (!road || (road.step !== 'halt' && !packing)) return 'Ce n’est pas une halte.';
  const far = packing ? null : stallMissing(s, act);
  if (far) return far;
  const pay = (n: number): string | null => (works(s) < n ? `Il faut ${n} ferraille.` : null);
  const gold = (po: number): string | null => goldProblem(s, po * 100);
  switch (act.do) {
    case 'buy':
      if (!market?.wagons.includes(act.wagon)) return 'Ce wagon n’est pas à vendre.';
      if (wagonsOf(s).length >= MAX_WAGONS) return `${MAX_WAGONS} wagons au plus.`;
      return pay(wagonPrice(s, act.wagon));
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
      return market?.used ? 'Trop tard : il a déjà votre argent, et il vous a souri.' : null;
    case 'repair': {
      const w = mendable(s, act.id);
      if (!w) return 'Wagon inconnu.';
      return w.hp >= w.hpMax ? 'Rien à réparer.' : pay(1);
    }
    case 'heal': {
      const c = s.creatures.find((x) => x.id === act.id);
      if (!c || c.side !== 'party' || c.dead || (c.structure && c.structure !== 'heart'))
        return 'Personne à soigner.';
      // Grand-Mère et le cœur porté se réparent ; les gens se paient.
      return c.structure ? pay(1) : gold(healGold(s));
    }
    case 'order': {
      const have = wagonsOf(s).map((w) => w.id);
      return act.ids.length === have.length && have.every((id) => act.ids.includes(id))
        ? null
        : 'Ordre incomplet.';
    }
    case 'hire':
      return hireProblem(s, act.index);
    case 'pack': {
      const x = market?.cures?.[act.index];
      return x ? gold(packGold(s, x)) : 'Il n’en a plus.';
    }
    case 'mend':
      return fallProblem(s, act.id);
    case 'cure':
      return drinkProblem(s, act.cure, act.id);
    case 'gift':
      return market?.gifts?.[act.gift]?.options[act.index] ? null : 'Aucun cadeau à prendre.';
    case 'reroll':
      return rerollProblem(s, act.stall);
    case 'welcome':
      return road.hire?.includes(act.companion) ? null : 'Ce Rider n’est pas là.';
    case 'ransom':
      return road.captives?.[act.index] ? null : 'Pas de prisonnier.';
    case 'enlist':
      if (!road.captives?.[act.index]) return 'Pas de prisonnier.';
      return guardProblem(s);
    case 'train':
      if (!pilotAboard(s)) return 'Aucun pilote à former.';
      return road.trained ? 'Votre pilote est déjà formé.' : gold(trainGold(s));
    case 'feed':
      return road.tender ? 'Elle est déjà tendre.' : pay(FEED_WORKS);
    case 'swap':
      return act.give === 'gold' ? gold(SWAP.gold.give) : pay(SWAP[act.give].give);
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
    case 'linger':
      return lingerProblem(s, act.what);
    case 'travel':
      return travelProblem(s, act.to);
    case 'leave':
      if (road.trip && !road.trip.onWay && road.trip.pending === undefined)
        return 'Choisissez une piste.';
      if (!road.trip?.onWay && unsettled(s)) return unsettled(s);
      return s.survival?.pendingLevel
        ? `Montez d’abord au niveau ${s.survival.pendingLevel}.`
        : null;
  }
}

export const guardProblem = (s: GameState): string | null =>
  guards(s).length >= guardsMax(s)
    ? `${guardsMax(s)} hommes d’armes au plus${guardsMax(s) < ROAD_GUARDS + 2 ? ' : un Dortoir en loge d’autres' : ''}.`
    : null;

/** Ce qui retient encore à cette halte, ou null. */
export const unsettled = (s: GameState): string | null =>
  s.road?.hire?.length
    ? 'Un Rider attend votre réponse.'
    : s.road?.market?.gifts?.length
      ? 'Un cadeau vous attend.'
      : null;

/** Un homme d'armes de plus, s'il reste une place : vrai s'il est monté. */
export function hireMan(ctx: Ctx, id: string): boolean {
  const s = ctx.s;
  const t = ctx.world.templates[id];
  const spot = freeDeck(ctx, { x: 10, y: 9, layer: 0 });
  if (!t || !spot || guardProblem(s)) {
    log(ctx, 'info', 'Plus de lit pour un garde : il salue, et reste sur place.');
    return false;
  }
  let n = 2;
  while (s.creatures.some((c) => c.id === `garde-${n}`)) n++;
  s.creatures.push(newCreature(t, `garde-${n}`, `${t.name} ${n}`, ROAD_MAP, spot, 'fortin'));
  log(ctx, 'info', `${t.name} : un homme d’armes de plus monte à bord.`);
  return true;
}
/** Un garde de plus. */
export const addGuard = (ctx: Ctx): boolean => hireMan(ctx, 'garde-fortin');

/** Un Rider de plus : au départ, puis aux deux haltes suivantes. */
export function welcomeRider(ctx: Ctx, id: string): Creature | undefined {
  const s = ctx.s;
  const t = ctx.world.templates[companionTemplateId(id, s.survival?.level ?? 3)];
  const spot = freeDeck(ctx, { x: 10, y: 9, layer: 0 });
  if (!t || !spot) return undefined;
  const c = newCreature(t, id, companionSpec(id).name, ROAD_MAP, spot);
  c.companion = id;
  c.frail = true;
  s.creatures.push(c);
  delete s.road?.hire;
  log(ctx, 'info', `${c.name} monte à bord.`);
  return c;
}

/** Une affaire à la halte (repartir se règle dans setup.ts). */
export function deal(ctx: Ctx, act: Exclude<HaltAct, { do: 'leave' | 'travel' }>): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  const why = haltProblem(s, act, ctx.world);
  if (why || !road || !run?.works) fail('not_allowed', why ?? 'Ce n’est pas une halte.');
  const market = road.market ?? { wagons: [] };
  if (road.market && AT[act.do] === 'marchand' && act.do !== 'extort') road.market.used = true;
  const spend = (w: number, po = 0): void => {
    if (run.works) run.works = { ...run.works, points: run.works.points - w };
    if (po) moveGold(ctx, -po);
  };
  switch (act.do) {
    case 'buy':
      spend(wagonPrice(s, act.wagon));
      market.wagons = market.wagons.filter((k) => k !== act.wagon);
      addWagon(ctx, act.wagon);
      log(ctx, 'info', `${WAGONS[act.wagon].name} est attelé au convoi.`);
      return;
    case 'upgrade':
      spend(UPGRADE_COST);
      upgrade(ctx, act.wagon, act.pick);
      return;
    case 'gear': {
      const v = wagonsOf(s).find((w) => w.id === act.wagon);
      if (!v) return;
      spend(GEAR[act.gear].cost);
      v.gear = act.gear;
      if (act.gear === 'flamer') mountFlamer(ctx, v);
      log(ctx, 'info', `${v.name} : ${GEAR[act.gear].name.toLowerCase()} monté.`);
      return;
    }
    case 'spikes': {
      const v = wagonsOf(s).find((w) => w.id === act.wagon);
      if (!v) return;
      spend(SPIKES.cost);
      v.spikes = true;
      log(ctx, 'info', `${v.name} : entouré de barbelés.`);
      return;
    }
    case 'shell':
      spend(0, shellGold(s));
      road.shells = (road.shells ?? 0) + 1;
      log(ctx, 'info', `Une munition de catapulte de plus : ${road.shells}. On marche doucement.`);
      return;
    case 'extort':
      extort(ctx, act.who);
      return;
    case 'repair': {
      const w = mendable(s, act.id);
      if (!w) return;
      spend(1);
      w.hp = Math.min(w.hpMax, w.hp + repairHp(s));
      log(ctx, 'info', `${w.name} : réparé (${w.hp}/${w.hpMax}).`);
      return;
    }
    case 'heal': {
      const c = s.creatures.find((x) => x.id === act.id);
      if (!c) return;
      const max = maxHpOf(ctx.world, c);
      if (c.hp >= max) fail('not_allowed', `${c.name} se porte bien.`);
      if (c.structure) spend(1);
      else spend(0, healGold(s));
      c.hp = Math.min(max, c.hp + HEAL_HP);
      log(ctx, 'info', `${c.name} : soins (${c.hp}/${max}).`);
      return;
    }
    case 'order':
      arrange(ctx, act.ids);
      return;
    case 'hire':
      hire(ctx, act.index);
      return;
    case 'pack': {
      const x = market.cures?.[act.index];
      if (!x) return;
      spend(0, packGold(s, x));
      market.cures = (market.cures ?? []).filter((_, i) => i !== act.index);
      addCures(ctx, x.cure, x.qty);
      log(ctx, 'info', `Dans la réserve : ${x.qty} × ${cureById(x.cure)?.name ?? ''}.`);
      return;
    }
    case 'mend':
      mendFall(ctx, act.id);
      return;
    case 'cure':
      drinkCure(ctx, act.cure, act.id);
      return;
    case 'gift': {
      const x = market.gifts?.[act.gift]?.options[act.index];
      if (!x || !market.gifts) return;
      market.gifts = market.gifts.filter((_, i) => i !== act.gift);
      if (market.gifts.length === 0) delete market.gifts;
      takePrize(ctx, x);
      return;
    }
    case 'reroll':
      reroll(ctx, act.stall);
      return;
    case 'welcome':
      if (!welcomeRider(ctx, act.companion)) fail('not_allowed', 'Plus de place à bord.');
      return;
    case 'ransom':
      ransom(ctx, act.index);
      return;
    case 'enlist': {
      const who = road.captives?.[act.index];
      if (!addGuard(ctx)) fail('not_allowed', 'Plus de place à bord.');
      road.captives = (road.captives ?? []).filter((_, i) => i !== act.index);
      log(ctx, 'info', `${who?.name ?? 'Le prisonnier'} change de camp : un garde de plus.`);
      return;
    }
    case 'train': {
      const c = pilotAboard(s);
      if (!c) return;
      spend(0, trainGold(s));
      road.trained = true;
      mountPilot(ctx);
      log(
        ctx,
        'info',
        `${c.name} apprend la route : ses ordres lui viennent mieux, +${TRAIN_HP} PV pour Grand-Mère.`,
      );
      return;
    }
    case 'feed':
      spend(FEED_WORKS);
      road.tender = true;
      log(ctx, 'info', 'Grand-Mère mange dans votre main. Elle s’en souviendra une fois.');
      return;
    case 'swap': {
      const { give, get } = SWAP[act.give];
      if (act.give === 'gold') spend(-get, give);
      else spend(give, -get);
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
    works: 4,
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
  if (road.market?.stalls) road.market.stalls = road.market.stalls.filter((x) => x !== 'marchand');
  else delete road.market;
  road.robbed = (road.robbed ?? 0) + 1;
  road.gains = [
    fx.text,
    ...(roll ? [roll] : []),
    ...lines.map(([t]) => t),
    'Il remballe. Aux haltes suivantes, chaque wagon coûte 1 ferraille de plus, et le reste 10 % de plus',
  ];
}

function vow(ctx: Ctx, road: RoadState, id: VowId): void {
  road.vows = [...(road.vows ?? []), id];
  if (id === 'braise') {
    if (road.trip) road.trip.lead += 1;
    road.extra = true;
  }
  log(ctx, 'info', `${VOWS[id].name} : ${VOWS[id].gain} ; ${VOWS[id].price}.`);
}
