/**
 * IA simple et déterministe : à état identique, elle décide toujours la même chose.
 * Elle décide une action à la fois (planNextAction), pour s'adapter aux réactions.
 * Elle sert aux ennemis, et aussi au groupe dans les combats simulés des tests.
 */
import { multishotProblem, stanceProblem } from '../combat/ranged.ts';
import { beatCost, beatProblem, beatTargets, bearerOf, heartOf } from '../combat/heroPowers3.ts';
import {
  ballistaInReach,
  ballistaLoaded,
  engineLoaded,
  engineSpent,
  cauldronFull,
  cauldronInReach,
  evaluateBallista,
  evaluateOil,
  hasLadder,
  isEngine,
  ladderInReach,
} from '../combat/siege.ts';
import { FLAMER_FEET, evaluateFlamer, flamerInReach } from '../combat/flamer.ts';
import { evaluateFeint } from '../combat/maneuvers.ts';
import { bareHands, flurryBlocked } from '../combat/monk.ts';
import {
  behind,
  finisherBlocked,
  finisherWeapon,
  finishersOf,
  hasPanache,
  parryBlocked,
} from '../combat/swashbuckler.ts';
import { leverHits, leverInReach, leverOf, leverReady } from '../combat/levers.ts';
import { isInert } from '../data/templates.ts';
import { REFUGEE_ROUND, isRefugee } from '../data/scenes.ts';
import { planRoad } from '../road/ai.ts';
import { inOmen } from '../combat/bosses.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { WEAPONS, weaponById } from '../data/items.ts';
import { attacksOf } from '../inventory/hands.ts';
import { sees } from '../vision/view.ts';
import { DIRECTIONS } from '../grid/directions.ts';
import { isValidStep } from '../grid/neighbors.ts';
import { immobilizedByEffect, sickenedOf } from '../combat/effects.ts';
import { turnActions } from '../combat/summons.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import { shortestPathTree } from '../pathfinding/dijkstra.ts';
import type { PathTree } from '../pathfinding/dijkstra.ts';
import {
  canAct,
  coverBetween,
  distanceFeet,
  inLongReach,
  inMeleeReach,
  isFlankedBy,
  mapOf,
} from '../rules/geometry.ts';
import { ignoresTerrain, isChallenger } from '../survival/relics.ts';
import { isHero } from '../combat/summons.ts';
import { flyPathCost, pathCost } from '../rules/movement.ts';
import type { DiagonalParity } from '../rules/movement.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import {
  blocksMovement,
  evaluateSpellAttack,
  evaluateStrike,
  canOpenDoors,
  flies,
  needsReload,
  occupant,
  templateOf,
} from '../combat/core.ts';
import type { StrikeEvaluation } from '../combat/core.ts';
import { resolveSpell, spellAvailability } from '../combat/spells.ts';
import { hasEffect } from '../combat/flags.ts';
import { spellById } from '../data/spells.ts';
import { isConfused } from '../combat/flags.ts';
import { coneColumns } from '../rules/areas.ts';
import { distanceFeet as dist } from '../rules/geometry.ts';
import { hasKit } from '../survival/heroes.ts';
import { maxThreads, sewCost, sewProblem, threadEnds, throwsLeft } from '../combat/heroPowers2.ts';
import { shadeIsFree, shadeProblem } from '../combat/heroPowers.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { detectionOf, flatCheckChance, knowsWhere } from '../vision/detection.ts';
import { trapAt } from '../combat/traps.ts';
import { CLIMB_DC, athleticsOf, canClimb, climbOptions } from '../combat/climb.ts';

/** L'IA ne frappe que si la chance de toucher atteint ce seuil (10 %). */
export const AI_HIT_THRESHOLD = 0.1;

export type PlannedIntent = Intent & { note?: string };

function hitChance(ev: StrikeEvaluation): number {
  // Lot 8, étape 2 : une cible masquée ou cachée demande d'abord un test nu.
  return (ev.chances.success + ev.chances.critSuccess) * flatCheckChance(ev.flatDc);
}

function hpRatio(world: World, c: Creature): number {
  return c.hp / maxHpOf(world, c);
}

function withPos(s: GameState, c: Creature, pos: Pos): { s: GameState; c: Creature } {
  const moved = { ...c, pos: toPos(pos) };
  return { s: { ...s, creatures: s.creatures.map((x) => (x.id === c.id ? moved : x)) }, c: moved };
}

/** Arbres de déplacement déjà calculés pendant la décision en cours. */
let trees = new Map<string, PathTree>();
let treesFor: GameState | null = null;

/** Plus courts chemins de `me` ; calculés une seule fois par décision. */
function treeOf(
  s: GameState,
  index: MapIndex,
  me: Creature,
  parity: DiagonalParity,
  flying: boolean,
): PathTree {
  if (treesFor !== s) {
    trees = new Map();
    treesFor = s;
  }
  const key = `${index.def.id}|${me.id}|${me.pos.x},${me.pos.y},${me.pos.layer}|${parity}|${flying}`;
  const known = trees.get(key);
  if (known) return known;
  // Occupants relevés d'avance : le premier de la liste compte, comme dans occupant().
  const taken = new Map<number, boolean>();
  for (const c of s.creatures) {
    if (c.mapId !== me.mapId || c.dead || c.doorOpen || c.id === me.id) continue;
    const k = index.keyOf(c.pos);
    if (!taken.has(k)) taken.set(k, blocksMovement(s, me, c.pos, flying));
  }
  if (avoidsTraps(me, flying))
    for (const t of s.traps ?? [])
      if (t.mapId === me.mapId && trapAt(s, me.mapId, t.pos)) taken.set(index.keyOf(t.pos), true);
  const tree = shortestPathTree(index, me.pos, {
    isBlocked: (c) => taken.get(index.keyOf(c)) === true,
    startParity: parity,
    fly: flying,
    anyTerrain: ignoresTerrain(s, me),
  });
  trees.set(key, tree);
  return tree;
}

/** Les gardes (et tout défenseur mené par l'ordinateur) contournent les pièges de leur camp. */
const avoidsTraps = (me: Creature, flying: boolean): boolean => me.side === 'party' && !flying;

/** Cette case porte-t-elle un piège que ce défenseur évite ? */
function shunned(s: GameState, world: World, me: Creature, cell: Pos): boolean {
  return avoidsTraps(me, flies(world, me)) && !!trapAt(s, me.mapId, cell);
}

function isEnemyCellFor(s: GameState, mover: Creature, cell: Pos, flying = false): boolean {
  return blocksMovement(s, mover, cell, flying);
}

/**
 * Lot 7 (survie) : priorité des cibles : le cœur du fortin d'abord, puis les créatures, puis les
 * ouvrages (palissade, porte, barricade), qu'on n'attaque que pour se frayer un passage.
 */
/**
 * Lot 12 : ouvrir une porte fermée (à côté : Interagir) ou marcher jusqu'à elle. Il faut des mains
 * (une bête ne l'ouvre pas). Pas de porte atteignable : null.
 */
function planDoor(s: GameState, world: World, me: Creature): PlannedIntent | null {
  const combat = s.combat;
  if (!combat || !canOpenDoors(world, me)) return null;
  const doors = s.creatures.filter(
    (c) =>
      c.structure === 'door' &&
      !c.dead &&
      !c.doorOpen &&
      c.mapId === me.mapId &&
      // Barrée : seuls ses défenseurs l'ouvrent.
      !(c.barred && me.side === 'enemy'),
  );
  if (doors.length === 0) return null;
  // Plusieurs portes : d'abord celle qui rapproche le plus d'un adversaire.
  const goals = s.creatures.filter(
    (c) =>
      c.mapId === me.mapId &&
      c.side !== me.side &&
      !c.dead &&
      c.hp > 0 &&
      (!c.structure || c.structure === 'heart'),
  );
  const toGoal = (d: Creature): number => Math.min(...goals.map((g) => dist(d.pos, g.pos)));
  doors.sort((a, b) => toGoal(a) - toGoal(b) || dist(a.pos, me.pos) - dist(b.pos, me.pos));
  const index = mapOf(world, me);
  const parity = combat.diagonalParity;
  const flying = flies(world, me);
  const tree = treeOf(s, index, me, parity, flying);
  let best: { cell: Cell; cost: number } | null = null;
  for (const d of doors) {
    if (dist(d.pos, me.pos) === 5)
      return {
        type: 'door',
        creatureId: me.id,
        doorId: d.id,
        note: `${me.name} ouvre la porte (${d.name}).`,
      };
    for (const n of index.def.cells) {
      if (!n.walkable || dist(n, d.pos) !== 5 || occupant(s, me.mapId, n, me.id)) continue;
      const cost = tree.costTo(n);
      if (Number.isFinite(cost) && (!best || cost < best.cost)) best = { cell: n, cost };
    }
    if (best) break;
  }
  if (!best) return null;
  const path = tree.pathTo(best.cell);
  if (!path || path.length < 2) return null;
  const cells = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
  const stride = splitStrides(
    cells,
    me.speedFeet,
    parity,
    (c) => !!occupant(s, me.mapId, c, me.id),
    flying,
  )?.[0];
  if (!stride) return null;
  return { type: 'stride', creatureId: me.id, path: stride, note: `${me.name} va vers la porte.` };
}

/**
 * Lot 12 : capacités propres des nouveaux monstres. Chant gobelin (une fois par tour, sur deux
 * ennemis à 30 ft qui n'en souffrent pas déjà) ; Vents affamés sur un ennemi à portée, pas au
 * contact (de préférence un lanceur de sorts, puis le plus proche).
 */
function planMonsterAbility(
  s: GameState,
  world: World,
  me: Creature,
  targets: Creature[],
): PlannedIntent | null {
  const combat = s.combat;
  if (!combat) return null;
  const t = templateOf(world, me);
  const foes = targets.filter((x) => !x.structure && !x.dead && x.side !== me.side);
  if (t.abilities.goblinSong && combat.actionsLeft >= 1 && me.songRound !== combat.round) {
    const picks = foes
      .filter(
        (x) =>
          dist(me.pos, x.pos) <= 30 &&
          !(x.effects ?? []).some((e) => e.kind === 'goblinSong' || e.kind === 'songImmune'),
      )
      .sort((a, b) => dist(me.pos, a.pos) - dist(me.pos, b.pos) || a.id.localeCompare(b.id))
      .slice(0, 2);
    if (picks.length > 0)
      return {
        type: 'goblinSong',
        creatureId: me.id,
        targetIds: picks.map((x) => x.id),
        note: `${me.name} entonne un chant gobelin.`,
      };
  }
  // Souffle (géant du givre) : dès qu'il touche quelqu'un sans toucher les siens ; mieux vaut
  // deux cibles, mais une seule suffit en début de tour.
  const breath = t.abilities.breath;
  if (breath && combat.actionsLeft >= 2 && (me.breathReadyRound ?? 0) <= combat.round) {
    let best: { point: Pos; hits: Creature[] } | null = null;
    for (const d of DIRECTIONS) {
      const point = { x: me.pos.x + d.dx, y: me.pos.y + d.dy, layer: me.pos.layer };
      const cols = coneColumns(me.pos, point, breath.range);
      const inCone = s.creatures.filter(
        (x) =>
          x.id !== me.id &&
          !x.dead &&
          !x.structure &&
          x.mapId === me.mapId &&
          cols.some((k) => k.x === x.pos.x && k.y === x.pos.y) &&
          coverBetween(s, world, me, x) !== 'blocked',
      );
      if (inCone.some((x) => x.side === me.side)) continue;
      if (inCone.length > 0 && (!best || inCone.length > best.hits.length))
        best = { point, hits: inCone };
    }
    if (best)
      return {
        type: 'breath',
        creatureId: me.id,
        point: best.point,
        note: `${me.name} souffle sur ${best.hits.map((x) => x.name).join(', ')}.`,
      };
  }
  const winds = t.abilities.hungryWinds;
  if (winds && combat.actionsLeft >= 2) {
    const pick = foes
      .filter(
        (x) =>
          dist(me.pos, x.pos) <= winds.range &&
          !inMeleeReach(world, me, x) &&
          sees(s, world, me, x) > 0,
      )
      .sort(
        (a, b) =>
          Number(!templateOf(world, a).spellcasting) - Number(!templateOf(world, b).spellcasting) ||
          dist(me.pos, a.pos) - dist(me.pos, b.pos) ||
          a.id.localeCompare(b.id),
      )[0];
    if (pick)
      return {
        type: 'hungryWinds',
        creatureId: me.id,
        targetId: pick.id,
        note: `${me.name} déchaîne des vents affamés sur ${pick.name}.`,
      };
  }
  return null;
}

