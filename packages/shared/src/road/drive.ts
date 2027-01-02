/**
 * Rogue Riders : aux rênes de Grand-Mère, et sur les wagons.
 *
 * Conduire (GM Core p. 212) demande en principe un jet de Nature contre le DD de la bête. Choix du
 * jeu (demande de Rémi, 01/01/2027) : plus de jet. Un ordre réussit toujours ; ce qui change, c'est
 * sa qualité, faible, normale ou forte, selon qui tient les rênes et ce qui pèse sur l'ordre (le même
 * deux rounds de suite, un pilote formé…). C'est d'abord l'affaire du pilote, un
 * allié : il ouvre chaque round, et le joueur choisit ce qu'il ordonne.
 */
import { huntForecast } from './hunt.ts';
import type { Ctx } from '../combat/core.ts';
import { adjustDamage, applyDamage, fail, log, rollDice } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { isBound, wordCost, wordsLeft } from '../combat/heroPowers4.ts';
import { hasTrait } from '../survival/heroes.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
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
  vehicleAt,
} from './layout.ts';
import { isCar } from './foeConvoy.ts';
import {
  CRUISE,
  SPEEDS,
  atSpeed,
  haste,
  impactDice,
  shiftSpeed,
  speedAfter,
  speedOf,
  speedText,
} from './speed.ts';
import { manoeuvreText, onEdge, unhook } from './pursuit.ts';
import { NIGHT_BACK, isNight, setNight } from './night.ts';
import type {
  ChariotKind,
  GivenOrder,
  OrderGrade,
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

export const ORDERS: Readonly<Record<RoadOrder, { name: string; cost: number; text: string }>> = {
  steady: {
    name: 'Tenir droit',
    cost: 1,
    text: 'L’allure tenue aide les vôtres sur le convoi jusqu’à la fin du round ; deux rounds de suite, elle n’aide plus les attaques. Les Réflexes : contre les secousses, l’arche et les explosions.',
  },
  weave: {
    name: 'Zigzaguer',
    cost: 1,
    text: 'Jusqu’à la fin du round, sauter entre un char et le convoi demande Acrobaties ou Athlétisme : raté, on tombe si on ne se rattrape pas au bord. Vaut pour les Cavaliers, les Mèches et les vôtres. Fort : sauts plus difficiles encore. Faible : plus faciles.',
  },
  brake: {
    name: 'Freiner',
    cost: 1,
    text: 'Une allure de moins : sauts et secousses plus faciles, chocs moins forts. Les chars qui ne sont pas accrochés sont emportés une position plus loin vers l’avant. Fort : deux positions. Faible : un seul char. Ils font quand même ce qu’ils avaient annoncé, là où ils arrivent. Freiner et galoper comptent ensemble : deux fois de suite, l’ordre faiblit.',
  },
  gallop: {
    name: 'Lancer au galop',
    cost: 2,
    text: 'Une allure de plus : sauts et secousses plus durs, chocs plus forts, pour tout le monde. Les chars qui ne sont pas accrochés perdent une position. Fort : deux positions. Faible : un seul char. Ils font quand même ce qu’ils avaient annoncé, là où ils arrivent. −2 aux attaques de tous jusqu’à la fin du round. Freiner et galoper comptent ensemble : deux fois de suite, l’ordre faiblit.',
  },
  close: {
    name: 'Se rapprocher',
    cost: 1,
    text: 'Le convoi se colle à un char encore au large, de ce côté : vous pouvez l’aborder, et lui aussi. Fort : deux chars. Faible : les vôtres au bord font Réflexes DD 13, ou tombent à terre. S’il venait justement se coller, on se percute : des dégâts au char et au wagon, selon la vitesse, et chacun à son bord, ou au vôtre de ce côté, peut tomber.',
  },
  swerve: {
    name: 'Embardée',
    cost: 2,
    text: 'Le convoi heurte les chars proches de ce côté : des dégâts au char (deux dés de plus si l’ordre est fort, deux de moins s’il est faible), les grappins s’arrachent, chacun à bord fait Réflexes ou tombe à terre (sur la route, au bord, en cas d’échec critique). Sur le convoi : Réflexes DD 13, ou à terre. −2 aux attaques de tous jusqu’à la fin du round.',
  },
};

/** Le même tour deux rounds de suite : les Cavaliers s'y attendent. */
export const REPEAT_WEIGHT = 4;

/** Freiner et galoper, c'est le même tour : jouer sur l'allure. */
const family = (order: RoadOrder): RoadOrder => (order === 'gallop' ? 'brake' : order);

/** Ce tour a-t-il déjà été donné au round précédent, ou plus tôt dans celui-ci ? */
export const isRepeat = (s: GameState, order: RoadOrder): boolean =>
  order !== 'steady' &&
  !hasFind(s, 'baguettes') &&
  (s.road?.given ?? []).some(
    (o) => o.round >= (s.combat?.round ?? 0) - 1 && family(o.kind) === family(order),
  );

/** Actions que cet ordre demande à ce personnage. */
export const orderCost = (s: GameState, c: Creature, order: RoadOrder): number =>
  isBound(s, c)
    ? wordCost(s)
    : order === 'swerve' && working(s, 'belier')?.up === 'b'
      ? 1
      : ORDERS[order].cost;

export const GRADES: Readonly<Record<OrderGrade, string>> = {
  weak: 'faible',
  normal: 'normal',
  strong: 'fort',
};
/** Quatre points d'aisance rendent un ordre fort ; quatre de gêne, faible. */
export const GRADE_STEP = 4;

export interface OrderQuality {
  grade: OrderGrade;
  /** Ce qui l'aide (+) ou le gêne (−), en clair. */
  why: string[];
  /** Grand-Mère, tendre, l'améliore d'un cran : une fois par poursuite. */
  tender: boolean;
}

/** Le Bélier : lourd, et fait pour cogner. */
const RAM_WEIGHT: Partial<Record<RoadOrder, number>> = { swerve: -2, gallop: 2 };

/** Treize parle à Grand-Mère sans tenir les rênes : elle entend moins bien. */
export const WORD_WEIGHT = 2;

/** Pilote formé à une halte : chaque ordre lui vient mieux. */
export const TRAINED_WEIGHT = 2;

/** La qualité de cet ordre, donné maintenant par ce personnage. */
export function orderQuality(s: GameState, c: Creature, order: RoadOrder): OrderQuality {
  if (order === 'steady') return { grade: 'normal', why: [], tender: false };
  const p = pilotOfTemplate(c.templateId);
  const parts: [string, number][] = [];
  const add = (label: string, weight: number): void => {
    if (weight) parts.push([label, weight]);
  };
  const own = p.dc?.[order] ?? 0;
  add(own < 0 ? `${p.name} : son point fort` : `${p.name} : son point faible`, own);
  add('le Bélier', working(s, 'belier') ? (RAM_WEIGHT[order] ?? 0) : 0);
  // Le Sifflet d'os de Treize : ses ordres à elle ne faiblissent pas à se répéter.
  const repeats = isRepeat(s, order) && !p.fickle && !isBound(s, c);
  add('le même ordre deux fois de suite', repeats ? REPEAT_WEIGHT : 0);
  // De loin, elle entend moins bien (Treize) ; sauf avec le flair.
  add('ordre donné de loin', isBound(s, c) && !hasTrait(s, 'flair') ? WORD_WEIGHT : 0);
  add('rênes neuves', hasCard(s, 'renes') ? -2 : 0);
  add('pilote formé', s.road?.trained && isPilot(c.templateId) ? -TRAINED_WEIGHT : 0);
  const sum = parts.reduce((n, [, w]) => n + w, 0);
  const base: OrderGrade = sum <= -GRADE_STEP ? 'strong' : sum >= GRADE_STEP ? 'weak' : 'normal';
  const tender = !!s.road?.tender && base !== 'strong';
  const why = parts.map(([label, w]) => `${w < 0 ? '+' : '−'} ${label}`);
  if (tender) why.push('+ Grand-Mère, tendre, en fait plus qu’on ne lui demande (une fois)');
  return { grade: tender ? (base === 'weak' ? 'normal' : 'strong') : base, why, tender };
}

/** DD des sauts quand le convoi zigzague, selon la qualité de l'ordre (voir `weaveDc`). */
export const WEAVE_SHIFT: Readonly<Record<OrderGrade, number>> = { weak: -4, normal: 0, strong: 4 };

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
  const cost = orderCost(s, c, order);
  if (s.combat.actionsLeft < cost) return `Il faut ${cost} action${cost > 1 ? 's' : ''}.`;
  if (isNight(s)) {
    if (order === 'brake') return 'Freiner ? Avec la nuit derrière ?';
    if (order === 'close') return 'Se rapprocher de quoi ? Il fait noir.';
    if (order === 'swerve' && !side) return 'De quel côté ?';
    if (order === 'swerve' && !edgeFoes(s, side).length)
      return `Personne à faire tomber au ${side === 'north' ? 'nord' : 'sud'}.`;
    return null;
  }
  if (order === 'close') {
    if (!side) return 'De quel côté ?';
    return reachable(s, side).length > 0
      ? null
      : chariotsOf(s).some((v) => v.side === side && v.lane === 'far')
        ? 'Pas la place de s’y coller ce round-ci : un autre char gêne.'
        : `Aucun char à rejoindre au ${side === 'north' ? 'nord' : 'sud'}.`;
  }
  if (order === 'swerve') {
    if (!side) return 'De quel côté ?';
    if (!chariotsOf(s).some((v) => v.side === side && v.lane === 'near'))
      return `Aucun char collé au ${side === 'north' ? 'nord' : 'sud'}.`;
  }
  // Changer d'allure sert toujours, même sans char à distancer.
  if (order === 'brake' && speedOf(s) === 0 && !chariotsOf(s).some(isLoose))
    return 'On est déjà au pas.';
  if (order === 'gallop' && speedOf(s) === 4 && !chariotsOf(s).some(isLoose))
    return 'Elle ne peut pas aller plus vite.';
  return null;
}

