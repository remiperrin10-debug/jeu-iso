/**
 * Rogue Road, lot 1 : « La Route de Midi », une poursuite de dix rounds jusqu'au col de la Mâchoire.
 *
 * Tout ce qui roule bouge au début du round, comme annoncé au round précédent : les manœuvres des
 * chars, puis les obstacles de la route, puis les renforts. Un char sans conducteur quitte la route
 * à la fin du round suivant, avec ceux qui n'ont pas sauté.
 */
import { enroll } from '../combat/bosses.ts';
import type { Ctx } from '../combat/core.ts';
import {
  applyDamage,
  log,
  occupant,
  rollCheck,
  rollDice,
  saveParts,
  setProne,
} from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { basicSaveFactor } from '../combat/spells.ts';
import { CRIER_ID, DRIVER_ID, MIDI_ID, TORCH_ID } from '../data/roadFoes.ts';
import { isPilot, pilotOfTemplate } from '../data/roadPilots.ts';
import { toPos } from '../grid/mapIndex.ts';
import { canAct } from '../rules/geometry.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState } from '../state/types.ts';
import { braced } from './board.ts';
import { call, hurtVehicle, jolt, loseVehicle, retire, shout } from './falls.ts';
import {
  CONVOY_BOTTOM,
  CONVOY_TOP,
  DECK,
  ROAD_MAP,
  SLOTS,
  SLOT_NAMES,
  chariotsOf,
  driverOf,
  laneY,
  onConvoy,
  pilotOf,
  ridersOf,
  roomFor,
  vehicleAt,
  vehicleCells,
  wagonAtSlot,
} from './layout.ts';
import type { ChariotKind, Manoeuvre, RoadLane, RoadSide, RoadVehicle } from './types.ts';
import { moveVehicle, roadMoved } from './vehicles.ts';

export const PURSUIT_ROUNDS = 10;
export const FOE_GROUP = 'poursuite';
/** Obstacles : l'arche basse, puis le pont étroit (la bande sud disparaît le temps d'un round). */
export const ARCH_ROUND = 4;
export const BRIDGE_ROUND = 7;
export const BRIDGE_SIDE: RoadSide = 'south';
const ARCH_DC = 18;

interface Arrival {
  id: string;
  round: number;
  kind: ChariotKind;
  name: string;
  side: RoadSide;
  slot: number;
  crew: readonly string[];
  /** Seulement si un marchandage a mal tourné. */
  extra?: boolean;
  /** Ce que l'on annonce au round précédent. */
  notice?: string;
}

const CAVALIER = 'zenith-cavalier';
const LANCER = 'zenith-lancier';
const SPITTER = 'zenith-cracheur';

/** Chars de la poursuite, dans l'ordre. L'équipage commence toujours par le conducteur. */
export const ARRIVALS: readonly Arrival[] = [
  {
    id: 'char-1',
    round: 1,
    kind: 'char',
    name: 'Char au soleil rouge',
    side: 'north',
    slot: 3,
    crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
  },
  {
    id: 'char-2',
    round: 1,
    kind: 'char',
    name: 'Char aux miroirs',
    side: 'south',
    slot: 3,
    crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
  },
  {
    id: 'char-promis',
    round: 2,
    kind: 'char',
    name: 'Char de la parole donnée',
    side: 'north',
    slot: 4,
    crew: [DRIVER_ID, CAVALIER, LANCER, TORCH_ID],
    extra: true,
  },
  {
    id: 'char-3',
    round: 2,
    kind: 'char',
    name: 'Char à cornes',
    side: 'south',
    slot: 4,
    crew: [DRIVER_ID, CAVALIER, CAVALIER, LANCER],
    notice: 'Un autre char léger remonte par le sud.',
  },
  {
    id: 'lourd-1',
    round: 3,
    kind: 'lourd',
    name: 'Char lourd',
    side: 'north',
    slot: 3,
    crew: [DRIVER_ID, CRIER_ID, LANCER, TORCH_ID, TORCH_ID, CAVALIER],
    notice: 'Un char lourd approche : un Crieur et deux Mèches à bord.',
  },
  {
    id: 'chaire',
    round: 5,
    kind: 'chaire',
    name: 'La Chaire',
    side: 'north',
    slot: 4,
    crew: [DRIVER_ID, MIDI_ID, SPITTER, TORCH_ID, CAVALIER, LANCER],
    notice: 'La Chaire approche : Monseigneur Midi vient prêcher de plus près.',
  },
  {
    id: 'char-4',
    round: 7,
    kind: 'char',
    name: 'Char aux crânes',
    side: 'north',
    slot: 3,
    crew: [DRIVER_ID, LANCER, LANCER, TORCH_ID],
    notice: 'Un char léger de plus, par le nord.',
  },
  {
    id: 'lourd-2',
    round: 8,
    kind: 'lourd',
    name: 'Char lance-braise',
    side: 'south',
    slot: 3,
    crew: [DRIVER_ID, SPITTER, LANCER, CAVALIER, CAVALIER, LANCER],
    notice: 'Dernier assaut : un char lance-braise remonte par le sud.',
  },
];