function targetRank(c: Creature): number {
  if (c.structure === 'heart') return 0;
  return c.structure ? 2 : 1;
}

/** Mode Challenger : les ennemis choisissent leurs cibles, se placent et se dispersent. */
const cunning = (s: GameState, me: Creature): boolean => me.side === 'enemy' && isChallenger(s);

/** Part de la vie de la cible que ce coup emporte en moyenne : 1, elle a toutes chances de tomber. */
function threatOf(s: GameState, world: World, me: Creature, target: Creature, weaponId?: string) {
  if (!weaponId) return 0;
  const ev = evaluateStrike(s, world, me, target, weaponId);
  return (hitChance(ev) * ev.averageHit) / Math.max(1, target.hp + target.tempHp);
}

/** Alliés trop près de cette case : une seule zone les prendrait tous. */
function crowdAt(s: GameState, me: Creature, cell: Pos): number {
  return s.creatures.filter(
    (c) =>
      c.id !== me.id &&
      c.side === me.side &&
      !c.dead &&
      !c.structure &&
      c.mapId === me.mapId &&
      dist(c.pos, cell) <= 5,
  ).length;
}

/**
 * Un archer : au premier geste du tour, un pas hors d'atteinte de qui le serre (s'il voit encore
 * quelqu'un de là) ; puis il tire. Rien en vue : comme les autres, il s'approche.
 */
function planArcher(
  s: GameState,
  world: World,
  me: Creature,
  targets: readonly Creature[],
): PlannedIntent | null {
  const bow = attacksOf(world, me).find((a) => weaponById(a.weaponId).kind === 'ranged');
  const combat = s.combat;
  if (!bow || !combat) return null;
  const prey = targets.filter((x) => !x.structure);
  const shots = (g: GameState, c: Creature): { target: Creature; ev: StrikeEvaluation }[] =>
    prey
      .map((x) => ({ target: x, ev: evaluateStrike(g, world, c, x, bow.weaponId) }))
      .filter((o) => o.ev.possible && hitChance(o.ev) >= AI_HIT_THRESHOLD);
  const pressed = (c: Creature): boolean =>
    prey.some((x) => canAct(x) && inMeleeReach(world, c, x));
  if (combat.actionsLeft >= 3 && pressed(me) && !immobilizedByEffect(me) && !me.restraint) {
    const index = mapOf(world, me);
    const from = index.cellAtPos(me.pos);
    for (const d of from ? DIRECTIONS : [])
      for (const cell of index.cellsAt(me.pos.x + d.dx, me.pos.y + d.dy)) {
        if (!from || !isValidStep(index, from, cell) || cell.terrain !== 'normal') continue;
        if (occupant(s, me.mapId, cell, me.id) || shunned(s, world, me, cell)) continue;
        const moved = withPos(s, me, cell);
        if (pressed(moved.c) || shots(moved.s, moved.c).length === 0) continue;
        return {
          type: 'step',
          creatureId: me.id,
          to: toPos(cell),
          note: `${me.name} s’écarte pour tirer.`,
        };
      }
  }
  if (cunning(s, me) && combat.actionsLeft === 1 && combat.attacksThisTurn >= 2) {
    const away = spreadStep(s, world, me);
    if (away) return away;
  }
  const best = pickPrey(s, world, me, shots(s, me), bow.weaponId);
  return best
    ? {
        type: 'strike',
        creatureId: me.id,
        targetId: best.target.id,
        weaponId: bow.weaponId,
        note: `${me.name} tire sur ${best.target.name} (${Math.round(hitChance(best.ev) * 100)} % de toucher).`,
      }
    : null;
}

/** Hallebardier : il s'arrête dès que sa lame atteint la cible. */
function stopShort(
  s: GameState,
  world: World,
  me: Creature,
  path: Pos[],
  target: Creature,
  weaponId: string,
): Pos[] {
  for (let i = 1; i < path.length - 1; i++) {
    const at = path[i];
    if (!at || occupant(s, me.mapId, at, me.id)) continue;
    const there = withPos(s, me, at);
    if (evaluateStrike(there.s, world, there.c, target, weaponId).possible)
      return path.slice(0, i + 1);
  }
  return path;
}

/** Porte-bouclier : rejoindre le héros, puis rester à son contact tant que personne n'est à portée. */
function planWard(
  s: GameState,
  world: World,
  me: Creature,
  targets: readonly Creature[],
): PlannedIntent | null {
  const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
  if (!hero || hero.dead || hero.mapId !== me.mapId) return null;
  if (targets.some((x) => !x.structure && inMeleeReach(world, me, x))) return null;
  if (inMeleeReach(world, me, hero)) {
    // Un ennemi tout proche : il va le chercher, il reviendra.
    if (targets.some((x) => !x.structure && dist(me.pos, x.pos) <= 15)) return null;
    return { type: 'endTurn', creatureId: me.id, note: `${me.name} couvre ${hero.name}.` };
  }
  const path = planApproach(s, world, me, [hero], Infinity)?.strides[0];
  return path
    ? { type: 'stride', creatureId: me.id, path, note: `${me.name} rejoint ${hero.name}.` }
    : null;
}

function planVolley(
  s: GameState,
  world: World,
  me: Creature,
  targets: readonly Creature[],
  weaponId: string,
): PlannedIntent | null {
  const combat = s.combat;
  if (!combat) return null;
  const seen = targets
    .filter((x) => !x.structure)
    .map((x) => ({ x, ev: evaluateStrike(s, world, me, x, weaponId, { penalty: -2 }) }))
    .filter((o) => o.ev.possible)
    .sort((a, b) => b.ev.expectedDamage - a.ev.expectedDamage);
  if (seen.length === 0) return null;
  if (!stanceProblem(world, me))
    return { type: 'stance', creatureId: me.id, note: `${me.name} se met en posture.` };
  const first = seen[0]?.x.id ?? '';
  const pair = [first, templateOf(world, me).abilities.tripleShot ? first : (seen[1]?.x.id ?? '')];
  if (
    combat.actionsLeft >= 2 &&
    combat.attacksThisTurn === 0 &&
    pair[1] &&
    !multishotProblem(s, world, me, weaponId, 2, pair)
  )
    return {
      type: 'multishot',
      creatureId: me.id,
      weaponId,
      targetIds: pair,
      note: `${me.name} tire deux flèches.`,
    };
  return null;
}

/** Bretteur : la botte s'il a le panache ; sinon Feinter pour l'avoir ; la parade en dernier. */
function planDuel(
  s: GameState,
  world: World,
  me: Creature,
  targets: readonly Creature[],
): PlannedIntent | null {
  const combat = s.combat;
  const weaponId = finisherWeapon(world, me);
  if (!combat || !weaponId || me.prone) return null;
  const near = targets.filter((x) => !x.structure && inMeleeReach(world, me, x));
  if (near.length === 0) return null;
  if (!finisherBlocked(s, world, me)) {
    const kinds = finishersOf(world, me);
    const best = near
      .map((x) => ({ x, ev: evaluateStrike(s, world, me, x, weaponId, { finisher: true }) }))
      .filter((o) => o.ev.possible)
      .map((o) => {
        const back = kinds.includes('impaling') ? behind(s, world, me, o.x) : null;
        const worth = Math.min(o.x.hp, o.ev.expectedDamage);
        return { ...o, back, worth: worth * (back ? 1.7 : 1) };
      })
      .sort((a, b) => b.worth - a.worth)[0];
    if (best) {
      const bled = best.x.persistent.some((p) => p.type === 'bleed');
      const kind = best.back
        ? 'impaling'
        : kinds.includes('bleeding') && !bled && best.x.hp > 1.5 * best.ev.averageHit
          ? 'bleeding'
          : 'confident';
      return {
        type: 'finisher',
        creatureId: me.id,
        targetId: best.x.id,
        kind,
        note: `${me.name} porte une botte à ${best.x.name}.`,
      };
    }
  }
  if (!hasPanache(me)) {
    const mark = near
      .map((x) => ({ x, ev: evaluateFeint(s, world, me, x) }))
      .filter((o) => o.ev.possible)
      .sort((a, b) => b.ev.success + b.ev.crit - (a.ev.success + a.ev.crit))[0];
    if (mark)
      return {
        type: 'feint',
        creatureId: me.id,
        targetId: mark.x.id,
        note: `${me.name} feinte ${mark.x.name}.`,
      };
  }
  if (combat.finisherDone && !parryBlocked(world, me))
    return { type: 'extravagantParry', creatureId: me.id, note: `${me.name} se met en garde.` };
  return null;
}

/** Moine : en posture dès qu'un ennemi approche, puis deux coups sur la cible la plus facile. */
function planMonk(
  s: GameState,
  world: World,
  me: Creature,
  targets: readonly Creature[],
): PlannedIntent | null {
  const combat = s.combat;
  const weaponId = bareHands(world, me);
  if (!combat || !weaponId || me.prone) return null;
  const foes = targets.filter((x) => !x.structure);
  if (
    templateOf(world, me).abilities.tigerStance &&
    !stanceProblem(world, me) &&
    combat.actionsLeft >= 2 &&
    foes.some((x) => dist(me.pos, x.pos) <= me.speedFeet)
  )
    return { type: 'stance', creatureId: me.id, note: `${me.name} prend la Posture du tigre.` };
  if (flurryBlocked(s, world, me)) return null;
  const best = foes
    .map((x) => ({ x, ev: evaluateStrike(s, world, me, x, weaponId) }))
    .filter((o) => o.ev.possible)
    .sort((a, b) => b.ev.expectedDamage - a.ev.expectedDamage)[0];
  return best
    ? {
        type: 'flurryOfBlows',
        creatureId: me.id,
        targetId: best.x.id,
        note: `${me.name} couvre ${best.x.name} de coups.`,
      }
    : null;
}

function planHurl(
  s: GameState,
  world: World,
  me: Creature,
  targets: readonly Creature[],
): PlannedIntent | null {
  const combat = s.combat;
  if (!combat || me.prone) return null;
  const foes = targets.filter((x) => !x.structure);
  // Au contact, il frappe avec sa lance.
  if (foes.some((x) => inMeleeReach(world, me, x))) return null;
  const shots = attacksOf(world, me)
    .filter((a) => weaponById(a.weaponId).thrown)
    .flatMap((a) => {
      const thrown = weaponById(a.weaponId).kind === 'melee';
      return foes.map((x) => ({
        x,
        weaponId: a.weaponId,
        thrown,
        ev: evaluateStrike(s, world, me, x, a.weaponId, thrown ? { thrown } : {}),
      }));
    })
    .filter((o) => o.ev.possible && hitChance(o.ev) >= AI_HIT_THRESHOLD)
    .sort((a, b) => b.ev.expectedDamage - a.ev.expectedDamage);
  const best = shots[0];
  if (best)
    return {
      type: 'strike',
      creatureId: me.id,
      targetId: best.x.id,
      weaponId: best.weaponId,
      ...(best.thrown ? { thrown: true } : {}),
      note: `${me.name} lance ${best.ev.weapon.name}.`,
    };
  const spare = me.inventory.find((i) => WEAPONS[i.itemId]?.thrown && !me.held.includes(i.itemId));
  const empty = !me.held.some((id) => WEAPONS[id]?.thrown);
  return spare && empty && foes.length > 0
    ? {
        type: 'wield',
        creatureId: me.id,
        itemId: spare.itemId,
        note: `${me.name} en reprend une.`,
      }
    : null;
}

