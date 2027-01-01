/**
 * Survie, étape D : engins de siège.
 *
 *  - Bélier (ennemi) : avance et frappe portes, palissades et barricades. Il ignore les défenseurs et
 *    le cœur (hypothèse : trop encombrant).
 *  - Échelles (ennemi) : dressée contre une palissade ou une porte (Interagir), une échelle permet de
 *    la franchir sans jet. Un défenseur à côté la renverse (Interagir) ; qui grimpait tombe.
 *  - Catapulte (ennemi) : immobile à son point d'arrivée. Aux rounds pairs, elle annonce une zone de
 *    10 ft ; au round suivant, le rocher tombe : Réflexes de base pour tous, ennemis compris, et
 *    dégâts doublés contre les ouvrages. Le cœur et ce qui est sous un toit sont à l'abri.
 *  - Baliste (joueur) : voir fireBallista.
 *  - Chaudron d'huile (joueur) : voir pourOil.
 *  - Réparer (joueur) : voir repairWork.
 *
 * Un engin ennemi sans plus aucun ennemi pour le servir est abandonné : il ne prolonge pas la vague.
 * Chiffres inspirés des armes de siège du GM Core, simplifiés pour une seule case : hypothèses.
 */
import { hasCard } from '../road/owned.ts';
import { isInert } from '../data/templates.ts';
import { bearerOf } from './heroPowers3.ts';
import { d20For } from './heroPowers2.ts';
import { DEGREE_LABELS, degreeChances, degreeOf } from '../rules/checks.ts';
import type { DegreeChances } from '../rules/checks.ts';
import { burstRadiusColumns } from '../rules/areas.ts';
import type { Column } from '../rules/areas.ts';
import { coverBetween, distanceFeet, zOf } from '../rules/geometry.ts';
import { hasPact, repairedHp } from '../survival/threats.ts';
import { EYE_FEET, sightGrid, sightLine } from '../vision/sight.ts';
import { CELL_FEET } from '../constants.ts';
import type { Pos } from '../grid/types.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { detectionOf, knowsWhere } from '../vision/detection.ts';
import { fallDamageAndProne } from './climb.ts';
import { maxHpOf } from './conditions.ts';
import { hasUpgrade, isChallenger } from '../survival/relics.ts';
import type { Ctx } from './core.ts';
import {
  adjustDamage,
  SAPPER_DAMAGE,
  applyDamage,
  countToll,
  canOpenDoors,
  defenseParts,
  fail,
  log,
  logAttack,
  offGuardReasons,
  passFlatCheck,
  rollDice,
  rollCheck,
  saveParts,
  sum,
  templateOf,
} from './core.ts';
import type { ModifierPart } from './core.ts';
import { basicSaveFactor } from './spells.ts';
import { pushCreature } from './summons.ts';

export const CATAPULT_DC = 18;
export const BALLISTA_RANGE = 120;
/** Marque « déchargée » (champ `unloaded` de la baliste). */
const EMPTY = 'baliste';

export function isEngine(world: World, c: Creature): boolean {
  return !!world.templates[c.templateId]?.engine;
}

// ---------------------------------------------------------------------------------------------
// Engins ennemis
// ---------------------------------------------------------------------------------------------

/** Avant chaque tour : plus personne pour servir les engins, ils sont abandonnés. */
export function abandonEngines(ctx: Ctx): void {
  const s = ctx.s;
  if (!s.survival) return;
  const foes = s.creatures.filter((c) => c.side === 'enemy' && !c.dead && !c.structure);
  const engines = foes.filter((c) => isEngine(ctx.world, c));
  if (engines.length === 0 || foes.some((c) => !isEngine(ctx.world, c) && c.hp > 0)) return;
  for (const c of engines) {
    c.dead = true;
    c.unconscious = true;
    c.hp = 0;
    ctx.events.push({ type: 'creatureDown', creatureId: c.id, dead: true });
    log(ctx, 'info', `${c.name} : plus personne pour le servir, l’engin est abandonné.`);
  }
}

/** Round à partir duquel les ouvrages s'usent. */
export const WEAR_ROUND = 30;

/**
 * Une vague ne peut pas s'éterniser : après le 30e round, portes, palissades et barricades perdent
 * 10 PV par round. Sinon, un ennemi trop faible pour les entamer et des défenseurs enfermés
 * derrière resteraient face à face sans fin.
 */