const TORCH_NAMES = ['Juillet', 'Cigale', 'Soufre', 'Aurore', 'Lampion', 'Étoupe'];

/** Où s'installe l'équipage, en cases depuis le coin du char : conducteur, puis les autres. */
const SEATS: Readonly<Record<ChariotKind, readonly (readonly [number, number])[]>> = {
  char: [
    [0, 0],
    [2, 1],
    [2, 0],
    [3, 1],
  ],
  lourd: [
    [0, 1],
    [3, 1],
    [2, 2],
    [1, 0],
    [4, 2],
    [3, 0],
  ],
  // Monseigneur est en chaire.
  chaire: [
    [0, 1],
    [2, 1],
    [3, 0],
    [4, 2],
    [4, 1],
    [1, 0],
  ],
};

const CHARIOT_HP: Readonly<Record<ChariotKind, number>> = { char: 30, lourd: 60, chaire: 80 };
/** Bélier : dégâts au wagon, et DD pour rester debout. */
const RAM: Readonly<Record<ChariotKind, { count: number; dc: number }>> = {
  char: { count: 3, dc: 15 },
  lourd: { count: 4, dc: 18 },
  chaire: { count: 4, dc: 18 },
};

/** Ce que la route réserve au round `round`, ou null. */
export function roadBeat(s: GameState, round: number): string | null {
  const due = pending(s).filter((a) => a.round === round);
  if (round === ARCH_ROUND)
    return 'Arche basse : qui est debout sur la Tour sera fauché (couchez-vous, ou descendez).';
  if (round === BRIDGE_ROUND)
    return 'Pont étroit : plus de bande au sud. Tout char resté au sud s’écrase.';
  if (round === PURSUIT_ROUNDS + 1) return 'Le col de la Mâchoire : vous êtes passés.';
  return due.map((a) => a.notice ?? `${a.name} en vue.`)[0] ?? null;
}

function pending(s: GameState): Arrival[] {
  const road = s.road;
  return ARRIVALS.filter((a) => !road?.arrived.includes(a.id) && (!a.extra || !!road?.extra));
}

/** Encore des chars à venir : le combat continue même si la route est vide. */
export const moreToCome = (s: GameState): boolean => pending(s).length > 0;

export const foesOnRoad = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) => c.side === 'enemy' && c.group === FOE_GROUP && !c.dead && !c.leftBehind && c.hp > 0,
  );

/** Une place libre sur la bande lointaine, la plus proche de celle qu'on voulait. */
function berth(
  s: GameState,
  v: RoadVehicle,
  side: RoadSide,
  slot: number,
  lanes: readonly RoadLane[] = ['far'],
): { side: RoadSide; lane: RoadLane; slot: number } | null {
  const kind = v.kind as ChariotKind;
  const slots = SLOTS.map((_, i) => i)
    .filter((i) => i > 0)
    .sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot) || b - a);
  for (const lane of lanes)
    for (const i of slots)
      if (roomFor(s, v, SLOTS[i] ?? 0, laneY(kind, side, lane))) return { side, lane, slot: i };
  return null;
}