/** Dernière action d'un ennemi rusé qui n'a rien de mieux : s'écarter des siens d'un pas. */
function spreadStep(s: GameState, world: World, me: Creature): PlannedIntent | null {
  const index = mapOf(world, me);
  const from = index.cellAtPos(me.pos);
  const here = crowdAt(s, me, me.pos);
  if (!from || here < 2 || me.prone || me.restraint || immobilizedByEffect(me)) return null;
  let best: { to: Pos; crowd: number } | null = null;
  for (const d of DIRECTIONS)
    for (const cell of index.cellsAt(me.pos.x + d.dx, me.pos.y + d.dy)) {
      if (!isValidStep(index, from, cell) || cell.terrain !== 'normal') continue;
      if (occupant(s, me.mapId, cell, me.id)) continue;
      const crowd = crowdAt(s, me, cell);
      if (crowd < (best?.crowd ?? here)) best = { to: toPos(cell), crowd };
    }
  return best
    ? { type: 'step', creatureId: me.id, to: best.to, note: `${me.name} s’écarte des siens.` }
    : null;
}

function flanksSomeone(s: GameState, world: World, c: Creature): boolean {
  return s.creatures.some(
    (t) => t.mapId === c.mapId && t.side !== c.side && canAct(t) && isFlankedBy(s, world, t, c),
  );
}

/** Case voisine où un pas met la créature en tenaille, ou null. */
export function flankingStep(s: GameState, world: World, c: Creature): Pos | null {
  const index = mapOf(world, c);
  const from = index.cellAtPos(c.pos);
  if (!from) return null;
  for (const d of DIRECTIONS) {
    for (const cell of index.cellsAt(c.pos.x + d.dx, c.pos.y + d.dy)) {
      if (
        !isValidStep(index, from, cell) ||
        cell.terrain !== 'normal' ||
        occupant(s, c.mapId, cell, c.id) ||
        shunned(s, world, c, cell)
      )
        continue;
      const moved = withPos(s, c, cell);
      if (flanksSomeone(moved.s, world, moved.c)) return toPos(cell);
    }
  }
  return null;
}

/** Pas de côté gobelin : seulement si le pas crée une prise en tenaille qui n'existait pas. */
export function chooseScuttleStep(s: GameState, world: World, g: Creature): Pos | null {
  if (flanksSomeone(s, world, g)) return null;
  return flankingStep(s, world, g);
}

/**
 * Découpe un chemin en actions Marcher : chacune va le plus loin possible sans dépasser la Vitesse,
 * et ne s'arrête jamais sur une case occupée (on peut traverser un allié, pas finir sur lui).
 */
export function splitStrides(
  cells: Cell[],
  speedFeet: number,
  startParity: 0 | 1,
  isOccupied: (cell: Cell) => boolean = () => false,
  /** Lot 12 : un volant ignore le terrain et ne s'arrête que sur une case praticable. */
  fly = false,
): Pos[][] | null {
  const out: Pos[][] = [];
  let start = 0;
  let parity = startParity;
  while (start < cells.length - 1) {
    let best = -1;
    let bestParity = parity;
    let feet = 0;
    let p = parity;
    for (let e = start + 1; e < cells.length; e++) {
      const pair = [cells[e - 1] as Cell, cells[e] as Cell];
      const step = fly ? flyPathCost(pair, p) : pathCost(pair, p);
      feet += step.feet;
      p = step.parity;
      if (feet > speedFeet) break;
      const stopOk = !isOccupied(cells[e] as Cell) && (!fly || (cells[e] as Cell).walkable);
      if (e === cells.length - 1 || stopOk) {
        best = e;
        bestParity = p;
      }
    }
    if (best < 0) return null;
    out.push(cells.slice(start, best + 1).map(toPos));
    start = best;
    parity = bestParity;
  }
  return out;
}

interface Approach {
  target: Creature;
  strides: Pos[][];
  flank: boolean;
  cost: number;
}

/** Meilleure case voisine d'une cible, atteignable en au plus `maxStrides` actions Marcher. */
function planApproach(
  s: GameState,
  world: World,
  me: Creature,
  targets: Creature[],
  maxStrides: number,
  /** Lot 7 : cases d'arrivée permises (un garde ne sort pas du fortin). */
  cellOk: (cell: Cell) => boolean = () => true,
): Approach | null {
  const combat = s.combat;
  const index = mapOf(world, me);
  const parity = combat?.diagonalParity ?? 0;
  const candidates: (Approach & { key: number })[] = [];
  const flying = flies(world, me);
  const tree = treeOf(s, index, me, parity, flying);
  for (const target of targets) {
    for (const d of DIRECTIONS) {
      for (const cell of index.cellsAt(target.pos.x + d.dx, target.pos.y + d.dy)) {
        if (!cell.walkable || !cellOk(cell) || occupant(s, me.mapId, cell, me.id)) continue;
        const moved = withPos(s, me, cell);
        if (!inMeleeReach(world, moved.c, target)) continue;
        const path = tree.pathTo(cell);
        if (!path || path.length < 2) continue;
        const cells = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
        const strides = splitStrides(
          cells,
          me.speedFeet,
          parity,
          (c) => !!occupant(s, me.mapId, c, me.id),
          flying,
        );
        if (!strides || strides.length > maxStrides) continue;
        candidates.push({
          target,
          strides,
          flank: isFlankedBy(moved.s, world, target, moved.c),
          cost: tree.costTo(cell),
          key: index.keyOf(cell),
        });
      }
    }
  }
  if (cunning(s, me)) {
    // La proie la plus facile d'abord ; puis la tenaille, puis la case la moins encombrée.
    const melee = attacksOf(world, me).find((a) => weaponById(a.weaponId).kind === 'melee');
    const worth = new Map(targets.map((x) => [x.id, preyWorth(s, world, me, x, melee?.weaponId)]));
    const crowd = new Map(candidates.map((c) => [c.key, crowdAt(s, me, endOf(c))]));
    const now = (c: Approach): number => (c.strides.length < (combat?.actionsLeft ?? 0) ? 0 : 1);
    return (
      candidates.sort(
        (a, b) =>
          targetRank(a.target) - targetRank(b.target) ||
          now(a) - now(b) ||
          (worth.get(b.target.id) ?? 0) - (worth.get(a.target.id) ?? 0) ||
          Number(b.flank) - Number(a.flank) ||
          a.strides.length - b.strides.length ||
          (crowd.get(a.key) ?? 0) - (crowd.get(b.key) ?? 0) ||
          a.cost - b.cost ||
          a.key - b.key,
      )[0] ?? null
    );
  }
  candidates.sort(
    (a, b) =>
      targetRank(a.target) - targetRank(b.target) ||
      hpRatio(world, a.target) - hpRatio(world, b.target) ||
      Number(b.flank) - Number(a.flank) ||
      a.strides.length - b.strides.length ||
      a.cost - b.cost ||
      a.target.id.localeCompare(b.target.id) ||
      a.key - b.key,
  );
  return candidates[0] ?? null;
}

const endOf = (a: Approach): Pos => {
  const last = a.strides[a.strides.length - 1];
  return last?.[last.length - 1] ?? a.target.pos;
};

/** Valeur d'une cible pour un ennemi rusé : ce qu'un coup lui ôte ; le magicien compte double. */
function preyWorth(
  s: GameState,
  world: World,
  me: Creature,
  target: Creature,
  weaponId: string | undefined,
): number {
  if (target.structure) return 0;
  // On compte comme au contact : la portée ne change ni la CA ni les PV.
  const near = { ...me, pos: { ...target.pos, x: target.pos.x + 1 } };
  const share = threatOf(s, world, near, target, weaponId);
  return Math.min(1, share) * (target.id === s.survival?.heroId ? 2 : 1);
}

function pickPrey<T extends { target: Creature }>(
  s: GameState,
  world: World,
  me: Creature,
  options: T[],
  weaponId: string,
): T | undefined {
  if (!cunning(s, me)) return pickTarget(world, me, options);
  return [...options].sort(
    (a, b) =>
      targetRank(a.target) - targetRank(b.target) ||
      preyScore(s, world, me, b.target, weaponId) - preyScore(s, world, me, a.target, weaponId) ||
      a.target.id.localeCompare(b.target.id),
  )[0];
}

const preyScore = (
  s: GameState,
  world: World,
  me: Creature,
  target: Creature,
  weaponId: string,
): number =>
  Math.min(1, threatOf(s, world, me, target, weaponId)) *
  (target.id === s.survival?.heroId ? 2 : 1);

function pickTarget<T extends { target: Creature }>(
  world: World,
  me: Creature,
  options: T[],
): T | undefined {
  return [...options].sort(
    (a, b) =>
      targetRank(a.target) - targetRank(b.target) ||
      hpRatio(world, a.target) - hpRatio(world, b.target) ||
      distanceFeet(me.pos, a.target.pos) - distanceFeet(me.pos, b.target.pos) ||
      a.target.id.localeCompare(b.target.id),
  )[0];
}

/** Lot 8, étape 3 : ouvrages que les coups de la créature entament ; sinon les moins solides. */
function breakableFirst(
  s: GameState,
  world: World,
  me: Creature,
  obstacles: Creature[],
): Creature[] {
  const melee = attacksOf(world, me).find((a) => weaponById(a.weaponId).kind === 'melee');
  if (!melee || obstacles.length === 0) return obstacles;
  const hardness = (o: Creature): number => templateOf(world, o).hardness ?? 0;
  const breakable = obstacles.filter(
    (o) => evaluateStrike(s, world, me, o, melee.weaponId).averageHit > hardness(o),
  );
  if (breakable.length > 0) return breakable;
  const min = Math.min(...obstacles.map(hardness));
  return obstacles.filter((o) => hardness(o) === min);
}

/**
 * Lot 8, étape 3 : un ouvrage à portée tombera-t-il en deux rounds de coups ? (sinon, mieux vaut
 * escalader).
 */
function quickBreach(s: GameState, world: World, me: Creature, obstacles: Creature[]): boolean {
  const melee = attacksOf(world, me).find((a) => weaponById(a.weaponId).kind === 'melee');
  if (!melee) return false;
  return obstacles.some((o) => {
    if (!inMeleeReach(world, me, o)) return false;
    const ev = evaluateStrike(s, world, me, o, melee.weaponId);
    const per = hitChance(ev) * Math.max(0, ev.averageHit - (templateOf(world, o).hardness ?? 0));
    return per * 6 >= o.hp;
  });
}

/**
 * Lot 8, étape 3 : poste de guet d'un défenseur (garde, magicien simulé) : la case en hauteur
 * (chemin de ronde, tour, toit du donjon) la plus proche de l'ennemi le plus proche.
 */
function planLookout(
  s: GameState,
  world: World,
  me: Creature,
  targets: Creature[],
): PlannedIntent | null {
  // Un ennemi dans l'enceinte : on le combat dans la cour (pas de guet).
  if (targets.some((x) => !x.structure && survivalMapOf(s).walls(x.pos))) return null;
  const foes = targets.filter((x) => !x.structure);
  if (foes.length === 0) return null;
  const index = mapOf(world, me);
  const nearest = (p: Pos): number => Math.min(...foes.map((f) => dist(p, f.pos)));
  const here = index.cellAtPos(me.pos);
  const high = (c: Cell): boolean =>
    c.z >= survivalMapOf(s).ground + 2 && survivalMapOf(s).inside(c);
  const combat = s.combat;
  const parity = combat?.diagonalParity ?? 0;
  const tree = shortestPathTree(index, me.pos, {
    isBlocked: (c) =>
      isEnemyCellFor(s, me, c) || !survivalMapOf(s).inside(c) || shunned(s, world, me, c),
    startParity: parity,
  });
  let best: { cell: Cell; d: number; cost: number } | null = null;
  for (const c of index.def.cells) {
    if (!c.walkable || !high(c) || occupant(s, me.mapId, c, me.id)) continue;
    const cost = samePos(c, me.pos) ? 0 : tree.costTo(c);
    if (!Number.isFinite(cost)) continue;
    const d = nearest(c);
    if (!best || d < best.d - 1e-6 || (Math.abs(d - best.d) < 1e-6 && cost < best.cost))
      best = { cell: c, d, cost };
  }
  if (!best || samePos(best.cell, me.pos)) return null;
  // Déjà en hauteur et presque aussi près : rester.
  if (here && high(here) && nearest(here) <= best.d + 10) return null;
  const path = tree.pathTo(best.cell);
  if (!path || path.length < 2) return null;
  const cells = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
  const strides = splitStrides(
    cells,
    me.speedFeet,
    parity,
    (c) => !!occupant(s, me.mapId, c, me.id),
  );
  const stride = strides?.[0];
  if (!stride) return null;
  return {
    type: 'stride',
    creatureId: me.id,
    path: stride,
    note: `${me.name} monte au créneau, face à l’ennemi.`,
  };
}

