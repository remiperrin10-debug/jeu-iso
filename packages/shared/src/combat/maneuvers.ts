/**
 * Lot 9, étape 1 : manœuvres d'Athlétisme et Feinter (Player Core p. 234-239).
 *
 *  - Croc-en-jambe (attaque) : Athlétisme contre le DD de Réflexes. Réussite : à terre ;
 *    réussite critique : à terre et 1d6 contondants ; échec critique : on tombe soi-même.
 *  - Saisir (attaque) : contre le DD de Vigueur. Réussite : empoigné jusqu'à la fin de son
 *    prochain tour (sauf si l'on se déplace ou si la cible s'échappe) ; réussite critique :
 *    entravé ; échec : une prise déjà en place cesse ; échec critique : la cible se libère et on
 *    tombe à terre (hypothèse : elle choisit de nous faire tomber plutôt que de nous empoigner).
 *  - Pousser (attaque) : contre le DD de Vigueur. Réussite : 5 ft ; réussite critique : 10 ft ;
 *    on peut suivre (Marcher de la même distance, dans la même direction) ; échec critique : on
 *    tombe.
 *  - Désarmer (attaque, entraîné) : contre le DD de Réflexes. Réussite : prise affaiblie (−2 aux
 *    attaques avec l'objet, +2 aux tentatives suivantes, jusqu'au début de son tour) ; réussite
 *    critique : l'arme tombe dans sa case ; échec critique : on est pris au dépourvu jusqu'au début
 *    de son prochain tour.
 *  - Feinter (mental, entraîné) : au corps à corps, Duperie contre le DD de Perception. Réussite :
 *    la cible est prise au dépourvu contre la prochaine attaque au corps à corps qu'on lui porte
 *    avant la fin du tour ; réussite critique : contre nos attaques au corps à corps jusqu'à la
 *    fin de notre prochain tour ; échec critique : on est pris au dépourvu contre ses attaques au
 *    corps à corps jusqu'à la fin de notre prochain tour.
 *  - Repositionner (attaque) : contre le DD de Vigueur. Réussite : on place la cible à 5 ft de là ;
 *    réussite critique : 10 ft ; toujours à portée de bras, jamais dans un piège ni dans le vide (il
 *    n'y a que Pousser pour cela, Player Core p. 422) ; échec critique : c'est elle qui nous déplace.
 *    Une main libre, ou la cible déjà empoignée.
 * Les manœuvres demandent une main libre, ou une arme qui a le trait correspondant (croc-en-jambe,
 * saisie, poussée, désarmement). Comme toute attaque, elles subissent le malus d'attaques
 * multiples (−4/−8 avec une arme agile) et le comptent. Hypothèses : pas de règle de taille (les
 * créatures du jeu sont petites ou moyennes) ; le bonus d'objet des runes de l'arme ne s'ajoute pas
 * encore au test.
 */
import { rawSkill } from '../data/wornOut.ts';
import { hasCard } from '../road/owned.ts';
import { wornSkillBonus } from '../data/worn.ts';
import { weaponById } from '../data/items.ts';
import type { WeaponTrait } from '../data/items.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import { handsToHold, handsUsed, usesHands } from '../inventory/hands.ts';
import type { Degree } from '../rules/checks.ts';
import { DEGREE_LABELS, degreeOf, isSuccess } from '../rules/checks.ts';
import { canAct, inMeleeReach, mapOf } from '../rules/geometry.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { isValidStep } from '../grid/neighbors.ts';
import type { Creature, GameState, Intent, ManeuverKind, World } from '../state/types.ts';
import { detectionOf, knowsWhere, perceptionDc } from '../vision/detection.ts';
import type { Ctx, ModifierPart } from './core.ts';
import { bravado } from './swashbuckler.ts';
import {
  applyDamage,
  countAttack,
  fail,
  face,
  getCreature,
  log,
  occupant,
  passFlatCheck,
  rollCheck,
  rollDice,
  setProne,
  skillCheckParts,
  templateOf,
} from './core.ts';
import { trapAt } from './traps.ts';
import { addEffect } from './effects.ts';
import { pushCreature } from './summons.ts';