export function wearWorks(ctx: Ctx): void {
  const s = ctx.s;
  const round = s.combat?.round ?? 0;
  if (!s.survival || round <= WEAR_ROUND) return;
  const works = s.creatures.filter(
    (c) =>
      !c.dead &&
      (c.structure === 'gate' ||
        c.structure === 'palisade' ||
        c.structure === 'barricade' ||
        c.structure === 'door'),
  );
  if (works.length === 0) return;
  if (round === WEAR_ROUND + 1)
    log(ctx, 'turn', 'Le siège dure : les ouvrages cèdent peu à peu (10 PV par round).');
  ctx.quietDamage = true;
  for (const c of works)
    applyDamage(ctx, c, Math.min(10, c.hp) + (templateOf(ctx.world, c).hardness ?? 0) + 2, false);
  ctx.quietDamage = false;
}

/** Nouveau round : le rocher annoncé tombe, puis la catapulte vise ailleurs. */
export function catapultRound(ctx: Ctx): void {
  const s = ctx.s;
  const siege = s.survival?.siege;
  if (!siege) return;
  const shots = siege.shots ?? [];
  siege.shots = [];
  for (const shot of shots) {
    const engine = s.creatures.find((c) => c.id === shot.engineId);
    if (engine && !engine.dead) boulder(ctx, engine, shot.cells);
  }
  if ((s.combat?.round ?? 0) % 2 !== 0) return;
  for (const c of s.creatures)
    if (!c.dead && templateOf(ctx.world, c).engine === 'catapult') aim(ctx, c);
}

function aim(ctx: Ctx, engine: Creature): void {
  const s = ctx.s;
  const index = ctx.world.maps[engine.mapId];
  const siege = s.survival?.siege;
  if (!index || !siege) return;
  const works = s.creatures.filter(
    (c) =>
      c.mapId === engine.mapId &&
      !c.dead &&
      (c.structure === 'palisade' ||
        c.structure === 'gate' ||
        c.structure === 'barricade' ||
        c.structure === 'ballista' ||
        c.structure === 'cauldron'),
  );
  const people = s.creatures.filter(
    (c) => c.mapId === engine.mapId && c.side === 'party' && !c.structure && !c.dead && c.hp > 0,
  );
  // Une fois sur deux un ouvrage, sinon un défenseur.
  const pool = works.length > 0 && (people.length === 0 || ctx.dice.die(2) === 1) ? works : people;
  const target = pool[ctx.dice.die(Math.max(1, pool.length)) - 1];
  if (!target) return;
  const cells = burstRadiusColumns(target.pos, 10).filter((c) =>
    index.cellsAt(c.x, c.y).some((k) => k.walkable),
  );
  siege.shots = [...(siege.shots ?? []), { engineId: engine.id, cells }];
  const at: Pos = { ...target.pos };
  ctx.events.push({
    type: 'bossOmen',
    creatureId: engine.id,
    name: 'Tir de catapulte',
    text: 'Un rocher s’élève…',
    at,
  });
  log(
    ctx,
    'turn',
    `${engine.name} tire : le rocher tombera au début du prochain round (3d6, Réflexes DD ${CATAPULT_DC}, double contre les ouvrages).`,
  );
}

/** Sous un toit (une case praticable au-dessus) : à l'abri du rocher. */
function sheltered(ctx: Ctx, c: Creature): boolean {
  const index = ctx.world.maps[c.mapId];
  return c.pos.layer === 0 && !!index?.cellAt(c.pos.x, c.pos.y, 1)?.walkable;
}