/** De combien de positions les chars glissent ; un ordre faible n'en emporte qu'un. */
const slipReach = (grade: OrderGrade): { far: number; max: number } => ({
  far: grade === 'strong' ? 2 : 1,
  max: grade === 'weak' ? 1 : Infinity,
});

export function drive(ctx: Ctx, c: Creature, order: RoadOrder, side?: RoadSide): void {
  const s = ctx.s;
  const road = s.road;
  const problem = driveProblem(s, c, order, side);
  if (problem || !road || !s.combat) fail('not_allowed', problem ?? 'Pas de rênes.');
  const def = ORDERS[order];
  const talent = pilotOfTemplate(c.templateId);
  const bound = isBound(s, c);
  const quality = orderQuality(s, c, order);
  const { grade } = quality;
  s.combat.actionsLeft -= orderCost(s, c, order);
  const { round } = s.combat;
  if (bound)
    road.bound = { round, count: (road.bound?.round === round ? road.bound.count : 0) + 1 };
  // L'ordre du pilote reste le sien : elle parle en plus de lui, ou à sa place s'il n'y en a plus.
  const mine: GivenOrder = {
    round,
    by: c.id,
    kind: order,
    ...(order === 'steady' ? {} : { grade }),
  };
  if (!bound || road.order?.round !== round) road.order = mine;
  road.given = [...(road.given ?? []).filter((o) => o.round >= round - 1), mine];
  if (road.pace === 'bolt') {
    road.pace = 'steady';
    call(ctx, `${c.name} reprend les rênes : Grand-Mère se calme.`, 'good');
  }
  if (order === 'steady') {
    log(ctx, 'info', `${c.name} tient les rênes.`);
    return;
  }
  if (quality.tender) {
    delete road.tender;
    call(ctx, 'Grand-Mère, tendre, en fait plus qu’on ne lui demande.', 'good');
  }
  log(
    ctx,
    'info',
    `${c.name} : ${def.name.toLowerCase()}, ordre ${GRADES[grade]}${quality.why.length > 0 ? ` (${quality.why.join(' ; ')})` : ''}.`,
  );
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
    const letGo = grade === 'strong' ? 'trois' : grade === 'weak' ? 'un' : 'deux';
    call(
      ctx,
      isNight(s)
        ? `Grand-Mère zigzague : ${letGo} d’entre eux lâcher${grade === 'weak' ? 'a' : 'ont'} prise au prochain round.`
        : 'Grand-Mère zigzague : gare à qui saute !',
      'good',
    );
    return;
  }
  // Murmure la lance sans la secouer.
  const rough = !(order === 'gallop' && talent.smooth);
  if (order === 'swerve') {
    road.pace = 'rough';
    swerve(ctx, side ?? 'north', swerveDice(s, grade));
    return;
  }
  if (order === 'close') {
    pullClose(ctx, side ?? 'north', grade);
    return;
  }
  const { far, max } = slipReach(grade);
  if (order === 'gallop' && rough) road.pace = 'rough';
  if (shiftSpeed(ctx, order === 'gallop' ? 1 : -1))
    log(
      ctx,
      'info',
      `On roule ${SPEEDS[speedOf(s)]?.name}${haste(s) ? ` : ${speedText(speedOf(s))}` : ''}.`,
    );
  if (isNight(s)) {
    const back = grade === 'weak' ? Math.ceil(NIGHT_BACK / 2) : NIGHT_BACK * far;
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
  slip(ctx, order === 'brake' ? -far : far, max);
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
function slip(ctx: Ctx, by: number, max = Infinity): void {
  const s = ctx.s;
  let moved = 0;
  for (const v of slipOrder(s, by, max)) {
    if (moved >= max) break;
    const slot = slipSlot(s, v, by);
    if (slot === v.slot) continue;
    carryPlan(s, v, slot - (v.slot ?? 0));
    v.slot = slot;
    moveVehicle(ctx, v, slotX(s, slot), v.y);
    moved += 1;
  }
}

/** Dans l'ordre où ils glissent ; un ordre faible (`max` fini) prend d'abord ceux qui sont collés. */
const slipOrder = (s: GameState, by: number, max = Infinity): RoadVehicle[] => {
  const list = chariotsOf(s)
    .filter(isLoose)
    .sort((a, b) => (by > 0 ? b.x - a.x : a.x - b.x));
  return Number.isFinite(max)
    ? [...list.filter((v) => v.lane === 'near'), ...list.filter((v) => v.lane !== 'near')]
    : list;
};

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
  const { grade, why } = orderQuality(s, who, order);
  if (order !== 'steady') lines.push(`Ordre ${GRADES[grade]}`, ...why);
  if (order === 'steady') {
    const { attack, ac } = steadyGift(s, talent);
    const gains = [
      ...(attack ? [`+${attack} aux attaques`] : []),
      ...(ac ? [`+${ac} à la CA`] : []),
      '+2 aux Réflexes',
    ];
    lines.push(`Sur le convoi : ${gains.join(', ')}`);
  }
  if (order === 'gallop' || order === 'brake') {
    const next = speedAfter(s, order === 'gallop' ? 1 : -1);
    if (next !== speedOf(s))
      lines.push(`Allure : ${SPEEDS[next]?.name}${next === CRUISE ? '' : ` (${speedText(next)})`}`);
  }
  if (['steady', 'gallop', 'brake'].includes(order)) {
    const then = speedAfter(s, order === 'gallop' ? 1 : order === 'brake' ? -1 : 0);
    const line = huntForecast(s, then - speedOf(s));
    if (line) lines.push(line);
  }
  if (order === 'close' && side) {
    for (const v of reachable(s, side).slice(0, grade === 'strong' ? 2 : 1)) {
      moves.push({ id: v.id, x: v.x, y: laneY(v.kind as ChariotKind, side, 'near') });
      lines.push(
        v.plan?.kind === 'close'
          ? `${v.name} venait se coller : choc, ${impactDice(s, CRASH_DICE)}d8 au char et au wagon, et gare à la chute`
          : `${v.name} : collé au convoi, à hauteur ${slotName(s, v.slot ?? 0)}`,
      );
    }
    if (grade === 'weak')
      lines.push(`Les vôtres au bord : Réflexes DD ${atSpeed(s, 13)} ou à terre`);
  }
  if (isNight(s) && order !== 'steady') {
    if (order === 'weave')
      lines.push(
        grade === 'weak'
          ? 'Au prochain round, un Éteint de moins se hisse à bord'
          : `Au prochain round, ${grade === 'strong' ? 'trois' : 'deux'} Éteints de moins se hissent à bord`,
      );
    if (order === 'gallop')
      lines.push(
        `La nuit recule de ${grade === 'weak' ? Math.ceil(NIGHT_BACK / 2) : NIGHT_BACK * slipReach(grade).far} cases`,
        ...(talent.smooth ? [] : ['−2 aux attaques de tous ce round']),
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
        ? `${some(ready, 'ennemi prêt à sauter risque', 'ennemis prêts à sauter risquent')} la chute`
        : 'Personne n’est prêt à sauter',
    );
    if (fuses > 0) lines.push(`${some(fuses, 'Mèche allumée aussi', 'Mèches allumées aussi')}`);
    if (list.some((v) => v.hooked)) lines.push('Sur des planches, on passe sans jet');
    lines.push(`Sauts au DD ${atSpeed(s, BOARD_DC + WEAVE_SHIFT[grade])}, les vôtres aussi`);
  }
  if (order === 'brake' || order === 'gallop') {
    // On rejoue la glissade sur une copie.
    const road = s.road;
    if (!road) return { lines, moves };
    const copy: GameState = {
      ...s,
      road: { ...road, vehicles: road.vehicles.map((v) => ({ ...v })) },
    };
    const { far, max } = slipReach(grade);
    const by = (order === 'brake' ? -1 : 1) * far;
    const free = slipOrder(copy, by, max);
    for (const v of free) {
      if (moves.length >= max) break;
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
    if (order === 'gallop' && !talent.smooth) lines.push('−2 aux attaques de tous ce round');
  }
  if (order === 'swerve') {
    for (const v of list.filter((x) => x.side === side && x.lane === 'near')) {
      const n = ridersOf(s, v).length;
      const y = laneY(v.kind as ChariotKind, v.side ?? 'north', 'far');
      if (roomFor(s, v, v.x, y)) moves.push({ id: v.id, x: v.x, y });
      lines.push(
        `${v.name} : ${swerveDice(s, grade)}d8${v.hooked ? ', grappins arrachés' : ''}, ${n} à bord risque${n > 1 ? 'nt' : ''} la chute`,
      );
    }
    lines.push(`Les vôtres : Réflexes DD ${atSpeed(s, 13)} ou à terre, −2 aux attaques de tous`);
  }
  return { lines, moves };
}

const swerveDice = (s: GameState, grade: OrderGrade): number =>
  impactDice(
    s,
    SWERVE_DICE +
      (grade === 'strong' ? 2 : grade === 'weak' ? -2 : 0) +
      (hasCard(s, 'embardee') ? 2 : 0) +
      (working(s, 'belier') ? (working(s, 'belier')?.up === 'a' ? 4 : 2) : 0),
  );

/** Deux véhicules qui se cherchent, et se trouvent : en d8, avant la vitesse. */
const CRASH_DICE = 3;
/** Chars du large, de ce côté, que l'on peut rejoindre ; la proie d'abord, puis les plus proches du milieu. */
export function reachable(s: GameState, side: RoadSide): RoadVehicle[] {
  const middle = lastSlot(s) / 2;
  return chariotsOf(s)
    .filter(
      (v) =>
        isLoose(v) &&
        v.side === side &&
        v.lane === 'far' &&
        (v.leaving === undefined || !!v.prey) &&
        !!wagonAtSlot(s, v.slot ?? 0) &&
        roomFor(s, v, v.x, laneY(v.kind as ChariotKind, side, 'near')),
    )
    .sort(
      (a, b) =>
        Number(!!b.prey) - Number(!!a.prey) ||
        Math.abs((a.slot ?? 0) - middle) - Math.abs((b.slot ?? 0) - middle),
    );
}

/** « Se rapprocher » : le convoi va chercher un char encore au large (demande de Rémi, 02/01/2027). */
function pullClose(ctx: Ctx, side: RoadSide, grade: OrderGrade): void {
  const s = ctx.s;
  const edge = onEdge(side);
  const ours = s.creatures.filter((c) => c.mapId === ROAD_MAP && !c.dead && edge(c));
  for (const v of reachable(s, side).slice(0, grade === 'strong' ? 2 : 1)) {
    const met = v.plan?.kind === 'close';
    v.lane = 'near';
    moveVehicle(ctx, v, v.x, laneY(v.kind as ChariotKind, side, 'near'));
    if (!met) {
      call(ctx, `Le convoi se colle à ${v.name}.`, 'good');
      continue;
    }
    // Il venait aussi : aucun des deux n'a freiné.
    v.plan = { kind: 'hold' };
    call(ctx, `${v.name} venait se coller aussi : le choc !`, 'bad');
    const roll = rollDice(ctx, impactDice(s, CRASH_DICE), 8);
    const wagon = wagonAtSlot(s, v.slot ?? 0);
    const aboard = ridersOf(s, v);
    hurtVehicle(ctx, v, roll.total, 'Le choc');
    if (wagon) hurtVehicle(ctx, wagon, roll.total, 'Le choc');
    jolt(ctx, aboard, DRIVE_DC, 'Choc', (c) => atRim(v, c));
    jolt(
      ctx,
      wagon ? ours.filter((c) => vehicleAt(s, c.pos) === wagon) : [],
      BOARD_DC,
      'Choc',
      edge,
    );
  }
  if (grade === 'weak') jolt(ctx, ours, 13, 'Écart');
}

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
