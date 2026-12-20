/**
 * Lot 12 : capacités des nouveaux monstres (Monster Core, remaster ORC).
 *  - Chauve-souris géante (p. 40) : Battement d'ailes (réaction).
 *  - Harpie (p. 193) : aura de puanteur, Vents affamés.
 *  - Chantre de guerre gobelin (p. 175) : Chant gobelin.
 * Hypothèses (README, « Hypothèses retenues au lot 12 ») : la puanteur ne se teste qu'au début du
 * tour d'un ennemi de la harpie (pas en entrant dans l'aura) ; Vents affamés attire la cible sur la
 * case libre adjacente la plus proche d'elle, puis la harpie mord si la cible est à son contact.
 */
import type { Ctx } from './core.ts';
import {
  evaluateStrike,
  fail,
  getCreature,
  log,
  occupant,
  performStrike,
  rollCheck,
  saveParts,
  templateOf,
} from './core.ts';
import { addEffect } from './effects.ts';
import { requireActive, spend } from './actions.ts';
import { canAct, distanceFeet, inMeleeReach, mapOf } from '../rules/geometry.ts';
import { sees } from '../vision/view.ts';
import { DEGREE_LABELS, isSuccess } from '../rules/checks.ts';
import { isDeafened } from './flags.ts';
import type { Creature, Intent } from '../state/types.ts';
import type { Cell } from '../grid/types.ts';

/** Une minute : 10 rounds. */
const MINUTE = 10;

function sum(parts: readonly { value: number }[]): number {
  return parts.reduce((n, p) => n + p.value, 0);
}

/**
 * Battement d'ailes : un ennemi adjacent vient d'infliger des dégâts à la chauve-souris : une
 * Frappe d'aile contre lui, puis une contre un autre ennemi adjacent (réaction).
 */
export function wingThrash(ctx: Ctx, bat: Creature, trigger: Creature): void {
  const ability = templateOf(ctx.world, bat).abilities.wingThrash;
  const combat = ctx.s.combat;
  if (!ability || !combat || !combat.reactionAvailable[bat.id] || !canAct(bat)) return;
  if (trigger.side === bat.side || trigger.dead || !inMeleeReach(ctx.world, bat, trigger)) return;
  if (
    !evaluateStrike(ctx.s, ctx.world, bat, trigger, ability.weaponId, { reaction: true }).possible
  )
    return;
  combat.reactionAvailable[bat.id] = false;
  ctx.events.push({ type: 'reaction', creatureId: bat.id, name: 'Battement d’ailes' });
  log(ctx, 'info', `${bat.name} bat des ailes (réaction).`);
  performStrike(ctx, bat, trigger, ability.weaponId, { reaction: true });
  const other = ctx.s.creatures.find(
    (o) =>
      o.id !== trigger.id &&
      o.side !== bat.side &&
      !o.dead &&
      !o.structure &&
      o.mapId === bat.mapId &&
      inMeleeReach(ctx.world, bat, o) &&
      evaluateStrike(ctx.s, ctx.world, bat, o, ability.weaponId, { reaction: true }).possible,
  );
  const now = getCreature(ctx.s, bat.id);
  if (other && !now.dead) performStrike(ctx, now, other, ability.weaponId, { reaction: true });
}

/**
 * Aura de puanteur : au début de son tour, un ennemi d'une harpie à 30 ft (ou moins) fait un jet
 * de Vigueur. Réussite : immunisé 1 minute ; échec : nauséeux 1 ; échec critique : nauséeux 1 et
 * ralenti 1 tant qu'il reste nauséeux.
 */
export function stenchAtTurnStart(ctx: Ctx, c: Creature): void {
  const combat = ctx.s.combat;
  if (!combat || c.dead || c.structure || c.hp <= 0) return;
  if ((c.effects ?? []).some((e) => e.kind === 'stenchImmune')) return;
  const t = templateOf(ctx.world, c);
  if ((t.immunities ?? []).includes('olfactory')) return;
  const source = ctx.s.creatures.find((h) => {
    const aura = templateOf(ctx.world, h).abilities.stenchAura;
    return (
      !!aura &&
      !h.dead &&
      h.side !== c.side &&
      h.mapId === c.mapId &&
      distanceFeet(h.pos, c.pos) <= aura.radius
    );
  });
  const aura = source && templateOf(ctx.world, source).abilities.stenchAura;
  if (!source || !aura) return;
  const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'fortitude'), aura.dc, {
    label: `Vigueur contre la puanteur de ${source.name}`,
    sourceId: source.id,
  });
  if (isSuccess(degree)) {
    addEffect(ctx, c, {
      kind: 'stenchImmune',
      value: 0,
      label: 'Immunisé à la puanteur',
      endsRound: combat.round + MINUTE,
    });
    return;
  }
  addEffect(ctx, c, { kind: 'sickened', value: 1, label: 'Nauséeux 1 (puanteur)', dc: aura.dc });
  log(ctx, 'info', `${c.name} est nauséeux 1 (puanteur de ${source.name}).`);
  if (degree === 'critFailure') {
    addEffect(ctx, c, {
      kind: 'slowed',
      value: 1,
      label: 'Ralenti 1 (puanteur)',
      whileSickened: true,
    });
    combat.actionsLeft = Math.max(0, combat.actionsLeft - 1);
    log(ctx, 'info', `${c.name} est ralenti 1 tant qu’il reste nauséeux.`);
  }
}