/** Chance de réussir un test d'Escalader de ce DD. */
function climbChance(world: World, me: Creature, dc: number): number {
  if (templateOf(world, me).climbSpeedFeet) return 1;
  return Math.max(0, Math.min(1, (athleticsOf(world, me) + 21 - dc) / 20));
}

/**
 * Lot 8, étape 3 : escalader la palissade pour entrer dans le fortin. Continuer une escalade
 * commencée ; sinon, si l'on a au moins 45 % de chances par action, aller au pied de la
 * palissade la plus proche (côté extérieur), puis grimper.
 */
function planClimb(s: GameState, world: World, me: Creature): PlannedIntent | null {
  if (!canClimb(world, me)) return null;
  const here = climbOptions(s, world, me).filter(
    (o) =>
      (o.kind === 'palisade' || o.kind === 'ladder' || o.kind === 'ledge') &&
      survivalMapOf(s).inside(o.to) &&
      !survivalMapOf(s).inside(me.pos),
  );
  if (me.climb) {
    const going = climbOptions(s, world, me).find((o) => me.climb && samePos(o.to, me.climb.to));
    if (going)
      return {
        type: 'climb',
        creatureId: me.id,
        to: going.to,
        note: `${me.name} continue d’escalader.`,
      };
  }
  // Étape D : une échelle dressée d'abord ; sinon, en dresser une s'il en reste.
  const up = here.find((o) => o.kind === 'ladder');
  if (up)
    return { type: 'climb', creatureId: me.id, to: up.to, note: `${me.name} monte à l’échelle.` };
  const spare = canOpenDoors(world, me) ? (s.survival?.siege?.ladders ?? 0) : 0;
  const wall =
    spare > 0
      ? here
          .filter((o) => o.kind === 'palisade')
          .map((o) =>
            s.creatures.find(
              (c) =>
                !c.dead &&
                (c.structure === 'palisade' || c.structure === 'gate') &&
                Math.abs(c.pos.x - me.pos.x) + Math.abs(c.pos.y - me.pos.y) === 1 &&
                Math.abs(c.pos.x - o.to.x) + Math.abs(c.pos.y - o.to.y) === 1,
            ),
          )
          .find((c) => !!c)
      : undefined;
  if (wall)
    return {
      type: 'raiseLadder',
      creatureId: me.id,
      structureId: wall.id,
      note: `${me.name} dresse une échelle.`,
    };
  const ladders = spare > 0 || (s.survival?.siege?.placed ?? []).length > 0;
  if (!ladders && climbChance(world, me, CLIMB_DC.palisade) < 0.45) return null;
  const first = here[0];
  if (first)
    return {
      type: 'climb',
      creatureId: me.id,
      to: first.to,
      note: `${me.name} escalade la palissade.`,
    };
  const combat = s.combat;
  const index = mapOf(world, me);
  const parity = combat?.diagonalParity ?? 0;
  const flying = flies(world, me);
  const tree = treeOf(s, index, me, parity, flying);
  const starts: { cell: Cell; cost: number }[] = [];
  for (const p of s.creatures) {
    if (p.mapId !== me.mapId || p.dead || (p.structure !== 'palisade' && p.structure !== 'gate'))
      continue;
    for (const d of DIRECTIONS) {
      if (d.dx !== 0 && d.dy !== 0) continue;
      const start = index.cellAt(p.pos.x - d.dx, p.pos.y - d.dy, 0);
      if (!start || !start.walkable || survivalMapOf(s).inside(start)) continue;
      if (!survivalMapOf(s).inside({ x: p.pos.x + d.dx, y: p.pos.y + d.dy })) continue;
      if (occupant(s, me.mapId, start, me.id)) continue;
      const cost = samePos(start, me.pos) ? 0 : tree.costTo(start);
      // Une échelle déjà dressée vaut un détour.
      if (Number.isFinite(cost))
        starts.push({ cell: start, cost: cost - (hasLadder(s, p.id) ? 25 : 0) });
    }
  }
  starts.sort((a, b) => a.cost - b.cost || a.cell.y - b.cell.y || a.cell.x - b.cell.x);
  for (const st of starts.slice(0, 6)) {
    const moved = withPos(s, me, st.cell);
    if (
      !climbOptions(moved.s, world, moved.c).some(
        (o) => (o.kind === 'palisade' || o.kind === 'ladder') && survivalMapOf(s).inside(o.to),
      )
    )
      continue;
    const path = tree.pathTo(st.cell);
    if (!path || path.length < 2) continue;
    const cells = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
    const strides = splitStrides(
      cells,
      me.speedFeet,
      parity,
      (c) => !!occupant(s, me.mapId, c, me.id),
      flying,
    );
    const stride = strides?.[0];
    if (!stride) continue;
    return {
      type: 'stride',
      creatureId: me.id,
      path: stride,
      note: `${me.name} va escalader la palissade.`,
    };
  }
  return null;
}

/** Grisk joué par l'ordinateur (simulations) : l'ombre dans le dos de sa cible, puis les dagues. */
function planShadow(s: GameState, world: World, me: Creature): PlannedIntent | null {
  const left = s.combat?.actionsLeft ?? 0;
  if (!hasKit(s, 'grisk') || left <= 0 || !canAct(me) || me.prone) return null;
  if (attacksOf(world, me).every((a) => a.weaponId !== 'dagger')) return null;
  const foes = s.creatures.filter(
    (c) =>
      c.side === 'enemy' &&
      !c.dead &&
      c.hp > 0 &&
      !c.structure &&
      c.mapId === me.mapId &&
      knowsWhere(detectionOf(s, world, me, c)),
  );
  const near = [...foes].sort((a, b) => dist(me.pos, a.pos) - dist(me.pos, b.pos)).slice(0, 8);
  const shots = near
    .map((c) => ({ c, ev: evaluateStrike(s, world, me, c, 'dagger', { thrown: true }) }))
    .filter((x) => x.ev.possible)
    .sort((a, b) => b.ev.expectedDamage - a.ev.expectedDamage);
  const best = shots[0];
  const free = shadeIsFree(s);
  if ((free || left >= 2) && !best?.ev.offGuard) {
    const index = mapOf(world, me);
    const spots = near.flatMap((c) =>
      DIRECTIONS.map((d) => index.cellAt(c.pos.x + d.dx, c.pos.y + d.dy, 0))
        .filter((x): x is Cell => !!x && !shadeProblem(s, world, me, x))
        .map((cell) => ({
          cell,
          n: foes.filter((f) => dist(cell, f.pos) <= 5).length,
          far: dist(me.pos, c.pos),
        })),
    );
    spots.sort((a, b) => a.n - b.n || a.far - b.far);
    const spot = spots[0];
    if (spot)
      return {
        type: 'shade',
        creatureId: me.id,
        to: { x: spot.cell.x, y: spot.cell.y, layer: spot.cell.layer },
        note: `${me.name} envoie son ombre.`,
      };
  }
  return best
    ? {
        type: 'strike',
        creatureId: me.id,
        targetId: best.c.id,
        weaponId: 'dagger',
        thrown: true,
        note: `${me.name} lance une dague.`,
      }
    : null;
}

/** La Couturière jouée par l'ordinateur (simulations) : un fil entre deux ennemis proches et solides. */
function planSewing(s: GameState, world: World, me: Creature): PlannedIntent | null {
  const left = s.combat?.actionsLeft ?? 0;
  const cost = sewCost(s);
  if (!hasKit(s, 'couturiere') || !canAct(me) || left < cost || (cost > 0 && left < 3)) return null;
  if ((s.combat?.threads ?? []).length >= maxThreads(s)) return null;
  const foes = s.creatures.filter((c) => !sewProblem(s, world, me, c));
  const pairs = foes.flatMap((a, i) =>
    foes
      .slice(i + 1)
      .filter((b) => dist(a.pos, b.pos) <= 10 && !sewProblem(s, world, me, b, [a.id]))
      .map((b) => ({ ids: [a.id, b.id], hp: Math.min(a.hp, b.hp) + (a.hp + b.hp) / 4 })),
  );
  const best = pairs.sort((x, y) => y.hp - x.hp)[0];
  if (!best) return null;
  if (threadEnds(s) > 2) {
    const third = foes.find((c) => !sewProblem(s, world, me, c, best.ids));
    if (third) best.ids.push(third.id);
  }
  return {
    type: 'sew',
    creatureId: me.id,
    targetIds: best.ids,
    note: `${me.name} coud deux ennemis ensemble.`,
  };
}

/** Cendre jouée par l'ordinateur (simulations) : le cœur bat dès qu'il touche assez de monde. */
function planBeat(s: GameState, world: World, me: Creature): PlannedIntent | null {
  const left = s.combat?.actionsLeft ?? 0;
  if (bearerOf(s)?.id !== me.id || left < 1 || !canAct(me) || beatProblem(s)) return null;
  const heart = heartOf(s);
  if (!heart || heart.hp < 20 + beatCost(s)) return null;
  const n = beatTargets(s, world).length;
  return n >= 2 || (n === 1 && left === 1)
    ? { type: 'heartbeat', creatureId: me.id, note: `Le cœur de ${me.name} bat.` }
    : null;
}

/** Décompte joué par l'ordinateur (simulations) : une main neuve quand la sienne ne vaut rien. */
function planDice(s: GameState, me: Creature): PlannedIntent | null {
  if (!canAct(me) || throwsLeft(s) < 1 || (s.combat?.actionsLeft ?? 0) < 2) return null;
  return Math.max(...(s.survival?.hand ?? [20])) >= 10
    ? null
    : { type: 'hand', creatureId: me.id, anew: true, note: `${me.name} rejette ses dés.` };
}

/** Prochaine intention du combattant actif. */
export function planNextAction(s: GameState, world: World): PlannedIntent {
  // L'état a pu changer depuis la dernière décision, même si c'est le même objet.
  treesFor = null;
  const me = s.creatures.find((c) => c.id === s.combat?.activeId);
  // Rogue Riders : sauter d'un char à l'autre, tenir les rênes, s'allumer.
  const onRoad = me && s.road ? planRoad(s, world, me) : null;
  if (onRoad) return onRoad;
  if (me && s.survival) {
    if (isEngine(world, me)) return planEngine(s, world, me);
    const job = inOmen(s, me.pos) ? null : (planLadder(s, me) ?? planCrew(s, world, me));
    if (job) return job;
  }
  const dagger = me && me.id === s.survival?.heroId ? planShadow(s, world, me) : null;
  if (dagger) return dagger;
  const own =
    me && me.id === s.survival?.heroId
      ? (planBeat(s, world, me) ?? planSewing(s, world, me) ?? planDice(s, me))
      : null;
  if (own) return own;
  const usual = planUsual(s, world);
  // Un servant reste à sa baliste, ou à son chaudron plein, tant que personne n'est entré.
  const engine =
    me?.npcAlly && s.survival && usual.type === 'stride' && !leaveBallista(s, me)
      ? enginePost(s, me)
      : null;
  // Ordre « tenir » (ou « baliste », une fois arrivé) : il ne quitte pas sa place.
  const held =
    !engine &&
    !!me?.npcAlly &&
    !!s.survival &&
    (me.guardOrder === 'hold' || (me.guardOrder === 'crew' && !!ballistaInReach(s, me))) &&
    (usual.type === 'stride' || usual.type === 'suddenCharge');
  const plan: PlannedIntent =
    me && (engine || held)
      ? {
          type: 'endTurn',
          creatureId: me.id,
          note: `${me.name} ${engine ? `reste ${engine}` : 'tient son poste'}.`,
        }
      : usual;
  // Zone annoncée par un boss : un défenseur mené par l'ordinateur en sort avec sa dernière action.
  if (me?.side === 'party' && (plan.type === 'endTurn' || s.combat?.actionsLeft === 1)) {
    const dodge = planDodge(s, world, me);
    if (dodge) return dodge;
  }
  if (plan.type !== 'endTurn' || !me || !isSortie(s) || (s.combat?.actionsLeft ?? 0) <= 0)
    return plan;
  return planSortie(s, world, me) ?? plan;
}