function boulder(ctx: Ctx, engine: Creature, cells: readonly { x: number; y: number }[]): void {
  const s = ctx.s;
  const hit = s.creatures.filter(
    (c) =>
      c.mapId === engine.mapId &&
      !c.dead &&
      c.id !== engine.id &&
      c.structure !== 'heart' &&
      !isInert(c.structure) &&
      cells.some((k) => k.x === c.pos.x && k.y === c.pos.y) &&
      !sheltered(ctx, c),
  );
  ctx.events.push({
    type: 'bossZone',
    creatureId: engine.id,
    name: 'Tir de catapulte',
    damage: 'bludgeoning',
    cells: cells.map((c): Pos => ({ x: c.x, y: c.y, layer: 0 })),
  });
  const total = ctx.dice.dice(3, 6).reduce((a, b) => a + b, 0);
  log(
    ctx,
    'damage',
    `Le rocher tombe : 3d6 = ${total}${hit.length ? '' : ', personne n’est touché'}.`,
  );
  ctx.quietDamage = true;
  for (const c of hit) {
    if (c.structure) {
      const more = hasPact(s, 'sapeurs') ? SAPPER_DAMAGE : 0;
      applyDamage(ctx, c, total * 2 + more, false, 0, 'bludgeoning');
      continue;
    }
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), CATAPULT_DC, {
      label: 'Tir de catapulte',
      sourceId: engine.id,
    });
    const amount = Math.floor(total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'bludgeoning'), degree === 'critFailure');
  }
  ctx.quietDamage = false;
}

// ---------------------------------------------------------------------------------------------
// Échelles
// ---------------------------------------------------------------------------------------------

export function hasLadder(s: GameState, structureId: string): boolean {
  return !!s.survival?.siege?.placed?.includes(structureId);
}

/** Dresser une échelle contre l'ouvrage voisin (coût payé par l'appelant). */
export function raiseLadder(ctx: Ctx, c: Creature, structureId: string): void {
  const siege = ctx.s.survival?.siege;
  const wall = ctx.s.creatures.find((x) => x.id === structureId);
  if (!siege || siege.ladders < 1 || c.side !== 'enemy') fail('not_allowed', 'Pas d’échelle.');
  if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains.`);
  if (
    !wall ||
    wall.dead ||
    (wall.structure !== 'palisade' && wall.structure !== 'gate') ||
    wall.mapId !== c.mapId ||
    Math.abs(wall.pos.x - c.pos.x) + Math.abs(wall.pos.y - c.pos.y) !== 1 ||
    hasLadder(ctx.s, structureId)
  )
    fail('invalid_target', 'On dresse une échelle contre une palissade ou une porte voisine.');
  siege.ladders -= 1;
  siege.placed = [...(siege.placed ?? []), structureId];
  ctx.events.push({ type: 'ladder', structureId, creatureId: c.id, raised: true });
  log(ctx, 'info', `${c.name} dresse une échelle contre ${wall.name}.`);
}

/** Échelle qu'un défenseur peut renverser d'ici. */
export function ladderInReach(s: GameState, c: Creature): Creature | undefined {
  return s.creatures.find(
    (x) =>
      !x.dead &&
      x.mapId === c.mapId &&
      hasLadder(s, x.id) &&
      Math.max(Math.abs(x.pos.x - c.pos.x), Math.abs(x.pos.y - c.pos.y)) === 1,
  );
}

/** Renverser une échelle (coût payé par l'appelant) : qui grimpait par là tombe. */
export function dropLadder(ctx: Ctx, c: Creature, structureId: string): void {
  const s = ctx.s;
  const siege = s.survival?.siege;
  const wall = s.creatures.find((x) => x.id === structureId);
  if (!siege || !wall || c.side !== 'party' || !hasLadder(s, structureId))
    fail('invalid_target', 'Pas d’échelle ici.');
  if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains.`);
  if (Math.max(Math.abs(wall.pos.x - c.pos.x), Math.abs(wall.pos.y - c.pos.y)) !== 1)
    fail('out_of_range', 'Il faut être à côté de l’échelle.');
  siege.placed = (siege.placed ?? []).filter((id) => id !== structureId);
  ctx.events.push({ type: 'ladder', structureId, creatureId: c.id, raised: false });
  log(ctx, 'info', `${c.name} renverse l’échelle.`);
  for (const x of s.creatures) {
    if (!x.climb || x.dead || x.side !== 'enemy') continue;
    // La palissade est entre le grimpeur et sa case d'arrivée.
    const via =
      Math.abs(x.pos.x - wall.pos.x) + Math.abs(x.pos.y - wall.pos.y) === 1 &&
      Math.abs(x.climb.to.x - wall.pos.x) + Math.abs(x.climb.to.y - wall.pos.y) === 1;
    if (via) fallDamageAndProne(ctx, x);
  }
}

// ---------------------------------------------------------------------------------------------
// Baliste
// ---------------------------------------------------------------------------------------------

