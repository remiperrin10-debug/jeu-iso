/**
 * Entrée en combat, initiative, début et fin de tour, issue du combat.
 * Initiative : Perception ; à égalité, l'ennemi joue avant le personnage.
 * Mourant : jet de récupération (jet plat, DD 10 + mourant) au début du tour.
 */
import { SHIELDS } from '../data/items.ts';
import { DEGREE_LABELS, degreeOf } from '../rules/checks.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, CombatState } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { increaseDying, log, templateOf } from './core.ts';

export const RAGE_ROUNDS = 10;

export function enterRage(ctx: Ctx, c: Creature): void {
  const t = templateOf(ctx.world, c);
  c.raging = true;
  c.rageRoundsLeft = RAGE_ROUNDS;
  if (!c.rageTempHpUsed) {
    c.tempHp = Math.max(c.tempHp, t.rageTempHp ?? 0);
    c.rageTempHpUsed = true;
  }
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Rage' });
  log(ctx, 'info', `${c.name} entre en rage (${c.tempHp} PV temporaires).`);
}

function endRage(ctx: Ctx, c: Creature): void {
  if (!c.raging) return;
  c.raging = false;
  c.rageRoundsLeft = 0;
  c.tempHp = 0;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Fin de la rage' });
  log(ctx, 'info', `La rage de ${c.name} prend fin.`);
}

/** Entrée en combat : tout le groupe présent et tous les ennemis du groupe de la cible. */
export function startCombat(ctx: Ctx, target: Creature): void {
  const s = ctx.s;
  const participants = s.creatures.filter(
    (c) =>
      c.mapId === s.mapId &&
      !c.dead &&
      ((c.side === 'party' && !c.unconscious) || (c.side === 'enemy' && c.group === target.group)),
  );
  const totals: Record<string, number> = {};
  log(ctx, 'turn', `Combat ! (graine ${s.seed})`);
  for (const c of participants) {
    const t = templateOf(ctx.world, c);
    const natural = ctx.dice.die(20);
    const modifier = t.perception - c.frightened;
    totals[c.id] = natural + modifier;
    ctx.events.push({
      type: 'roll',
      creatureId: c.id,
      detail: {
        label: 'Initiative',
        natural,
        modifier,
        total: natural + modifier,
        dc: 0,
        degree: 'success',
      },
    });
    log(
      ctx,
      'roll',
      `Initiative de ${c.name} : d20 ${natural} + ${modifier} = ${natural + modifier}.`,
    );
  }
  const order = [...participants]
    .sort((a, b) => {
      const d = (totals[b.id] ?? 0) - (totals[a.id] ?? 0);
      if (d !== 0) return d;
      if (a.side !== b.side) return a.side === 'enemy' ? -1 : 1;
      const p = templateOf(ctx.world, b).perception - templateOf(ctx.world, a).perception;
      return p !== 0 ? p : a.id.localeCompare(b.id);
    })
    .map((c) => c.id);
  const first = order[0] ?? '';
  const combat: CombatState = {
    group: target.group,
    round: 1,
    order,
    initiative: totals,
    activeId: first,
    actionsLeft: 3,
    attacksThisTurn: 0,
    targetsAttackedThisTurn: [],
    diagonalParity: 0,
    reactionAvailable: Object.fromEntries(participants.map((c) => [c.id, true])),
    precisionUsedThisRound: {},
    demoralizeImmune: {},
    outcome: null,
  };
  s.combat = combat;
  ctx.events.push({ type: 'combatStarted', order: [...order], initiative: { ...totals } });
  log(
    ctx,
    'turn',
    `Ordre : ${order.map((id) => s.creatures.find((c) => c.id === id)?.name ?? id).join(', ')}.`,
  );
  // Quick-Tempered : le barbare entre en rage en lançant l'initiative.
  for (const c of participants) {
    const t = templateOf(ctx.world, c);
    if (t.abilities.rage && t.abilities.quickTempered && !c.raging) enterRage(ctx, c);
  }
  startTurn(ctx, first);
  settle(ctx);
}

function recoveryCheck(ctx: Ctx, c: Creature): void {
  const dc = 10 + c.dying;
  const natural = ctx.dice.die(20);
  const degree = degreeOf(natural, dc, natural);
  ctx.events.push({
    type: 'roll',
    creatureId: c.id,
    detail: { label: 'Récupération', natural, modifier: 0, total: natural, dc, degree },
  });
  log(
    ctx,
    'roll',
    `Jet de récupération de ${c.name} : ${natural} contre DD ${dc} → ${DEGREE_LABELS[degree]}.`,
  );
  if (degree === 'critSuccess' || degree === 'success') {
    c.dying = Math.max(0, c.dying - (degree === 'critSuccess' ? 2 : 1));
    if (c.dying === 0) {
      c.wounded += 1;
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: c.id,
        text: `Stabilisé, blessé ${c.wounded}`,
      });
      log(
        ctx,
        'info',
        `${c.name} n’est plus mourant (blessé ${c.wounded}) mais reste inconscient.`,
      );
    } else {
      ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `Mourant ${c.dying}` });
    }
  } else {
    increaseDying(ctx, c, degree === 'critFailure' ? 2 : 1);
  }
}

