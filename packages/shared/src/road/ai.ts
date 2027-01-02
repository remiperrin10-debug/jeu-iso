/**
 * Rogue Riders : décisions propres à la route. Les autres (frapper, approcher, soigner) restent celles
 * de l'IA ordinaire (ai/enemyAi.ts), qui appelle `planRoad` d'abord.
 */
import { speedOf, CRUISE } from './speed.ts';
import { huntOn, preyOf } from './hunt.ts';
import { atBorder } from './morale.ts';
import { blocksMovement, evaluateStrike, occupant, templateOf } from '../combat/core.ts';
import { leapTargets } from '../combat/actions.ts';
import { blazeCost, blazeTargets, isBound, litProblem, wordsLeft } from '../combat/heroPowers4.ts';
import { immobilizedByEffect } from '../combat/effects.ts';
import { trapAt } from '../combat/traps.ts';
import { DRIVER_ID, MIDI_ID, TORCH_ID } from '../data/roadFoes.ts';
import { pilotOfTemplate } from '../data/roadPilots.ts';
import { weaponById } from '../data/items.ts';
import { attacksOf } from '../inventory/hands.ts';
import { spikedLeap } from './spikes.ts';
import { isRidden } from './riders.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { shortestPathTree } from '../pathfinding/dijkstra.ts';
import { canAct, distanceFeet, inMeleeReach } from '../rules/geometry.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { CHIEF_CUSTOMS } from '../data/convoys.ts';
import { isLoosed } from './convoy.ts';
import { customsRoused, isCar } from './foeConvoy.ts';
import { wholeTally } from './halt.ts';
import { isNight } from './night.ts';
import { isParked } from './scene.ts';
import { planSite } from './siteAi.ts';
import { ORDERS, driveProblem, hookInReach, isRepeat } from './drive.ts';
import { FUSE_LEAP, blastCells, fuseCells, fuseOf } from './fuse.ts';
import {
  ROAD_MAP,
  awaitsOrder,
  chariotsOf,
  isRiding,
  onBench,
  onConvoy,
  onOurs,
  pilotOf,
  ridersOf,
  vehicleAt,
} from './layout.ts';
import type { RoadOrder, RoadSide, RoadVehicle } from './types.ts';

type Plan = Intent & { note?: string };

/** Round où celui qui mène le convoi d'avant vient vous chercher. */
export const GHOST_COMES = 5;

/** Décision propre à la route, ou null : l'IA ordinaire décide. */
export function planRoad(s: GameState, world: World, me: Creature): Plan | null {
  const combat = s.combat;
  if (!s.road || !combat || !canAct(me) || combat.actionsLeft <= 0) return null;
  // Le pilote ne fait que tenir les rênes.
  if (isRiding(me)) return awaitsOrder(s)?.id === me.id ? pilotChoice(s, me) : end(me);
  if (me.broken === 'flee') return planFlight(s, world, me);
  if (me.mapId !== ROAD_MAP) return null;
  const own = me.side === 'party' ? planHero(s, world, me) : null;
  if (own) return own;
  if (isParked(s)) return planSite(s, world, me);
  return me.side === 'enemy' ? planFoe(s, world, me) : planAlly(s, world, me);
}

/** Tropiqueur et Treize joués par l'ordinateur (simulations). */
function planHero(s: GameState, world: World, me: Creature): Plan | null {
  if (me.id !== s.survival?.heroId || me.prone) return null;
  if (!litProblem(s)) {
    const n = blazeTargets(s, world).length;
    if (n >= 2 && (s.combat?.actionsLeft ?? 0) >= blazeCost(s))
      return { type: 'ignite', creatureId: me.id, note: `${me.name} fait son moulinet.` };
  }
  if (!isBound(s, me) || isParked(s) || wordsLeft(s) < 1) return null;
  const plan = pilotChoice(s, me);
  return plan.type === 'drive' &&
    plan.order !== 'steady' &&
    !driveProblem(s, me, plan.order, plan.side)
    ? plan
    : null;
}