export function engineLoaded(b: Creature): boolean {
  return !(b.unloaded ?? []).includes(EMPTY);
}
export const ballistaLoaded = engineLoaded;

/** Un tir par engin et par round (Rémi, 28/12/2026) : le servir à plusieurs ne le presse pas. */
export const engineSpent = (s: GameState, b: Creature): boolean =>
  !!s.combat && b.firedRound === s.combat.round;
/** Carte « Seconde salve » : au premier round, la première flèche de chaque baliste ne compte pas. */
const freeShot = (s: GameState, b: Creature): boolean =>
  s.combat?.round === 1 && b.structure === 'ballista' && !b.twice && hasCard(s, 'salve');

/** Pourquoi cet engin ne peut pas tirer maintenant, ou undefined. */
export function engineProblem(s: GameState, b: Creature, name: string): string | undefined {
  if (engineSpent(s, b)) return `${name} a déjà tiré ce round.`;
  return engineLoaded(b) ? undefined : `${name} est à recharger.`;
}

/** Recharger un engin : trois actions Interagir, à plusieurs ou sur plusieurs tours (Rémi, 28/12/2026). */
export const RELOAD_ACTIONS = 3;
export const reloadActions = (s: GameState): number =>
  hasUpgrade(s, 'cliquet') || hasCard(s, 'cliquet') ? 1 : RELOAD_ACTIONS;
/** Ce qu'il reste à faire pour qu'il tire : 0 s'il est chargé. */
export const reloadLeft = (s: GameState, b: Creature): number =>
  engineLoaded(b) ? 0 : (b.winding ?? reloadActions(s));

export function spendEngine(ctx: Ctx, b: Creature): void {
  if (freeShot(ctx.s, b)) {
    b.twice = true;
    return;
  }
  if (ctx.s.combat) b.firedRound = ctx.s.combat.round;
  b.unloaded = [EMPTY];
  b.winding = reloadActions(ctx.s);
}

/** Baliste debout à portée de main. */
export function ballistaInReach(s: GameState, c: Creature): Creature | undefined {
  return s.creatures.find(
    (b) =>
      b.structure === 'ballista' &&
      !b.dead &&
      b.mapId === c.mapId &&
      distanceFeet(b.pos, c.pos) <= 5,
  );
}

export interface BallistaEvaluation {
  possible: boolean;
  reason?: string;
  modifier: number;
  dc: number;
  dcParts: ModifierPart[];
  chances: DegreeChances;
}

/** Tir de baliste : bonus 8 + niveau du servant (hypothèse), depuis la case de l'engin. */
export function evaluateBallista(
  s: GameState,
  world: World,
  user: Creature,
  b: Creature,
  target: Creature,
): BallistaEvaluation {
  const cover = coverBetween(s, world, b, target);
  const mate = templateOf(world, user);
  const modifier = 8 + mate.level + (hasCard(s, 'sifflet') ? 1 : 0) - (mate.worn ?? 0);
  const dcParts = defenseParts(world, target, cover, offGuardReasons(s, world, b, target, false));
  const dc = sum(dcParts);
  let reason: string | undefined;
  if (target.dead || target.id === user.id || target.id === b.id) reason = 'Cible impossible.';
  else if (distanceFeet(b.pos, target.pos) > BALLISTA_RANGE)
    reason = `${target.name} est à plus de ${BALLISTA_RANGE} ft.`;
  else if (cover === 'blocked') reason = `Pas de ligne de tir vers ${target.name}.`;
  else if (!knowsWhere(detectionOf(s, world, user, target))) reason = 'Cible non détectée.';
  return {
    possible: !reason,
    ...(reason ? { reason } : {}),
    modifier,
    dc,
    dcParts,
    chances: degreeChances(modifier, dc),
  };
}