/** Un char et son équipage entrent en scène. */
export function bringIn(ctx: Ctx, a: Arrival): Creature[] {
  const s = ctx.s;
  const road = s.road;
  if (!road) return [];
  road.arrived = [...road.arrived, a.id];
  const v: RoadVehicle = {
    id: a.id,
    kind: a.kind,
    name: a.name,
    x: 0,
    y: 0,
    hp: CHARIOT_HP[a.kind],
    hpMax: CHARIOT_HP[a.kind],
  };
  const other: RoadSide = a.side === 'north' ? 'south' : 'north';
  const closed = s.combat?.round === BRIDGE_ROUND ? BRIDGE_SIDE : null;
  const at =
    (a.side === closed ? null : berth(s, v, a.side, a.slot)) ??
    (other === closed ? null : berth(s, v, other, a.slot));
  if (!at) return [];
  Object.assign(v, at, { x: SLOTS[at.slot] ?? 0, y: laneY(a.kind, at.side, at.lane) });
  road.vehicles = [...road.vehicles, v];
  roadMoved(ctx);
  const crew: Creature[] = [];
  a.crew.forEach((templateId, i) => {
    const t = ctx.world.templates[templateId];
    const seat = SEATS[a.kind][i];
    if (!t || !seat) return;
    const n = s.creatures.filter((c) => c.templateId === templateId).length + 1;
    const alone = templateId === MIDI_ID || templateId === CRIER_ID;
    // Une Mèche a un nom : Monseigneur les dit tous à midi.
    const called = templateId === TORCH_ID ? TORCH_NAMES[n - 1] : undefined;
    const c = newCreature(
      t,
      `${a.id}-${i + 1}`,
      alone ? t.name : `${t.name} ${called ?? n}`,
      ROAD_MAP,
      { x: v.x + seat[0], y: v.y + seat[1], layer: 0 },
      FOE_GROUP,
    );
    c.side = 'enemy';
    c.role = templateId === LANCER ? 'hunter' : 'breaker';
    if (templateId === MIDI_ID) c.role = 'hunter';
    // Monseigneur se mesure à toute l'équipe : moitié de PV en plus par recrue.
    if (templateId === MIDI_ID) {
      const more = Math.round(
        t.hpMax * 0.25 * s.creatures.filter((x) => !!x.companion && !x.dead).length,
      );
      c.bonusHp = (c.bonusHp ?? 0) + more;
      c.hp += more;
    }
    if (i === 0) v.driverId = c.id;
    s.creatures.push(c);
    crew.push(c);
    if (s.combat) enroll(ctx, c);
  });
  ctx.events.push({ type: 'vehicleJoined', vehicleId: v.id, riders: crew.map((c) => c.id) });
  log(ctx, 'turn', `${v.name} rejoint la poursuite : ${crew.map((c) => c.name).join(', ')}.`);
  return crew;
}

/** Ce que ce char fera au prochain round. */
export function planChariot(s: GameState, v: RoadVehicle): Manoeuvre | undefined {
  const kind = v.kind as ChariotKind;
  const { side, lane, slot } = v;
  const round = s.combat?.round ?? 0;
  if (!side || !lane || slot === undefined || v.leaving !== undefined || !driverOf(s, v))
    return undefined;
  if (v.hooked) return { kind: 'haul' };
  if (round + 1 === BRIDGE_ROUND && side === BRIDGE_SIDE) return { kind: 'merge' };
  // On aborde le Plateau ou la Tour : les parois du Dortoir ne se passent pas.
  const goals = [1, 3].filter((i) => !!wagonAtSlot(s, i));
  const clear = (i: number, l: RoadLane): boolean =>
    roomFor(s, v, SLOTS[i] ?? 0, laneY(kind, side, l));
  const toward = (l: RoadLane): number | null => {
    const near = [...goals].sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot));
    const goal = near.find((i) => (i === slot || clear(i, l)) && clear(i, 'near'));
    return goal ?? null;
  };
  // La Chaire reste au loin jusqu'au dernier assaut.
  if (kind === 'chaire' && round < BRIDGE_ROUND) {
    const watch = 2;
    return slot !== watch && clear(slot + Math.sign(watch - slot), 'far')
      ? { kind: 'slide', slot: slot + Math.sign(watch - slot) }
      : { kind: 'hold' };
  }
  const step = 2;
  if (lane === 'far') {
    const goal = toward('far');
    if (goal === null) return { kind: 'hold' };
    if (goal === slot) return clear(slot, 'near') ? { kind: 'close' } : { kind: 'hold' };
    const next = slot + Math.sign(goal - slot) * Math.min(step, Math.abs(goal - slot));
    return clear(next, 'far') ? { kind: 'slide', slot: next } : { kind: 'hold' };
  }
  if (!goals.includes(slot)) {
    const goal = toward('near');
    if (goal === null || goal === slot) return { kind: 'drift' };
    const next = slot + Math.sign(goal - slot) * Math.min(step, Math.abs(goal - slot));
    return clear(next, 'near') ? { kind: 'slide', slot: next } : { kind: 'drift' };
  }
  const boarders = ridersOf(s, v).filter((c) => c.id !== v.driverId && canAct(c)).length;
  if (kind !== 'char') return boarders > 0 ? { kind: 'hook' } : { kind: 'ram' };
  return boarders > 0 ? { kind: 'hold' } : { kind: 'ram' };
}