export const MANEUVER_LABELS: Readonly<Record<ManeuverKind, string>> = {
  trip: 'Croc-en-jambe',
  grapple: 'Saisir',
  shove: 'Pousser',
  disarm: 'Désarmer',
  reposition: 'Repositionner',
};

/** Le DD visé par la manœuvre. */
const MANEUVER_SAVE: Readonly<Record<ManeuverKind, 'reflex' | 'fortitude'>> = {
  trip: 'reflex',
  grapple: 'fortitude',
  shove: 'fortitude',
  disarm: 'reflex',
  reposition: 'fortitude',
};

const SAVE_LABELS = { reflex: 'Réflexes', fortitude: 'Vigueur' } as const;

/** Athlétisme (Force si la créature n'a pas la compétence), moins effrayé. */
function athleticsMod(world: World, c: Creature): number {
  const t = templateOf(world, c);
  // Lot 10, étape 4 : ceinture de levage : +1 d'objet.
  return (t.athletics ?? rawSkill(t, 'str')) + wornSkillBonus(c, 'athletics');
}

/** Une main libre ? Les créatures sans gestion des mains : oui, sauf les animaux. */
export function hasFreeHand(world: World, c: Creature): boolean {
  if (!usesHands(world, c)) return !(templateOf(world, c).traits ?? []).includes('animal');
  return handsUsed(world, c) < 2;
}

/** Arme tenue qui porte le trait de cette manœuvre. */
export function maneuverWeapon(world: World, c: Creature, kind: ManeuverKind): string | null {
  // Aucune arme n'a de trait pour Repositionner.
  if (kind === 'reposition') return null;
  const trait: WeaponTrait = kind;
  const held = usesHands(world, c) ? c.held : templateOf(world, c).attacks.map((a) => a.weaponId);
  for (const id of held) {
    try {
      if ((weaponById(id).traits ?? []).includes(trait)) return id;
    } catch {
      // Objet tenu qui n'est pas une arme (lanterne…).
    }
  }
  return null;
}

/** DD de la défense visée (10 + jet de sauvegarde, moins effrayé). */
function saveDc(world: World, target: Creature, save: 'reflex' | 'fortitude'): number {
  const t = templateOf(world, target);
  return 10 + t[save] - target.frightened;
}

export interface ManeuverEvaluation {
  possible: boolean;
  reason?: string;
  /** Arme utilisée (trait) ou null : main libre. */
  weaponId: string | null;
  parts: ModifierPart[];
  dc: number;
  /** Chances de réussite (critique comprise) et de réussite critique. */
  success: number;
  crit: number;
  flatDc: number;
}

/** Chances d'un d20 + mod contre un DD (le 20 naturel améliore, le 1 dégrade). */
export function d20Chances(mod: number, dc: number): { success: number; crit: number } {
  let success = 0;
  let crit = 0;
  for (let n = 1; n <= 20; n++) {
    const total = n + mod;
    let step = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
    if (n === 20) step = Math.min(3, step + 1);
    if (n === 1) step = Math.max(0, step - 1);
    if (step >= 2) success += 1;
    if (step === 3) crit += 1;
  }
  return { success: success / 20, crit: crit / 20 };
}