/** Il fuit : à pied, il court au bord de la carte ; sur son char, il se tasse, et attend le demi-tour. */
function planFlight(s: GameState, world: World, me: Creature): Plan {
  const index = world.maps[me.mapId];
  if (!index || (!s.road?.scene && !s.road?.walk)) return end(me, `${me.name} ne se bat plus.`);
  if (me.prone) return { type: 'stand', creatureId: me.id, note: `${me.name} se relève.` };
  const run = walkOff(s, world, me, (p) => atBorder(index, p));
  return run ? { ...run, note: `${me.name} s’enfuit !` } : end(me);
}

const end = (me: Creature, note?: string): Plan => ({
  type: 'endTurn',
  creatureId: me.id,
  ...(note ? { note } : {}),
});

function foesOf(s: GameState, me: Creature): Creature[] {
  return s.creatures.filter(
    (c) =>
      c.mapId === ROAD_MAP &&
      c.side !== me.side &&
      !c.dead &&
      c.hp > 0 &&
      !c.structure &&
      !c.broken &&
      canAct(c),
  );
}

function planFoe(s: GameState, world: World, me: Creature): Plan | null {
  const combat = s.combat;
  if (!combat) return null;
  if (me.templateId === TORCH_ID) {
    const torch = planTorch(s, me);
    if (torch) return torch;
  }
  if (me.prone) return { type: 'stand', creatureId: me.id, note: `${me.name} se relève.` };
  if (me.restraint || immobilizedByEffect(me)) return null;
  const foes = foesOf(s, me);
  const touch = foes.filter((x) => inMeleeReach(world, me, x));
  const index = world.maps[ROAD_MAP];
  const aboard = vehicleAt(s, me.pos);
  if (!index || onConvoy(me.pos)) return null;
  if (aboard && isRidden(aboard)) return planMounted(s, world, me, aboard, foes);
  // Le conducteur ne quitte pas ses rênes : il frappe ce qui monte, ou tire.
  if (me.templateId === DRIVER_ID || aboard?.driverId === me.id)
    return touch.length > 0 ? strikeBest(s, world, me, touch) : shoot(s, world, me, foes);
  if (touch.length > 0) return null;
  const cry = templateOf(world, me).abilities.battleCry;
  // Au Miroir, il a dit trop de noms : plus de voix.
  const hoarse =
    me.templateId === MIDI_ID && !!me.chief && (s.road ? wholeTally(s.road).seen.length : 0) >= 3;
  if (cry && !hoarse && me.battleCryBy !== me.id && combat.actionsLeft >= 2)
    return { type: 'battleCry', creatureId: me.id, note: `${me.name} harangue les siens.` };
  const breath = templateOf(world, me).abilities.breath;
  if (breath && combat.actionsLeft >= 2 && (me.breathReadyRound ?? 0) <= combat.round) {
    const prey = foes
      .filter((x) => distanceFeet(me.pos, x.pos) <= breath.range)
      .sort((a, b) => distanceFeet(me.pos, a.pos) - distanceFeet(me.pos, b.pos))[0];
    if (prey)
      return {
        type: 'breath',
        creatureId: me.id,
        point: toPos(prey.pos),
        note: `${me.name} crache le feu.`,
      };
  }
  // Monseigneur ne descend de sa chaire que lorsque les planches sont jetées.
  const rooted =
    (aboard?.leaving === undefined &&
      (me.templateId === MIDI_ID
        ? !aboard?.hooked
        : // La Directrice garde sa Caisse ; celui d'avant finit par venir.
          !!me.chief &&
          (me.templateId === CHIEF_CUSTOMS ? !customsRoused(s) : combat.round < GHOST_COMES))) ||
    // Ceux de la proie gardent ce qu'elle porte.
    !!aboard?.prey;
  // Le Crieur reste à bord : on a besoin de ses yeux.
  const watcher = cry && me.templateId !== MIDI_ID && aboard?.leaving === undefined;
  const jump = rooted || watcher || !aboard ? null : planJump(s, world, me, (p) => onOurs(s, p));
  if (jump) return jump;
  // Un fourgon sans rien en face : ceux qui n'ont pas d'arbalète passent par les planches du voisin.
  const archer = attacksOf(world, me).some((a) => weaponById(a.weaponId).kind === 'ranged');
  if (!rooted && !watcher && aboard && isCar(aboard) && (!archer || me.chief)) {
    const walk = walkOff(s, world, me, onConvoy);
    if (walk) return { ...walk, note: `${me.name} remonte leur convoi.` };
  }
  return shoot(s, world, me, foes);
}