export function planChariots(ctx: Ctx): void {
  const road = ctx.s.road;
  if (!road) return;
  for (const v of chariotsOf(ctx.s)) {
    const plan = planChariot(ctx.s, v);
    if (plan) v.plan = plan;
    else delete v.plan;
  }
}

/** « se colle au convoi à hauteur de la Tour ». */
export function manoeuvreText(s: GameState, v: RoadVehicle): string {
  const place = SLOT_NAMES[v.slot ?? 0] ?? '';
  if (v.leaving !== undefined) {
    const left = v.leaving - (s.combat?.round ?? 0);
    return left <= 1
      ? 'quitte la route à la fin de ce round'
      : 'quitte la route à la fin du prochain round';
  }
  const p = v.plan;
  switch (p?.kind) {
    case 'slide':
      return `glisse à hauteur ${SLOT_NAMES[p.slot] ?? ''}`;
    case 'close':
      return `se colle au convoi, à hauteur ${place}`;
    case 'drift':
      return 's’écarte';
    case 'merge':
      return 'passe au nord avant le pont';
    case 'ram':
      return `va heurter le convoi, à hauteur ${place}`;
    case 'hook':
      return `va jeter ses planches, à hauteur ${place}`;
    case 'haul':
      return `tire sur le wagon, à hauteur ${place}`;
    default:
      return 'garde sa place';
  }
}

/** Tout ce qui se tient sur un wagon (ou sur Grand-Mère), à hauteur de ce char. */
function facing(s: GameState, v: RoadVehicle): { wagon?: RoadVehicle; people: Creature[] } {
  const wagon = v.slot === undefined ? undefined : wagonAtSlot(s, v.slot);
  if (wagon) return { wagon, people: ridersOf(s, wagon) };
  return {
    people: s.creatures.filter(
      (c) => c.mapId === ROAD_MAP && !c.dead && onConvoy(c.pos) && !vehicleAt(s, c.pos),
    ),
  };
}

/** Au bord du convoi, du côté de ce char. */
export const onEdge =
  (side: RoadSide | undefined) =>
  (c: Creature): boolean =>
    onConvoy(c.pos) && c.pos.y === (side === 'north' ? CONVOY_TOP : CONVOY_BOTTOM);

function strikeConvoy(ctx: Ctx, v: RoadVehicle, count: number, what: string): void {
  const s = ctx.s;
  const roll = rollDice(ctx, count, 8);
  const { wagon } = facing(s, v);
  if (wagon) hurtVehicle(ctx, wagon, roll.total, what);
  else if (v.slot === 0) {
    const beast = s.creatures.find((c) => c.id === s.survival?.heartId && !c.dead);
    if (beast) {
      log(ctx, 'damage', `${what} : ${roll.text} = ${roll.total} contre ${beast.name}.`);
      applyDamage(ctx, beast, roll.total, false, 0, 'bludgeoning');
    }
  }
}