/**
 * Au-delà de ce round, qui n'a plus rien à faire marche vers l'adversaire le plus proche, vu ou non.
 * Sans cela, un combat pourrait ne jamais finir : une bête dehors et des gardes derrière leur porte
 * (survie), ou deux survivants qui se sont perdus de vue (campagne).
 */
export const SORTIE_ROUND = 20;

function isSortie(s: GameState): boolean {
  return (s.combat?.round ?? 0) > SORTIE_ROUND;
}

/** Aller à l'ennemi le plus proche, vu ou non ; une porte fermée sur le chemin : l'ouvrir. */
function planSortie(s: GameState, world: World, me: Creature): PlannedIntent | null {
  if (!canAct(me) || me.prone || me.restraint || immobilizedByEffect(me)) return null;
  const foes = s.creatures.filter(
    (c) => c.mapId === me.mapId && c.side !== me.side && !c.dead && c.hp > 0 && !c.structure,
  );
  if (foes.length === 0 || foes.some((x) => inMeleeReach(world, me, x))) return null;
  const path = planApproach(s, world, me, foes, Infinity)?.strides[0];
  if (path)
    return {
      type: 'stride',
      creatureId: me.id,
      path,
      note: `${me.name} part à la recherche de l’adversaire.`,
    };
  return planDoor(s, world, me);
}

/** Sortir de la zone qu'un boss va frapper (case libre la plus proche, sans quitter l'enceinte). */
function planDodge(s: GameState, world: World, me: Creature): PlannedIntent | null {
  if (!s.combat || s.combat.actionsLeft < 1 || !inOmen(s, me.pos) || !canAct(me)) return null;
  if (me.prone) return { type: 'stand', creatureId: me.id, note: `${me.name} se relève.` };
  if (me.restraint || immobilizedByEffect(me)) return null;
  const index = mapOf(world, me);
  const map = survivalMapOf(s);
  const home = map.inside(me.pos);
  const tree = treeOf(s, index, me, s.combat.diagonalParity, false);
  let best: { cell: Cell; cost: number } | null = null;
  for (const c of index.def.cells) {
    if (!c.walkable || inOmen(s, c) || occupant(s, me.mapId, c, me.id)) continue;
    if (home && !map.inside(c)) continue;
    const cost = tree.costTo(c);
    if (cost <= me.speedFeet && (!best || cost < best.cost)) best = { cell: c, cost };
  }
  const path = best ? tree.pathTo(best.cell) : null;
  if (!path || path.length < 2) return null;
  return { type: 'stride', creatureId: me.id, path, note: `${me.name} s’écarte de la zone.` };
}

/** Engins : le bélier va à l'ouvrage le plus proche et le frappe une fois ; la catapulte attend. */
function planEngine(s: GameState, world: World, me: Creature): PlannedIntent {
  const end: PlannedIntent = { type: 'endTurn', creatureId: me.id };
  const combat = s.combat;
  if (!combat || combat.actionsLeft <= 0 || templateOf(world, me).engine !== 'ram') return end;
  const works = s.creatures.filter(
    (c) =>
      c.mapId === me.mapId &&
      !c.dead &&
      !c.doorOpen &&
      (c.structure === 'gate' ||
        c.structure === 'door' ||
        c.structure === 'palisade' ||
        c.structure === 'barricade' ||
        c.structure === 'ballista' ||
        c.structure === 'cauldron'),
  );
  const near = works
    .filter((x) => inMeleeReach(world, me, x))
    // Une porte ou une barricade cède plus vite qu'une palissade.
    .sort((a, b) => (templateOf(world, a).hardness ?? 0) - (templateOf(world, b).hardness ?? 0));
  const target = near[0];
  if (target) {
    if (combat.attacksThisTurn >= 1)
      return { ...end, note: `${me.name} recule pour reprendre son élan.` };
    return {
      type: 'strike',
      creatureId: me.id,
      targetId: target.id,
      weaponId: 'belier',
      note: `${me.name} enfonce ${target.name}.`,
    };
  }
  const gates = works.filter((x) => x.structure !== 'palisade');
  for (const list of [gates, works]) {
    const path = planApproach(s, world, me, list, Infinity)?.strides[0];
    if (path) return { type: 'stride', creatureId: me.id, path, note: `${me.name} avance.` };
  }
  return end;
}

/** Un ennemi est entré, ou la vague s'éternise : on quitte la baliste pour aller au contact. */
function leaveBallista(s: GameState, me: Creature): boolean {
  const map = survivalMapOf(s);
  return (
    isSortie(s) ||
    s.creatures.some(
      (c) =>
        c.side === 'enemy' &&
        !c.dead &&
        c.hp > 0 &&
        !c.structure &&
        c.mapId === me.mapId &&
        map.walls(c.pos),
    )
  );
}

/** Engin que ce garde sert d'où il est, en clair, ou null. */
function enginePost(s: GameState, me: Creature): string | null {
  if (ballistaInReach(s, me)) return 'à la baliste';
  if (flamerInReach(s, me)) return 'au lance-flammes';
  const cauldron = cauldronInReach(s, me);
  if (cauldron && cauldronFull(cauldron)) return 'au chaudron';
  const work = leverInReach(s, me);
  const lever = work && leverReady(work) ? leverOf(s, work) : undefined;
  return lever ? `près de ${lever.the}` : null;
}

/** Garde : servir une baliste (tirer, recharger), ou aller à celle que personne ne sert. */
function planCrew(s: GameState, world: World, me: Creature): PlannedIntent | null {
  const combat = s.combat;
  if (!combat || !me.npcAlly || !canAct(me) || me.prone || me.restraint) return null;
  if (!canOpenDoors(world, me)) return null;
  const foes = s.creatures.filter(
    (c) => c.side === 'enemy' && !c.dead && c.hp > 0 && c.mapId === me.mapId && !c.structure,
  );
  const oil = planOil(s, world, me, foes);
  if (oil) return oil;
  const lever = planLever(s, me, foes);
  if (lever) return lever;
  if (foes.some((x) => inMeleeReach(world, me, x))) return null;
  const flame = planFlame(s, world, me, foes);
  if (flame) return flame;
  const b = ballistaInReach(s, me);
  if (b) {
    if (!ballistaLoaded(b))
      return combat.actionsLeft >= 1
        ? {
            type: 'reloadBallista',
            creatureId: me.id,
            ballistaId: b.id,
            note: `${me.name} recharge la baliste.`,
          }
        : null;
    if (combat.actionsLeft < 1 || engineSpent(s, b)) return null;
    const best = foes
      .map((target) => ({ target, ev: evaluateBallista(s, world, me, b, target) }))
      .filter((o) => o.ev.possible)
      // Un engin, puis la cible la plus solide.
      .sort(
        (x, y) =>
          Number(isEngine(world, y.target)) - Number(isEngine(world, x.target)) ||
          y.target.hp - x.target.hp,
      )[0];
    return best
      ? {
          type: 'fireBallista',
          creatureId: me.id,
          ballistaId: b.id,
          targetId: best.target.id,
          note: `${me.name} tire à la baliste sur ${best.target.name}.`,
        }
      : null;
  }
  const crewed = me.guardOrder === 'crew';
  if (me.guardOrder === 'hold' || me.guardOrder === 'charge') return null;
  if (combat.actionsLeft < 1 || (!crewed && leaveBallista(s, me))) return null;
  // Une baliste sans servant, à deux déplacements au plus : le garde le plus proche y va.
  for (const free of s.creatures) {
    if (free.structure !== 'ballista' || free.dead || free.mapId !== me.mapId) continue;
    const all = s.creatures.filter((c) => c.npcAlly && !c.dead && c.hp > 0);
    if (all.some((c) => dist(c.pos, free.pos) <= 5)) continue;
    // Ceux qui en ont reçu l'ordre d'abord, puis ceux qui n'en ont pas.
    const told = all.filter((c) => c.guardOrder === 'crew' && !ballistaInReach(s, c));
    const crew = told.length > 0 ? told : all.filter((c) => !c.guardOrder);
    const closest = [...crew].sort((x, y) => dist(x.pos, free.pos) - dist(y.pos, free.pos))[0];
    if (closest?.id !== me.id) continue;
    const path = planApproach(s, world, me, [free], crewed ? Infinity : 4)?.strides[0];
    if (path)
      return { type: 'stride', creatureId: me.id, path, note: `${me.name} court à la baliste.` };
  }
  return null;
}

/** Garde à côté du lance-flammes : au moins deux ennemis dans le cône, et aucun des siens. */
function planFlame(
  s: GameState,
  world: World,
  me: Creature,
  foes: readonly Creature[],
): PlannedIntent | null {
  const b = flamerInReach(s, me);
  const left = s.combat?.actionsLeft ?? 0;
  if (!b || left < 1) return null;
  if (!engineLoaded(b))
    return {
      type: 'reloadBallista',
      creatureId: me.id,
      ballistaId: b.id,
      note: `${me.name} recharge le lance-flammes.`,
    };
  if (engineSpent(s, b)) return null;
  const best = foes
    .filter((x) => dist(x.pos, b.pos) <= FLAMER_FEET)
    .map((x) => ({ x, ev: evaluateFlamer(s, world, b, x.pos) }))
    .filter(({ ev }) => ev.possible && ev.hit.every((c) => c.side === 'enemy'))
    .sort((p, q) => q.ev.hit.length - p.ev.hit.length)[0];
  return best && best.ev.hit.length >= 2
    ? {
        type: 'fireFlamer',
        creatureId: me.id,
        engineId: b.id,
        point: toPos(best.x.pos),
        note: `${me.name} ouvre le lance-flammes.`,
      }
    : null;
}

/** Garde à côté d'un chaudron plein : le verser sur deux ennemis, ou un gros, sans toucher d'allié. */
function planOil(
  s: GameState,
  world: World,
  me: Creature,
  foes: readonly Creature[],
): PlannedIntent | null {
  const b = cauldronInReach(s, me);
  if (!b || !cauldronFull(b) || (s.combat?.actionsLeft ?? 0) < 2) return null;
  // Les quatre coins de chaque ennemi repéré.
  const points = foes
    .filter((x) => knowsWhere(detectionOf(s, world, me, x)))
    .flatMap((x) =>
      [0, -1].flatMap((dx) =>
        [0, -1].map((dy) => ({ ...x.pos, x: x.pos.x + dx, y: x.pos.y + dy })),
      ),
    );
  const best = points
    .map((point) => ({ point, ev: evaluateOil(s, world, b, point) }))
    .filter(
      ({ ev }) =>
        ev.possible &&
        ev.hit.every((x) => x.side === 'enemy') &&
        (ev.hit.length >= 2 || ev.hit.some((x) => x.hp >= 25)),
    )
    .sort((x, y) => y.ev.hit.length - x.ev.hit.length)[0];
  return best
    ? {
        type: 'pourOil',
        creatureId: me.id,
        cauldronId: b.id,
        point: best.point,
        note: `${me.name} verse l’huile bouillante.`,
      }
    : null;
}

/** Garde à côté d'un mécanisme : le déclencher sur un tiers de la vague (deux ou trois ennemis), ou un gros. */
function planLever(s: GameState, me: Creature, foes: readonly Creature[]): PlannedIntent | null {
  const work = leverInReach(s, me);
  const lever = work && leverOf(s, work);
  if (!work || !lever || !leverReady(work) || (s.combat?.actionsLeft ?? 0) < 2) return null;
  const hit = leverHits(s, lever);
  const enough = Math.min(3, Math.max(2, Math.ceil(foes.length / 3)));
  if (hit.some((x) => x.side !== 'enemy')) return null;
  if (hit.length < enough && !hit.some((x) => x.hp >= 25)) return null;
  return {
    type: 'pullLever',
    creatureId: me.id,
    leverId: work.id,
    note: `${me.name} actionne ${lever.the}.`,
  };
}

/** Défenseur mené par l'ordinateur : renverser l'échelle voisine. */
function planLadder(s: GameState, me: Creature): PlannedIntent | null {
  if (!me.npcAlly || !canAct(me) || me.prone || (s.combat?.actionsLeft ?? 0) < 1) return null;
  const wall = ladderInReach(s, me);
  return wall
    ? {
        type: 'dropLadder',
        creatureId: me.id,
        structureId: wall.id,
        note: `${me.name} renverse l’échelle.`,
      }
    : null;
}