/** Évalue une manœuvre (sans rien lancer) : possible ? avec quoi ? quelles chances ? */
export function evaluateManeuver(
  s: GameState,
  world: World,
  c: Creature,
  kind: ManeuverKind,
  target: Creature,
  weaponId?: string,
): ManeuverEvaluation {
  const save = MANEUVER_SAVE[kind];
  const dc = saveDc(world, target, save);
  const no = (reason: string): ManeuverEvaluation => ({
    possible: false,
    reason,
    weaponId: null,
    parts: [],
    dc,
    success: 0,
    crit: 0,
    flatDc: 0,
  });
  if (target.structure || templateOf(world, target).engine)
    return no('On ne manœuvre pas un ouvrage.');
  if (target.side === c.side) return no('Seulement contre un adversaire.');
  if (s.combat?.finisherDone && s.combat.activeId === c.id)
    return no('Après une botte, plus d’attaque ce tour-ci.');
  if (!inMeleeReach(world, c, target)) return no(`${target.name} n’est pas au contact.`);
  if (c.restraint?.kind === 'restrained') return no(`${c.name} est entravé.`);
  const awareness = detectionOf(s, world, c, target);
  if (!knowsWhere(awareness)) return no('Cible introuvable (non détectée).');
  // Désarmer demande d'être entraîné en Athlétisme (hypothèse : un profil qui a la compétence).
  if (kind === 'disarm' && templateOf(world, c).athletics === undefined)
    return no('Désarmer demande d’être entraîné en Athlétisme.');
  if (kind === 'disarm' && !disarmableWeapon(world, target))
    return no(`${target.name} ne tient pas d’arme qu’on puisse lui arracher.`);
  let used: string | null = null;
  if (weaponId) {
    if (kind === 'reposition' || !(weaponById(weaponId).traits ?? []).includes(kind))
      return no(`${weaponById(weaponId).name} n’a pas le trait voulu.`);
    used = weaponId;
  } else if (
    !hasFreeHand(world, c) &&
    !(kind === 'shove' && templateOf(world, c).abilities.shoveArmed) &&
    !(kind === 'reposition' && target.restraint?.by === c.id)
  ) {
    used = maneuverWeapon(world, c, kind);
    if (!used)
      return no(
        kind === 'reposition'
          ? 'Il faut une main libre, ou tenir déjà la cible.'
          : `Il faut une main libre (ou une arme dotée du trait ${MANEUVER_LABELS[kind].toLowerCase()}).`,
      );
  }
  if (kind === 'reposition' && repositionCells(s, world, c, target).length === 0)
    return no(`Aucune case où mettre ${target.name}.`);
  const agile = used ? weaponById(used).agile : false;
  const parts = skillCheckParts(
    s,
    c,
    { label: 'Athlétisme', value: athleticsMod(world, c) },
    { attack: true, agile, strBased: true },
  );
  if (kind === 'disarm') {
    const g = gripBonus(target);
    if (g) parts.push({ label: 'prise affaiblie', value: g });
  }
  if (kind === 'shove' && c.side === 'party' && hasCard(s, 'epaule'))
    parts.push({ label: 'coup d’épaule', value: 2 });
  const mod = parts.reduce((n, p) => n + p.value, 0);
  const ch = d20Chances(mod, dc);
  return {
    possible: true,
    weaponId: used,
    parts,
    dc,
    success: ch.success,
    crit: ch.crit,
    flatDc: awareness === 'concealed' ? 5 : awareness === 'hidden' ? 11 : 0,
  };
}

/** Arme que la cible tient (et qu'on peut lui faire lâcher) : la première de ses attaques. */
export function disarmableWeapon(world: World, target: Creature): string | null {
  const held = usesHands(world, target)
    ? target.held
    : templateOf(world, target).attacks.map((a) => a.weaponId);
  for (const id of held) {
    let w;
    try {
      w = weaponById(id);
    } catch {
      continue;
    }
    if (w.natural && !w.group) continue;
    if (w.category === 'unarmed' && !w.group) continue;
    if (id === 'fist') continue;
    if ((target.dropped ?? []).some((d) => d.itemId === id)) continue;
    return id;
  }
  return null;
}

/** +2 aux tentatives de Désarmer après une prise affaiblie. */
function gripBonus(target: Creature): number {
  return (target.effects ?? []).some((e) => e.kind === 'grip') ? 2 : 0;
}

