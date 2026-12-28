/**
 * Rogue Riders : aux rênes de Grand-Mère, et sur les wagons.
 *
 * Conduire (GM Core p. 212) : un jet de Nature contre le DD de la bête, 1 ou 2 actions. Ici la bête
 * tient seule son allure tant qu'une main est sur les rênes : « tenir » ne demande pas de jet. C'est
 * d'abord l'affaire du pilote, un allié : il ouvre chaque round, et le joueur choisit ce qu'il tente.
 * Choix du jeu : on peut aussi la mener à la force des bras (Athlétisme) ou à la voix (Intimidation), à
 * un DD plus haut de 2 ; chacun prend ce qui lui réussit le mieux.
 */
import type { Ctx } from '../combat/core.ts';
import { adjustDamage, applyDamage, fail, log, rollCheck, rollDice } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { isBound, wordCost, wordsLeft } from '../combat/heroPowers4.ts';
import { hasTrait } from '../survival/heroes.ts';
import { eventBonus } from '../survival/shop.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { isPilot, pilotOfTemplate } from '../data/roadPilots.ts';
import { WAGONS } from '../data/wagons.ts';
import { BOARD_DC, steadyGift } from './board.ts';
import { hasCard, hasFind } from './owned.ts';
import { call, hurtVehicle, jolt } from './falls.ts';
import {
  ROAD_MAP,
  chariotsOf,
  laneY,
  lastSlot,
  isRiding,
  onBench,
  onConvoy,
  plankCells,
  ridersOf,
  roomFor,
  slotName,
  slotX,
  vehicleSize,
  wagonAtSlot,
  working,
} from './layout.ts';
import { isCar } from './foeConvoy.ts';
import { NERVOUS_DC, moodOf, refuses } from './mood.ts';
import { manoeuvreText, onEdge, unhook } from './pursuit.ts';
import { NIGHT_BACK, isNight, setNight } from './night.ts';
import type {
  ChariotKind,
  GivenOrder,
  RoadOrder,
  RoadSide,
  RoadVehicle,
  WagonKind,
} from './types.ts';
import { moveVehicle } from './vehicles.ts';

const SWERVE_DICE = 4;
/** Carte « Tous ensemble ». */
const TOGETHER_HP = 6;
/** Ni accroché, ni attelé, ni tenu par un filin : une embardée d'allure le déplace. */
const isLoose = (v: RoadVehicle): boolean => !v.hooked && !v.line && !isCar(v);
/** DD d’un défi de niveau 3, celui de Grand-Mère. */
export const DRIVE_DC = 18;

export const ORDERS: Readonly<
  Record<RoadOrder, { name: string; cost: number; fuel: number; text: string }>
> = {
  steady: {
    name: 'Tenir droit',
    cost: 1,
    fuel: 0,
    text: 'Pas de jet. L’allure tenue aide les vôtres sur le convoi jusqu’à la fin du round. Les Réflexes : contre les secousses, l’arche et les explosions.',
  },
  weave: {
    name: 'Louvoyer',
    cost: 1,
    fuel: 0,
    text: 'Jusqu’à la fin du round, sauter entre un char et le convoi demande Acrobaties ou Athlétisme : raté, on tombe si on ne se rattrape pas au bord. Vaut pour les Cavaliers, les Mèches et les vôtres.',
  },
  brake: {
    name: 'Freiner',
    cost: 1,
    fuel: 0,
    text: 'Les chars qui ne sont pas accrochés sont emportés une position plus loin vers l’avant (deux sur un succès critique). Ils font quand même ce qu’ils avaient annoncé, là où ils arrivent. Freiner et galoper comptent ensemble : deux fois de suite, DD +5.',
  },
  gallop: {
    name: 'Lancer au galop',
    cost: 2,
    fuel: 1,
    text: 'Les chars qui ne sont pas accrochés perdent une position (deux sur un succès critique). Ils font quand même ce qu’ils avaient annoncé, là où ils arrivent. −2 aux attaques de tous jusqu’à la fin du round. Freiner et galoper comptent ensemble : deux fois de suite, DD +5.',
  },
  swerve: {
    name: 'Embardée',
    cost: 2,
    fuel: 0,
    text: 'Le convoi heurte les chars proches de ce côté : des dégâts au char, les grappins s’arrachent, chacun à bord fait Réflexes ou tombe à terre (sur la route, au bord, en cas d’échec critique). Sur le convoi : Réflexes DD 13, ou à terre. −2 aux attaques de tous jusqu’à la fin du round.',
  },
};