/** En selle : une charge ou deux, puis il saute à bord. Le passager, lui, tire à l'arc. */
function planMounted(
  s: GameState,
  world: World,
  me: Creature,
  v: RoadVehicle,
  foes: readonly Creature[],
): Plan | null {
  if (v.driverId !== me.id) return shoot(s, world, me, foes);
  // Le cheval faiblit, ou la route s'arrête là : il n'attend pas.
  const due = v.kind === 'cheval' ? 1 : 2;
  if (v.leaving !== undefined || (v.passes ?? 0) >= due || v.hp <= v.hpMax / 2) {
    const jump = planJump(s, world, me, (p) => onOurs(s, p));
    if (jump) return jump;
  }
  const reach = foes.filter((x) =>
    attacksOf(world, me).some(
      (a) =>
        weaponById(a.weaponId).kind === 'melee' &&
        evaluateStrike(s, world, me, x, a.weaponId).possible,
    ),
  );
  if (reach.length > 0) return strikeBest(s, world, me, reach);
  return attacksOf(world, me).some((a) => weaponById(a.weaponId).kind === 'ranged')
    ? shoot(s, world, me, foes)
    : end(me, `${me.name} éperonne.`);
}

/** Mèche : s'allumer là où cela fait le plus mal, puis sauter. */
function planTorch(s: GameState, me: Creature): Plan | null {
  if (fuseOf(s, me.id)) return { type: 'blaze', creatureId: me.id };
  if ((s.combat?.actionsLeft ?? 0) < 2) return end(me);
  const near = foesOf(s, me).filter((x) => distanceFeet(me.pos, x.pos) <= FUSE_LEAP - 5);
  const taken = new Set(fuseCells(s).map((c) => `${c.x},${c.y}`));
  let best: { at: Pos; score: number } | null = null;
  for (const t of near) {
    if (taken.has(`${t.pos.x},${t.pos.y}`)) continue;
    const cells = blastCells(t.pos);
    const inside = s.creatures.filter(
      (c) =>
        c.mapId === ROAD_MAP &&
        !c.dead &&
        c.id !== me.id &&
        cells.some((k) => k.x === c.pos.x && k.y === c.pos.y),
    );
    const score = inside.reduce(
      (n, c) =>
        n +
        (c.side === me.side
          ? -2
          : c.structure === 'heart'
            ? 2
            : c.structure
              ? 0.5
              : c.npcAlly
                ? 1
                : 2),
      0,
    );
    if (score > 0 && (!best || score > best.score)) best = { at: t.pos, score };
  }
  if (best)
    return {
      type: 'lightFuse',
      creatureId: me.id,
      at: { x: best.at.x, y: best.at.y },
      note: `${me.name} a choisi son endroit.`,
    };
  return null;
}

/** Frappe la plus utile parmi ceux qui sont au contact. */
function strikeBest(
  s: GameState,
  world: World,
  me: Creature,
  targets: readonly Creature[],
): Plan | null {
  if ((s.combat?.attacksThisTurn ?? 0) >= 2) return end(me);
  const options = attacksOf(world, me)
    .filter((a) => weaponById(a.weaponId).kind === 'melee')
    .flatMap((a) => targets.map((x) => ({ a, x, ev: evaluateStrike(s, world, me, x, a.weaponId) })))
    .filter((o) => o.ev.possible)
    .sort((a, b) => b.ev.expectedDamage - a.ev.expectedDamage);
  const o = options[0];
  return o
    ? {
        type: 'strike',
        creatureId: me.id,
        targetId: o.x.id,
        weaponId: o.a.weaponId,
        note: `${me.name} défend sa place.`,
      }
    : end(me);
}