function crewed(ctx: Ctx, c: Creature, ballistaId: string, any = false): Creature {
  const b = ctx.s.creatures.find(
    (x) => x.id === ballistaId && (x.structure === 'ballista' || (any && x.structure === 'flamer')),
  );
  if (!b || b.dead) fail('invalid_target', 'Pas de baliste.');
  if (b.mapId !== c.mapId || distanceFeet(b.pos, c.pos) > 5)
    fail('out_of_range', 'Il faut être à côté de l’engin.');
  if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains.`);
  return b;
}

/** Raison de refuser le tir, avant de payer les actions. */
export function checkBallista(
  ctx: Ctx,
  c: Creature,
  intent: Extract<Intent, { type: 'fireBallista' }>,
): { b: Creature; target: Creature } {
  const b = crewed(ctx, c, intent.ballistaId);
  const why = engineProblem(ctx.s, b, 'La baliste');
  if (why) fail('not_allowed', why);
  const target = ctx.s.creatures.find((x) => x.id === intent.targetId);
  if (!target) fail('invalid_target', 'Cible inconnue.');
  const ev = evaluateBallista(ctx.s, ctx.world, c, b, target);
  if (!ev.possible) fail('invalid_target', ev.reason ?? 'Tir impossible.');
  return { b, target };
}

/** Le trait part : 3d8 + 4 perforants ; critique : dégâts doublés et cible repoussée de 10 ft. */
export function fireBallista(ctx: Ctx, c: Creature, b: Creature, target: Creature): void {
  spendEngine(ctx, b);
  const ev = evaluateBallista(ctx.s, ctx.world, c, b, target);
  if (!passFlatCheck(ctx, c, target, detectionOf(ctx.s, ctx.world, c, target))) return;
  const natural = d20For(ctx, c, 'act');
  const total = natural + ev.modifier;
  const degree = degreeOf(total, ev.dc, natural);
  ctx.events.push({
    type: 'roll',
    creatureId: b.id,
    targetId: target.id,
    detail: { label: 'Baliste', natural, modifier: ev.modifier, total, dc: ev.dc, degree },
  });
  logAttack(
    ctx,
    c,
    target,
    'tire à la baliste sur',
    natural,
    [{ label: 'baliste', value: ev.modifier }],
    total,
    ev.dc,
    ev.dcParts,
    degree,
  );
  if (degree !== 'success' && degree !== 'critSuccess') return;
  const count =
    3 +
    Number(hasUpgrade(ctx.s, 'carreaux')) +
    Number(hasUpgrade(ctx.s, 'arbaletes')) +
    Number(hasCard(ctx.s, 'carreaux'));
  const rolls = ctx.dice.dice(count, 8);
  const crit = degree === 'critSuccess';
  const base = rolls.reduce((a, x) => a + x, 0) + 4;
  const amount = adjustDamage(ctx, target, crit ? base * 2 : base, 'piercing');
  log(
    ctx,
    'damage',
    `Baliste : ${count}d8 + 4 = ${base}${crit ? ' ×2' : ''} (${DEGREE_LABELS[degree]}).`,
  );
  countToll(ctx, 'ballista', target, () => {
    applyDamage(ctx, target, amount, crit);
    if (!target.dead) firebolt(ctx, target);
  });
  const now = ctx.s.creatures.find((x) => x.id === target.id);
  if (crit && now && !now.dead && !now.structure) pushCreature(ctx, b, now, 10);
}

/** Carte « Carreaux incendiaires » : le trait brûle ce qu'il touche. */
export function firebolt(ctx: Ctx, target: Creature): void {
  if (!hasCard(ctx.s, 'incendiaires')) return;
  const roll = rollDice(ctx, 1, 6);
  log(ctx, 'damage', `Carreau incendiaire : ${roll.text} = ${roll.total} de feu.`);
  applyDamage(ctx, target, adjustDamage(ctx, target, roll.total, 'fire'), false);
}

export function reloadBallista(ctx: Ctx, c: Creature, ballistaId: string): void {
  const b = crewed(ctx, c, ballistaId, true);
  if (engineLoaded(b)) fail('not_allowed', 'Déjà chargé.');
  const left = reloadLeft(ctx.s, b) - 1;
  const flamer = b.structure === 'flamer';
  const the = flamer ? 'le lance-flammes' : 'la baliste';
  if (left > 0) b.winding = left;
  else {
    b.unloaded = [];
    delete b.winding;
  }
  log(
    ctx,
    'info',
    left > 0
      ? `${c.name} recharge ${the} : encore ${left} action${left > 1 ? 's' : ''}.`
      : `${c.name} a rechargé ${the}.`,
  );
  ctx.events.push({
    type: 'conditionChanged',
    creatureId: b.id,
    text:
      left > 0
        ? `Recharge ${reloadActions(ctx.s) - left}/${reloadActions(ctx.s)}`
        : flamer
          ? 'Rechargé'
          : 'Rechargée',
  });
}

// ---------------------------------------------------------------------------------------------
// Chaudron d'huile bouillante
// ---------------------------------------------------------------------------------------------

export const OIL_DC = 18;
export const OIL_RANGE = 15;
export const OIL_DICE = 4;
const HALF = 'à-moitié';
/** Marque « vidé » (champ `unloaded` du chaudron) : rempli de nouveau après la vague. */
const POURED = 'huile';

export function cauldronFull(b: Creature): boolean {
  return !(b.unloaded ?? []).includes(POURED);
}

/** Chaudron debout à portée de main (un plein d'abord). */
export function cauldronInReach(s: GameState, c: Creature): Creature | undefined {
  const near = s.creatures.filter(
    (b) =>
      b.structure === 'cauldron' &&
      !b.dead &&
      b.mapId === c.mapId &&
      distanceFeet(b.pos, c.pos) <= 5,
  );
  return near.find(cauldronFull) ?? near[0];
}

export interface OilEvaluation {
  possible: boolean;
  reason?: string;
  cells: Column[];
  /** Tous ceux que l'huile touchera, vus ou non. */
  hit: Creature[];
}

/**
 * Verser l'huile autour d'un coin de case : une explosion de 5 ft, soit quatre cases. Elle passe
 * par-dessus portes et palissades, pas à travers un mur (hypothèse du jeu).
 */
export function evaluateOil(s: GameState, world: World, b: Creature, point: Pos): OilEvaluation {
  const index = world.maps[b.mapId];
  const cells = burstRadiusColumns(point, 5).filter((k) =>
    index?.cellsAt(k.x, k.y).some((c) => c.walkable),
  );
  const roofed = (c: Creature): boolean =>
    c.pos.layer === 0 && point.layer !== 0 && !!index?.cellAt(c.pos.x, c.pos.y, 1)?.walkable;
  const hit = s.creatures.filter(
    (c) =>
      c.mapId === b.mapId &&
      !c.dead &&
      !c.structure &&
      cells.some((k) => k.x === c.pos.x && k.y === c.pos.y) &&
      !roofed(c),
  );
  const z = index?.cellAtPos(point)?.z;
  let reason: string | undefined;
  if (!cauldronFull(b)) reason = 'Le chaudron est vide jusqu’à la prochaine vague.';
  else if (z === undefined || cells.length === 0) reason = 'Choisissez une case.';
  else if (distanceFeet(b.pos, point) > OIL_RANGE)
    reason = `Trop loin : ${OIL_RANGE} ft du chaudron au plus.`;
  else if (
    sightLine(
      sightGrid(null, world, b.mapId),
      b.pos,
      zOf(world, b) * CELL_FEET + EYE_FEET,
      point,
      z * CELL_FEET + EYE_FEET,
    ).blocked
  )
    reason = 'Un mur arrête l’huile.';
  return { possible: !reason, ...(reason ? { reason } : {}), cells, hit };
}

/** Raison de refuser, avant de payer les actions. */
export function checkOil(
  ctx: Ctx,
  c: Creature,
  intent: Extract<Intent, { type: 'pourOil' }>,
): Creature {
  const b = ctx.s.creatures.find((x) => x.id === intent.cauldronId && x.structure === 'cauldron');
  if (!b || b.dead) fail('invalid_target', 'Pas de chaudron.');
  if (b.mapId !== c.mapId || distanceFeet(b.pos, c.pos) > 5)
    fail('out_of_range', 'Il faut être à côté du chaudron.');
  if (!canOpenDoors(ctx.world, c)) fail('not_allowed', `${c.name} n’a pas de mains.`);
  const ev = evaluateOil(ctx.s, ctx.world, b, intent.point);
  if (!ev.possible) fail('invalid_target', ev.reason ?? 'Impossible.');
  return b;
}

/** L'huile tombe : 4d6 de feu, Réflexes de base, amis et ennemis. */
export function pourOil(ctx: Ctx, c: Creature, b: Creature, point: Pos): void {
  const { cells, hit } = evaluateOil(ctx.s, ctx.world, b, point);
  // Double fond : le premier versement ne vide que la moitié.
  b.unloaded =
    hasUpgrade(ctx.s, 'double-fond') && !(b.unloaded ?? []).includes(HALF) ? [HALF] : [POURED];
  ctx.events.push({
    type: 'bossZone',
    creatureId: b.id,
    name: 'Huile bouillante',
    damage: 'fire',
    cells: cells.map((k): Pos => ({ x: k.x, y: k.y, layer: point.layer })),
  });
  const total = ctx.dice.dice(OIL_DICE, 6).reduce((n, x) => n + x, 0);
  log(
    ctx,
    'damage',
    `${c.name} verse l’huile bouillante : ${OIL_DICE}d6 = ${total} de feu${hit.length ? '' : ', personne n’est touché'}.`,
  );
  ctx.quietDamage = true;
  for (const x of hit) {
    const degree = rollCheck(ctx, x, saveParts(ctx.world, x, 'reflex'), OIL_DC, {
      label: 'Huile bouillante',
      sourceId: b.id,
    });
    const amount = Math.floor(total * basicSaveFactor(degree));
    if (amount > 0)
      countToll(ctx, 'oil', x, () =>
        applyDamage(ctx, x, adjustDamage(ctx, x, amount, 'fire'), degree === 'critFailure'),
      );
  }
  ctx.quietDamage = false;
}

// ---------------------------------------------------------------------------------------------
// Réparer pendant la vague
// ---------------------------------------------------------------------------------------------

export const REPAIR_COST = 2;
export const REPAIR_HP = 15;

/** Ouvrages abîmés à portée de main, le cœur d'abord. */
export function repairsInReach(s: GameState, world: World, c: Creature): Creature[] {
  if (!s.survival?.works) return [];
  // Le cœur que porte Cendre se répare sur elle.
  const bearer = bearerOf(s);
  const at = (x: Creature): Creature =>
    bearer && x.id === (s.survival?.emberId ?? s.survival?.heartId) ? bearer : x;
  return s.creatures
    .filter(
      (x) =>
        !!x.structure &&
        !isInert(x.structure) &&
        !x.dead &&
        at(x).mapId === c.mapId &&
        distanceFeet(at(x).pos, c.pos) <= 5 &&
        x.hp < repairedHp(s, x.structure, maxHpOf(world, x)),
    )
    .sort((a, b) => Number(b.structure === 'heart') - Number(a.structure === 'heart'));
}

/**
 * Réparer (hypothèse du jeu : dans les règles, réparer prend 10 minutes) : 2 actions et 2 pièces de
 * construction rendent 15 PV au cœur ou à un ouvrage encore debout.
 */
export function repairProblem(s: GameState, world: World, c: Creature, id: string): string | null {
  const need = repairPrice(s, id).cost;
  if ((s.survival?.works?.points ?? 0) < need)
    return `Il faut ${need} pièce${need > 1 ? 's' : ''} de construction.`;
  if (!canOpenDoors(world, c)) return `${c.name} n’a pas de mains.`;
  return repairsInReach(s, world, c).some((x) => x.id === id)
    ? null
    : 'Rien à réparer à portée de main.';
}

/** Challenger : le cœur coûte une pièce par PV, même pendant la vague (15 PV au plus). */
export function repairPrice(s: GameState, id: string): { cost: number; perHp: boolean } {
  const perHp = isChallenger(s) && id === s.survival?.heartId;
  return { cost: perHp ? 1 : REPAIR_COST, perHp };
}

export function repairWork(ctx: Ctx, c: Creature, id: string): void {
  const s = ctx.s;
  const run = s.survival;
  const w = s.creatures.find((x) => x.id === id);
  if (!run?.works || !w) fail('invalid_target', 'Rien à réparer.');
  const max = repairedHp(s, w.structure, maxHpOf(ctx.world, w));
  const { perHp } = repairPrice(s, id);
  const gained = Math.min(REPAIR_HP, max - w.hp, perHp ? run.works.points : REPAIR_HP);
  run.works = { ...run.works, points: run.works.points - (perHp ? gained : REPAIR_COST) };
  w.hp += gained;
  ctx.events.push({ type: 'healed', creatureId: w.id, amount: gained });
  log(
    ctx,
    'info',
    `${c.name} répare ${w.name} : +${gained} PV (${run.works.points} pièces restantes).`,
  );
}