/** Assurance (Player Core p. 254) : 10 + maîtrise, rien d'autre, et pas de dé. */
export function assuredTotal(world: World, c: Creature): number | null {
  const t = templateOf(world, c);
  if (!t.abilities.assurance || t.athletics === undefined) return null;
  return 10 + t.athletics + (t.worn ?? 0) - t.attributes.str;
}

/** Une manœuvre d'Athlétisme (1 action, attaque). */
export function maneuver(ctx: Ctx, intent: Extract<Intent, { type: 'maneuver' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (combat.actionsLeft < 1) fail('no_actions_left', `${c.name} n’a plus d’action.`);
  const target = getCreature(ctx.s, intent.targetId);
  if (target.dead || target.mapId !== c.mapId) fail('invalid_target', 'Cible invalide.');
  const ev = evaluateManeuver(ctx.s, ctx.world, c, intent.kind, target, intent.weaponId);
  if (!ev.possible) fail('not_allowed', ev.reason ?? 'Manœuvre impossible.');
  combat.actionsLeft -= 1;
  face(c, target.pos);
  const aware = detectionOf(ctx.s, ctx.world, c, target);
  if (!passFlatCheck(ctx, c, target, aware)) {
    countAttack(ctx, c, target);
    return;
  }
  const spots = intent.kind === 'reposition' ? repositionCells(ctx.s, ctx.world, c, target) : [];
  const spot = spots.find((x) => samePos(x.to, intent.to ?? { x: -1, y: -1, layer: 0 }));
  if (intent.kind === 'reposition' && !spot)
    fail('invalid_step', 'Choisissez une case en surbrillance.');
  const label = MANEUVER_LABELS[intent.kind];
  const save = MANEUVER_SAVE[intent.kind];
  const sure = intent.assured ? assuredTotal(ctx.world, c) : null;
  let degree: Degree;
  if (sure !== null) {
    degree = degreeOf(sure, ev.dc, 10);
    log(
      ctx,
      'roll',
      `${c.name}, ${label} contre ${target.name} : Assurance, ${sure} contre DD ${ev.dc} → ${DEGREE_LABELS[degree]}.`,
    );
  } else
    degree = rollCheck(ctx, c, ev.parts, ev.dc, {
      label: `${label} contre ${target.name} (${SAVE_LABELS[save]})`,
      sourceId: target.id,
    });
  countAttack(ctx, c, target);
  switch (intent.kind) {
    case 'trip':
      return tripResult(ctx, c, target, degree);
    case 'grapple':
      return grappleResult(ctx, c, target, degree);
    case 'shove':
      return shoveResult(ctx, c, target, degree, !!intent.follow);
    case 'disarm':
      return disarmResult(ctx, c, target, degree);
    case 'reposition':
      return repositionResult(ctx, c, target, degree, spot?.path ?? []);
  }
}

/** Pousser sans dépenser d'action ni suivre (Déblayer) ; le compte des attaques revient à l'appelant. */
export function shoveOnce(ctx: Ctx, c: Creature, target: Creature): void {
  const ev = evaluateManeuver(ctx.s, ctx.world, c, 'shove', target);
  if (!ev.possible) return;
  const degree = rollCheck(ctx, c, ev.parts, ev.dc, {
    label: `Pousser contre ${target.name} (Vigueur)`,
    sourceId: target.id,
  });
  shoveResult(ctx, c, target, degree, false);
}

function tripResult(ctx: Ctx, c: Creature, target: Creature, degree: Degree): void {
  if (isSuccess(degree)) {
    if (!target.prone) setProne(ctx, target, 'renversé');
    if (degree === 'critSuccess') {
      const r = rollDice(ctx, 1, 6);
      log(ctx, 'damage', `${target.name} chute lourdement : ${r.text} contondants.`);
      applyDamage(ctx, target, r.total, false, 0, 'bludgeoning');
    }
    return;
  }
  if (degree === 'critFailure' && !c.prone) {
    setProne(ctx, c, 'perd l’équilibre');
    return;
  }
  log(ctx, 'info', `${target.name} reste debout (${DEGREE_LABELS[degree]}).`);
}

function grappleResult(ctx: Ctx, c: Creature, target: Creature, degree: Degree): void {
  const held = target.restraint?.by === c.id;
  if (isSuccess(degree)) {
    const kind = degree === 'critSuccess' ? 'restrained' : 'grabbed';
    target.restraint = {
      kind,
      by: c.id,
      dc: 10 + athleticsMod(ctx.world, c),
      endsAfterTurnOf: c.summon?.casterId ?? c.id,
      turnStarted: false,
    };
    ctx.events.push({
      type: 'conditionChanged',
      creatureId: target.id,
      text: kind === 'restrained' ? 'Entravé' : 'Empoigné',
    });
    log(
      ctx,
      'info',
      `${c.name} ${kind === 'restrained' ? 'immobilise complètement' : 'empoigne'} ${target.name} (${kind === 'restrained' ? 'entravé' : 'empoigné'} jusqu’à la fin de son prochain tour ; S’échapper : DD ${target.restraint.dc}).`,
    );
    return;
  }
  if (held) {
    target.restraint = null;
    ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Libéré' });
    log(ctx, 'info', `${target.name} se dégage de la prise de ${c.name}.`);
  } else log(ctx, 'info', `${target.name} échappe à la prise (${DEGREE_LABELS[degree]}).`);
  if (degree === 'critFailure' && !c.prone) setProne(ctx, c, 'est renversé par sa cible');
}

function shoveResult(ctx: Ctx, c: Creature, target: Creature, degree: Degree, follow: boolean) {
  if (isSuccess(degree)) {
    const before = toPos(target.pos);
    const feet = degree === 'critSuccess' ? 10 : 5;
    pushCreature(ctx, c, target, feet);
    const cells = Math.max(Math.abs(target.pos.x - before.x), Math.abs(target.pos.y - before.y));
    if (follow && cells > 0 && canAct(c) && !c.prone && !c.restraint)
      followShove(ctx, c, before, cells);
    return;
  }
  if (degree === 'critFailure' && !c.prone) {
    setProne(ctx, c, 'perd l’équilibre');
    return;
  }
  log(ctx, 'info', `${target.name} ne bouge pas (${DEGREE_LABELS[degree]}).`);
}

/**
 * Suivre la cible poussée : même direction, même distance (Player Core p. 236), en s'arrêtant
 * devant un obstacle ou une créature.
 */
function followShove(ctx: Ctx, c: Creature, from: Pos, cells: number): void {
  const index = mapOf(ctx.world, c);
  const dx = Math.sign(from.x - c.pos.x);
  const dy = Math.sign(from.y - c.pos.y);
  const path: Pos[] = [toPos(c.pos)];
  let cur = index.cellAtPos(c.pos);
  for (let i = 0; i < cells && cur; i++) {
    const at: Cell = cur;
    const next = index.cellsAt(at.x + dx, at.y + dy).find((n) => isValidStep(index, at, n));
    if (!next || occupant(ctx.s, c.mapId, next, c.id)) break;
    cur = next;
    path.push(toPos(next));
  }
  if (path.length < 2) return;
  c.pos = toPos(path[path.length - 1] ?? c.pos);
  ctx.events.push({
    type: 'moved',
    characterId: c.id,
    path,
    costFeet: (path.length - 1) * 5,
    strides: 1,
  });
  log(ctx, 'info', `${c.name} suit sa cible.`);
}

export interface RepositionSpot {
  to: Pos;
  /** De la case de la cible à celle-ci. */
  path: Pos[];
  /** À 10 ft : il faut une réussite critique, sinon la cible s'arrête en chemin. */
  far: boolean;
}

/** Où l'on peut mettre la cible : 10 ft au plus, toujours à portée de bras, et sans danger. */
export function repositionCells(
  s: GameState,
  world: World,
  c: Creature,
  target: Creature,
): RepositionSpot[] {
  const index = mapOf(world, target);
  const start = index.cellAtPos(target.pos);
  if (!start) return [];
  const safe = (from: Cell, n: Cell): boolean =>
    isValidStep(index, from, n) &&
    !occupant(s, target.mapId, n, target.id) &&
    !trapAt(s, target.mapId, n) &&
    inMeleeReach(world, c, { ...target, pos: toPos(n) });
  const next = (from: Cell): Cell[] =>
    [-1, 0, 1].flatMap((dx) =>
      [-1, 0, 1].flatMap((dy) =>
        dx || dy ? index.cellsAt(from.x + dx, from.y + dy).filter((n) => safe(from, n)) : [],
      ),
    );
  const out = new Map<number, RepositionSpot>();
  const first = next(start);
  for (const a of first)
    out.set(index.keyOf(a), { to: toPos(a), path: [toPos(start), toPos(a)], far: false });
  for (const a of first)
    for (const b of next(a)) {
      // Deux diagonales font 15 ft.
      const slant = (p: Cell, q: Cell): boolean => p.x !== q.x && p.y !== q.y;
      if (samePos(b, start) || out.has(index.keyOf(b)) || (slant(start, a) && slant(a, b)))
        continue;
      out.set(index.keyOf(b), {
        to: toPos(b),
        path: [toPos(start), toPos(a), toPos(b)],
        far: true,
      });
    }
  return [...out.values()];
}

function shift(ctx: Ctx, t: Creature, path: Pos[], by: string): void {
  const end = path[path.length - 1];
  if (!end || samePos(end, t.pos)) return;
  t.pos = { ...end };
  ctx.events.push({ type: 'pushed', creatureId: t.id, path });
  log(ctx, 'info', `${by} déplace ${t.name} de ${(path.length - 1) * 5} ft.`);
}

function repositionResult(
  ctx: Ctx,
  c: Creature,
  target: Creature,
  degree: Degree,
  path: Pos[],
): void {
  if (isSuccess(degree))
    return shift(ctx, target, degree === 'critSuccess' ? path : path.slice(0, 2), c.name);
  if (degree === 'critFailure' && canAct(target)) {
    // Elle choisit : loin de ceux qui pourraient l'aider, si elle peut.
    const friends = ctx.s.creatures.filter(
      (x) => x.side === c.side && x.id !== c.id && !x.dead && x.mapId === c.mapId,
    );
    const away = (p: Pos): number =>
      Math.min(99, ...friends.map((f) => Math.hypot(f.pos.x - p.x, f.pos.y - p.y)));
    const best = repositionCells(ctx.s, ctx.world, target, c)
      .filter((x) => !x.far)
      .sort((a, b) => away(b.to) - away(a.to))[0];
    if (best) return shift(ctx, c, best.path, target.name);
  }
  log(ctx, 'info', `${target.name} ne bouge pas (${DEGREE_LABELS[degree]}).`);
}

function disarmResult(ctx: Ctx, c: Creature, target: Creature, degree: Degree): void {
  const itemId = disarmableWeapon(ctx.world, target);
  const round = ctx.s.combat?.round ?? 1;
  const acted = ctx.s.combat?.acted.includes(target.id) ?? true;
  if (degree === 'critSuccess' && itemId) {
    target.dropped = [...(target.dropped ?? []), { itemId, pos: toPos(target.pos) }];
    target.held = target.held.filter((id) => id !== itemId);
    if (target.oneHanded) target.oneHanded = target.oneHanded.filter((id) => id !== itemId);
    takeOne(target, itemId);
    target.effects = (target.effects ?? []).filter(
      (e) => !(e.kind === 'grip' && e.itemId === itemId),
    );
    ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Désarmé' });
    log(
      ctx,
      'info',
      `${target.name} lâche ${weaponById(itemId).name}, qui tombe à ses pieds (Interagir pour la ramasser).`,
    );
    return;
  }
  if (degree === 'success' && itemId) {
    addEffect(ctx, target, {
      kind: 'grip',
      value: 2,
      label: 'Prise affaiblie',
      sourceId: target.id,
      endsRound: acted ? round + 1 : round,
      itemId,
    });
    log(ctx, 'info', `${target.name} tient mal ${weaponById(itemId).name} (−2 jusqu’à son tour).`);
    return;
  }
  if (degree === 'critFailure') {
    addEffect(ctx, c, {
      kind: 'offGuard',
      value: 1,
      label: 'Déséquilibré',
      sourceId: c.id,
      endsRound: round + 1,
    });
    log(ctx, 'info', `${c.name} perd l’équilibre : pris au dépourvu jusqu’à son prochain tour.`);
    return;
  }
  log(ctx, 'info', `${target.name} garde son arme (${DEGREE_LABELS[degree]}).`);
}

/** Feinter (1 action, mental) : Duperie contre la Perception. */
export function feint(ctx: Ctx, intent: Extract<Intent, { type: 'feint' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (combat.actionsLeft < 1) fail('no_actions_left', `${c.name} n’a plus d’action.`);
  const target = getCreature(ctx.s, intent.targetId);
  const ev = evaluateFeint(ctx.s, ctx.world, c, target);
  if (!ev.possible) fail('not_allowed', ev.reason ?? 'Feinte impossible.');
  combat.actionsLeft -= 1;
  face(c, target.pos);
  const aware = detectionOf(ctx.s, ctx.world, c, target);
  if (!passFlatCheck(ctx, c, target, aware)) return;
  const degree = rollCheck(ctx, c, ev.parts, ev.dc, {
    label: `Feinter ${target.name} (Perception)`,
    sourceId: target.id,
  });
  const round = combat.round;
  if (degree === 'critSuccess') {
    addEffect(ctx, target, {
      kind: 'offGuard',
      value: 1,
      label: `Feinte de ${c.name}`,
      sourceId: c.id,
      vs: c.id,
      meleeOnly: true,
      endsRound: round + 1,
      atTurnEnd: true,
    });
    log(
      ctx,
      'info',
      `${target.name} est pris au dépourvu face à ${c.name} jusqu’à la fin de son prochain tour.`,
    );
  } else if (degree === 'success') {
    addEffect(ctx, target, {
      kind: 'offGuard',
      value: 1,
      label: `Feinte de ${c.name}`,
      sourceId: c.id,
      vs: c.id,
      meleeOnly: true,
      endsRound: round,
      atTurnEnd: true,
      uses: 1,
    });
    log(
      ctx,
      'info',
      `${target.name} est pris au dépourvu contre la prochaine attaque de ${c.name} ce tour-ci.`,
    );
  } else if (degree === 'critFailure') {
    addEffect(ctx, c, {
      kind: 'offGuard',
      value: 1,
      label: 'Feinte ratée',
      sourceId: c.id,
      vs: target.id,
      meleeOnly: true,
      endsRound: round + 1,
      atTurnEnd: true,
    });
    log(ctx, 'info', `La feinte de ${c.name} se retourne contre lui.`);
  } else log(ctx, 'info', `${target.name} ne se laisse pas tromper.`);
  // Escrimeur : Feinter est une action de bravoure.
  bravado(ctx, c, degree);
}

/** Feinter : possible ? quelles chances ? */
export function evaluateFeint(
  s: GameState,
  world: World,
  c: Creature,
  target: Creature,
): {
  possible: boolean;
  reason?: string;
  parts: ModifierPart[];
  dc: number;
  success: number;
  crit: number;
} {
  const dc = perceptionDc(world, target);
  const no = (reason: string) => ({ possible: false, reason, parts: [], dc, success: 0, crit: 0 });
  if (target.structure) return no('On ne feinte pas un ouvrage.');
  if (target.side === c.side || target.dead) return no('Seulement contre un adversaire.');
  if (!inMeleeReach(world, c, target)) return no(`${target.name} n’est pas au contact.`);
  if (!knowsWhere(detectionOf(s, world, c, target))) return no('Cible introuvable (non détectée).');
  const t = templateOf(world, c);
  const deception = t.skills?.deception;
  if (deception === undefined && c.side === 'party')
    return no('Feinter demande d’être entraîné en Duperie.');
  const base = deception ?? rawSkill(t, 'cha');
  const parts = skillCheckParts(s, c, { label: 'Duperie', value: base });
  const style = t.abilities.bravadoBonus;
  if (style) parts.push({ label: 'combattant stylé', value: style });
  const mod = parts.reduce((n, p) => n + p.value, 0);
  const ch = d20Chances(mod, dc);
  return { possible: true, parts, dc, success: ch.success, crit: ch.crit };
}

/** Ramasser une arme tombée sur sa case (Interagir, 1 action). */
export function pickUp(ctx: Ctx, intent: Extract<Intent, { type: 'pickUp' }>): void {
  const combat = ctx.s.combat;
  const c = getCreature(ctx.s, intent.creatureId);
  const drop = (c.dropped ?? []).find((d) => d.itemId === intent.itemId);
  if (!drop) fail('not_allowed', `${c.name} n’a pas d’arme à ramasser.`);
  // À portée de main : sur sa case ou une case voisine (même étage).
  if (!withinReach(c.pos, drop.pos))
    fail('out_of_range', 'L’arme est trop loin : il faut être sur sa case ou juste à côté.');
  if (combat && !combat.outcome) {
    if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
    if (combat.actionsLeft < 1) fail('no_actions_left', `${c.name} n’a plus d’action.`);
    combat.actionsLeft -= 1;
  }
  c.dropped = (c.dropped ?? []).filter((d) => d !== drop);
  giveOne(c, drop.itemId);
  // En main s'il reste assez de mains libres, sinon dans le sac.
  const inHand =
    usesHands(ctx.world, c) &&
    !c.held.includes(drop.itemId) &&
    handsUsed(ctx.world, c) + handsToHold(drop.itemId) <= 2;
  if (inHand) c.held = [...c.held, drop.itemId];
  log(
    ctx,
    'info',
    `${c.name} ramasse ${weaponById(drop.itemId).name}${inHand ? '' : ' (dans son sac)'}.`,
  );
}

/** Lot 9, étape 3 : l'arme lancée quitte la main et tombe sur la case de la cible. */
export function throwAway(ctx: Ctx, c: Creature, itemId: string, at: Pos): void {
  const now = ctx.s.creatures.find((x) => x.id === c.id);
  if (!now || !usesHands(ctx.world, now)) return;
  now.held = now.held.filter((id) => id !== itemId);
  takeOne(now, itemId);
  now.dropped = [...(now.dropped ?? []), { itemId, pos: toPos(at) }];
}

/** Objet au sol à portée de main : même case ou case voisine, même étage. */
export function withinReach(a: Pos, b: Pos): boolean {
  return (
    Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1 && (a.layer ?? 0) === (b.layer ?? 0)
  );
}

/** Retire un exemplaire de l'objet du sac (il est au sol). */
function takeOne(c: Creature, itemId: string): void {
  const e = c.inventory.find((x) => x.itemId === itemId);
  if (!e) return;
  if (e.qty > 1) e.qty -= 1;
  else c.inventory = c.inventory.filter((x) => x !== e);
}

function giveOne(c: Creature, itemId: string): void {
  if (!usesHandsLike(c)) return;
  const e = c.inventory.find((x) => x.itemId === itemId);
  if (e) e.qty += 1;
  else c.inventory = [...c.inventory, { itemId, qty: 1 }];
}

function usesHandsLike(c: Creature): boolean {
  return c.side === 'party';
}

/** Fin du combat : chacun ramasse ce qu'il a lâché (hypothèse). */
export function recoverDropped(c: Creature): void {
  for (const d of c.dropped ?? []) {
    giveOne(c, d.itemId);
    if (c.side === 'party' && !c.held.includes(d.itemId) && c.held.length < 2)
      c.held = [...c.held, d.itemId];
  }
  delete c.dropped;
}