/** Tir sur la cible la plus rentable ; sinon il attend. */
function shoot(s: GameState, world: World, me: Creature, foes: readonly Creature[]): Plan {
  // Recharger puis tirer : deux actions.
  const left = s.combat?.actionsLeft ?? 0;
  const bows = attacksOf(world, me).filter(
    (a) =>
      weaponById(a.weaponId).kind === 'ranged' &&
      left >= ((me.unloaded ?? []).includes(a.weaponId) ? 2 : 1),
  );
  if ((s.combat?.attacksThisTurn ?? 0) >= 2) return end(me);
  if (bows.length === 0) return end(me, `${me.name} attend d’être plus près.`);
  const options = bows
    .flatMap((a) => foes.map((x) => ({ a, x, ev: evaluateStrike(s, world, me, x, a.weaponId) })))
    .filter((o) => o.ev.possible)
    .sort((a, b) => b.ev.expectedDamage - a.ev.expectedDamage);
  const o = options[0];
  if (!o) {
    const w = bows.find(
      (a) => weaponById(a.weaponId).reload && (me.unloaded ?? []).includes(a.weaponId),
    );
    if (w)
      return {
        type: 'reload',
        creatureId: me.id,
        weaponId: w.weaponId,
        note: `${me.name} recharge.`,
      };
    return end(me, `${me.name} attend d’être plus près.`);
  }
  return {
    type: 'strike',
    creatureId: me.id,
    targetId: o.x.id,
    weaponId: o.a.weaponId,
    note: `${me.name} vise ${o.x.name}.`,
  };
}

/** Marcher jusqu'au bord, puis bondir là où `goal` le veut. */
export function planJump(
  s: GameState,
  world: World,
  me: Creature,
  goal: (p: { x: number; y: number }) => boolean,
): Plan | null {
  const combat = s.combat;
  const index = world.maps[ROAD_MAP];
  const here = vehicleAt(s, me.pos);
  if (!combat || !index) return null;
  const prey = foesOf(s, me);
  const heart = s.creatures.find((c) => c.id === s.survival?.heartId && !c.dead);
  const heroes = prey.filter((c) => !c.npcAlly);
  // Un briseur vise les rênes et Grand-Mère ; un chasseur, les héros.
  const marks =
    me.side === 'enemy' && me.role !== 'hunter' && heart
      ? [heart, ...prey]
      : heroes.length > 0
        ? heroes
        : prey;
  if (marks.length === 0) return null;
  const tree = shortestPathTree(index, me.pos, {
    isBlocked: (c) => blocksMovement(s, me, c),
    startParity: combat.diagonalParity,
  });
  const starts = index.def.cells.filter(
    (c) =>
      c.walkable &&
      vehicleAt(s, c) === here &&
      onConvoy(c) === onConvoy(me.pos) &&
      ((c.x === me.pos.x && c.y === me.pos.y) ||
        (combat.actionsLeft >= 2 &&
          !occupant(s, ROAD_MAP, c, me.id) &&
          tree.costTo(c) <= me.speedFeet)),
  );
  let best: { from: Cell; to: Cell; score: number } | null = null;
  for (const from of starts) {
    const stay = from.x === me.pos.x && from.y === me.pos.y;
    for (const to of leapTargets(s, world, { ...me, pos: toPos(from) })) {
      if (!goal(to) || vehicleAt(s, to) === here || trapAt(s, ROAD_MAP, to)) continue;
      const away = Math.min(...marks.map((m) => distanceFeet(to, m.pos)));
      const crowd = prey.filter((x) => distanceFeet(to, x.pos) <= 5).length;
      // Des barbelés se contournent, s'il y a mieux tout près.
      const wire = spikedLeap(s, from, to) ? 10 : 0;
      const score = away + (stay ? 0 : 4) + Math.max(0, crowd - 1) * 4 + wire;
      if (!best || score < best.score) best = { from, to, score };
    }
  }
  if (!best) return null;
  if (best.from.x === me.pos.x && best.from.y === me.pos.y)
    return {
      type: 'leap',
      creatureId: me.id,
      to: toPos(best.to),
      note: `${me.name} saute à l’abordage !`,
    };
  const path = tree.pathTo(best.from);
  return path && path.length >= 2
    ? {
        type: 'stride',
        creatureId: me.id,
        path: path.map(toPos),
        note: `${me.name} prend son élan.`,
      }
    : null;
}