/** Le même tour deux rounds de suite : les Cavaliers s'y attendent. */
export const REPEAT_DC = 5;

/** Freiner et galoper, c'est le même tour : jouer sur l'allure. */
const family = (order: RoadOrder): RoadOrder => (order === 'gallop' ? 'brake' : order);

/** Ce tour a-t-il déjà été tenté au round précédent, ou plus tôt dans celui-ci ? */
export const isRepeat = (s: GameState, order: RoadOrder): boolean =>
  order !== 'steady' &&
  !hasFind(s, 'baguettes') &&
  (s.road?.given ?? []).some(
    (o) => o.round >= (s.combat?.round ?? 0) - 1 && family(o.kind) === family(order),
  );

/** Braise que cet ordre lui coûte. */
export const orderFuel = (c: Creature, order: RoadOrder, s?: GameState): number =>
  pilotOfTemplate(c.templateId).freeFuel || (s && isBound(s, c)) ? 0 : ORDERS[order].fuel;

/** Actions que cet ordre demande à ce personnage. */
export const orderCost = (s: GameState, c: Creature, order: RoadOrder): number =>
  isBound(s, c)
    ? wordCost(s)
    : order === 'swerve' && working(s, 'belier')?.up === 'b'
      ? 1
      : ORDERS[order].cost;

export interface DriveSkill {
  label: string;
  bonus: number;
  dc: number;
}

/** La meilleure façon de mener la bête, pour ce conducteur. */
export function driveSkill(world: World, c: Creature, more = 0): DriveSkill {
  const ways: DriveSkill[] = [
    { label: 'Nature', bonus: eventBonus(world, c, 'nature'), dc: DRIVE_DC + more },
    { label: 'Athlétisme', bonus: eventBonus(world, c, 'athletics'), dc: DRIVE_DC + more + 2 },
    { label: 'Intimidation', bonus: eventBonus(world, c, 'intimidation'), dc: DRIVE_DC + more + 2 },
  ];
  return ways.reduce((a, b) => (b.bonus - b.dc > a.bonus - a.dc ? b : a));
}

/** Le Bélier : lourd, et fait pour cogner. */
const RAM_DC: Partial<Record<RoadOrder, number>> = { swerve: -2, gallop: 2 };

/** Treize parle à Grand-Mère sans tenir les rênes : un peu plus difficile. */
export const WORD_DC = 2;

/** Pilote formé à une halte : chaque ordre lui est plus facile. */
export const TRAINED_DC = 2;

/** Son jet pour cet ordre, maintenant : talent, et même ordre deux rounds de suite. */
export function orderSkill(s: GameState, world: World, c: Creature, order: RoadOrder): DriveSkill {
  const p = pilotOfTemplate(c.templateId);
  return driveSkill(
    world,
    c,
    // De loin, elle entend moins bien (Treize) ; sauf avec le flair.
    (isBound(s, c) ? (hasTrait(s, 'flair') ? 0 : WORD_DC) : 0) +
      (p.dc?.[order] ?? 0) +
      (working(s, 'belier') ? (RAM_DC[order] ?? 0) : 0) +
      (isRepeat(s, order) && !p.fickle ? REPEAT_DC : 0) +
      (moodOf(s) === 'nervous' ? NERVOUS_DC : 0) -
      (hasCard(s, 'renes') ? 2 : 0) -
      (s.road?.trained && isPilot(c.templateId) ? TRAINED_DC : 0),
  );
}

