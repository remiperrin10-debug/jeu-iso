/**
 * Une fonction par intention de combat. Chacune valide, dépense ses actions et résout ses effets
 * sur la copie de travail ctx.s. Une règle non respectée lève une RuleError (intention refusée).
 */
import { BANDOLIER } from '../data/runes.ts';
import { callBeast, callProblem } from '../road/beasts.ts';
import { steer } from '../road/buggy.ts';
import { launch, launchCost, launchTargets, lineTargets, shootLine } from '../road/gear.ts';
import { comesBack, multishot, recallThrown, reloadWeapon, takeStance } from './ranged.ts';
import { heartbeat, pickSoul } from './heroPowers3.ts';
import { hasKit } from '../survival/heroes.ts';
import { galloped, toggleSaddle } from '../road/saddle.ts';
import { twinStrike } from './twin.ts';
import {
  CADENCE_LABEL,
  callCadence,
  clearTheWay,
  marshalCourage,
  viciousSwing,
} from './pathPowers.ts';
import { tumbleCheck, tumbleOptions } from './tumble.ts';
import { bravado } from './swashbuckler.ts';
import { steedFree } from '../road/steed.ts';
import { blazeCost, cryOnce, gallery, landed, lightUp } from './heroPowers4.ts';
import { hornCost, soundHorn } from './heroPowers5.ts';
import { d20For, setHand, sew, sewCost } from './heroPowers2.ts';
import { planNextAction } from '../ai/enemyAi.ts';
import { isChallenger } from '../survival/relics.ts';
import { TIER, hasTier } from '../survival/tiers.ts';
import { livingBoss } from './bosses.ts';
import {
  checkBallista,
  checkOil,
  dropLadder,
  fireBallista,
  pourOil,
  raiseLadder,
  reloadBallista,
  repairProblem,
  repairWork,
} from './siege.ts';
import { hasEffect } from './flags.ts';
import { checkLever, pullLever } from './levers.ts';
import { flurryOfBlows, tigerSlash } from './monk.ts';
import { extravagantParry, finisher } from './swashbuckler.ts';
import { cutBridgeProblem, dropBridge } from './chasm.ts';
import { riskyLeap } from '../road/board.ts';
import { clearsTheGap, fallOffRoad } from '../road/falls.ts';
import {
  couplingInReach,
  uncouple,
  wagonAct,
  wagonActCost,
  wagonActProblem,
  RIG_WORKS,
} from '../road/convoy.ts';
import { cutHook, drive, hookInReach } from '../road/drive.ts';
import { SITE_COST, rollAway, siteAct, siteProblem } from '../road/scene.ts';
import { blaze, lightFuse } from '../road/fuse.ts';
import { wornById, wornSkillBonus, wornUsed } from '../data/worn.ts';
import { endOwnSanctuary, sanctuaryBlocks } from './spells10.ts';
import {
  checkFascinated,
  endFascination,
  intentTargets,
  quickenedQualifies,
} from './conditions.ts';
import { BAR_COST } from '../survival/works.ts';
import { fearless, ignoresTerrain } from '../survival/relics.ts';
import { offerReroll } from './heroPoints.ts';
import { moveShade, shadeIsFree } from './heroPowers.ts';
import { WEAPONS, weaponById } from '../data/items.ts';
import { attacksOf, strikeBlocker } from '../inventory/hands.ts';
import { forgetVision } from '../vision/view.ts';
import { goblinSong, hungryWinds } from './monsters12.ts';
import { checkFlamer, fireFlamer } from './flamer.ts';
import { CATAPULT_WAGON_COST, checkCatapult, fireCatapult } from './catapult.ts';
import { ROAD_MAP, vehicleAt } from '../road/layout.ts';
import { spikedLeap, tearOn } from '../road/spikes.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import { isValidFlyStep, isValidStep } from '../grid/neighbors.ts';
import { DEGREE_LABELS, degreeOf } from '../rules/checks.ts';
import {
  canAct,
  coverBetween,
  distanceFeet,
  inMeleeReach,
  mapOf,
  nextToCoverFeature,
  zOf,
} from '../rules/geometry.ts';
import { flyPathCost, pathCost } from '../rules/movement.ts';
import { chooseScuttleStep, splitStrides } from '../ai/enemyAi.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import {
  applyDamage,
  consumeOffGuardUse,
  evaluateStrike,
  blocksMovement,
  canOpenDoors,
  face,
  flies,
  needsReload,
  fail,
  getCreature,
  heal,
  log,
  occupant,
  performStrike,
  passFlatCheck,
  healBarred,
  HEAL_BARRED,
  askingReactions,
  reactiveStrikers,
  rollCheck,
  rollDice,
  saveParts,
  setProne,
  templateOf,
  tryReactiveStrikes,
  signed,
} from './core.ts';
import {
  castSpell,
  greaseAt,
  greaseCheck,
  isLiving,
  spellshape,
  sustainSpell,
  undoSpellshape,
} from './spells.ts';
import { addEffect, retch } from './effects.ts';
import { netAt, trapAt, triggerNet, triggerTrap } from './traps.ts';
import { enterZones, slowedByZones } from './zones.ts';
import {
  afterCombatAction,
  breathAttack,
  endMinion,
  escape,
  followUp,
  immobilizedReason,
} from './summons.ts';
import { delayTurn, endTurn, enterRage, settle, startCombat } from './turns.ts';
import { hide, refreshStealth, revealAfter, seek, sneakResolve, sneakStart } from './stealth.ts';
import { abandonClimb, climbAction, clearBrokenClimbs } from './climb.ts';
import { feint, maneuver, pickUp, throwAway } from './maneuvers.ts';
import { recallKnowledge } from './recall.ts';
import { detectionOf, knowsWhere, setStealth } from '../vision/detection.ts';

export function requireActive(ctx: Ctx, id: string, cost: number): Creature {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, id);
  if (combat.activeId !== id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (combat.actionsLeft < cost) fail('no_actions_left', `${c.name} n’a plus assez d’actions.`);
  return c;
}

export function spend(ctx: Ctx, n: number): void {
  if (ctx.s.combat) ctx.s.combat.actionsLeft -= n;
}

/** Cible d'une action offensive : vivante, sur la carte, pas soi-même (un allié est permis). */
function requireEnemyTarget(ctx: Ctx, actor: Creature, targetId: string): Creature {
  const t = getCreature(ctx.s, targetId);
  if (t.dead || t.id === actor.id || t.mapId !== actor.mapId) {
    fail('invalid_target', `${t.name} n’est pas une cible valide.`);
  }
  return t;
}

/**
 * Les cases des ennemis vivants bloquent le passage ; celles des alliés se traversent.
 * Lot 7 : un ouvrage du fortin bloque tout le monde.
 */
export function isEnemyCell(ctx: { s: Ctx['s'] }, mover: Creature, cell: Pos): boolean {
  return blocksMovement(ctx.s, mover, cell);
}

function emitMoved(ctx: Ctx, c: Creature, path: Pos[]): void {
  if (path.length < 2) return;
  ctx.events.push({
    type: 'moved',
    characterId: c.id,
    path: path.map(toPos),
    costFeet: 0,
    strides: 1,
  });
}

/** Pas de côté gobelin : un gobelin dont un allié termine un déplacement à côté de lui fait un pas. */
function goblinScuttle(ctx: Ctx, mover: Creature): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  for (const g of ctx.s.creatures) {
    if (
      g.id === mover.id ||
      g.side !== mover.side ||
      g.mapId !== mover.mapId ||
      !templateOf(ctx.world, g).abilities.goblinScuttle ||
      !canAct(g) ||
      !combat.reactionAvailable[g.id] ||
      Math.max(Math.abs(g.pos.x - mover.pos.x), Math.abs(g.pos.y - mover.pos.y)) !== 1
    ) {
      continue;
    }
    const dest = chooseScuttleStep(ctx.s, ctx.world, g);
    if (!dest) continue;
    combat.reactionAvailable[g.id] = false;
    const from = toPos(g.pos);
    face(g, dest);
    g.pos = toPos(dest);
    ctx.events.push({ type: 'reaction', creatureId: g.id, name: 'Pas de côté gobelin' });
    emitMoved(ctx, g, [from, g.pos]);
    log(ctx, 'reaction', `${g.name} fait un pas de côté pour prendre en tenaille.`);
    goblinScuttle(ctx, g);
  }
}

function notProne(c: Creature): void {
  if (c.prone) fail('not_allowed', `${c.name} est à terre : il faut d’abord Se relever.`);
  // Lot 7 : empoigné ou pris dans une toile : immobilisé.
  const why = immobilizedReason(c);
  if (why) fail('not_allowed', why);
}

/**
 * Lot 12 : ouvrir ou fermer une porte (Interagir : 1 action en combat, trait manipulation, donc
 * Frappe réactive possible ; libre hors combat). Il faut être à côté et avoir des mains ; on ne
 * ferme pas une porte sur une créature qui se tient dans l'embrasure.
 */
export function doorAction(ctx: Ctx, intent: Extract<Intent, { type: 'door' }>): void {
  const s = ctx.s;
  const door = s.creatures.find((x) => x.id === intent.doorId && x.structure === 'door');
  if (!door) fail('invalid_target', 'Porte introuvable.');
  const c = s.combat ? requireActive(ctx, intent.creatureId, 1) : getCreature(s, intent.creatureId);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  // Survie, pendant les préparatifs : la garnison ouvre et ferme les portes sur un ordre.
  const order = !s.combat && s.survival?.phase === 'prep';
  const near = Math.max(Math.abs(c.pos.x - door.pos.x), Math.abs(c.pos.y - door.pos.y)) === 1;
  if (c.mapId !== door.mapId || (!order && !near))
    fail('out_of_range', 'Il faut se tenir à côté de la porte.');
  if (!order && !canOpenDoors(ctx.world, c))
    fail('not_allowed', `${c.name} n’a pas de mains pour ouvrir une porte.`);
  const closing = !!door.doorOpen;
  if (closing && occupant(s, door.mapId, door.pos, door.id))
    fail('not_allowed', 'Quelqu’un se tient dans l’embrasure : la porte ne se ferme pas.');
  if (!closing && door.barred && c.side === 'enemy')
    fail('not_allowed', 'La porte est barrée de l’intérieur : il faut la briser.');
  if (s.combat) {
    spend(ctx, 1);
    if (!tryReactiveStrikes(ctx, c, closing ? 'ferme une porte' : 'ouvre une porte')) return;
  }
  door.doorOpen = !closing;
  delete door.barred;
  forgetVision(s);
  ctx.events.push({ type: 'doorToggled', doorId: door.id, open: !closing, creatureId: c.id });
  log(ctx, 'info', `${c.name} ${closing ? 'ferme' : 'ouvre'} la porte (${door.name}).`);
}