function carryOut(ctx: Ctx, v: RoadVehicle): void {
  const s = ctx.s;
  const kind = v.kind as ChariotKind;
  const { plan, side, lane, slot } = v;
  if (!plan || !side || !lane || slot === undefined || !driverOf(s, v)) return;
  const go = (to: { side?: RoadSide; lane?: RoadLane; slot?: number }): boolean => {
    const next = { side, lane, slot, ...to };
    const x = SLOTS[next.slot] ?? 0;
    const y = laneY(kind, next.side, next.lane);
    if (!roomFor(s, v, x, y)) return false;
    // La place d'abord : la carte se compose avec le côté des planches.
    Object.assign(v, next);
    moveVehicle(ctx, v, x, y);
    return true;
  };
  switch (plan.kind) {
    case 'slide':
      go({ slot: plan.slot });
      return;
    case 'close':
      if (go({ lane: 'near' })) log(ctx, 'info', `${v.name} se colle au convoi.`);
      return;
    case 'drift':
      go({ lane: 'far' });
      return;
    case 'merge': {
      const other: RoadSide = side === 'north' ? 'south' : 'north';
      const at = berth(s, v, other, slot, ['far', 'near']);
      if (at && go(at)) log(ctx, 'info', `${v.name} se rabat de l’autre côté.`);
      return;
    }
    case 'ram': {
      const ram = RAM[kind];
      log(ctx, 'info', `${v.name} heurte le convoi !`);
      strikeConvoy(ctx, v, ram.count, `Le bélier de ${v.name}`);
      jolt(ctx, facing(s, v).people, ram.dc, 'Secousse', onEdge(side));
      hurtVehicle(ctx, v, rollDice(ctx, ram.count, 8).total, 'Le choc en retour');
      return;
    }
    case 'hook':
      if (!wagonAtSlot(s, slot)) return;
      v.hooked = true;
      roadMoved(ctx);
      call(ctx, `${v.name} jette ses planches et ses grappins.`, 'bad');
      return;
    case 'haul':
      strikeConvoy(ctx, v, 3, `Les grappins de ${v.name}`);
      return;
    case 'hold':
  }
}

/** Décroche un char : qui se tient sur ses planches recule à son bord, ou bascule. */
export function unhook(ctx: Ctx, v: RoadVehicle): void {
  const s = ctx.s;
  if (!v.hooked) return;
  const gap = v.side === 'north' ? CONVOY_TOP - 1 : CONVOY_BOTTOM + 1;
  const on = s.creatures.filter(
    (c) => c.mapId === ROAD_MAP && !c.dead && c.pos.y === gap && vehicleAt(s, c.pos) === v,
  );
  delete v.hooked;
  const index = (): ReturnType<typeof mapNow> => mapNow(ctx);
  roadMoved(ctx);
  for (const c of on) {
    const dy = (v.side === 'north' ? -1 : 1) * (c.side === 'enemy' ? 1 : -1);
    const back = index()
      ?.cellsAt(c.pos.x, gap + dy)
      .find((k) => k.walkable && !occupant(s, ROAD_MAP, k, c.id));
    if (!back) continue;
    const from = toPos(c.pos);
    c.pos = toPos(back);
    ctx.events.push({ type: 'pushed', creatureId: c.id, path: [from, c.pos] });
    setProne(ctx, c, 'les planches cèdent');
  }
}

const mapNow = (ctx: Ctx) => ctx.world.maps[ROAD_MAP];

function lowArch(ctx: Ctx): void {
  const s = ctx.s;
  const index = mapNow(ctx);
  const up = s.creatures.filter(
    (c) =>
      c.mapId === ROAD_MAP &&
      !c.dead &&
      !c.structure &&
      (index?.cellAtPos(c.pos)?.z ?? 0) >= DECK + 2,
  );
  const standing = up.filter((c) => !c.prone);
  call(
    ctx,
    standing.length > 0 ? 'L’arche basse !' : 'L’arche basse passe au-dessus des têtes.',
    'route',
  );
  if (standing.length === 0) return;
  const roll = rollDice(ctx, 4, 6);
  for (const c of standing) {
    const degree = rollCheck(
      ctx,
      c,
      [...saveParts(ctx.world, c, 'reflex'), ...braced(s, c)],
      ARCH_DC,
      {
        label: 'Réflexes contre l’arche',
      },
    );
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0) applyDamage(ctx, c, amount, degree === 'critFailure', 0, 'bludgeoning');
    if (!c.dead && (degree === 'failure' || degree === 'critFailure')) setProne(ctx, c, 'l’arche');
  }
}

function narrowBridge(ctx: Ctx): void {
  const s = ctx.s;
  call(ctx, 'Le pont étroit : la bande sud disparaît !', 'route');
  for (const v of chariotsOf(s))
    if (v.side === BRIDGE_SIDE) loseVehicle(ctx, v, 's’écrase contre le parapet');
}