/** Ennemis au bord du convoi, de ce côté : une embardée les jette. */
const edgeFoes = (s: GameState, side: RoadSide | undefined): Creature[] =>
  s.creatures.filter(
    (c) => c.side === 'enemy' && !c.dead && c.mapId === ROAD_MAP && onEdge(side)(c),
  );

/** Pourquoi cet ordre est impossible, ou null. */
export function driveProblem(
  s: GameState,
  c: Creature,
  order: RoadOrder,
  side?: RoadSide,
): string | null {
  const road = s.road;
  if (!road || road.step !== 'chase' || !s.combat) return 'Pas de rênes à tenir.';
  if (road.scene) return 'Le convoi est à l’arrêt.';
  const bound = isBound(s, c);
  if (bound && c.mapId === ROAD_MAP) {
    if (order === 'steady') return 'Le pilote tient déjà l’allure.';
    if (s.combat.activeId !== c.id) return 'À son tour seulement.';
    if (wordsLeft(s) < 1) return 'Elle lui a déjà parlé ce round-ci.';
  } else if (!isRiding(c) && (!onBench(c.pos) || c.mapId !== ROAD_MAP))
    return 'Il faut être au siège des rênes, juste derrière Grand-Mère.';
  if (c.prone) return `${c.name} est à terre.`;
  const now = road.order?.round === s.combat.round ? road.order : undefined;
  if (!bound && now && (now.kind !== 'steady' || order === 'steady'))
    return now.kind === 'steady'
      ? 'Quelqu’un tient déjà les rênes ce round-ci.'
      : 'Grand-Mère a déjà reçu un ordre ce round-ci.';
  if (refuses(s, order)) return 'Grand-Mère, têtue, refuse cet ordre ce round-ci.';
  if (road.fuel < orderFuel(c, order, s)) return 'Plus de braise.';
  const cost = orderCost(s, c, order);
  if (s.combat.actionsLeft < cost) return `Il faut ${cost} action${cost > 1 ? 's' : ''}.`;
  if (isNight(s)) {
    if (order === 'brake') return 'Freiner ? Avec la nuit derrière ?';
    if (order === 'swerve' && !side) return 'De quel côté ?';
    if (order === 'swerve' && !edgeFoes(s, side).length)
      return `Personne à faire tomber au ${side === 'north' ? 'nord' : 'sud'}.`;
    return null;
  }
  if (order === 'swerve') {
    if (!side) return 'De quel côté ?';
    if (!chariotsOf(s).some((v) => v.side === side && v.lane === 'near'))
      return `Aucun char collé au ${side === 'north' ? 'nord' : 'sud'}.`;
  }
  if ((order === 'brake' || order === 'gallop') && !chariotsOf(s).some(isLoose))
    return 'Aucun char à distancer.';
  return null;
}