/** Les nôtres menés par l'ordinateur : le cocher tient les rênes, on quitte ce qui se décroche. */
function planAlly(s: GameState, world: World, me: Creature): Plan | null {
  const combat = s.combat;
  if (!combat || me.prone || me.restraint || immobilizedByEffect(me)) return null;
  if (awaitsOrder(s)?.id === me.id) return pilotChoice(s, me);
  if (isLoosed(me)) return planBeast(s, world, me);
  // Plus de pilote sur son dos : un garde court au siège des rênes.
  if (me.npcAlly && !pilotOf(s) && !heldByHero(s)) {
    const run = walkOff(s, world, me, onBench);
    if (run) return { ...run, note: `${me.name} court aux rênes !` };
  }
  const here = vehicleAt(s, me.pos);
  // Le wagon se décroche : passer devant.
  if (here?.leaving !== undefined) {
    const flight = walkOff(s, world, me, (p) => onConvoy(p) && vehicleAt(s, p) !== here);
    if (flight) return flight;
    if (!onConvoy(me.pos)) return planJump(s, world, me, onConvoy);
  }
  // Un garde tranche les planches à sa portée.
  if (me.npcAlly && hookInReach(s, me)) {
    const v = hookInReach(s, me);
    if (v && foesOf(s, me).every((x) => !inMeleeReach(world, me, x)))
      return {
        type: 'cutHook',
        creatureId: me.id,
        vehicleId: v.id,
        note: `${me.name} s’attaque aux grappins.`,
      };
  }
  // Un personnage joué par l'ordinateur (simulations) : convoi dégagé, il va prendre un char.
  if (!me.npcAlly && onConvoy(me.pos) && !onBench(me.pos)) {
    const melee = attacksOf(world, me).some((a) => weaponById(a.weaponId).kind === 'melee');
    const caster = !!templateOf(world, me).spellcasting;
    const prey = preyOf(s);
    if (prey && huntOn(s) && melee && !caster) {
      const board = planJump(s, world, me, (p) => vehicleAt(s, p) === prey);
      if (board) return board;
    }
    if (melee && !caster && !foesOf(s, me).some((x) => onConvoy(x.pos)))
      return planJump(s, world, me, (p) => {
        const v = vehicleAt(s, p);
        return !!v && !onConvoy(p) && v.leaving === undefined && !v.taken;
      });
  }
  return null;
}

/** La bête de la Cage : le plus proche, ami ou ennemi (seulement l'ennemi, muselée). */
export function planBeast(s: GameState, world: World, me: Creature): Plan {
  const combat = s.combat;
  const index = world.maps[ROAD_MAP];
  if (!combat || !index) return end(me);
  const tame = s.road?.vehicles.some((v) => v.kind === 'cage' && v.up === 'a');
  const prey = s.creatures
    .filter(
      (c) =>
        c.id !== me.id &&
        c.mapId === ROAD_MAP &&
        !c.dead &&
        c.hp > 0 &&
        !c.structure &&
        (!tame || c.side === 'enemy'),
    )
    .sort((a, b) => distanceFeet(me.pos, a.pos) - distanceFeet(me.pos, b.pos));
  const touch = prey.filter((x) => inMeleeReach(world, me, x));
  if (touch[0]) {
    const x = touch[0];
    const best = attacksOf(world, me).find(
      (a) => evaluateStrike(s, world, me, x, a.weaponId).possible,
    );
    if (!best || combat.attacksThisTurn >= 2) return end(me);
    return {
      type: 'strike',
      creatureId: me.id,
      targetId: x.id,
      weaponId: best.weaponId,
      note: `${me.name} se jette sur ${x.name}.`,
    };
  }
  for (const x of prey.slice(0, 6)) {
    const run = walkOff(s, world, me, (p) => distanceFeet({ ...p, layer: 0 }, x.pos) <= 5);
    if (run) return { ...run, note: `${me.name} court vers ${x.name}.` };
  }
  return (
    planJump(s, world, me, (p) => !onConvoy(p)) ??
    end(me, `${me.name} gronde, sans personne à mordre.`)
  );
}