/** Un char vient de perdre son conducteur ; Monseigneur est à bout. Vérifié après chaque action. */
export function roadWatch(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const combat = s.combat;
  if (!road || road.step !== 'chase' || !combat || combat.outcome) return;
  for (const v of chariotsOf(s)) {
    if (v.leaving !== undefined || driverOf(s, v)) continue;
    v.leaving = combat.round + 2;
    delete v.plan;
    call(
      ctx,
      `${v.name} n’a plus de conducteur : il quitte la route à la fin du prochain round.`,
      'good',
    );
  }
  const cocher = s.creatures.find((c) => isPilot(c.templateId) || c.name === 'Cocher');
  if (!road.pilotDown && (!cocher || cocher.dead || cocher.unconscious)) {
    road.pilotDown = true;
    const { name, called } = pilotOfTemplate(road.pilot);
    const who = called === name ? name : `Le${called.slice(2)}`;
    call(ctx, `${who} est hors de combat ! Un garde court aux rênes, s’il en reste un.`, 'bad');
  }
  // Qui a pris les rênes y reste, au lieu de retourner à la baliste.
  const reins = pilotOf(s);
  if (reins) reins.guardOrder = 'hold';
  road.fuses = road.fuses.filter((f) =>
    s.creatures.some((c) => c.id === f.creatureId && canAct(c) && !c.leftBehind),
  );
  const midi = s.creatures.find((c) => c.templateId === MIDI_ID && !c.leftBehind);
  if (!midi || road.midiGone) return;
  if (midi.dead) {
    road.midiGone = true;
    return;
  }
  if (midi.hp > maxHpOf(ctx.world, midi) / 2) return;
  retire(ctx, midi, 'Il suffit. Je vous reverrai à midi, mon enfant.');
}

const SERMONS: Readonly<Record<number, string>> = {
  2: 'Vous voyez comme ils courent ? Ils courent vers l’ombre. Aidons-les.',
  5: 'Bonjour. Je tenais à être là. C’est important, d’être là.',
  6: 'Le soleil ne court pas, lui. Il attend. Il a toujours raison d’attendre.',
  9: 'Presque ! Ne lâchez pas maintenant, mon enfant, vous le regretteriez.',
};

/** Début d'un round : tout ce qui était annoncé arrive, puis on annonce la suite. */
export function roadRound(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const combat = s.combat;
  if (!road || road.step !== 'chase' || !combat) return;
  const round = combat.round;
  if (round > PURSUIT_ROUNDS) {
    road.passed = true;
    return;
  }
  // Les rênes : personne ne les a tenues au round précédent, elle s'emballe.
  if (road.order?.round !== round - 1) {
    if (road.pace !== 'bolt')
      call(ctx, 'Personne aux rênes : Grand-Mère s’emballe ! −4 aux attaques de tous.', 'bad');
    road.pace = 'bolt';
  } else road.pace = 'steady';
  if (road.zeal !== undefined && road.zeal < round) delete road.zeal;
  for (const v of [...road.vehicles])
    if (v.leaving !== undefined && v.leaving <= round) loseVehicle(ctx, v, 'quitte la route');
  if (round === ARCH_ROUND) lowArch(ctx);
  for (const v of chariotsOf(s)) carryOut(ctx, v);
  if (round === BRIDGE_ROUND) narrowBridge(ctx);
  // Plus personne sur la route : les suivants arrivent plus tôt.
  const due = pending(s).filter((a) => a.round <= round);
  const next = due.length === 0 && foesOnRoad(s).length === 0 ? pending(s).slice(0, 1) : due;
  for (const a of next) bringIn(ctx, a);
  planChariots(ctx);
  const midi = s.creatures.find((c) => c.templateId === MIDI_ID && canAct(c) && !c.leftBehind);
  const words = SERMONS[round];
  if (words && (midi || round < 5)) {
    if (midi) shout(ctx, midi, words);
    else log(ctx, 'info', `Au loin, la voix de Monseigneur Midi : « ${words} »`);
  }
  // Le pilote ouvre le round : on choisit ce qu'il tente en connaissant les manœuvres annoncées.
  const pilot = pilotOf(s);
  if (pilot) combat.order = [pilot.id, ...combat.order.filter((id) => id !== pilot.id)];
  const soon = roadBeat(s, round + 1);
  if (soon) call(ctx, `Au prochain round — ${soon}`, 'route');
}

/** Case du véhicule la plus proche où se tenir (placement). */
export const deckCells = (v: RoadVehicle): { x: number; y: number }[] =>
  vehicleCells(v).filter((c) => c.walkable);