export function drive(ctx: Ctx, c: Creature, order: RoadOrder, side?: RoadSide): void {
  const s = ctx.s;
  const road = s.road;
  const problem = driveProblem(s, c, order, side);
  if (problem || !road || !s.combat) fail('not_allowed', problem ?? 'Pas de rênes.');
  const def = ORDERS[order];
  const talent = pilotOfTemplate(c.templateId);
  const bound = isBound(s, c);
  s.combat.actionsLeft -= orderCost(s, c, order);
  const { round } = s.combat;
  if (bound)
    road.bound = { round, count: (road.bound?.round === round ? road.bound.count : 0) + 1 };
  // L'ordre du pilote reste le sien : elle parle en plus de lui, ou à sa place s'il n'y en a plus.
  const mine: GivenOrder = { round, by: c.id, kind: order };
  if (!bound || road.order?.round !== round) road.order = mine;
  const way = orderSkill(s, ctx.world, c, order);
  road.given = [...(road.given ?? []).filter((o) => o.round >= round - 1), mine];
  if (road.pace === 'bolt') {
    road.pace = 'steady';
    call(ctx, `${c.name} reprend les rênes : Grand-Mère se calme.`, 'good');
  }
  if (order === 'steady') {
    log(ctx, 'info', `${c.name} tient les rênes.`);
    return;
  }
  road.fuel -= orderFuel(c, order, s);
  const mood = moodOf(s);
  let degree = rollCheck(ctx, c, [{ label: way.label, value: way.bonus }], way.dc, {
    label: def.name,
  });
  if ((degree === 'critFailure' || degree === 'failure') && road.tender) {
    delete road.tender;
    degree = 'success';
    call(ctx, 'Grand-Mère, tendre, fait d’elle-même ce qu’il fallait.', 'good');
  }
  if (degree === 'critFailure' || degree === 'failure') {
    mine.failed = true;
    road.missed = (road.missed ?? 0) + 1;
    if (road.missed >= 2) {
      road.missed = 0;
      road.mood = { kind: 'stubborn', until: s.combat.round + 1, refuses: order };
      call(
        ctx,
        `Grand-Mère se bute : au prochain round, plus de « ${def.name.toLowerCase()} ». Mais sa peau devient dure.`,
        'bad',
      );
    }
  } else road.missed = 0;
  if (degree === 'critFailure' && !talent.calm) {
    road.pace = 'bolt';
    call(ctx, 'Grand-Mère prend le mors aux dents ! −4 aux attaques de tous.', 'bad');
    return;
  }
  if (degree === 'critFailure' || degree === 'failure') {
    call(ctx, 'Grand-Mère n’écoute pas.', 'bad');
    return;
  }
  const beast = s.creatures.find((x) => x.id === s.survival?.heartId);
  if (hasCard(s, 'ensemble')) {
    for (const x of s.creatures)
      if (x.side === 'party' && !x.dead && !x.structure && x.mapId === ROAD_MAP && onConvoy(x.pos))
        x.tempHp = Math.max(x.tempHp, TOGETHER_HP);
    log(ctx, 'info', `Tous ensemble : ${TOGETHER_HP} PV temporaires aux vôtres sur le convoi.`);
  }
  if (bound && beast && !beast.dead && hasTrait(s, 'crins'))
    beast.hp = Math.min(maxHpOf(ctx.world, beast), beast.hp + 6);
  if (order === 'weave') {
    road.weaving = s.combat.round;
    call(
      ctx,
      isNight(s)
        ? 'Grand-Mère louvoie : deux d’entre eux lâcheront prise au prochain round.'
        : 'Grand-Mère louvoie : gare à qui saute !',
      'good',
    );
    return;
  }
  const far = degree === 'critSuccess' || mood === 'nervous' ? 2 : 1;
  if (order === 'swerve') {
    road.pace = 'rough';
    swerve(ctx, side ?? 'north', swerveDice(s, talent.swerveDice));
    return;
  }
  if (order === 'gallop') road.pace = 'rough';
  if (isNight(s)) {
    const back = NIGHT_BACK * far;
    setNight(ctx, (road.dark ?? 99) + back);
    call(ctx, `Grand-Mère s’élance : ${back} cases de lumière reprises à la nuit !`, 'good');
    return;
  }
  call(
    ctx,
    order === 'brake'
      ? 'Coup de frein : les chars filent devant !'
      : 'Grand-Mère s’élance : les chars décrochent !',
    'good',
  );
  const before = new Map(chariotsOf(s).map((v) => [v.id, v.slot]));
  slip(ctx, order === 'brake' ? -far : far);
  if (order === 'brake') hardBrake(ctx, (v) => before.get(v.id) !== v.slot);
  else trailOfFire(ctx);
}