/**
 * Adversaires d'un ennemi. Un chasseur (Challenger) laisse le cœur aux briseurs : il traque le héros
 * blessé (moins de 60 % de ses PV), sinon le magicien, et se contente du reste s'il ne peut pas
 * l'atteindre.
 */
function huntersFoes(
  s: GameState,
  world: World,
  me: Creature,
  all: readonly Creature[],
): Creature[] {
  const foes = all.filter((c) => !c.structure || c.structure === 'heart');
  // Cendre porte le cœur : c'est elle que l'on poursuit, et personne d'autre, tant qu'on le peut.
  const bearer = me.side === 'enemy' ? foes.find((c) => c.id === bearerOf(s)?.id) : undefined;
  if (bearer) {
    const shoots =
      !!templateOf(world, me).spellcasting ||
      attacksOf(world, me).some((a) => weaponById(a.weaponId).kind === 'ranged');
    if (
      inMeleeReach(world, me, bearer) ||
      (shoots && sees(s, world, me, bearer) > 0) ||
      planApproach(s, world, me, [bearer], Infinity)
    )
      return [bearer];
  }
  if (me.role !== 'hunter') return foes;
  const bodies = foes.filter((c) => !c.structure);
  if (bodies.length === 0) return foes;
  // Un tireur ou un lanceur de sorts prend ce qu'il a en vue (le magicien compte double).
  if (
    templateOf(world, me).spellcasting ||
    attacksOf(world, me).some((a) => weaponById(a.weaponId).kind === 'ranged')
  )
    return bodies;
  const near = bodies.filter((c) => inMeleeReach(world, me, c));
  if (near.length > 0) return bodies;
  const heroes = bodies.filter((c) => isHero(c));
  const prey =
    heroes
      .filter((c) => hpRatio(world, c) < 0.6)
      .sort((a, b) => hpRatio(world, a) - hpRatio(world, b) || a.id.localeCompare(b.id))[0] ??
    heroes.find((c) => c.id === s.survival?.heroId);
  if (prey && planApproach(s, world, me, [prey], Infinity)) return [prey];
  return planApproach(s, world, me, bodies, Infinity) ? bodies : foes;
}

/** Round à partir duquel les ennemis sans adversaire proche marchent sur le cœur. */
export const MARCH_ROUND = 3;
const MARCH_FEET = 30;

/** Le cœur s'entend battre : dès le premier round, on marche sur celle qui le porte. */
function chaseHeart(
  s: GameState,
  world: World,
  me: Creature,
  bearer: Creature,
): PlannedIntent | null {
  if (bearer.dead || me.prone || me.restraint || immobilizedByEffect(me) || me.climb) return null;
  if (inMeleeReach(world, me, bearer)) return null;
  const attacks = attacksOf(world, me).map((a) => weaponById(a.weaponId));
  if (!attacks.some((w) => w.kind === 'melee')) return null;
  // Un tireur ou un lanceur de sorts qui l'a en vue s'arrête et tire.
  const shoots = !!templateOf(world, me).spellcasting || attacks.some((w) => w.kind === 'ranged');
  if (shoots && sees(s, world, me, bearer) > 0) return null;
  const first = planApproach(s, world, me, [bearer], Infinity)?.strides[0];
  return first
    ? { type: 'stride', creatureId: me.id, path: first, note: `${me.name} suit le bruit du cœur.` }
    : null;
}

function heartMarch(
  s: GameState,
  world: World,
  me: Creature,
  known: readonly Creature[],
): PlannedIntent | null {
  const combat = s.combat;
  if (!s.survival || !combat || me.side !== 'enemy') return null;
  const bearer = bearerOf(s);
  if (bearer) return chaseHeart(s, world, me, bearer);
  if (me.role === 'hunter' && !me.exposed) return null;
  // Un briseur (Challenger) n'attend pas : il va au cœur dès le premier round.
  if (me.role !== 'breaker' && !me.exposed && combat.round < MARCH_ROUND) return null;
  if (me.prone || me.restraint || immobilizedByEffect(me) || me.climb) return null;
  const heart = s.creatures.find((c) => c.id === s.survival?.heartId && !c.dead);
  if (!heart || heart.mapId !== me.mapId || inMeleeReach(world, me, heart)) return null;
  if (!attacksOf(world, me).some((a) => weaponById(a.weaponId).kind === 'melee')) return null;
  // Le dernier ennemi ne se laisse distraire que par qui le tient au contact.
  const bother = me.exposed ? 5 : MARCH_FEET;
  if (known.some((c) => !c.structure && dist(me.pos, c.pos) <= bother)) return null;
  const first = planApproach(s, world, me, [heart], Infinity)?.strides[0];
  return first
    ? { type: 'stride', creatureId: me.id, path: first, note: `${me.name} marche sur le cœur.` }
    : null;
}