/** Vents affamés (2 actions) : la cible (Vigueur) est attirée au contact, puis la harpie mord. */
export function hungryWinds(ctx: Ctx, intent: Extract<Intent, { type: 'hungryWinds' }>): void {
  const me = requireActive(ctx, intent.creatureId, 2);
  const ability = templateOf(ctx.world, me).abilities.hungryWinds;
  if (!ability) fail('not_allowed', `${me.name} ne connaît pas Vents affamés.`);
  const target = getCreature(ctx.s, intent.targetId);
  if (target.dead || target.structure || target.side === me.side || target.mapId !== me.mapId)
    fail('invalid_target', 'Cible invalide pour Vents affamés.');
  if (distanceFeet(me.pos, target.pos) > ability.range)
    fail('out_of_range', `${target.name} est à plus de ${ability.range} ft.`);
  if (sees(ctx.s, ctx.world, me, target) <= 0)
    fail('invalid_target', `${me.name} ne voit pas ${target.name}.`);
  spend(ctx, 2);
  log(ctx, 'info', `${me.name} déchaîne des vents affamés sur ${target.name}.`);
  const degree = rollCheck(ctx, target, saveParts(ctx.world, target, 'fortitude'), ability.dc, {
    label: 'Vigueur contre Vents affamés',
    sourceId: me.id,
  });
  if (!isSuccess(degree) && !inMeleeReach(ctx.world, me, target)) {
    const cell = pullCell(ctx, me, target);
    if (cell) {
      const from = { ...target.pos };
      target.pos = { x: cell.x, y: cell.y, layer: cell.layer };
      ctx.events.push({ type: 'pushed', creatureId: target.id, path: [from, { ...target.pos }] });
      log(ctx, 'info', `${target.name} est attiré au contact de ${me.name}.`);
    }
  } else if (isSuccess(degree)) {
    log(ctx, 'info', `${target.name} résiste (${DEGREE_LABELS[degree]}).`);
  }
  const t = getCreature(ctx.s, target.id);
  if (
    !t.dead &&
    inMeleeReach(ctx.world, me, t) &&
    evaluateStrike(ctx.s, ctx.world, me, t, ability.weaponId).possible
  )
    performStrike(ctx, me, t, ability.weaponId);
}

/** Case libre au contact de la harpie, la plus proche de la cible. */
function pullCell(ctx: Ctx, me: Creature, target: Creature): Cell | null {
  const index = mapOf(ctx.world, me);
  let best: { cell: Cell; d: number } | null = null;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      for (const cell of index.cellsAt(me.pos.x + dx, me.pos.y + dy)) {
        if (!cell.walkable || occupant(ctx.s, me.mapId, cell, target.id)) continue;
        // Distance en pieds, puis distance réelle (une case en ligne droite plutôt qu'en diagonale).
        const d =
          distanceFeet(cell, target.pos) +
          Math.hypot(cell.x - target.pos.x, cell.y - target.pos.y) / 100;
        if (!best || d < best.d) best = { cell, d };
      }
    }
  return best?.cell ?? null;
}

/**
 * Chant gobelin (1 action) : Représentation contre le DD de Volonté de deux ennemis au plus, à
 * 30 ft. Réussite critique : −1 de statut en Perception et Volonté pendant 1 minute ; réussite :
 * pendant 1 round ; échec critique : la cible est immunisée pendant 1 heure.
 */
export function goblinSong(ctx: Ctx, intent: Extract<Intent, { type: 'goblinSong' }>): void {
  const me = requireActive(ctx, intent.creatureId, 1);
  const t = templateOf(ctx.world, me);
  if (!t.abilities.goblinSong) fail('not_allowed', `${me.name} ne connaît pas le Chant gobelin.`);
  const combat = ctx.s.combat;
  if (!combat) return;
  const ids = [...new Set(intent.targetIds)];
  if (ids.length === 0 || ids.length > 2) fail('invalid_target', 'Une ou deux cibles.');
  const targets = ids.map((id) => getCreature(ctx.s, id));
  for (const x of targets) {
    if (x.dead || x.structure || x.side === me.side || x.mapId !== me.mapId)
      fail('invalid_target', `${x.name} ne peut pas être visé.`);
    if (distanceFeet(me.pos, x.pos) > 30) fail('out_of_range', `${x.name} est à plus de 30 ft.`);
  }
  spend(ctx, 1);
  me.songRound = combat.round;
  log(ctx, 'info', `${me.name} entonne un chant gobelin.`);
  const perf = t.skills?.performance ?? t.attributes.cha;
  for (const x of targets) {
    if (isDeafened(x) || (x.effects ?? []).some((e) => e.kind === 'songImmune')) {
      log(ctx, 'info', `${x.name} n’est pas affecté par le chant.`);
      continue;
    }
    const dc = 10 + sum(saveParts(ctx.world, x, 'will'));
    const degree = rollCheck(ctx, me, [{ label: 'Représentation', value: perf }], dc, {
      label: `Chant gobelin contre ${x.name}`,
      sourceId: me.id,
    });
    if (degree === 'critFailure') {
      addEffect(ctx, x, {
        kind: 'songImmune',
        value: 0,
        label: 'Immunisé au chant gobelin',
        endsRound: combat.round + 60 * MINUTE,
      });
    } else if (isSuccess(degree)) {
      addEffect(ctx, x, {
        kind: 'goblinSong',
        value: 1,
        label: 'Chant gobelin (−1 Volonté, Perception)',
        sourceId: me.id,
        endsRound: combat.round + (degree === 'critSuccess' ? MINUTE : 1),
      });
    }
  }
}