/** « La barrière de péage » et « Coup de frein sec ». */
function hardBrake(ctx: Ctx, moved: (v: RoadVehicle) => boolean): void {
  const s = ctx.s;
  if (hasFind(s, 'barriere'))
    for (const v of chariotsOf(s).filter(moved))
      hurtVehicle(ctx, v, rollDice(ctx, 3, 8).total, 'La barrière de péage');
  if (hasCard(s, 'coup-sec'))
    jolt(
      ctx,
      s.creatures.filter(
        (c) => c.side === 'enemy' && !c.dead && c.mapId === ROAD_MAP && onConvoy(c.pos),
      ),
      DRIVE_DC,
      'Coup de frein',
      (c) => onEdge('north')(c) || onEdge('south')(c),
    );
}

/** « Traînée de feu » : au galop, les chars collés passent dedans. */
function trailOfFire(ctx: Ctx): void {
  const s = ctx.s;
  if (!hasCard(s, 'trainee')) return;
  const foes = chariotsOf(s)
    .filter((v) => v.lane === 'near')
    .flatMap((v) => ridersOf(s, v))
    .filter((c) => c.side === 'enemy' && !c.dead);
  if (foes.length === 0) return;
  const roll = rollDice(ctx, 2, 6);
  log(ctx, 'damage', `Traînée de feu : ${roll.text} = ${roll.total}.`);
  for (const c of foes) applyDamage(ctx, c, adjustDamage(ctx, c, roll.total, 'fire'), false);
}

/**
 * Tous les chars libres glissent de `by` positions (négatif : vers l'avant). Ils gardent la manœuvre
 * annoncée : elle se fera là où ils arrivent.
 */
function slip(ctx: Ctx, by: number): void {
  const s = ctx.s;
  for (const v of slipOrder(s, by)) {
    const slot = slipSlot(s, v, by);
    if (slot === v.slot) continue;
    carryPlan(s, v, slot - (v.slot ?? 0));
    v.slot = slot;
    moveVehicle(ctx, v, slotX(s, slot), v.y);
  }
}

const slipOrder = (s: GameState, by: number): RoadVehicle[] =>
  chariotsOf(s)
    .filter(isLoose)
    .sort((a, b) => (by > 0 ? b.x - a.x : a.x - b.x));

/** Une glissade annoncée se décale d'autant. */
function carryPlan(s: GameState, v: RoadVehicle, by: number): void {
  if (v.plan?.kind !== 'slide' && v.plan?.kind !== 'charge') return;
  v.plan = { kind: v.plan.kind, slot: Math.max(0, Math.min(lastSlot(s), v.plan.slot + by)) };
}

/** Ce que ce char fera là où il est maintenant, en quelques mots. */
function willDo(s: GameState, v: RoadVehicle): string {
  const at = slotName(s, v.slot ?? 0);
  const w = wagonAtSlot(s, v.slot ?? 0);
  if (v.plan?.kind === 'hook' && (!w || WAGONS[w.kind as WagonKind].walled))
    return `ses planches ne prendront pas, à hauteur ${at}`;
  return manoeuvreText(s, v);
}

/** Où ce char finit s'il glisse de `by` positions, ou aussi loin que la place le permet. */
function slipSlot(s: GameState, v: RoadVehicle, by: number): number {
  const y = laneY(v.kind as ChariotKind, v.side ?? 'north', v.lane ?? 'far');
  for (let k = Math.abs(by); k > 0; k--) {
    const slot = Math.max(0, Math.min(lastSlot(s), (v.slot ?? 0) + Math.sign(by) * k));
    if (slot !== v.slot && roomFor(s, v, slotX(s, slot), y)) return slot;
  }
  return v.slot ?? 0;
}

export interface OrderForecast {
  /** Ce que l'ordre ferait maintenant, s'il réussit. */
  lines: string[];
  /** Chars touchés, et la place où ils finiraient. */
  moves: { id: string; x: number; y: number }[];
}