function planUsual(s: GameState, world: World): PlannedIntent {
  const combat = s.combat;
  if (!combat) throw new Error('Aucun combat en cours.');
  const me = s.creatures.find((c) => c.id === combat.activeId);
  if (!me) throw new Error('Combattant actif introuvable.');
  const end: PlannedIntent = { type: 'endTurn', creatureId: me.id };
  if (combat.actionsLeft <= 0 || !canAct(me)) return end;
  // Les cibles endormies restent des cibles (elles sont même prises au dépourvu).
  const living = s.creatures.filter(
    (c) =>
      c.mapId === me.mapId &&
      c.side !== me.side &&
      !c.dead &&
      !c.unconscious &&
      c.hp > 0 &&
      // Vos gardes ne s'acharnent pas sur qui fuit ou se rend.
      !c.broken &&
      // Le Wagon couché : ils démontent d'abord, et ne s'en prennent aux rescapés qu'ensuite.
      !(me.side === 'enemy' && isRefugee(c) && combat.round < REFUGEE_ROUND) &&
      // Un brasero, un pont coupé ou un mécanisme n'est pas une cible.
      c.structure !== 'brazier' &&
      c.structure !== 'barrel' &&
      !isInert(c.structure),
  );
  // Lot 8, étape 2 : l'IA ne vise que ce qu'elle détecte (vue, ou ouïe : case connue).
  // Lot 12 : une porte ouverte n'est pas un obstacle ; fermée, on l'ouvre (planDoor) ou, sans
  // mains, on la brise comme la palissade.
  const all = living.filter(
    (c) => !c.doorOpen && (!!c.structure || knowsWhere(detectionOf(s, world, me, c))),
  );
  if (all.length === 0 && living.length > 0) {
    // Personne en vue ni à portée d'oreille : chercher autour de soi, une fois par tour.
    if (combat.actionsLeft >= turnActions(world, me, false) && !me.prone)
      return {
        type: 'seek',
        creatureId: me.id,
        point: { ...me.pos },
        note: `${me.name} cherche autour de lui.`,
      };
    return { ...end, note: `${me.name} guette, sans savoir où sont ses adversaires.` };
  }
  // À partir du 3e round, un ennemi qui n'a personne près de lui va droit au cœur : il ne traîne plus.
  const march = heartMarch(s, world, me, all);
  if (march) return march;
  // Lot 7 (survie) : les ouvrages (sauf le cœur) ne sont visés que si aucune autre cible n'est
  // accessible : il faut alors forcer le passage.
  const foes = huntersFoes(s, world, me, all);
  const obstacles = all.filter((c) => c.structure && c.structure !== 'heart');
  const foeReachable =
    obstacles.length === 0 ||
    foes.some((x) => inMeleeReach(world, me, x)) ||
    planApproach(s, world, me, foes, Infinity) !== null;
  // Lot 7 (survie) : un garde tient le fortin : il ne sort pas de la cour pour aller au contact
  // (il tire à l'arbalète sur ce qui est dehors).
  // Étape 4 : le magicien du mode survie joué par l'ordinateur (simulations) tient aussi le fortin.
  const holdFort =
    !!s.survival &&
    !s.road?.walk &&
    ((!!me.npcAlly && me.guardOrder !== 'charge') || me.id === s.survival.heroId) &&
    !isSortie(s);
  // Lot 8, étape 3 : pour forcer le passage, on vise d'abord ce que ses coups entament (la
  // Solidité de la palissade arrête les petites armes).
  // Lot 12 : adversaires hors d'atteinte derrière une porte fermée : aller l'ouvrir.
  if (!foeReachable && !holdFort && !me.prone && !me.restraint) {
    const door = planDoor(s, world, me);
    if (door) return door;
  }
  // Lot 12 : déjà dans l'enceinte, ses adversaires derrière la porte fermée du donjon : la briser.
  const shutDoors = obstacles.filter((o) => o.structure === 'door');
  const targets = foeReachable
    ? foes
    : survivalMapOf(s).walls(me.pos) && shutDoors.length > 0
      ? shutDoors
      : breakableFirst(s, world, me, obstacles);
  if (targets.length === 0) return { ...end, note: `${me.name} ne trouve aucune cible.` };
  const approachTargets = holdFort ? targets.filter((x) => survivalMapOf(s).walls(x.pos)) : targets;
  const cellOk = holdFort ? (cell: Cell): boolean => survivalMapOf(s).inside(cell) : undefined;
  const t = templateOf(world, me);
  const attacks = attacksOf(world, me);
  const melee = attacks.find((a) => weaponById(a.weaponId).kind === 'melee');
  const ranged = attacks.find((a) => weaponById(a.weaponId).kind === 'ranged');

  // 0. À terre : se relever d'abord. Un allié endormi au contact : le réveiller.
  if (me.prone) return { type: 'stand', creatureId: me.id, note: `${me.name} se relève.` };
  // Lot 7 : empoigné ou pris dans une toile, sans adversaire au contact : se libérer.
  if ((me.restraint || immobilizedByEffect(me)) && !targets.some((x) => inMeleeReach(world, me, x)))
    return { type: 'escape', creatureId: me.id, note: `${me.name} tente de se libérer.` };
  // Lot 7, étape 3 : nauséeux 2 (ou ralenti tant qu'il l'est) : vomir, en première action.
  const sick = sickenedOf(me);
  if (
    sick > 0 &&
    (sick >= 2 || (me.effects ?? []).some((e) => e.whileSickened)) &&
    combat.actionsLeft >= turnActions(world, me, false)
  )
    return { type: 'retch', creatureId: me.id, note: `${me.name} tente de se remettre (vomir).` };
  const sleeper = s.creatures.find(
    (c) => c.side === me.side && c.asleep && !c.dead && inMeleeReach(world, me, c),
  );
  if (sleeper)
    return {
      type: 'wake',
      creatureId: me.id,
      targetId: sleeper.id,
      note: `${me.name} secoue ${sleeper.name}.`,
    };

  // 0 ter (lot 8, étape 3) : pas de chemin vers l'adversaire : escalader la palissade si l'on
  // grimpe bien (ou continuer une escalade commencée).
  if (
    !holdFort &&
    (me.climb ||
      (!foeReachable && !survivalMapOf(s).walls(me.pos) && !quickBreach(s, world, me, targets)))
  ) {
    const climb = planClimb(s, world, me);
    if (climb) return climb;
  }

  // 0 bis (lot 7). Commandant orque : Cri de guerre en début de tour, un adversaire à 60 ft.
  if (
    t.abilities.battleCry &&
    combat.actionsLeft >= 3 &&
    me.battleCryBy !== me.id &&
    foes.some((x) => !x.structure && dist(me.pos, x.pos) <= 60)
  )
    return { type: 'battleCry', creatureId: me.id, note: `${me.name} galvanise ses troupes.` };

  // 0 bis. Lanceurs de sorts : soins, Bénédiction, zones, tours de magie.
  if (t.spellcasting) {
    const spell = planSpell(s, world, me, targets);
    if (spell) return spell;
  }
  // 0 bis bis (lot 12). Chant gobelin, puis Vents affamés de la harpie.
  const monster = planMonsterAbility(s, world, me, targets);
  if (monster) return monster;
  // 0 ter. Soutien : Médecine de guerre sur un allié mourant au contact.
  if (t.abilities.battleMedicine) {
    const patient = s.creatures.find(
      (c) =>
        c.side === me.side &&
        !c.dead &&
        c.hp === 0 &&
        !c.battleMedicineFrom.includes(me.id) &&
        inMeleeReach(world, me, c),
    );
    if (patient)
      return {
        type: 'battleMedicine',
        creatureId: me.id,
        targetId: patient.id,
        note: `${me.name} soigne ${patient.name} (Médecine de guerre).`,
      };
  }
  // 0 quater. Rôdeuse : désigner une proie, puis Tir du chasseur.
  if (t.abilities.huntPrey && ranged) {
    const prey = me.preyId ? targets.find((x) => x.id === me.preyId) : undefined;
    if (!prey && !targets.some((x) => inMeleeReach(world, me, x))) {
      const pick = pickTarget(
        world,
        me,
        targets
          .map((x) => ({ target: x, ev: evaluateStrike(s, world, me, x, ranged.weaponId) }))
          .filter((o) => o.ev.possible),
      );
      if (pick)
        return {
          type: 'huntPrey',
          creatureId: me.id,
          targetId: pick.target.id,
          note: `${me.name} choisit ${pick.target.name} comme proie.`,
        };
    }
    if (prey && t.abilities.huntedShot && !combat.flourishUsed) {
      const ev = evaluateStrike(s, world, me, prey, ranged.weaponId);
      if (
        ev.possible &&
        hitChance(ev) >= AI_HIT_THRESHOLD &&
        !targets.some((x) => inMeleeReach(world, me, x))
      )
        return {
          type: 'huntedShot',
          creatureId: me.id,
          weaponId: ranged.weaponId,
          note: `${me.name} tire deux flèches sur ${prey.name}.`,
        };
    }
  }
  // Archer du groupe (simulations) : sa posture, puis Double ou Triple tir.
  if (t.abilities.pointBlank && ranged) {
    const volley = planVolley(s, world, me, targets, ranged.weaponId);
    if (volley) return volley;
  }
  // Lanceur du groupe (simulations) : tout ce qu'il a en main, puis il en reprend.
  if (t.abilities.ragingThrower) {
    const hurl = planHurl(s, world, me, targets);
    if (hurl) return hurl;
  }

  // Boucliers spirituels (championne) : avec sa dernière action, si un ennemi est près d'un allié.
  if (combat.actionsLeft === 1 && canCast(world, me, 'spiritShields') && !me.shieldBroken) {
    const near = (a: Creature, b: Creature, ft: number): boolean =>
      a.mapId === b.mapId && dist(a.pos, b.pos) <= ft;
    const kept = s.creatures.filter(
      (c) => c.id !== me.id && c.side === me.side && !c.dead && !c.structure && near(c, me, 15),
    );
    if (targets.some((x) => !x.structure && kept.some((c) => near(c, x, 10))))
      return castIntent(me, 'spiritShields', 1, `${me.name} couvre ses alliés.`);
  }

  // 0 quinquies. Dernière action après deux attaques : lever son bouclier.
  if (
    combat.actionsLeft === 1 &&
    combat.attacksThisTurn >= 2 &&
    t.shieldId &&
    !me.shieldRaised &&
    !me.shieldBroken
  )
    return { type: 'raiseShield', creatureId: me.id, note: `${me.name} lève son bouclier.` };

  // 0 sexies. Un archer tire avant tout, et s'écarte de qui le serre.
  if (t.abilities.archer) {
    const shot = planArcher(s, world, me, targets);
    if (shot) return shot;
    // Il a déjà tiré : il ne court pas au contact avec ce qui lui reste d'actions.
    if (combat.attacksThisTurn > 0) return { ...end, note: `${me.name} encoche une flèche.` };
  }

  // Porte-bouclier sans ordre : au côté du héros, il attend ce qui vient à lui.
  if (t.abilities.guardParry && !me.guardOrder && s.survival) {
    const ward = planWard(s, world, me, targets);
    if (ward) return ward;
  }

  // Moine du groupe (simulations) : sa posture, puis le Déluge de coups.
  if (t.abilities.flurryOfBlows) {
    const blows = planMonk(s, world, me, targets);
    if (blows) return blows;
  }

  // Bretteur du groupe (simulations) : sa botte dès qu'il a le panache, puis une feinte, puis en garde.
  if (t.abilities.preciseStrike) {
    const flair = planDuel(s, world, me, targets);
    if (flair) return flair;
  }

  // 1. Corps à corps immédiat.
  // Hallebarde : à 10 ft, on frappe d'où l'on est.
  const long = (melee ? (weaponById(melee.weaponId).reach ?? 5) : 5) >= 10;
  if (melee) {
    const options = targets
      .filter((x) => inMeleeReach(world, me, x) || (long && inLongReach(world, me, x)))
      .map((x) => ({ target: x, ev: evaluateStrike(s, world, me, x, melee.weaponId) }))
      .filter((o) => o.ev.possible);
    if (options.length > 0) {
      const best = pickPrey(s, world, me, options, melee.weaponId);
      // Un ennemi rusé ne gâche pas sa dernière action sur une troisième attaque : il se place.
      if (cunning(s, me) && combat.actionsLeft === 1 && combat.attacksThisTurn >= 2) {
        const to = flanksSomeone(s, world, me) ? null : flankingStep(s, world, me);
        if (to)
          return {
            type: 'step',
            creatureId: me.id,
            to,
            note: `${me.name} se place en tenaille.`,
          };
      }
      if (best && hitChance(best.ev) >= AI_HIT_THRESHOLD) {
        return {
          type: 'strike',
          creatureId: me.id,
          targetId: best.target.id,
          weaponId: melee.weaponId,
          note: `${me.name} vise ${best.target.name} (${Math.round(hitChance(best.ev) * 100)} % de toucher).`,
        };
      }
      const flank = flankingStep(s, world, me);
      if (flank)
        return {
          type: 'step',
          creatureId: me.id,
          to: flank,
          note: `${me.name} se place en tenaille.`,
        };
      return { ...end, note: `${me.name} renonce : chance de toucher trop faible.` };
    }
  }

  // 2 bis. Charge soudaine : deux Marcher et une Frappe pour 2 actions.
  if (melee && t.abilities.suddenCharge && !combat.flourishUsed && combat.actionsLeft >= 2) {
    const plan = planApproach(s, world, me, approachTargets, 2, cellOk);
    if (plan && plan.strides.length === 2) {
      const path = plan.strides.flatMap((st, i) => (i === 0 ? st : st.slice(1)));
      return {
        type: 'suddenCharge',
        creatureId: me.id,
        path,
        targetId: plan.target.id,
        weaponId: melee.weaponId,
        note: `${me.name} charge ${plan.target.name}.`,
      };
    }
  }

  // 2. Se rapprocher pour frapper ce tour-ci (en gardant une action pour la Frappe).
  // La championne n'a qu'un sort de soin : elle va au contact comme une guerrière.
  const caster = !!t.spellcasting?.cantrips.length;
  if (melee && combat.actionsLeft >= 2 && !caster) {
    const plan = planApproach(s, world, me, approachTargets, combat.actionsLeft - 1, cellOk);
    const first = plan?.strides[0];
    if (plan && first) {
      return {
        type: 'stride',
        creatureId: me.id,
        path: long ? stopShort(s, world, me, first, plan.target, melee.weaponId) : first,
        note: `${me.name} fonce vers ${plan.target.name}${plan.flank ? ' pour le prendre en tenaille' : ''}.`,
      };
    }
  }

  // 3. Tir à distance (lot 7 : jamais sur un ouvrage ; arbalète à recharger : 2 actions).
  const canShoot = !!ranged && (!needsReload(me, ranged.weaponId) || combat.actionsLeft >= 2);
  if (ranged && canShoot) {
    // Rusé : après deux tirs, s'écarter vaut mieux qu'un troisième à −10.
    if (cunning(s, me) && combat.actionsLeft === 1 && combat.attacksThisTurn >= 2) {
      const away = spreadStep(s, world, me);
      if (away) return away;
    }
    // Lot 12 : une toile (sans dégâts) ne vise pas une cible déjà prise ou entravée.
    const webOnly = !!ranged.noDamage;
    const options = targets
      .filter((x) => !x.structure && !(webOnly && (x.restraint || immobilizedByEffect(x))))
      .map((x) => ({ target: x, ev: evaluateStrike(s, world, me, x, ranged.weaponId) }))
      .filter((o) => o.ev.possible && hitChance(o.ev) >= AI_HIT_THRESHOLD);
    const best = pickPrey(s, world, me, options, ranged.weaponId);
    if (best) {
      return {
        type: 'strike',
        creatureId: me.id,
        targetId: best.target.id,
        weaponId: ranged.weaponId,
        note: `${me.name} tire sur ${best.target.name} (${Math.round(hitChance(best.ev) * 100)} % de toucher).`,
      };
    }
  }

  // 3 bis (lot 8, étape 3) : défenseur du fortin : monter sur le chemin de ronde, une tour ou le
  // toit du donjon, du côté de l'ennemi, pour le voir et le viser par-dessus la palissade.
  if (holdFort) {
    const look = planLookout(s, world, me, targets);
    if (look) return look;
  }

  // 4. Se rapprocher de la cible la plus proche (un lanceur s'arrête à portée de ses sorts).
  if (caster) {
    // Lot 8 : seulement si une cible est en vue (sinon, il faut se rapprocher pour la voir).
    const inSight = targets.filter(
      (x) =>
        coverBetween(s, world, me, x) !== 'blocked' && knowsWhere(detectionOf(s, world, me, x)),
    );
    const near = inSight.reduce((m, x) => Math.min(m, dist(me.pos, x.pos)), Infinity);
    // Lot 12 : un lanceur ennemi qui n'a plus de sort utile (rien n'a été lancé ci-dessus) et qui
    // a une arme de corps à corps va au contact au lieu d'attendre.
    const meleeInstead = me.side === 'enemy' && !!melee;
    if (near <= 30 && !meleeInstead) {
      if (
        combat.actionsLeft === 1 &&
        spellAvailability(world, me, 'shield').source &&
        !me.shieldSpell &&
        !me.shieldSpellSpent
      )
        return {
          type: 'castSpell',
          creatureId: me.id,
          spellId: 'shield',
          actions: 1,
          note: `${me.name} lance Bouclier.`,
        };
      return { ...end, note: `${me.name} garde ses distances.` };
    }
  }
  const plan = planApproach(s, world, me, approachTargets, Infinity, cellOk);
  const first = plan?.strides[0];
  if (plan && first) {
    return {
      type: 'stride',
      creatureId: me.id,
      path: first,
      note: `${me.name} se rapproche de ${plan.target.name}.`,
    };
  }
  return { ...end, note: `${me.name} n’a rien d’utile à faire.` };
}

// ---------------------------------------------------------------------------
// Sorts (lanceurs du groupe dans les combats simulés ; aucun ennemi n'en lance au lot 2b)

function castIntent(
  me: Creature,
  spellId: string,
  actions: number,
  note: string,
  extra: { targetIds?: string[]; point?: Pos } = {},
): PlannedIntent {
  return { type: 'castSpell', creatureId: me.id, spellId, actions, ...extra, note };
}

function canCast(world: World, me: Creature, spellId: string): boolean {
  return spellAvailability(world, me, spellId).source !== null;
}