/** Un personnage du joueur mène la bête : on ne lui prend pas les rênes. */
function heldByHero(s: GameState): boolean {
  const { order } = s.road ?? {};
  const by = s.creatures.find((c) => c.id === order?.by);
  return (
    !!by && !by.npcAlly && (order?.round ?? 0) >= (s.combat?.round ?? 0) - 1 && onBench(by.pos)
  );
}

/**
 * Ce que tente le pilote quand personne ne choisit pour lui (simulations et essais : dans le jeu,
 * c'est toujours le joueur).
 */
export function pilotChoice(s: GameState, me: Creature): Plan {
  const order = (kind: RoadOrder, side?: RoadSide): Plan | null =>
    driveProblem(s, me, kind, side) || (isRepeat(s, kind) && !pilotOfTemplate(me.templateId).fickle)
      ? null
      : {
          type: 'drive',
          creatureId: me.id,
          order: kind,
          ...(side ? { side } : {}),
          note: `${me.name} : ${ORDERS[kind].name.toLowerCase()}.`,
        };
  if (isNight(s)) {
    const lit = (s.road?.dark ?? 99) - 7;
    return (lit < 16 ? order('gallop') : null) ?? order('weave') ?? order('steady') ?? end(me);
  }
  const list = chariotsOf(s);
  if (huntOn(s)) {
    // On chasse : grand train, puis bord à bord.
    const v = preyOf(s);
    const go = v
      ? v.lane === 'far' && !v.hooked
        ? order('close', v.side)
        : null
      : speedOf(s) <= CRUISE
        ? order('gallop')
        : null;
    if (go) return go;
  }
  const near = (side: RoadSide): RoadVehicle[] =>
    list.filter((v) => v.side === side && v.lane === 'near' && v.leaving === undefined);
  const aboard = (v: RoadVehicle): number =>
    ridersOf(s, v).filter((c) => c.id !== v.driverId).length;
  if (list.some((v) => v.plan?.kind === 'merge'))
    return order('brake') ?? order('steady') ?? end(me);
  for (const side of ['north', 'south'] as const)
    if (near(side).some((v) => v.hooked || aboard(v) >= 4)) {
      const go = order('swerve', side);
      if (go) return go;
    }
  const coming = list.filter((v) => ['close', 'hook', 'ram'].includes(v.plan?.kind ?? '')).length;
  if (coming >= 2) return order('brake') ?? order('steady') ?? end(me);
  const ready = [...near('north'), ...near('south')].reduce((n, v) => n + aboard(v), 0);
  if (ready + (s.road?.fuses.length ?? 0) >= 3) return order('weave') ?? order('steady') ?? end(me);
  return order('steady') ?? end(me);
}

export function walkOff(
  s: GameState,
  world: World,
  me: Creature,
  ok: (p: { x: number; y: number }) => boolean,
): Plan | null {
  const index = world.maps[me.mapId];
  if (!index || !s.combat) return null;
  const tree = shortestPathTree(index, me.pos, {
    isBlocked: (c) => blocksMovement(s, me, c),
    startParity: s.combat.diagonalParity,
  });
  const cells = index.def.cells
    .filter((c) => c.walkable && ok(c) && !occupant(s, me.mapId, c, me.id))
    .map((c) => ({ c, cost: tree.costTo(c) }))
    .filter((o) => Number.isFinite(o.cost))
    .sort((a, b) => a.cost - b.cost);
  const goal = cells[0];
  if (!goal) return null;
  const path = tree.pathTo(goal.c);
  if (!path) return null;
  // Aussi loin que la Vitesse le permet, sur une case libre.
  for (let i = path.length - 1; i > 0; i--) {
    const p = path[i];
    if (!p || tree.costTo(p) > me.speedFeet || occupant(s, me.mapId, p, me.id)) continue;
    return {
      type: 'stride',
      creatureId: me.id,
      path: path.slice(0, i + 1).map(toPos),
      note: `${me.name} quitte le wagon.`,
    };
  }
  return null;
}