const some = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Aperçu d'un ordre sur la situation du moment (rien n'est joué). */
export function orderForecast(
  s: GameState,
  who: Creature,
  order: RoadOrder,
  side?: RoadSide,
): OrderForecast {
  const talent = pilotOfTemplate(who.templateId);
  const lines: string[] = [];
  const moves: OrderForecast['moves'] = [];
  const list = chariotsOf(s);
  if (isRepeat(s, order) && !talent.fickle)
    lines.push(`Deux fois de suite, ils s’y attendent : DD +${REPEAT_DC}`);
  if (order === 'steady') {
    const { attack, ac } = moodOf(s) === 'hungry' ? { attack: 0, ac: 0 } : steadyGift(s, talent);
    const gains = [
      ...(attack ? [`+${attack} aux attaques`] : []),
      ...(ac ? [`+${ac} à la CA`] : []),
      '+2 aux Réflexes',
    ];
    lines.push(`Sur le convoi : ${gains.join(', ')}`);
  }
  if (isNight(s) && order !== 'steady') {
    if (order === 'weave') lines.push('Au prochain round, deux Éteints de moins se hissent à bord');
    if (order === 'gallop')
      lines.push(
        `La nuit recule de ${NIGHT_BACK * (moodOf(s) === 'nervous' ? 2 : 1)} cases`,
        '−2 aux attaques de tous ce round',
      );
    if (order === 'swerve') {
      const n = edgeFoes(s, side).length;
      lines.push(
        `${some(n, 'Éteint au bord risque', 'Éteints au bord risquent')} la chute`,
        'Tous à bord : Réflexes DD 13 ou à terre, −2 aux attaques',
      );
    }
    return { lines, moves };
  }
  if (order === 'weave') {
    const near = list.filter((v) => v.lane === 'near' && !v.hooked);
    const ready = near.flatMap((v) => ridersOf(s, v).filter((c) => c.id !== v.driverId)).length;
    const fuses = s.road?.fuses.length ?? 0;
    lines.push(
      ready > 0
        ? `${some(ready, 'Cavalier prêt à sauter risque', 'Cavaliers prêts à sauter risquent')} la chute`
        : 'Personne n’est prêt à sauter',
    );
    if (fuses > 0) lines.push(`${some(fuses, 'Mèche allumée aussi', 'Mèches allumées aussi')}`);
    if (list.some((v) => v.hooked)) lines.push('Sur des planches, on passe sans jet');
    lines.push(`Sauts au DD ${talent.weaveDc ?? BOARD_DC}, les vôtres aussi`);
  }
  if (order === 'brake' || order === 'gallop') {
    // On rejoue la glissade sur une copie.
    const road = s.road;
    if (!road) return { lines, moves };
    const copy: GameState = {
      ...s,
      road: { ...road, vehicles: road.vehicles.map((v) => ({ ...v })) },
    };
    const by = (order === 'brake' ? -1 : 1) * (moodOf(s) === 'nervous' ? 2 : 1);
    const free = slipOrder(copy, by);
    for (const v of free) {
      const slot = slipSlot(copy, v, by);
      if (slot === v.slot) continue;
      carryPlan(copy, v, slot - (v.slot ?? 0));
      v.slot = slot;
      v.x = slotX(s, slot);
      moves.push({ id: v.id, x: v.x, y: v.y });
    }
    if (moves.length > 0)
      lines.push(
        `${some(moves.length, 'char file', 'chars filent')} vers ${by < 0 ? 'l’avant' : 'l’arrière'}`,
      );
    for (const v of free.filter((x) => x.plan && x.plan.kind !== 'hold' && x.plan.kind !== 'merge'))
      if (moves.some((m) => m.id === v.id)) lines.push(`${v.name} ${willDo(copy, v)}`);
    // À la première place, les Cavaliers n'ont plus que Grand-Mère devant eux.
    const beside = free.filter((v) => v.slot === 0).length;
    if (by < 0 && beside > 0)
      lines.push(`Danger : ${some(beside, 'char', 'chars')} à hauteur de Grand-Mère`);
    if (list.some((v) => v.hooked)) lines.push('Un char accroché ne bouge pas');
    if (order === 'gallop') lines.push('−2 aux attaques de tous ce round');
  }
  if (order === 'swerve') {
    for (const v of list.filter((x) => x.side === side && x.lane === 'near')) {
      const n = ridersOf(s, v).length;
      const y = laneY(v.kind as ChariotKind, v.side ?? 'north', 'far');
      if (roomFor(s, v, v.x, y)) moves.push({ id: v.id, x: v.x, y });
      lines.push(
        `${v.name} : ${swerveDice(s, talent.swerveDice)}d8${v.hooked ? ', grappins arrachés' : ''}, ${n} à bord risque${n > 1 ? 'nt' : ''} la chute`,
      );
    }
    lines.push('Les vôtres : Réflexes DD 13 ou à terre, −2 aux attaques de tous');
  }
  return { lines, moves };
}