/** Meilleure zone (explosion ou cône) : le plus d'ennemis actifs, aucun allié. */
function bestArea(
  s: GameState,
  world: World,
  me: Creature,
  spellId: string,
  targets: Creature[],
  minEnemies: number,
  countSleeping: boolean,
): { point: Pos; hits: number } | null {
  const spell = spellById(spellId);
  const candidates: Pos[] = [];
  if (spell.targeting === 'cone' || spell.targeting === 'line') {
    for (const d of DIRECTIONS)
      candidates.push({ x: me.pos.x + d.dx, y: me.pos.y + d.dy, layer: 0 });
  } else {
    for (const tg of targets)
      for (const [dx, dy] of [
        [-1, -1],
        [0, -1],
        [-1, 0],
        [0, 0],
      ])
        candidates.push({ x: tg.pos.x + (dx ?? 0), y: tg.pos.y + (dy ?? 0), layer: 0 });
  }
  let best: { point: Pos; hits: number } | null = null;
  const seen = new Set<string>();
  for (const p of candidates) {
    const key = `${p.x},${p.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const r = resolveSpell(s, world, me, spellId, 2, [], p);
    if (!r.ok) continue;
    if (r.targets.some((x) => x.side === me.side)) continue;
    const hits = r.targets.filter((x) => x.side !== me.side && (countSleeping || !x.asleep)).length;
    if (hits >= minEnemies && (!best || hits > best.hits)) best = { point: p, hits };
  }
  return best;
}

function planSpell(
  s: GameState,
  world: World,
  me: Creature,
  targets: Creature[],
): PlannedIntent | null {
  const combat = s.combat;
  if (!combat) return null;
  const left = combat.actionsLeft;
  const allies = s.creatures.filter((c) => c.side === me.side && !c.dead && c.mapId === me.mapId);

  // Soins : un allié à 0 PV, puis un allié sous la moitié de ses PV.
  if (canCast(world, me, 'heal')) {
    const hurt = allies
      .filter((c) => c.hp === 0 || hpRatio(world, c) < 0.5)
      .sort((a, b) => a.hp - b.hp || a.id.localeCompare(b.id));
    for (const h of hurt) {
      if (left >= 2 && resolveSpell(s, world, me, 'heal', 2, [h.id]).ok)
        return castIntent(me, 'heal', 2, `${me.name} soigne ${h.name} à distance.`, {
          targetIds: [h.id],
        });
      if (resolveSpell(s, world, me, 'heal', 1, [h.id]).ok)
        return castIntent(me, 'heal', 1, `${me.name} soigne ${h.name} au contact.`, {
          targetIds: [h.id],
        });
    }
  }
  // Imposition des mains (champion) : au contact, un allié au sol ou sous la moitié de ses PV.
  if (canCast(world, me, 'layOnHands')) {
    const hurt = allies
      .filter((c) => !c.structure && (c.hp === 0 || hpRatio(world, c) < 0.5))
      .sort((a, b) => a.hp - b.hp || a.id.localeCompare(b.id))
      .find((h) => resolveSpell(s, world, me, 'layOnHands', 1, [h.id]).ok);
    if (hurt)
      return castIntent(me, 'layOnHands', 1, `${me.name} soigne ${hurt.name} de ses mains.`, {
        targetIds: [hurt.id],
      });
  }
  // Lot 11 : Apaisement (barde) : un allié à 0 PV ou sous la moitié de ses PV, à 30 ft.
  if (left >= 2 && canCast(world, me, 'soothe')) {
    const hurt = allies
      .filter((c) => !c.structure && (c.hp === 0 || hpRatio(world, c) < 0.5))
      .sort((a, b) => a.hp - b.hp || a.id.localeCompare(b.id))
      .find((h) => resolveSpell(s, world, me, 'soothe', 2, [h.id]).ok);
    if (hurt)
      return castIntent(me, 'soothe', 2, `${me.name} apaise ${hurt.name}.`, {
        targetIds: [hurt.id],
      });
  }
  // Chant funeste (1 action) : au moins deux ennemis à 30 ft, pas encore effrayés.
  if (canCast(world, me, 'dirgeOfDoom') && me.compositionRound !== combat.round && !me.dread) {
    const r = resolveSpell(s, world, me, 'dirgeOfDoom', 1);
    const calm = r.targets.filter((t) => t.side !== me.side && !t.structure && !t.frightened);
    if (r.ok && calm.length >= 2)
      return castIntent(me, 'dirgeOfDoom', 1, `${me.name} entonne le Chant funeste.`);
  }
  // Lot 11 : Hymne de courage (1 action) si au moins deux alliés n'en profitent pas encore.
  if (canCast(world, me, 'courageousAnthem') && me.compositionRound !== combat.round) {
    const r = resolveSpell(s, world, me, 'courageousAnthem', 1);
    const fresh = r.targets.filter(
      (t) => t.side === me.side && !t.structure && !hasEffect(t, 'anthem'),
    );
    if (r.ok && fresh.length >= 2)
      return castIntent(me, 'courageousAnthem', 1, `${me.name} entonne l’Hymne de courage.`);
  }
  const dying = allies.find((c) => c.dying > 0);
  if (dying && left >= 2 && resolveSpell(s, world, me, 'stabilize', 2, [dying.id]).ok)
    return castIntent(me, 'stabilize', 2, `${me.name} stabilise ${dying.name}.`, {
      targetIds: [dying.id],
    });

  // Bénédiction en début de combat si au moins 3 alliés sont dans l'émanation.
  if (left >= 2 && !me.bless && canCast(world, me, 'bless')) {
    const r = resolveSpell(s, world, me, 'bless', 2);
    if (r.ok && r.targets.length >= 3)
      return castIntent(me, 'bless', 2, `${me.name} bénit ${r.targets.length} alliés.`);
  }

  // Zones : Sommeil (3 ennemis éveillés), Souffle de feu, Graisse, Explosion caustique (2).
  if (left >= 2) {
    const areas: { id: string; min: number; sleeping: boolean }[] = [
      // Lot 7, étape 4 : Boule de feu et Vrilles sinistres (magicien du mode survie).
      { id: 'howlingBlizzard', min: 3, sleeping: true },
      { id: 'fireball', min: 3, sleeping: true },
      { id: 'howlingBlizzard', min: 2, sleeping: true },
      { id: 'weaponStorm', min: 2, sleeping: true },
      { id: 'sleep', min: 3, sleeping: false },
      { id: 'fireball', min: 2, sleeping: true },
      { id: 'grimTendrils', min: 2, sleeping: true },
      { id: 'breatheFire', min: 2, sleeping: true },
      // Lot 12 : Éclair (mage squelette).
      { id: 'lightningBolt', min: 2, sleeping: true },
      { id: 'grease', min: 3, sleeping: false },
      { id: 'causticBlast', min: 2, sleeping: true },
    ];
    for (const a of areas) {
      if (!canCast(world, me, a.id)) continue;
      const best = bestArea(s, world, me, a.id, targets, a.min, a.sleeping);
      if (best)
        return castIntent(
          me,
          a.id,
          2,
          `${me.name} lance ${spellById(a.id).name} sur ${best.hits} ennemis.`,
          {
            point: best.point,
          },
        );
    }
  }

  // Lot 7, étape 4 : sorts du magicien du mode survie sur l'ennemi le plus dangereux.
  if (left >= 2) {
    const strongest = [...targets]
      .filter((x) => !x.structure)
      .sort(
        (a, b) =>
          templateOf(world, b).level - templateOf(world, a).level ||
          b.hp - a.hp ||
          a.id.localeCompare(b.id),
      );
    const tryOn = (spellId: string, ok: (x: Creature) => boolean): PlannedIntent | null => {
      if (!canCast(world, me, spellId)) return null;
      const tg = strongest.find((x) => ok(x) && resolveSpell(s, world, me, spellId, 2, [x.id]).ok);
      return tg
        ? castIntent(
            me,
            spellId,
            2,
            `${me.name} lance ${spellById(spellId).name} sur ${tg.name}.`,
            {
              targetIds: [tg.id],
            },
          )
        : null;
    };
    const big = (x: Creature): boolean =>
      templateOf(world, x).level >= templateOf(world, me).level - 1;
    // Lot 11 : Volée de griffes (ensorceleur draconique) : deux ennemis à 10 ft l'un de l'autre.
    const flurry = (): PlannedIntent | null => {
      if (!canCast(world, me, 'flurryOfClaws')) return null;
      for (const x of strongest)
        for (const y of strongest) {
          if (x.id === y.id || dist(x.pos, y.pos) > 10) continue;
          if (resolveSpell(s, world, me, 'flurryOfClaws', 2, [x.id, y.id]).ok)
            return castIntent(
              me,
              'flurryOfClaws',
              2,
              `${me.name} lance Volée de griffes sur ${x.name} et ${y.name}.`,
              { targetIds: [x.id, y.id] },
            );
        }
      return null;
    };
    const plan =
      tryOn('impalingSpike', big) ??
      tryOn(
        'confusion',
        (x) =>
          big(x) && !isConfused(x) && !(templateOf(world, x).traits ?? []).includes('mindless'),
      ) ??
      tryOn('slow', (x) => big(x) && !(x.effects ?? []).some((e) => e.kind === 'slowed')) ??
      tryOn('vampiricFeast', () => true) ??
      tryOn(
        'fear',
        (x) =>
          big(x) && x.frightened === 0 && !(templateOf(world, x).traits ?? []).includes('mindless'),
      ) ??
      tryOn(
        'scrambleBody',
        (x) => big(x) && !(x.effects ?? []).some((e) => e.kind === 'sickened'),
      ) ??
      flurry() ??
      tryOn('tempestSurge', () => true) ??
      tryOn('acidGrip', big) ??
      tryOn('thunderstrike', () => true) ??
      tryOn('forceBarrage', () => true) ??
      tryOn('spiderSting', () => true) ??
      tryOn('gougingClaw', () => true) ??
      tryOn('voidWarp', () => true);
    if (plan) return plan;
  }

  // Tours de magie à cible : Arc électrique (2 cibles), puis attaques de sort.
  if (left >= 2) {
    if (canCast(world, me, 'electricArc')) {
      const inRange = [...targets]
        .filter((x) => resolveSpell(s, world, me, 'electricArc', 2, [x.id]).ok)
        .sort(
          (a, b) =>
            hpRatio(world, a) - hpRatio(world, b) ||
            dist(me.pos, a.pos) - dist(me.pos, b.pos) ||
            a.id.localeCompare(b.id),
        );
      if (inRange.length > 0) {
        const ids = inRange.slice(0, 2).map((x) => x.id);
        return castIntent(me, 'electricArc', 2, `${me.name} lance Arc électrique.`, {
          targetIds: ids,
        });
      }
    }
    // Lot 12 : Allumage, Liane entravante (gobelin pyro, mage squelette) : attaques de sort.
    for (const id of ['telekineticProjectile', 'divineLance', 'ignition', 'tangleVine']) {
      if (!canCast(world, me, id)) continue;
      const range = spellById(id).range;
      const options = targets
        .filter((x) => resolveSpell(s, world, me, id, 2, [x.id]).ok)
        .map((x) => ({ target: x, ev: evaluateSpellAttack(s, world, me, x, range) }))
        .filter(
          (o) =>
            o.ev.possible && o.ev.chances.success + o.ev.chances.critSuccess >= AI_HIT_THRESHOLD,
        );
      const best = pickTarget(world, me, options);
      if (best)
        return castIntent(
          me,
          id,
          2,
          `${me.name} lance ${spellById(id).name} sur ${best.target.name}.`,
          {
            targetIds: [best.target.id],
          },
        );
    }
  }
  // Lot 12 : Engelure (mage squelette) : Vigueur, sur l'ennemi le plus abîmé à portée.
  if (left >= 2 && canCast(world, me, 'frostbite')) {
    const tg = [...targets]
      .filter((x) => !x.structure && resolveSpell(s, world, me, 'frostbite', 2, [x.id]).ok)
      .sort((a, b) => hpRatio(world, a) - hpRatio(world, b) || a.id.localeCompare(b.id))[0];
    if (tg)
      return castIntent(me, 'frostbite', 2, `${me.name} lance Engelure sur ${tg.name}.`, {
        targetIds: [tg.id],
      });
  }
  // Une action restante : Trait de force, puis Bouclier.
  if (left === 1) {
    if (canCast(world, me, 'forceBolt')) {
      const tg = pickTarget(
        world,
        me,
        targets
          .filter((x) => resolveSpell(s, world, me, 'forceBolt', 1, [x.id]).ok)
          .map((x) => ({ target: x })),
      );
      if (tg)
        return castIntent(
          me,
          'forceBolt',
          1,
          `${me.name} lance Trait de force sur ${tg.target.name}.`,
          {
            targetIds: [tg.target.id],
          },
        );
    }
    if (canCast(world, me, 'shield') && !me.shieldSpell && !me.shieldSpellSpent)
      return castIntent(me, 'shield', 1, `${me.name} lance Bouclier.`);
  }
  return null;
}

/** Alias explicite pour les ennemis (cahier des charges). */
export const planNextEnemyAction = planNextAction;