export function startTurn(ctx: Ctx, id: string): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  const c = ctx.s.creatures.find((x) => x.id === id);
  if (!c) return;
  combat.activeId = id;
  combat.actionsLeft = 3;
  combat.attacksThisTurn = 0;
  combat.targetsAttackedThisTurn = [];
  combat.diagonalParity = 0;
  combat.reactionAvailable[id] = true;
  // Lever un bouclier dure jusqu'au début du tour suivant.
  c.shieldRaised = false;
  ctx.events.push({ type: 'turnStarted', creatureId: id, round: combat.round });
  log(ctx, 'turn', `— Round ${combat.round}, tour de ${c.name}.`);
  if (!c.dead && c.dying > 0) recoveryCheck(ctx, c);
}

function endTurnEffects(ctx: Ctx, c: Creature): void {
  if (c.frightened > 0) {
    c.frightened -= 1;
    ctx.events.push({
      type: 'conditionChanged',
      creatureId: c.id,
      text: c.frightened > 0 ? `Effrayé ${c.frightened}` : 'N’est plus effrayé',
    });
  }
  if (c.raging) {
    c.rageRoundsLeft -= 1;
    if (c.rageRoundsLeft <= 0) endRage(ctx, c);
  }
}

/** Fin du tour du combattant actif, puis passage au suivant (les inconscients jouent seuls). */
export function endTurn(ctx: Ctx): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  const current = ctx.s.creatures.find((x) => x.id === combat.activeId);
  if (current && !current.dead) endTurnEffects(ctx, current);
  advance(ctx);
  settle(ctx);
}

function advance(ctx: Ctx): void {
  const combat = ctx.s.combat;
  if (!combat || combat.order.length === 0) return;
  let next = combat.order.indexOf(combat.activeId);
  // Les morts restent dans l'ordre (pour l'affichage du journal) mais n'ont plus de tour.
  for (let step = 0; step <= combat.order.length; step++) {
    next += 1;
    if (next >= combat.order.length) {
      next = 0;
      combat.round += 1;
      combat.precisionUsedThisRound = {};
    }
    const id = combat.order[next] ?? '';
    if (!ctx.s.creatures.find((x) => x.id === id)?.dead) break;
  }
  startTurn(ctx, combat.order[next] ?? '');
}

/**
 * Vérifie l'issue du combat, puis fait jouer automatiquement les combattants qui ne peuvent
 * pas agir (inconscients : jet de récupération puis fin du tour ; morts : sautés).
 */
export function settle(ctx: Ctx): void {
  for (let guard = 0; guard < 100; guard++) {
    if (checkOutcome(ctx)) return;
    const combat = ctx.s.combat;
    if (!combat) return;
    const active = ctx.s.creatures.find((c) => c.id === combat.activeId);
    if (active && canAct(active) && combat.order.includes(active.id)) return;
    if (active && !active.dead) endTurnEffects(ctx, active);
    advance(ctx);
  }
}

/** Victoire : plus d'ennemi vivant dans le groupe. Défaite : plus aucun personnage capable d'agir. */
export function checkOutcome(ctx: Ctx): boolean {
  const s = ctx.s;
  const combat = s.combat;
  if (!combat || combat.outcome) return true;
  const enemiesLeft = s.creatures.some(
    (c) => c.side === 'enemy' && c.group === combat.group && !c.dead,
  );
  if (!enemiesLeft) {
    s.combat = null;
    for (const c of s.creatures) {
      if (c.side !== 'party' || c.dead) continue;
      const t = templateOf(ctx.world, c);
      // Simplification du lot 2 (Soigner les blessures hors périmètre) : le groupe récupère tout.
      Object.assign(c, {
        hp: t.hpMax,
        tempHp: 0,
        dying: 0,
        wounded: 0,
        frightened: 0,
        unconscious: false,
        raging: false,
        rageRoundsLeft: 0,
        rageTempHpUsed: false,
        shieldRaised: false,
        shieldHp: SHIELDS[t.shieldId ?? '']?.hp ?? 0,
        shieldBroken: false,
        cover: 'none',
        preyId: null,
      });
    }
    ctx.events.push({ type: 'combatEnded', result: 'victory' });
    log(ctx, 'turn', 'Victoire ! Le groupe reprend son souffle et récupère ses PV.');
    return true;
  }
  const partyUp = s.creatures.some((c) => c.side === 'party' && c.mapId === s.mapId && canAct(c));
  if (!partyUp) {
    combat.outcome = 'defeat';
    ctx.events.push({ type: 'combatEnded', result: 'defeat' });
    log(ctx, 'turn', 'Défaite… Tout le groupe est hors de combat.');
    return true;
  }
  return false;
}