const swerveDice = (s: GameState, base = SWERVE_DICE): number =>
  base +
  (hasCard(s, 'embardee') ? 2 : 0) +
  (working(s, 'belier') ? (working(s, 'belier')?.up === 'a' ? 4 : 2) : 0);

function swerve(ctx: Ctx, side: RoadSide, dice: number): void {
  const s = ctx.s;
  call(ctx, `Embardée au ${side === 'north' ? 'nord' : 'sud'} !`, 'good');
  for (const v of chariotsOf(s).filter((x) => x.side === side && x.lane === 'near')) {
    const aboard = ridersOf(s, v);
    unhook(ctx, v);
    v.plan = { kind: 'hold' };
    hurtVehicle(ctx, v, rollDice(ctx, dice, 8).total, 'L’embardée');
    // Le char est repoussé d'abord : à l'écran, l'équipage part avec lui, puis tombe.
    const y = laneY(v.kind as ChariotKind, side, 'far');
    if (roomFor(s, v, v.x, y)) {
      v.lane = 'far';
      moveVehicle(ctx, v, v.x, y);
    }
    // Le bord opposé au convoi : c'est par là qu'on tombe.
    jolt(ctx, aboard, DRIVE_DC + (hasCard(s, 'embardee') ? 2 : 0), 'Embardée', (c) => atRim(v, c));
  }
  // De nuit, on se débarrasse de ceux qui s'agrippent au bord.
  if (isNight(s)) jolt(ctx, edgeFoes(s, side), DRIVE_DC + 2, 'Embardée', () => true);
  jolt(
    ctx,
    s.creatures.filter((c) => c.mapId === ROAD_MAP && !c.dead && onConvoy(c.pos)),
    13,
    'Embardée',
    onEdge(side === 'north' ? 'south' : 'north'),
  );
}

function atRim(v: RoadVehicle, c: Creature): boolean {
  const { w, h } = vehicleSize(v.kind);
  const outer = v.side === 'north' ? v.y : v.y + h - 1;
  if (isCar(v)) return c.pos.y === outer;
  return c.pos.y === outer || c.pos.x === v.x || c.pos.x === v.x + w - 1;
}

/** Le char accroché dont ce personnage peut trancher les planches. */
export function hookInReach(s: GameState, c: Creature): RoadVehicle | undefined {
  return chariotsOf(s).find(
    (v) =>
      !!v.hooked &&
      c.mapId === ROAD_MAP &&
      onConvoy(c.pos) &&
      plankCells(v).some((p) => distanceFeet(c.pos, { ...p, layer: 0 }) <= 5),
  );
}

export function cutHook(ctx: Ctx, c: Creature, vehicleId: string): void {
  const v = hookInReach(ctx.s, c);
  if (!v || v.id !== vehicleId)
    fail('not_allowed', 'Il faut être sur le convoi, à côté des planches.');
  unhook(ctx, v);
  v.plan = { kind: 'hold' };
  call(ctx, `${c.name} tranche les grappins de ${v.name}.`, 'good');
}