/**
 * Barrer une porte fermée (invention du jeu) : une action pendant une vague, et une pièce de
 * construction. Elle ne s'ouvre plus que de notre côté ; l'ennemi doit la briser.
 */
export function barDoor(ctx: Ctx, intent: Extract<Intent, { type: 'barDoor' }>): void {
  const s = ctx.s;
  const door = s.creatures.find((x) => x.id === intent.doorId && x.structure === 'door');
  if (!door || door.dead) fail('invalid_target', 'Porte introuvable.');
  const works = s.survival?.works;
  if (!works) fail('not_allowed', 'Rien pour la barrer.');
  const c = s.combat ? requireActive(ctx, intent.creatureId, 1) : getCreature(s, intent.creatureId);
  if (c.side !== 'party' || !canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (door.doorOpen) fail('not_allowed', 'Fermez d’abord la porte.');
  if (door.barred) fail('not_allowed', 'Elle est déjà barrée.');
  if (works.points < BAR_COST) fail('not_allowed', 'Pas assez de pièces de construction.');
  if (s.combat) {
    const near = Math.max(Math.abs(c.pos.x - door.pos.x), Math.abs(c.pos.y - door.pos.y)) === 1;
    if (c.mapId !== door.mapId || !near)
      fail('out_of_range', 'Il faut se tenir à côté de la porte.');
    if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains libres.`);
    spend(ctx, 1);
    if (!tryReactiveStrikes(ctx, c, 'barre une porte')) return;
  }
  if (s.survival?.works)
    s.survival.works = { ...s.survival.works, points: s.survival.works.points - BAR_COST };
  door.barred = true;
  ctx.events.push({ type: 'doorToggled', doorId: door.id, open: false, creatureId: c.id });
  log(ctx, 'info', `${c.name} barre la porte (${door.name}) : l’ennemi devra la briser.`);
}

/** Lot 12 : coût d'un déplacement : un volant ignore le terrain difficile du sol. */
function moveCost(
  ctx: Ctx,
  c: Creature,
  cells: readonly Cell[],
  parity: 0 | 1,
): ReturnType<typeof pathCost> {
  return flies(ctx.world, c) || ignoresTerrain(ctx.s, c)
    ? flyPathCost(cells, parity)
    : pathCost(cells, parity);
}

/** Valide un chemin de déplacement (cases existantes, pas valides, pas de case ennemie). */
function pathCells(ctx: Ctx, c: Creature, path: Pos[]): Cell[] {
  const index = mapOf(ctx.world, c);
  if (path.length < 2) fail('path_too_short', 'Le chemin doit contenir au moins deux cases.');
  const cells: Cell[] = path.map((p) => {
    const cell = index.cellAtPos(p);
    if (!cell) fail('unknown_cell', `Case inexistante (${p.x}, ${p.y}).`);
    return cell;
  });
  if (!samePos(cells[0] as Cell, c.pos))
    fail('bad_start', 'Le chemin ne part pas de la position de la créature.');
  const flying = flies(ctx.world, c);
  for (let i = 1; i < cells.length; i++) {
    const from = cells[i - 1] as Cell;
    const to = cells[i] as Cell;
    // Lot 12 : un volant passe au-dessus du relief et des ouvrages.
    if (flying ? !isValidFlyStep(from, to, index) : !isValidStep(index, from, to))
      fail('invalid_step', `Pas impossible vers (${to.x}, ${to.y}).`);
    if (blocksMovement(ctx.s, c, to, flying))
      fail(
        'invalid_step',
        occupant(ctx.s, c.mapId, to, c.id)?.structure
          ? 'On ne traverse pas un ouvrage.'
          : 'On ne traverse pas la case d’un ennemi.',
      );
  }
  const last = cells[cells.length - 1] as Cell;
  if (occupant(ctx.s, c.mapId, last, c.id))
    fail('destination_occupied', 'La case d’arrivée est occupée.');
  // Lot 12 : un volant se pose toujours.
  if (!last.walkable) fail('invalid_step', 'Un volant doit se poser sur une case praticable.');
  return cells;
}

/** Lot 9 : les créatures empoignées ou entravées par `c` sont libérées (il s'est déplacé). */
function releaseGrabsBy(ctx: Ctx, c: Creature): void {
  for (const x of ctx.s.creatures) {
    if (x.restraint?.by !== c.id || x.restraint.kind === 'webbed') continue;
    x.restraint = null;
    ctx.events.push({ type: 'conditionChanged', creatureId: x.id, text: 'Libéré' });
    log(ctx, 'info', `${x.name} n’est plus tenu : ${c.name} s’est déplacé.`);
  }
}

/**
 * Lot 8, étape 2 : comme pathCells, mais une créature non détectée sur le chemin arrête le
 * déplacement juste avant sa case (on se heurte à elle) au lieu de rendre le chemin invalide.
 */
function pathCellsBumping(
  ctx: Ctx,
  c: Creature,
  path: Pos[],
): { cells: Cell[]; bumped: Creature | null } {
  const index = mapOf(ctx.world, c);
  const unknown = (p: Pos): Creature | null => {
    const o = occupant(ctx.s, c.mapId, p, c.id);
    if (!o || o.structure || o.side === c.side) return null;
    return knowsWhere(detectionOf(ctx.s, ctx.world, c, o)) ? null : o;
  };
  for (let i = 1; i < path.length; i++) {
    const p = path[i] as Pos;
    const cell = index.cellAtPos(p);
    const o = cell ? unknown(cell) : null;
    if (o) return { cells: i >= 2 ? pathCells(ctx, c, path.slice(0, i)) : [], bumped: o };
  }
  return { cells: pathCells(ctx, c, path), bumped: null };
}

/** Lot 8, étape 2 : on s'est heurté à une créature non détectée : on sait maintenant où elle est. */
function bump(ctx: Ctx, c: Creature, o: Creature): void {
  setStealth(o, c.id, 'hidden');
  log(ctx, 'info', `${c.name} se heurte à quelque chose sur son chemin !`);
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Heurt !' });
}

/**
 * Déplace la créature le long de cases déjà validées, avec les Frappes réactives (au départ ou en
 * quittant une case à l'allonge) et la Graisse (entrer dans la graisse impose un jet ; un échec
 * fait tomber à terre et arrête le déplacement). Renvoie false si la créature ne peut plus agir.
 */
function moveAlong(ctx: Ctx, c: Creature, cells: Cell[], label: string): boolean {
  c.cover = 'none';
  if (!flies(ctx.world, c)) cells = slowedByZones(ctx, c, cells, 0);
  // Zones de sort déjà subies pendant ce déplacement ; marcher dans la toile où l'on est.
  const seenZones = new Set<string>();
  if (!flies(ctx.world, c) && enterZones(ctx, c, c.pos, c.pos, seenZones)) return canAct(c);
  let segmentStart = 0;
  let alive = true;
  let stopAt = cells.length - 1;
  // Lot 12 : un volant ne touche le sol (graisse, chausse-trappes) qu'en se posant.
  const flying = flies(ctx.world, c);
  for (let i = 0; i < cells.length - 1 && alive; i++) {
    c.pos = toPos(cells[i] as Cell);
    if (i > 0 && !flying) {
      const dc = greaseAt(ctx.s, c.mapId, cells[i] as Cell);
      const prevDc = greaseAt(ctx.s, c.mapId, cells[i - 1] as Cell);
      if (dc !== null && prevDc === null && !occupant(ctx.s, c.mapId, cells[i] as Cell, c.id)) {
        emitMoved(ctx, c, cells.slice(segmentStart, i + 1).map(toPos));
        segmentStart = i;
        greaseCheck(ctx, c, dc);
        if (c.prone) {
          stopAt = i;
          break;
        }
      }
      // Murs de feu et d'épines, toile.
      if (zonesOnPath(ctx, c, cells, i, seenZones)) {
        emitMoved(ctx, c, cells.slice(segmentStart, i + 1).map(toPos));
        segmentStart = i;
        const stuck = enterZones(ctx, c, cells[i] as Cell, cells[i - 1] as Cell, seenZones);
        if (!canAct(c)) {
          alive = false;
          break;
        }
        if (stuck && !occupant(ctx.s, c.mapId, cells[i] as Cell, c.id)) {
          stopAt = i;
          break;
        }
      }
      // Lot 7 : chausse-trappes (on continue d'avancer, sauf si on tombe).
      const trap = trapAt(ctx.s, c.mapId, cells[i] as Cell);
      if (trap) {
        emitMoved(ctx, c, cells.slice(segmentStart, i + 1).map(toPos));
        segmentStart = i;
        triggerTrap(ctx, c, trap);
        if (!canAct(c)) {
          alive = false;
          break;
        }
      }
    }
    // Filet anti-volants : pris, il s'arrête là.
    if (flying && i > 0 && (cells[i] as Cell).walkable) {
      const net = netAt(ctx.s, c.mapId, cells[i] as Cell);
      if (net) {
        emitMoved(ctx, c, cells.slice(segmentStart, i + 1).map(toPos));
        segmentStart = i;
        if (triggerNet(ctx, c, net) && !occupant(ctx.s, c.mapId, cells[i] as Cell, c.id)) {
          stopAt = i;
          break;
        }
      }
    }
    if (reactiveStrikers(ctx.s, ctx.world, c, askingReactions(ctx)).length === 0) continue;
    // Le déplacement jusqu'au point de déclenchement est animé avant la réaction.
    emitMoved(ctx, c, cells.slice(segmentStart, i + 1).map(toPos));
    segmentStart = i;
    alive = tryReactiveStrikes(ctx, c, 'quitte une case à son contact');
  }
  if (!alive) return false;
  const last = cells[stopAt] as Cell;
  if (stopAt === cells.length - 1) {
    const dc = greaseAt(ctx.s, c.mapId, last);
    const prevDc = greaseAt(ctx.s, c.mapId, cells[stopAt - 1] as Cell);
    c.pos = toPos(last);
    if (dc !== null && prevDc === null) {
      emitMoved(ctx, c, cells.slice(segmentStart).map(toPos));
      segmentStart = stopAt;
      greaseCheck(ctx, c, dc);
    }
    if (!flying && c.dead === false && zonesOnPath(ctx, c, cells, stopAt, seenZones)) {
      emitMoved(ctx, c, cells.slice(segmentStart).map(toPos));
      segmentStart = stopAt;
      enterZones(ctx, c, last, cells[stopAt - 1] as Cell, seenZones);
    }
    const trap = trapAt(ctx.s, c.mapId, last);
    if (trap) {
      emitMoved(ctx, c, cells.slice(segmentStart).map(toPos));
      segmentStart = stopAt;
      triggerTrap(ctx, c, trap);
    }
    const net = flying && flies(ctx.world, c) ? netAt(ctx.s, c.mapId, last) : undefined;
    if (net) {
      emitMoved(ctx, c, cells.slice(segmentStart).map(toPos));
      segmentStart = stopAt;
      triggerNet(ctx, c, net);
    }
  }
  if (c.dead || !ctx.s.creatures.includes(c)) return false;
  c.pos = toPos(last);
  const prev = cells[Math.max(0, stopAt - 1)] as Cell;
  face(c, { x: last.x + (last.x - prev.x), y: last.y + (last.y - prev.y), layer: last.layer });
  emitMoved(ctx, c, cells.slice(segmentStart, stopAt + 1).map(toPos));
  log(ctx, 'info', `${c.name} ${label}.`);
  goblinScuttle(ctx, c);
  return canAct(c);
}

/** Une zone de sort non encore subie couvre-t-elle cette case du chemin ? */
function zonesOnPath(
  ctx: Ctx,
  c: Creature,
  cells: readonly Cell[],
  i: number,
  seen: ReadonlySet<string>,
): boolean {
  const p = cells[i] as Cell;
  return ctx.s.zones.some(
    (z) =>
      (z.kind === 'fire' || z.kind === 'thorns' || z.kind === 'web') &&
      z.mapId === c.mapId &&
      !seen.has(z.id) &&
      z.cells.some((k) => k.x === p.x && k.y === p.y),
  );
}

function stride(ctx: Ctx, intent: Extract<Intent, { type: 'stride' }>): void {
  // Monture impressionnante : Tocsin part sans qu'elle le lui demande, une fois par tour.
  const own = ctx.s.creatures.find((x) => x.id === intent.creatureId);
  const free = !!own?.saddle && steedFree(ctx.s, own);
  const c = requireActive(ctx, intent.creatureId, free ? 0 : 1);
  const combat = ctx.s.combat;
  if (!combat) return;
  notProne(c);
  if (intent.path.length < 2)
    fail('path_too_short', 'Le chemin doit contenir au moins deux cases.');
  if (!samePos(intent.path[0] as Pos, c.pos))
    fail('bad_start', 'Le chemin ne part pas de la position de la créature.');
  const { cells, bumped } = pathCellsBumping(ctx, c, intent.path);
  const planned = moveCost(
    ctx,
    c,
    intent.path.map((p) => mapOf(ctx.world, c).cellAtPos(p)).filter((x): x is Cell => !!x),
    combat.diagonalParity,
  );
  if (planned.feet > c.speedFeet) {
    fail(
      'too_far',
      `Trop loin pour une action Marcher : ${planned.feet} ft pour une Vitesse de ${c.speedFeet} ft.`,
    );
  }
  if (free) c.steedMoved = combat.round;
  else spend(ctx, 1);
  if (cells.length >= 2) {
    const cost = moveCost(ctx, c, cells, combat.diagonalParity);
    combat.diagonalParity = cost.parity;
    const ok = moveAlong(ctx, c, cells, `marche (${cost.feet} ft)`);
    if (ok) galloped(ctx, c, cost.feet);
    if (!ok || !bumped) {
      settle(ctx);
      return;
    }
  }
  if (bumped) bump(ctx, c, bumped);
  settle(ctx);
}

/**
 * Lot 8, étape 2 : Être furtif : Marcher à la moitié de sa Vitesse, puis Discrétion contre chaque
 * observateur dont on était caché ou non détecté.
 */
function sneak(ctx: Ctx, intent: Extract<Intent, { type: 'sneak' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const combat = ctx.s.combat;
  if (!combat) return;
  notProne(c);
  if (intent.path.length < 2)
    fail('path_too_short', 'Le chemin doit contenir au moins deux cases.');
  if (!samePos(intent.path[0] as Pos, c.pos))
    fail('bad_start', 'Le chemin ne part pas de la position de la créature.');
  const planned = moveCost(
    ctx,
    c,
    intent.path.map((p) => mapOf(ctx.world, c).cellAtPos(p)).filter((x): x is Cell => !!x),
    combat.diagonalParity,
  );
  const half = Math.floor(c.speedFeet / 2 / 5) * 5;
  if (planned.feet > half)
    fail('too_far', `Être furtif : ${planned.feet} ft, pour une moitié de Vitesse de ${half} ft.`);
  const { cells, bumped } = pathCellsBumping(ctx, c, intent.path);
  const before = sneakStart(ctx, c);
  if (![...before.values()].some((a) => a !== 'observed' && a !== 'concealed'))
    fail(
      'not_allowed',
      'Pour être furtif, il faut d’abord être caché ou non détecté d’au moins un adversaire.',
    );
  spend(ctx, 1);
  const stealth = c.stealth ? { ...c.stealth } : undefined;
  if (cells.length >= 2) {
    const cost = moveCost(ctx, c, cells, combat.diagonalParity);
    combat.diagonalParity = cost.parity;
    if (!moveAlong(ctx, c, cells, `se déplace furtivement (${cost.feet} ft)`)) {
      settle(ctx);
      return;
    }
  }
  if (stealth) c.stealth = stealth;
  if (bumped) bump(ctx, c, bumped);
  sneakResolve(ctx, c, before);
  settle(ctx);
}

/** Charge soudaine : deux actions Marcher puis une Frappe au corps à corps (déluge). */
function suddenCharge(ctx: Ctx, intent: Extract<Intent, { type: 'suddenCharge' }>): void {
  const c = requireActive(ctx, intent.creatureId, 2);
  const combat = ctx.s.combat;
  if (!combat) return;
  const t0 = templateOf(ctx.world, c);
  const guard = !!intent.shield;
  const name = guard ? 'Avancée défensive' : c.saddle ? 'Charge de cavalerie' : 'Charge soudaine';
  const mounted = !guard && !!c.saddle && !!t0.abilities.cavalierCharge;
  if (guard ? !t0.abilities.defensiveAdvance : !t0.abilities.suddenCharge && !mounted)
    fail('not_allowed', `${c.name} ne connaît pas ${name}.`);
  if (guard && c.shieldBroken) fail('not_allowed', 'Le bouclier est brisé.');
  if (combat.flourishUsed) fail('not_allowed', 'Une seule action de déluge par tour.');
  notProne(c);
  const weapon = weaponById(intent.weaponId);
  if (weapon.kind !== 'melee')
    fail('not_allowed', `${name} se termine par une Frappe au corps à corps.`);
  // Avancée défensive : lever son bouclier et marcher ; la Frappe n'est qu'une possibilité.
  const target =
    guard && !intent.targetId ? undefined : requireEnemyTarget(ctx, c, intent.targetId ?? '');
  const cells = pathCells(ctx, c, intent.path);
  const strides = splitStrides(
    cells,
    c.speedFeet,
    combat.diagonalParity,
    (cell) => !!occupant(ctx.s, c.mapId, cell, c.id),
    flies(ctx.world, c),
  );
  if (!strides || strides.length > (guard ? 1 : 2))
    fail(
      'too_far',
      `Trop loin pour ${guard ? 'une action' : 'deux actions'} Marcher (Vitesse ${c.speedFeet} ft).`,
    );
  const cost = moveCost(ctx, c, cells, combat.diagonalParity);
  spend(ctx, 2);
  combat.flourishUsed = true;
  combat.diagonalParity = cost.parity;
  log(ctx, 'info', `${c.name} utilise ${name}.`);
  if (guard && !c.shieldRaised) {
    c.shieldRaised = true;
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Bouclier levé' });
  }
  const ok = moveAlong(ctx, c, cells, `${target ? 'charge' : 'avance'} (${cost.feet} ft)`);
  if (ok) galloped(ctx, c, cost.feet);
  const t = target ? getCreature(ctx.s, target.id) : undefined;
  if (!t) {
    settle(ctx);
    return;
  }
  if (ok && !t.dead && inMeleeReach(ctx.world, c, t)) performStrike(ctx, c, t, intent.weaponId);
  else if (ok) log(ctx, 'info', `${c.name} n’atteint pas ${t.name} : pas de Frappe.`);
  settle(ctx);
}

/**
 * Traverser (combat/tumble.ts) : le jet se fait devant la case de l'ennemi. Ratée, on s'arrête là, et
 * l'on provoque comme si l'on avait quitté sa case.
 */
function tumble(ctx: Ctx, intent: Extract<Intent, { type: 'tumble' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const combat = ctx.s.combat;
  if (!combat) return;
  notProne(c);
  const o = tumbleOptions(ctx.s, ctx.world, c).find((x) => samePos(x.to, intent.to));
  const foe = o ? ctx.s.creatures.find((x) => x.id === o.targetId) : undefined;
  if (!o || !foe) fail('invalid_step', 'Impossible de traverser jusque-là.');
  const index = mapOf(ctx.world, c);
  const cells = o.path.map((p) => index.cellAtPos(p)).filter((x): x is Cell => !!x);
  const at = cells.findIndex((p) => samePos(p, foe.pos));
  spend(ctx, 1);
  if (at > 1 && !moveAlong(ctx, c, cells.slice(0, at), 'prend son élan')) {
    settle(ctx);
    return;
  }
  // Une graisse, un piège : il n'est pas arrivé jusque-là.
  if (!samePos(c.pos, cells[at - 1] as Cell) || c.prone) {
    settle(ctx);
    return;
  }
  const check = tumbleCheck(ctx.s, ctx.world, c, foe);
  const degree = rollCheck(ctx, c, check.parts, check.dc, {
    label: `Traverser ${foe.name} (Réflexes)`,
    sourceId: foe.id,
  });
  const through = degree === 'critSuccess' || (degree === 'success' && !o.critOnly);
  if (through) {
    combat.diagonalParity = pathCost(cells, combat.diagonalParity).parity;
    log(ctx, 'info', `${c.name} passe sous le nez de ${foe.name}.`);
    moveAlong(ctx, c, cells.slice(at - 1), `traverse (${o.feet} ft)`);
  } else {
    log(ctx, 'info', `${foe.name} lui barre le passage.`);
    tryReactiveStrikes(ctx, c, 'tente de passer');
  }
  if (templateOf(ctx.world, c).abilities.preciseStrike) bravado(ctx, c, degree);
  settle(ctx);
}

/** Se relever : action de déplacement (déclenche donc une Frappe réactive à l'allonge). */
function stand(ctx: Ctx, intent: Extract<Intent, { type: 'stand' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  if (!c.prone) fail('not_allowed', `${c.name} n’est pas à terre.`);
  spend(ctx, 1);
  if (tryReactiveStrikes(ctx, c, 'se relève à son contact')) {
    c.prone = false;
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Debout' });
    log(ctx, 'info', `${c.name} se relève.`);
  }
  settle(ctx);
}

/** Saut maximal (Bond) en pieds : 10 ft si Vitesse ≥ 15 ft, 15 ft si Vitesse ≥ 30 ft. */
export function leapFeet(c: Creature, world?: World): number {
  // Bond puissant (don de compétence) : 5 ft de plus.
  const more = world && templateOf(world, c).abilities.powerfulLeap ? 5 : 0;
  if (c.speedFeet >= 30) return 15 + more;
  return c.speedFeet >= 15 ? 10 + more : 0;
}
/** Ce qu'il peut franchir d'une seule action : le grand bond en demande deux au-delà. */
const SHORT_LEAP = 15;
/** Actions que coûte un saut jusque-là. */
export const leapCost = (world: World, c: Creature, to: { x: number; y: number }): number =>
  templateOf(world, c).abilities.greatLeap &&
  !templateOf(world, c).abilities.quickJump &&
  distanceFeet(c.pos, { x: to.x, y: to.y, layer: 0 }) > SHORT_LEAP
    ? 2
    : 1;

/**
 * Cases d'arrivée d'un Bond : toute case à au plus leapFeet, sans passer au-dessus d'un mur, d'un
 * relief plus haut que le départ ou d'un ennemi. On ne monte pas (un saut vertical de 3 ft
 * n'atteint pas un niveau de 5 ft) ; on peut descendre (chute).
 */
export function leapTargets(s: GameState, world: World, c: Creature): Cell[] {
  if (c.prone || !canAct(c)) return [];
  const index: MapIndex = mapOf(world, c);
  // Tropiqueur : plus loin (2 actions), par-dessus les têtes, et 5 ft plus haut.
  const great = templateOf(world, c).abilities.greatLeap;
  const left = s.combat?.activeId === c.id ? s.combat.actionsLeft : 3;
  const quick = !!templateOf(world, c).abilities.quickJump;
  const max = great ? (left >= 2 || quick ? great : SHORT_LEAP) : leapFeet(c, world);
  const z0 = zOf(world, c) + (great ? 1 : 0);
  const reach = Math.ceil(max / 5);
  const enemies = new Set(
    s.creatures
      .filter(
        (o) =>
          !o.dead &&
          o.mapId === c.mapId &&
          !o.doorOpen &&
          (o.side !== c.side ? !great || !!o.structure : !!o.structure),
      )
      .map((o) => `${o.pos.x},${o.pos.y}`),
  );
  /** Peut-on passer au-dessus de cette case ? */
  const open = (x: number, y: number): boolean => {
    const column = index.cellsAt(x, y);
    if (column.length === 0 || enemies.has(`${x},${y}`)) return false;
    const ground = index.cellAt(x, y, 0);
    return !(
      !!ground &&
      (!ground.walkable || ground.z > z0) &&
      // Au-dessus du vide : on saute par-dessus.
      !(ground.decor === 'chasm' && ground.z <= z0) &&
      !column.some((cell) => cell.walkable && cell.z <= z0)
    );
  };
  const out: Cell[] = [];
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++) {
      const n = Math.max(Math.abs(dx), Math.abs(dy));
      const x = c.pos.x + dx;
      const y = c.pos.y + dy;
      if (n === 0 || distanceFeet(c.pos, { x, y, layer: 0 }) > max || !open(x, y)) continue;
      // On ne saute pas en croupe.
      if (c.mapId === ROAD_MAP && vehicleAt(s, { x, y })?.kind === 'cheval') continue;
      // Ce que l'on survole ; en biais, il suffit que l'un des deux côtés soit libre.
      let clear = true;
      for (let k = 1; k < n && clear; k++) {
        const fx = c.pos.x + (dx * k) / n;
        const fy = c.pos.y + (dy * k) / n;
        clear = open(Math.floor(fx), Math.floor(fy)) || open(Math.ceil(fx), Math.ceil(fy));
      }
      if (!clear) continue;
      const landing = index
        .cellsAt(x, y)
        .filter((cell) => cell.walkable && cell.z <= z0 && !occupant(s, c.mapId, cell, c.id))
        .sort((a, b) => b.z - a.z)[0];
      if (landing) out.push(landing);
    }
  return out;
}

/** Bond (Leap) : 1 action de déplacement ; atterrir plus bas fait chuter (dégâts au-delà de 5 ft). */
function leap(ctx: Ctx, intent: Extract<Intent, { type: 'leap' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  notProne(c);
  const target = leapTargets(ctx.s, ctx.world, c).find((cell) => samePos(cell, intent.to));
  if (!target)
    fail('invalid_step', 'Bond impossible vers cette case (trop loin, obstacle, ou plus haut).');
  const great = !!templateOf(ctx.world, c).abilities.greatLeap;
  const far = leapCost(ctx.world, c, target);
  requireActive(ctx, c.id, far);
  spend(ctx, far);
  c.cover = 'none';
  const from = toPos(c.pos);
  const z0 = zOf(ctx.world, c);
  if (!tryReactiveStrikes(ctx, c, 'bondit hors de sa portée')) {
    settle(ctx);
    return;
  }
  face(c, target);
  // Rogue Riders : le convoi louvoie, on peut manquer le bord d'en face.
  if (!great && riskyLeap(ctx.s, from, target) && !clearsTheGap(ctx, c)) {
    fallOffRoad(ctx, c, from);
    settle(ctx);
    return;
  }
  c.pos = toPos(target);
  emitMoved(ctx, c, [from, c.pos]);
  log(ctx, 'info', `${c.name} bondit.`);
  if (great && distanceFeet(from, c.pos) > SHORT_LEAP) landed(ctx, c);
  const drop = (z0 - target.z) * 5;
  const effective = drop - (templateOf(ctx.world, c).abilities.catFallFeet ?? 0);
  if (effective > 5) {
    const amount = Math.floor(effective / 2);
    log(
      ctx,
      'damage',
      `${c.name} chute de ${drop} ft${effective !== drop ? ` (comptée ${effective} ft, Chute féline)` : ''} : ${amount} dégâts contondants.`,
    );
    applyDamage(ctx, c, amount, false);
    if (!c.dead && c.hp > 0) setProne(ctx, c, 'chute');
  } else if (drop > 0) {
    log(ctx, 'info', `${c.name} se réceptionne ${drop} ft plus bas sans dommage.`);
  }
  const wire = c.mapId === ROAD_MAP ? spikedLeap(ctx.s, from, c.pos) : undefined;
  if (wire && canAct(c)) tearOn(ctx, c, wire);
  const dc = greaseAt(ctx.s, c.mapId, c.pos);
  if (dc !== null && canAct(c)) greaseCheck(ctx, c, dc);
  const trap = trapAt(ctx.s, c.mapId, c.pos);
  if (trap && canAct(c)) triggerTrap(ctx, c, trap);
  if (canAct(c)) goblinScuttle(ctx, c);
  settle(ctx);
}

function step(ctx: Ctx, intent: Extract<Intent, { type: 'step' }>): void {
  const combat = ctx.s.combat;
  // Pas elfique : le second pas de l'action est gratuit.
  const free = combat?.freeStep === intent.creatureId;
  const c = requireActive(ctx, intent.creatureId, free ? 0 : 1);
  notProne(c);
  const index = mapOf(ctx.world, c);
  const from = index.cellAtPos(c.pos);
  const to = index.cellAtPos(intent.to);
  if (!from || !to) fail('unknown_cell', 'Case inexistante.');
  if (!isValidStep(index, from, to)) fail('invalid_step', 'Pas impossible vers cette case.');
  if (to.terrain !== 'normal')
    fail('invalid_step', 'On ne peut pas faire un pas en terrain difficile.');
  if (occupant(ctx.s, c.mapId, to, c.id)) fail('destination_occupied', 'La case est occupée.');
  if (!free) spend(ctx, 1);
  if (combat)
    combat.freeStep =
      !free && (templateOf(ctx.world, c).abilities.elfStep || hasEffect(c, 'tigerStance'))
        ? c.id
        : null;
  const start = toPos(c.pos);
  face(c, to);
  c.pos = toPos(to);
  c.cover = 'none';
  emitMoved(ctx, c, [start, c.pos]);
  log(ctx, 'info', `${c.name} fait un pas.`);
  const trap = trapAt(ctx.s, c.mapId, c.pos);
  if (trap) triggerTrap(ctx, c, trap);
  if (canAct(c)) goblinScuttle(ctx, c);
  settle(ctx);
}

function strike(ctx: Ctx, intent: Extract<Intent, { type: 'strike' }>): void {
  const weapon = weaponById(intent.weaponId);
  // Lot 7 : recharger (Interagir, 1 action de manipulation) fait partie du tir.
  const reload = needsReload(getCreature(ctx.s, intent.creatureId), intent.weaponId);
  const c = requireActive(ctx, intent.creatureId, reload ? 2 : 1);
  const target = requireEnemyTarget(ctx, c, intent.targetId);
  if (!attacksOf(ctx.world, c).some((a) => a.weaponId === intent.weaponId)) {
    fail(
      'not_allowed',
      strikeBlocker(ctx.world, c, intent.weaponId) ?? `${c.name} n’a pas cette arme.`,
    );
  }
  if (reload) {
    spend(ctx, 1);
    c.unloaded = (c.unloaded ?? []).filter((w) => w !== intent.weaponId);
    log(ctx, 'info', `${c.name} recharge (${weapon.name}).`);
    if (!tryReactiveStrikes(ctx, c, 'recharge (manipulation) à son contact')) {
      settle(ctx);
      return;
    }
  }
  spend(ctx, 1);
  // Une attaque à distance à l'allonge d'un ennemi déclenche sa Frappe réactive.
  // Une dague lancée depuis l'ombre de Grisk ne l'expose pas.
  const away =
    !!intent.thrown &&
    !!evaluateStrike(ctx.s, ctx.world, c, target, intent.weaponId, { thrown: true }).from;
  const ranged = (weapon.kind === 'ranged' || !!intent.thrown) && !away;
  if (ranged && !tryReactiveStrikes(ctx, c, 'tire à distance à son contact')) {
    settle(ctx);
    return;
  }
  // Un javelot se lance toujours ; une lance, seulement si on le demande.
  const tossed = !!intent.thrown || (weapon.kind === 'ranged' && !!weapon.thrown);
  performStrike(ctx, c, target, intent.weaponId, intent.thrown ? { thrown: true } : {});
  // Lot 9, étape 3 : l'arme lancée tombe près de la cible ; on la ramasse (ou à la fin du combat).
  if (tossed && !comesBack(ctx.world, c, intent.weaponId))
    throwAway(ctx, c, intent.weaponId, target.pos);
  settle(ctx);
}

/**
 * Frapper une case vide (une créature qu'on croit là, ou par erreur) : l'action est dépensée et
 * compte pour les attaques multiples, sans jet. Une attaque à distance à l'allonge d'un ennemi
 * déclenche sa Frappe réactive.
 */
function strikeCell(ctx: Ctx, intent: Extract<Intent, { type: 'strikeCell' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const combat = ctx.s.combat;
  if (!combat) return;
  if (!attacksOf(ctx.world, c).some((a) => a.weaponId === intent.weaponId)) {
    fail(
      'not_allowed',
      strikeBlocker(ctx.world, c, intent.weaponId) ?? `${c.name} n’a pas cette arme.`,
    );
  }
  const weapon = weaponById(intent.weaponId);
  const index = mapOf(ctx.world, c);
  const cell = index.cellAtPos(intent.cell) ?? index.cellsAt(intent.cell.x, intent.cell.y)[0];
  if (!cell) fail('unknown_cell', 'Case inexistante.');
  if (samePos(cell, c.pos)) fail('invalid_target', 'On ne frappe pas sa propre case.');
  // Un javelot lancé dans le vide tombe là-bas.
  const lost =
    weapon.kind === 'ranged' && !!weapon.thrown && !comesBack(ctx.world, c, intent.weaponId);
  const there = occupant(ctx.s, c.mapId, cell);
  if (there && knowsWhere(detectionOf(ctx.s, ctx.world, c, there)))
    fail('invalid_target', 'La case est occupée : frappez la créature.');
  if (there) {
    // Lot 8, étape 2 : une créature non détectée s'y trouve : Frappe au hasard (test nu DD 11,
    // jets secrets).
    spend(ctx, 1);
    face(c, cell);
    if (weapon.kind === 'ranged' && !tryReactiveStrikes(ctx, c, 'tire à distance à son contact')) {
      settle(ctx);
      return;
    }
    const ev = evaluateStrike(ctx.s, ctx.world, c, there, intent.weaponId, { guess: true });
    if (!ev.possible) {
      // Hors d'allonge, hors de vue… : comme une case vide.
      combat.attacksThisTurn += 1;
      c.cover = 'none';
      log(ctx, 'roll', `${c.name} frappe au hasard… et ne touche rien.`);
      ctx.events.push({ type: 'strikeMissed', creatureId: c.id, cell: toPos(cell) });
      settle(ctx);
      return;
    }
    performStrike(ctx, c, there, intent.weaponId, { guess: true });
    if (lost) throwAway(ctx, c, intent.weaponId, toPos(cell));
    settle(ctx);
    return;
  }
  const dist = distanceFeet(c.pos, cell);
  if (weapon.kind === 'melee') {
    if (dist > 5 || Math.abs(cell.z - zOf(ctx.world, c)) > 1)
      fail('out_of_range', 'Case hors d’allonge (case voisine, 1 niveau d’écart au plus).');
  } else if (dist > 6 * (weapon.rangeIncrement ?? 0)) {
    fail('out_of_range', 'Case au-delà de 6 facteurs de portée.');
  }
  spend(ctx, 1);
  face(c, cell);
  if (weapon.kind === 'ranged' && !tryReactiveStrikes(ctx, c, 'tire à distance à son contact')) {
    settle(ctx);
    return;
  }
  combat.attacksThisTurn += 1;
  c.cover = 'none';
  if (lost) throwAway(ctx, c, intent.weaponId, toPos(cell));
  log(ctx, 'roll', `${c.name} frappe dans le vide (${weapon.name}).`);
  ctx.events.push({ type: 'strikeMissed', creatureId: c.id, cell: toPos(cell) });
  settle(ctx);
}

/** Tir du chasseur : deux Frappes à distance contre la proie (déluge), pénalités normales. */
function huntedShot(ctx: Ctx, intent: Extract<Intent, { type: 'huntedShot' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const combat = ctx.s.combat;
  if (!combat) return;
  if (!templateOf(ctx.world, c).abilities.huntedShot)
    fail('not_allowed', `${c.name} ne connaît pas Tir du chasseur.`);
  if (combat.flourishUsed) fail('not_allowed', 'Une seule action de déluge par tour.');
  const weapon = weaponById(intent.weaponId);
  if (weapon.kind !== 'ranged' || weapon.reload || weapon.thrown)
    fail('not_allowed', 'Tir du chasseur demande un arc.');
  if (!c.preyId) fail('not_allowed', 'Il faut d’abord Chasser une proie.');
  const prey = requireEnemyTarget(ctx, c, c.preyId);
  spend(ctx, 1);
  combat.flourishUsed = true;
  log(ctx, 'info', `${c.name} utilise Tir du chasseur contre ${prey.name}.`);
  for (let i = 0; i < 2; i++) {
    const t = getCreature(ctx.s, prey.id);
    if (t.dead || !canAct(c)) break;
    if (!tryReactiveStrikes(ctx, c, 'tire à distance à son contact')) break;
    performStrike(ctx, c, t, intent.weaponId);
  }
  settle(ctx);
}

/** Médecine de guerre : test de Médecine DD 15, comme Soigner les blessures ; 1 fois par jour et par cible. */
/**
 * Lot 10, étape 4 : activer un objet porté (une fois par combat) : bracelet de vitesse (+10 ft de
 * statut, 1 minute), gants du guérisseur (2d6+7 PV à un allié vivant au contact, manipulation),
 * masque de démon (Terreur de rang 1, DD 20, à 30 ft, manipulation).
 */
function activateItem(ctx: Ctx, intent: Extract<Intent, { type: 'activateItem' }>): void {
  const w = wornById(intent.itemId);
  const c = requireActive(ctx, intent.creatureId, w?.activation?.actions ?? 1);
  if (!w?.activation || !c.inventory.some((st) => st.itemId === w.id))
    fail('not_allowed', `${c.name} n’a pas d’objet à activer ainsi.`);
  // La bandoulière se rappelle autant de fois qu'on veut.
  const again = w.id === BANDOLIER;
  if (!again && wornUsed(c, w.id)) fail('not_allowed', `${w.name} a déjà servi pendant ce combat.`);
  const round = ctx.s.combat?.round ?? 0;
  const target = intent.targetId ? getCreature(ctx.s, intent.targetId) : null;
  if (w.id === 'gants-guerisseur') {
    if (!target || target.id === c.id || target.dead || target.side !== c.side)
      fail('invalid_target', 'Choisissez un allié au contact.');
    if (!inMeleeReach(ctx.world, c, target))
      fail('out_of_range', 'Il faut être au contact de l’allié.');
    if (!isLiving(ctx.world, target)) fail('invalid_target', 'Seulement une créature vivante.');
  }
  if (w.id === 'masque-demon') {
    if (!target || target.dead || target.id === c.id)
      fail('invalid_target', 'Choisissez une créature à 30 ft.');
    if (distanceFeet(c.pos, target.pos) > 30) fail('out_of_range', 'Cible à plus de 30 ft.');
    if (coverBetween(ctx.s, ctx.world, c, target) === 'blocked')
      fail('no_line_of_sight', 'Pas de ligne d’effet vers la cible.');
  }
  spend(ctx, w.activation.actions);
  if (!again) c.itemUses = [...(c.itemUses ?? []), w.id];
  log(ctx, 'info', `${c.name} active ${w.name}.`);
  // Gants et masque : actions de manipulation (Frappe réactive possible).
  const quiet = w.id === 'bracelet-vitesse' || w.id === 'sandales-ailees';
  if (!quiet && !tryReactiveStrikes(ctx, c, `active ${w.name} à son contact`)) return;
  if (again) return recallThrown(ctx, c);
  if (w.id === 'bracelet-vitesse') {
    addEffect(ctx, c, {
      kind: 'speed',
      value: 10,
      label: 'Bracelet de vitesse (+10 ft)',
      sourceId: c.id,
      endsRound: round + 10,
    });
    return;
  }
  if (w.id === 'sandales-ailees') {
    addEffect(ctx, c, {
      kind: 'flying',
      value: 1,
      label: 'Vole',
      sourceId: c.id,
      endsRound: round + 100,
    });
    log(ctx, 'info', `${c.name} s’élève : il passe au-dessus des murs et du relief.`);
    return;
  }
  if (w.id === 'gants-guerisseur' && target) {
    const r = rollDice(ctx, 2, 6, 7);
    heal(ctx, target, r.total, `Toucher guérisseur ${r.text}`);
    return;
  }
  if (w.id === 'masque-demon' && target) {
    if ((templateOf(ctx.world, target).traits ?? []).includes('mindless')) {
      log(ctx, 'info', `${target.name}, sans esprit, ne craint pas le masque.`);
      return;
    }
    const degree = rollCheck(
      ctx,
      target,
      marshalCourage(
        ctx.s,
        ctx.world,
        target,
        saveParts(ctx.world, target, 'will', 0, false, true),
      ),
      20,
      {
        label: 'Volonté contre le masque de démon',
        sourceId: c.id,
      },
    );
    const value = { critSuccess: 0, success: 1, failure: 2, critFailure: 3 }[degree];
    if (value > target.frightened && !fearless(ctx.s, target)) {
      target.frightened = value;
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: target.id,
        text: `Effrayé ${value}`,
      });
      log(ctx, 'info', `${target.name} est effrayé ${value}.`);
    }
  }
}

function battleMedicine(ctx: Ctx, intent: Extract<Intent, { type: 'battleMedicine' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const t = templateOf(ctx.world, c);
  if (!t.abilities.battleMedicine)
    fail('not_allowed', `${c.name} ne connaît pas Médecine de guerre.`);
  const target = getCreature(ctx.s, intent.targetId);
  if (target.dead || target.side !== c.side) fail('invalid_target', 'Cible invalide.');
  if (target.id !== c.id && !inMeleeReach(ctx.world, c, target))
    fail('out_of_range', 'Il faut être au contact de la cible.');
  if (healBarred(ctx.s, target)) fail('not_allowed', HEAL_BARRED);
  if (target.battleMedicineFrom.includes(c.id))
    fail(
      'not_allowed',
      `${target.name} a déjà reçu la Médecine de guerre de ${c.name} aujourd’hui.`,
    );
  spend(ctx, 1);
  if (!tryReactiveStrikes(ctx, c, 'soigne (manipulation) à son contact')) {
    settle(ctx);
    return;
  }
  target.battleMedicineFrom.push(c.id);
  // Lot 10, étape 4 : gants du guérisseur : +1 d'objet en Médecine.
  const medicine = (t.skills?.medicine ?? 0) + wornSkillBonus(c, 'medicine');
  const degree = rollCheck(ctx, c, [{ label: 'Médecine', value: medicine }], 15, {
    label: `Médecine de guerre sur ${target.name}`,
  });
  if (degree === 'critSuccess' || degree === 'success') {
    const r = rollDice(ctx, degree === 'critSuccess' ? 4 : 2, 8);
    heal(ctx, target, r.total, `Médecine de guerre ${r.text}`);
  } else if (degree === 'critFailure') {
    const r = rollDice(ctx, 1, 8);
    log(ctx, 'damage', `Échec critique : ${target.name} subit ${r.text} = ${r.total} dégâts.`);
    applyDamage(ctx, target, r.total, false);
  }
  settle(ctx);
}

/** Réveiller un allié endormi (Interagir, manipulation). */
function wake(ctx: Ctx, intent: Extract<Intent, { type: 'wake' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const target = getCreature(ctx.s, intent.targetId);
  if (target.side !== c.side || !target.asleep)
    fail('invalid_target', `${target.name} ne dort pas.`);
  if (!inMeleeReach(ctx.world, c, target))
    fail('out_of_range', 'Il faut être au contact pour secouer un allié.');
  spend(ctx, 1);
  if (tryReactiveStrikes(ctx, c, 'secoue un allié (manipulation) à son contact')) {
    target.asleep = false;
    ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Réveillé' });
    log(ctx, 'info', `${c.name} secoue ${target.name}, qui se réveille.`);
  }
  settle(ctx);
}

function raiseShield(ctx: Ctx, intent: Extract<Intent, { type: 'raiseShield' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const t = templateOf(ctx.world, c);
  if (!t.shieldId) fail('not_allowed', `${c.name} n’a pas de bouclier.`);
  if (c.shieldBroken) fail('not_allowed', 'Le bouclier est brisé.');
  if (c.shieldRaised) fail('not_allowed', 'Le bouclier est déjà levé.');
  spend(ctx, 1);
  c.shieldRaised = true;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Bouclier levé' });
  log(ctx, 'info', `${c.name} lève son bouclier (+2 CA).`);
}

function takeCover(ctx: Ctx, intent: Extract<Intent, { type: 'takeCover' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  if (c.cover === 'taken') fail('not_allowed', `${c.name} est déjà à l’abri.`);
  const besideStructure = ctx.s.creatures.some(
    (o) =>
      !!o.structure &&
      o.structure !== 'heart' &&
      !o.dead &&
      o.mapId === c.mapId &&
      Math.max(Math.abs(o.pos.x - c.pos.x), Math.abs(o.pos.y - c.pos.y)) === 1,
  );
  if (!besideStructure && !nextToCoverFeature(ctx.world, c)) {
    fail(
      'not_allowed',
      'Il faut toucher un obstacle (mur, haie, meuble, relief) pour se mettre à l’abri.',
    );
  }
  spend(ctx, 1);
  c.cover = 'taken';
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'À l’abri' });
  log(ctx, 'info', `${c.name} se met à l’abri.`);
}

function demoralize(ctx: Ctx, intent: Extract<Intent, { type: 'demoralize' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  const combat = ctx.s.combat;
  if (!combat) return;
  const target = requireEnemyTarget(ctx, c, intent.targetId);
  if (target.structure)
    fail('invalid_target', `${target.name} est un objet : on ne l’effraie pas (effet mental).`);
  if (c.raging) fail('not_allowed', 'Pas d’action de concentration pendant la rage.');
  if (distanceFeet(c.pos, target.pos) > 30)
    fail('out_of_range', `${target.name} est à plus de 30 ft.`);
  if ((combat.demoralizeImmune[target.id] ?? []).includes(c.id)) {
    fail('not_allowed', `${target.name} est immunisé contre les tentatives de ${c.name}.`);
  }
  // Lot 8, étape 2 : il faut savoir où est la cible ; test nu si elle est masquée ou cachée.
  const aware = detectionOf(ctx.s, ctx.world, c, target);
  if (!knowsWhere(aware)) fail('invalid_target', 'Cible introuvable (non détectée).');
  spend(ctx, 1);
  if (!passFlatCheck(ctx, c, target, aware)) return;
  const tc = templateOf(ctx.world, c);
  const tt = templateOf(ctx.world, target);
  let natural = d20For(ctx, c, 'act');
  // Lot 10, étape 4 : masque de démon : +1 d'objet en Intimidation.
  const modifier =
    tc.intimidation +
    (tc.abilities.prowess ?? 0) +
    wornSkillBonus(c, 'intimidation') -
    c.frightened;
  const dc = 10 + tt.will - target.frightened;
  let total = natural + modifier;
  let degree = degreeOf(total, dc, natural);
  // Lot 9 : point d'héroïsme.
  if (
    offerReroll(
      ctx,
      c,
      `Démoraliser ${target.name}`,
      `d20 ${natural} ${signed(modifier)} = ${total} contre DD ${dc}`,
      degree,
    )
  ) {
    natural = ctx.dice.die(20);
    total = natural + modifier;
    degree = degreeOf(total, dc, natural);
  }
  ctx.events.push({
    type: 'roll',
    creatureId: c.id,
    targetId: target.id,
    detail: { label: 'Démoraliser', natural, modifier, total, dc, degree },
  });
  log(
    ctx,
    'roll',
    `${c.name} démoralise ${target.name} : d20 ${natural} + ${modifier} = ${total} contre DD ${dc} → ${DEGREE_LABELS[degree]}.`,
  );
  const value = degree === 'critSuccess' ? 2 : degree === 'success' ? 1 : 0;
  if (value > target.frightened && !fearless(ctx.s, target)) {
    target.frightened = value;
    ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: `Effrayé ${value}` });
  }
  if (value > 0 && hasKit(ctx.s, 'tropiqueur') && c.id === ctx.s.survival?.heroId)
    cryOnce(ctx, c, 'Regarde-moi bien. C’est la dernière chose que tu verras.');
  const also = value > 0 ? gallery(ctx.s, c, target) : undefined;
  if (also && !fearless(ctx.s, also)) {
    also.frightened = 1;
    ctx.events.push({ type: 'conditionChanged', creatureId: also.id, text: 'Effrayé 1' });
  }
  combat.demoralizeImmune[target.id] = [...(combat.demoralizeImmune[target.id] ?? []), c.id];
}

function rage(ctx: Ctx, intent: Extract<Intent, { type: 'rage' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  if (!templateOf(ctx.world, c).abilities.rage)
    fail('not_allowed', `${c.name} ne sait pas entrer en rage.`);
  if (c.raging) fail('not_allowed', `${c.name} est déjà en rage.`);
  spend(ctx, 1);
  enterRage(ctx, c);
}

/** Pourquoi cette créature ne peut pas être désignée comme proie, ou null. */
export function preyProblem(
  s: GameState,
  world: World,
  c: Creature,
  target: Creature,
): string | null {
  if (coverBetween(s, world, c, target) === 'blocked')
    return `${c.name} ne voit pas ${target.name}.`;
  if (!knowsWhere(detectionOf(s, world, c, target))) return 'Cible introuvable (non détectée).';
  return null;
}

function huntPrey(ctx: Ctx, intent: Extract<Intent, { type: 'huntPrey' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  if (!templateOf(ctx.world, c).abilities.huntPrey)
    fail('not_allowed', `${c.name} ne sait pas chasser une proie.`);
  if (c.raging) fail('not_allowed', 'Pas d’action de concentration pendant la rage.');
  const target = requireEnemyTarget(ctx, c, intent.targetId);
  const problem = preyProblem(ctx.s, ctx.world, c, target);
  if (problem) fail('no_line_of_sight', problem);
  spend(ctx, 1);
  c.preyId = target.id;
  ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Proie' });
  log(ctx, 'info', `${c.name} désigne ${target.name} comme proie.`);
}

/**
 * Lot 7 : Cri de guerre du commandant orque (1 action ; auditif, concentration, émotion, mental) :
 * +1 de statut aux attaques et aux dégâts pour lui et ses alliés orques à 60 ft, jusqu'au début de
 * son prochain tour.
 */
function battleCry(ctx: Ctx, intent: Extract<Intent, { type: 'battleCry' }>): void {
  const c = requireActive(ctx, intent.creatureId, 1);
  if (!templateOf(ctx.world, c).abilities.battleCry)
    fail('not_allowed', `${c.name} ne connaît pas Cri de guerre.`);
  spend(ctx, 1);
  const allies = ctx.s.creatures.filter(
    (x) =>
      x.id === c.id ||
      (x.side === c.side &&
        !x.dead &&
        x.mapId === c.mapId &&
        // Les orques du commandant ; sur la route, tous les Cavaliers.
        (!!ctx.s.road || (templateOf(ctx.world, x).traits ?? []).includes('orc')) &&
        distanceFeet(c.pos, x.pos) <= 60),
  );
  for (const x of allies) x.battleCryBy = c.id;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Cri de guerre' });
  log(
    ctx,
    'info',
    `${c.name} pousse un cri de guerre : +1 aux attaques et aux dégâts pour ${allies.length} ${ctx.s.road ? 'combattant' : 'orque'}${allies.length > 1 ? 's' : ''}.`,
  );
  settle(ctx);
}

function engage(ctx: Ctx, intent: Extract<Intent, { type: 'engage' }>): void {
  if (ctx.s.combat) fail('in_combat', 'Un combat est déjà en cours.');
  const target = getCreature(ctx.s, intent.targetId);
  if (target.side !== 'enemy' || target.dead || target.mapId !== ctx.s.mapId) {
    fail('invalid_target', `${target.name} n’est pas un ennemi présent sur cette carte.`);
  }
  if (!ctx.s.creatures.some((c) => c.side === 'party' && c.mapId === ctx.s.mapId && canAct(c))) {
    fail('not_allowed', 'Aucun personnage capable de combattre.');
  }
  startCombat(ctx, target);
}

export function applyCombatIntent(ctx: Ctx, intent: Intent): void {
  // Lot 7 : renversement et empoignade ne suivent que l'action juste précédente.
  const combat = ctx.s.combat;
  const lastStrike = combat?.lastStrike ?? null;
  if (combat) combat.lastStrike = null;
  // Lot 7, étape 3 : une métamagie ne vaut que pour l'action suivante, si c'est un sort.
  if (intent.type !== 'step' && ctx.s.combat?.freeStep) ctx.s.combat.freeStep = null;
  if (
    intent.type !== 'spellshape' &&
    intent.type !== 'undoSpellshape' &&
    intent.type !== 'castSpell' &&
    'creatureId' in intent
  ) {
    const c = ctx.s.creatures.find((x) => x.id === intent.creatureId);
    if (c?.spellshape) {
      c.spellshape = null;
      log(ctx, 'info', `${c.name} perd sa métamagie (l’action suivante n’est pas un sort).`);
    }
  }
  // Lot 8, étape 3 : une autre action que la suivante d'une escalade la fait abandonner.
  if ('creatureId' in intent && intent.type !== 'endTurn' && intent.type !== 'endMinion')
    abandonClimb(ctx, intent.creatureId, intent.type);
  const actor =
    'creatureId' in intent ? ctx.s.creatures.find((x) => x.id === intent.creatureId) : undefined;
  const before = actor ? { ...actor.pos } : null;
  // Lot 9, étape 4 : fasciné : pas d'action de concentration (sauf envers sa source).
  checkFascinated(ctx, intent);
  // Lot 10 : Sanctuaire : jet de Volonté avant d'attaquer une créature protégée.
  if (sanctuaryBlocks(ctx, intent)) {
    settle(ctx);
    return;
  }
  // Lot 9, étape 4 : accéléré : l'action en plus ne sert qu'à Frapper ou Marcher.
  const quick = combat && actor && combat.activeId === actor.id ? (combat.quickenedLeft ?? 0) : 0;
  // « En cadence » (maréchale) : cette action-là ne sert qu'à Marcher.
  const marching = !!actor?.effects?.some((e) => e.label === CADENCE_LABEL);
  const qualifies = marching ? intent.type === 'stride' : quickenedQualifies(intent);
  if (quick > 0 && !qualifies && combat) combat.actionsLeft -= quick;
  const actionsBefore = combat?.actionsLeft ?? 0;
  // Lot 9 : après une première action, il est trop tard pour Retarder.
  if (
    combat &&
    actor &&
    combat.activeId === actor.id &&
    intent.type !== 'delay' &&
    intent.type !== 'react'
  )
    combat.turnFresh = false;
  dispatchCombatIntent(ctx, intent, lastStrike);
  // Lot 9, étape 4 : accéléré : rendre l'action réservée, ou la consommer d'abord.
  const after = ctx.s.combat;
  if (quick > 0 && after && actor && after.activeId === actor.id) {
    if (!qualifies) after.actionsLeft += quick;
    else {
      const used = Math.max(0, actionsBefore - after.actionsLeft);
      after.quickenedLeft = Math.max(0, quick - used);
    }
  }
  // Lot 10 : la créature sous Sanctuaire qui agit avec hostilité le perd.
  if (actor && after && actor.id) {
    const now = ctx.s.creatures.find((x) => x.id === actor.id);
    if (now) endOwnSanctuary(ctx, now, intent);
  }
  // Lot 9, étape 4 : une action hostile contre un fasciné ou ses alliés met fin à la fascination.
  if (actor && intent.type !== 'huntPrey' && intent.type !== 'battleMedicine') {
    for (const id of intentTargets(intent)) {
      const t = ctx.s.creatures.find((x) => x.id === id);
      if (t && t.side !== actor.side) endFascination(ctx, t.side);
    }
  }
  clearBrokenClimbs(ctx);
  // Lot 9 : une feinte réussie ne vaut que pour la prochaine attaque au corps à corps.
  if (intent.type === 'strike' && WEAPONS[intent.weaponId]?.kind !== 'ranged') {
    const t = ctx.s.creatures.find((x) => x.id === intent.targetId);
    if (t) consumeOffGuardUse(t, intent.creatureId);
  }
  // Lot 9 : qui se déplace lâche ses prises (Saisir : « sauf si vous vous déplacez »).
  const mover = actor ? ctx.s.creatures.find((x) => x.id === actor.id) : undefined;
  if (mover && before && !samePos(before, mover.pos) && intent.type !== 'react')
    releaseGrabsBy(ctx, mover);
  // Lot 8, étape 2 : agir révèle (sauf Se cacher, Être furtif, Faire un pas) ; un abri perdu aussi.
  if (ctx.s.combat) {
    revealAfter(ctx, intent);
    refreshStealth(ctx);
  }
  afterCombatAction(ctx);
}

/** Actions qu'un boss prend entre les tours à chaque round, en Challenger. */
export function interludesOf(s: GameState): number {
  return !isChallenger(s) ? 0 : hasTier(s, TIER.bosses) ? 2 : 1;
}

/**
 * Challenger : à la fin du tour d'un héros, le boss prend une action de plus (une ou deux fois par
 * round), sans malus d'attaques multiples : Marcher, Frapper, ou un pouvoir à une action.
 */
function bossInterlude(ctx: Ctx, ended: Creature): void {
  const combat = ctx.s.combat;
  const most = interludesOf(ctx.s);
  if (!combat || most === 0 || ended.side !== 'party' || ended.npcAlly || ended.structure) return;
  const boss = livingBoss(ctx.s)?.boss;
  if (!boss || !canAct(boss) || !combat.acted.includes(boss.id)) return;
  const used = combat.interlude?.round === combat.round ? combat.interlude.used : 0;
  if (used >= most) return;
  const kept = {
    activeId: combat.activeId,
    actionsLeft: combat.actionsLeft,
    attacksThisTurn: combat.attacksThisTurn,
    targetsAttackedThisTurn: combat.targetsAttackedThisTurn,
    diagonalParity: combat.diagonalParity,
    flourishUsed: combat.flourishUsed,
    lastStrike: combat.lastStrike,
    weaponAttacks: combat.weaponAttacks,
    missedWith: combat.missedWith,
    quickenedLeft: combat.quickenedLeft,
  };
  Object.assign(combat, {
    activeId: boss.id,
    actionsLeft: 1,
    attacksThisTurn: 0,
    targetsAttackedThisTurn: [],
    diagonalParity: 0,
    flourishUsed: false,
    lastStrike: null,
    weaponAttacks: {},
    missedWith: [],
    quickenedLeft: 0,
    interlude: { round: combat.round, used: used + 1 },
  });
  const plan = planNextAction(ctx.s, ctx.world);
  if (plan.type === 'strike' || plan.type === 'stride' || plan.type === 'step') {
    ctx.events.push({ type: 'reaction', creatureId: boss.id, name: 'Action de boss' });
    log(ctx, 'reaction', `${boss.name} agit entre les tours.`);
    dispatchCombatIntent(ctx, plan, null);
  }
  const after = ctx.s.combat;
  if (after) Object.assign(after, kept);
}

function dispatchCombatIntent(
  ctx: Ctx,
  intent: Intent,
  lastStrike: NonNullable<GameState['combat']>['lastStrike'],
): void {
  switch (intent.type) {
    case 'engage':
      return engage(ctx, intent);
    case 'stride':
      return stride(ctx, intent);
    case 'step':
      return step(ctx, intent);
    case 'strike':
      return strike(ctx, intent);
    case 'strikeCell':
      return strikeCell(ctx, intent);
    case 'shade': {
      const cost = !intent.swap && shadeIsFree(ctx.s) ? 0 : 1;
      const c = requireActive(ctx, intent.creatureId, cost);
      moveShade(ctx, c, intent);
      spend(ctx, cost);
      return settle(ctx);
    }
    case 'sew': {
      const cost = sewCost(ctx.s);
      const c = requireActive(ctx, intent.creatureId, cost);
      sew(ctx, c, intent);
      spend(ctx, cost);
      return settle(ctx);
    }
    case 'heartbeat': {
      const c = requireActive(ctx, intent.creatureId, 1);
      heartbeat(ctx, c);
      spend(ctx, 1);
      return settle(ctx);
    }
    case 'ignite': {
      const cost = blazeCost(ctx.s);
      const c = requireActive(ctx, intent.creatureId, cost);
      spend(ctx, cost);
      lightUp(ctx, c);
      return settle(ctx);
    }
    case 'horn': {
      const cost = hornCost(ctx.s);
      const c = requireActive(ctx, intent.creatureId, cost);
      spend(ctx, cost);
      soundHorn(ctx, c);
      return settle(ctx);
    }
    case 'soul':
      requireActive(ctx, intent.creatureId, 1);
      pickSoul(ctx, intent);
      spend(ctx, 1);
      return settle(ctx);
    case 'hand':
      requireActive(ctx, intent.creatureId, 0);
      return setHand(ctx, intent);
    case 'raiseShield':
      return raiseShield(ctx, intent);
    case 'takeCover':
      return takeCover(ctx, intent);
    case 'demoralize':
      return demoralize(ctx, intent);
    case 'rage':
      return rage(ctx, intent);
    case 'huntPrey':
      return huntPrey(ctx, intent);
    case 'castSpell':
      castSpell(ctx, intent);
      return settle(ctx);
    case 'sustain':
      return sustainSpell(ctx, intent);
    case 'stand':
      return stand(ctx, intent);
    case 'leap':
      return leap(ctx, intent);
    case 'suddenCharge':
      return suddenCharge(ctx, intent);
    case 'flurryOfBlows':
      flurryOfBlows(ctx, requireActive(ctx, intent.creatureId, 1), intent.targetId);
      return settle(ctx);
    case 'tigerSlash':
      tigerSlash(ctx, requireActive(ctx, intent.creatureId, 2), intent.targetId);
      return settle(ctx);
    case 'finisher':
      finisher(ctx, requireActive(ctx, intent.creatureId, 1), intent.kind, intent.targetId);
      return settle(ctx);
    case 'extravagantParry':
      extravagantParry(ctx, requireActive(ctx, intent.creatureId, 1));
      return settle(ctx);
    case 'huntedShot':
      return huntedShot(ctx, intent);
    case 'multishot':
      multishot(ctx, intent, (n) => {
        requireActive(ctx, intent.creatureId, n);
        spend(ctx, n);
      });
      return settle(ctx);
    case 'tumble':
      return tumble(ctx, intent);
    case 'clearTheWay':
      clearTheWay(ctx, requireActive(ctx, intent.creatureId, 2));
      return settle(ctx);
    case 'viciousSwing':
      viciousSwing(ctx, requireActive(ctx, intent.creatureId, 2), intent.targetId, intent.weaponId);
      return settle(ctx);
    case 'cadence':
      callCadence(ctx, requireActive(ctx, intent.creatureId, 1));
      return settle(ctx);
    case 'twinStrike': {
      const c = requireActive(ctx, intent.creatureId, 2);
      twinStrike(ctx, c, intent.targetIds);
      spend(ctx, 2);
      return settle(ctx);
    }
    case 'saddle': {
      const c = requireActive(ctx, intent.creatureId, 1);
      toggleSaddle(ctx, c);
      spend(ctx, 1);
      return settle(ctx);
    }
    case 'stance':
      takeStance(ctx, requireActive(ctx, intent.creatureId, 1));
      spend(ctx, 1);
      return settle(ctx);
    case 'reload': {
      const c = requireActive(ctx, intent.creatureId, 1);
      reloadWeapon(ctx, c, intent.weaponId);
      spend(ctx, 1);
      tryReactiveStrikes(ctx, c, 'recharge (manipulation) à son contact');
      return settle(ctx);
    }
    case 'battleMedicine':
      return battleMedicine(ctx, intent);
    case 'activateItem':
      activateItem(ctx, intent);
      return settle(ctx);
    case 'wake':
      return wake(ctx, intent);
    case 'delay':
      return delayTurn(ctx, intent);
    case 'endTurn': {
      // Lot 7 : « fin du tour » d'un sbire = rendre la main à son lanceur.
      if (ctx.s.combat?.minion?.id === intent.creatureId)
        return endMinion(ctx, { type: 'endMinion', creatureId: intent.creatureId });
      requireActive(ctx, intent.creatureId, 0);
      return endTurn(ctx, (ended) => bossInterlude(ctx, ended));
    }
    case 'followUp':
      followUp(ctx, intent, lastStrike);
      return settle(ctx);
    case 'escape':
      escape(ctx, intent);
      return settle(ctx);
    case 'breath':
      breathAttack(ctx, intent);
      return settle(ctx);
    case 'endMinion':
      return endMinion(ctx, intent);
    case 'battleCry':
      return battleCry(ctx, intent);
    case 'retch':
      retch(ctx, intent);
      return settle(ctx);
    case 'spellshape':
      return spellshape(ctx, intent);
    case 'undoSpellshape':
      return undoSpellshape(ctx, intent);
    case 'hide': {
      const c = requireActive(ctx, intent.creatureId, 1);
      hide(ctx, c);
      spend(ctx, 1);
      return settle(ctx);
    }
    case 'seek': {
      const c = requireActive(ctx, intent.creatureId, 1);
      seek(ctx, c, intent);
      spend(ctx, 1);
      return settle(ctx);
    }
    case 'sneak':
      return sneak(ctx, intent);
    case 'maneuver':
      maneuver(ctx, intent);
      return settle(ctx);
    case 'feint':
      feint(ctx, intent);
      return settle(ctx);
    case 'recall':
      recallKnowledge(ctx, intent);
      return settle(ctx);
    case 'pickUp':
      pickUp(ctx, intent);
      return settle(ctx);
    case 'barDoor':
      return barDoor(ctx, intent);
    case 'door':
      doorAction(ctx, intent);
      return settle(ctx);
    case 'raiseLadder':
    case 'dropLadder':
    case 'reloadBallista': {
      const c = requireActive(ctx, intent.creatureId, 1);
      notProne(c);
      spend(ctx, 1);
      // Interagir (manipulation) : Frappe réactive possible.
      if (!tryReactiveStrikes(ctx, c, 'manipule un engin')) return settle(ctx);
      if (intent.type === 'raiseLadder') raiseLadder(ctx, c, intent.structureId);
      else if (intent.type === 'dropLadder') dropLadder(ctx, c, intent.structureId);
      else reloadBallista(ctx, c, intent.ballistaId);
      return settle(ctx);
    }
    case 'fireBallista': {
      const c = requireActive(ctx, intent.creatureId, 1);
      notProne(c);
      const { b, target } = checkBallista(ctx, c, intent);
      spend(ctx, 1);
      if (tryReactiveStrikes(ctx, c, 'tire à la baliste')) fireBallista(ctx, c, b, target);
      return settle(ctx);
    }
    case 'fireFlamer': {
      const c = requireActive(ctx, intent.creatureId, 1);
      notProne(c);
      const b = checkFlamer(ctx, c, intent);
      spend(ctx, 1);
      if (tryReactiveStrikes(ctx, c, 'ouvre le lance-flammes')) fireFlamer(ctx, c, b, intent.point);
      return settle(ctx);
    }
    case 'fireCatapult': {
      const c = requireActive(ctx, intent.creatureId, CATAPULT_WAGON_COST);
      notProne(c);
      const b = checkCatapult(ctx, c, intent);
      spend(ctx, CATAPULT_WAGON_COST);
      if (tryReactiveStrikes(ctx, c, 'tire à la catapulte')) fireCatapult(ctx, c, b, intent.point);
      return settle(ctx);
    }
    case 'pourOil': {
      const c = requireActive(ctx, intent.creatureId, 2);
      notProne(c);
      const b = checkOil(ctx, c, intent);
      spend(ctx, 2);
      if (tryReactiveStrikes(ctx, c, 'renverse le chaudron')) pourOil(ctx, c, b, intent.point);
      return settle(ctx);
    }
    case 'pullLever': {
      const c = requireActive(ctx, intent.creatureId, 2);
      notProne(c);
      const { work, lever } = checkLever(ctx, c, intent.leverId);
      spend(ctx, 2);
      if (tryReactiveStrikes(ctx, c, `actionne ${lever.the}`)) pullLever(ctx, c, work, lever);
      return settle(ctx);
    }
    case 'repairWork': {
      const c = requireActive(ctx, intent.creatureId, 2);
      notProne(c);
      const problem = repairProblem(ctx.s, ctx.world, c, intent.workId);
      if (problem) fail('not_allowed', problem);
      spend(ctx, 2);
      if (tryReactiveStrikes(ctx, c, 'répare')) repairWork(ctx, c, intent.workId);
      return settle(ctx);
    }
    case 'cutBridge': {
      const c = requireActive(ctx, intent.creatureId, 2);
      notProne(c);
      if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains.`);
      const problem = cutBridgeProblem(ctx, c, intent.bridgeId);
      if (problem) fail('not_allowed', problem);
      spend(ctx, 2);
      if (tryReactiveStrikes(ctx, c, 'coupe un pont')) dropBridge(ctx, c, intent.bridgeId);
      return settle(ctx);
    }
    // Rogue Riders
    case 'drive': {
      const c = requireActive(ctx, intent.creatureId, 1);
      drive(ctx, c, intent.order, intent.side);
      return settle(ctx);
    }
    case 'callBeast': {
      const c = requireActive(ctx, intent.creatureId, 1);
      const why = callProblem(ctx.s, ctx.world, c, intent.beast);
      if (why) fail('not_allowed', why);
      spend(ctx, 1);
      callBeast(ctx, c, intent.beast, intent.targetId);
      return settle(ctx);
    }
    case 'launch': {
      const cost = launchCost(intent.how);
      const c = requireActive(ctx, intent.creatureId, cost);
      notProne(c);
      if (
        !launchTargets(ctx.s, ctx.world, c, intent.how).some(
          (p) => p.x === intent.to.x && p.y === intent.to.y,
        )
      )
        fail('invalid_step', 'On ne peut pas se lancer jusque-là.');
      spend(ctx, cost);
      c.cover = 'none';
      if (tryReactiveStrikes(ctx, c, 's’élance hors de sa portée'))
        launch(ctx, c, intent.how, intent.to);
      return settle(ctx);
    }
    case 'shootLine': {
      const c = requireActive(ctx, intent.creatureId, 2);
      notProne(c);
      if (!lineTargets(ctx.s, c).some((v) => v.id === intent.vehicleId))
        fail('invalid_target', 'Ce char est hors de portée du harpon.');
      spend(ctx, 2);
      if (tryReactiveStrikes(ctx, c, 'épaule le harpon')) shootLine(ctx, c, intent.vehicleId);
      return settle(ctx);
    }
    case 'steer': {
      const c = requireActive(ctx, intent.creatureId, 1);
      const { order, side, slot, lane, vehicleId } = intent;
      steer(ctx, c, order, {
        ...(side ? { side } : {}),
        ...(slot !== undefined ? { slot } : {}),
        ...(lane ? { lane } : {}),
        ...(vehicleId ? { vehicleId } : {}),
      });
      return settle(ctx);
    }
    case 'cutHook': {
      const c = requireActive(ctx, intent.creatureId, 1);
      notProne(c);
      const v = hookInReach(ctx.s, c);
      if (v?.id !== intent.vehicleId) fail('not_allowed', 'Pas de grappins à portée.');
      spend(ctx, 1);
      if (tryReactiveStrikes(ctx, c, 'tranche les grappins')) cutHook(ctx, c, intent.vehicleId);
      return settle(ctx);
    }
    case 'siteAct': {
      const cost = SITE_COST[intent.act];
      const c = requireActive(ctx, intent.creatureId, cost);
      notProne(c);
      const why = siteProblem(ctx.s, c, intent.act);
      if (why) fail('not_allowed', why);
      spend(ctx, cost);
      if (tryReactiveStrikes(ctx, c, 's’affaire')) siteAct(ctx, c, intent.act);
      return settle(ctx);
    }
    case 'rollAway': {
      requireActive(ctx, intent.creatureId, 0);
      rollAway(ctx);
      return settle(ctx);
    }
    case 'uncouple': {
      const cost = intent.rig ? 2 : 1;
      const c = requireActive(ctx, intent.creatureId, cost);
      notProne(c);
      const w = couplingInReach(ctx.s, c);
      if (!w || w.id !== intent.vehicleId) fail('not_allowed', 'Il faut être à l’attelage.');
      if (intent.rig && (ctx.s.survival?.works?.points ?? 0) < RIG_WORKS)
        fail('not_allowed', `Il faut ${RIG_WORKS} ferraille.`);
      spend(ctx, cost);
      if (tryReactiveStrikes(ctx, c, 'décroche un wagon')) uncouple(ctx, c, w, !!intent.rig);
      return settle(ctx);
    }
    case 'wagonAct': {
      const cost = wagonActCost(ctx.s, intent.wagon);
      const c = requireActive(ctx, intent.creatureId, cost);
      notProne(c);
      const why = wagonActProblem(ctx.s, c, intent.wagon);
      if (why) fail('not_allowed', why);
      spend(ctx, cost);
      if (tryReactiveStrikes(ctx, c, 's’affaire')) wagonAct(ctx, c, intent.wagon, intent.targetId);
      return settle(ctx);
    }
    case 'dropProne': {
      const c = requireActive(ctx, intent.creatureId, 1);
      if (c.prone) fail('not_allowed', `${c.name} est déjà à terre.`);
      spend(ctx, 1);
      setProne(ctx, c, 'se couche');
      return settle(ctx);
    }
    case 'lightFuse':
      lightFuse(ctx, requireActive(ctx, intent.creatureId, 2), intent.at);
      return settle(ctx);
    case 'blaze':
      blaze(ctx, requireActive(ctx, intent.creatureId, 1));
      return settle(ctx);
    case 'hungryWinds':
      hungryWinds(ctx, intent);
      return settle(ctx);
    case 'goblinSong':
      goblinSong(ctx, intent);
      return settle(ctx);
    case 'climb': {
      const c = requireActive(ctx, intent.creatureId, 1);
      notProne(c);
      spend(ctx, 1);
      // Escalader est une action de déplacement : Frappe réactive possible.
      if (!tryReactiveStrikes(ctx, c, 'escalade à son contact')) return settle(ctx);
      climbAction(ctx, c, intent.to);
      const trap = trapAt(ctx.s, c.mapId, c.pos);
      if (trap && !c.climb) triggerTrap(ctx, c, trap);
      return settle(ctx);
    }
    default:
      fail('not_allowed', 'Intention non gérée en combat.');
  }
}
