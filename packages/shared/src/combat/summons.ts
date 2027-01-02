/**
 * Lot 7 : convocations et capacités de créatures (Player Core, Monster Core ; licence ORC).
 *
 * - Sort de convocation (trait summon, Player Core p. 360) : la créature apparaît dans une case
 *   libre à 30 ft et utilise aussitôt ses 2 actions (trait summoned, p. 301).
 * - Sbire (trait minion, p. 301) : il n'agit que pendant le tour de son lanceur, une fois par tour,
 *   quand celui-ci Maintient le sort (1 action) : il a alors 2 actions et aucune réaction.
 *   Ici, le tour du lanceur est suspendu pendant que le sbire agit, puis repris.
 * - Maintenir (Sustain, p. 299) : une fois par tour ; sans cela, le sort prend fin à la fin du tour
 *   du lanceur. Durée maximale : 1 minute (10 rounds). À 0 PV, le sbire disparaît.
 * - Renversement et Empoignade (Monster Core p. 359-360) : 1 action juste après une Frappe
 *   réussie ; Croc-en-jambe (Athlétisme contre Réflexes) ou Saisir (Athlétisme contre Vigueur),
 *   sans malus d'attaques multiples et sans compter dedans.
 * - S'échapper (Player Core p. 416) : 1 action d'attaque, Athlétisme, Acrobaties ou attaque à mains
 *   nues contre le DD de l'entrave.
 */
import { rawSkill } from '../data/wornOut.ts';
import { fallIntoChasm, isChasm } from './chasm.ts';
import { maxHpOf } from './conditions.ts';
import { afflictionById } from '../data/afflictions.ts';
import { summonOptions } from '../data/bestiary.ts';
import type { SpellDef } from '../data/spells.ts';
import { summonMaxLevel } from '../data/spells.ts';
import type { CreatureTemplate } from '../data/templates.ts';
import { samePos } from '../grid/mapIndex.ts';
import { isValidStep } from '../grid/neighbors.ts';
import type { Pos } from '../grid/types.ts';
import { DEGREE_LABELS, isSuccess } from '../rules/checks.ts';
import { columnsToCells, coneColumns, inColumns } from '../rules/areas.ts';
import {
  canAct,
  coverBetween,
  coverOnLine,
  distanceFeet,
  inMeleeReach,
  mapOf,
  zOf,
} from '../rules/geometry.ts';
import { hasRelic } from '../survival/relics.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { addEffect, immobilizedByEffect, slowedOf } from './effects.ts';
import type { Ctx, ModifierPart } from './core.ts';
import { hasArmorProperty } from '../data/runes.ts';
import { wornSkillBonus } from '../data/worn.ts';
import {
  applyDamage,
  areaCoverBonus,
  banishCreature,
  endMinionActivation,
  face,
  fail,
  getCreature,
  heal,
  log,
  occupant,
  rollCheck,
  rollDice,
  poisonSaveParts,
  saveParts,
  setAfflictionStage,
  setProne,
  templateOf,
} from './core.ts';

/** Nombre maximal de sbires d'un même maître (trait minion). */
export const MAX_MINIONS = 4;

/** Un héros de la campagne ou du mode survie (pas une créature convoquée). */
export function isHero(c: Creature): boolean {
  // Lot 7 : ni les créatures convoquées, ni les gardes et ouvrages du fortin.
  return c.side === 'party' && !c.summon && !c.npcAlly && !c.structure;
}

/** Créatures convoquées par ce lanceur (encore présentes). */
export function summonsOf(s: GameState, casterId: string): Creature[] {
  return s.creatures.filter((c) => c.summon?.casterId === casterId && !c.dead && !c.shade);
}

/** Créatures que ce sort de convocation peut faire venir à ce rang. */
export function summonChoices(spell: SpellDef, rank: number): CreatureTemplate[] {
  if (!spell.summon) return [];
  return summonOptions(spell.summon, summonMaxLevel(rank));
}

/** Une créature immobilisée (empoignée, prise dans une toile) ne peut pas se déplacer. */
export function immobilizedReason(c: Creature): string | null {
  // Lot 7, étape 3 : immobilisé par un sort (Liane entravante).
  if (!c.restraint && immobilizedByEffect(c))
    return `${c.name} est immobilisé : il faut d’abord S’échapper.`;
  if (!c.restraint) return null;
  return c.restraint.kind === 'grabbed'
    ? `${c.name} est empoigné : il faut d’abord S’échapper.`
    : c.restraint.kind === 'restrained'
      ? `${c.name} est entravé : il faut d’abord S’échapper.`
      : `${c.name} est pris dans une toile : il faut d’abord S’échapper.`;
}

/** Nombre d'actions d'un tour : 3 (2 pour un sbire), moins ralenti. */
export function turnActions(world: World, c: Creature, minion: boolean): number {
  // Lot 7, étape 3 : lent (Lenteur, Corps chamboulé) : on garde la plus forte valeur.
  const slowed = Math.max(templateOf(world, c).abilities.permanentlySlowed ?? 0, slowedOf(c));
  return Math.max(0, (minion ? 2 : 3) - slowed);
}

/**
 * Case d'apparition d'une créature convoquée : libre, praticable, à 30 ft au plus du lanceur et
 * en ligne d'effet. Renvoie la raison du refus, ou null.
 */
export function summonCellProblem(
  s: GameState,
  world: World,
  caster: Creature,
  spell: SpellDef,
  point: Pos | undefined,
): string | null {
  if (!point) return 'Choisissez la case où la créature apparaît.';
  const index = mapOf(world, caster);
  const cell = index.cellAtPos(point);
  if (!cell || !cell.walkable) return 'Case impraticable.';
  if (occupant(s, caster.mapId, point)) return 'Case occupée.';
  if (distanceFeet(caster.pos, point) > spell.range) return `Case à plus de ${spell.range} ft.`;
  const line = coverOnLine(s, world, caster.mapId, caster.pos, zOf(world, caster), point, cell.z, [
    caster.id,
  ]);
  if (line === 'blocked') return 'Pas de ligne d’effet vers cette case.';
  return null;
}

/** Fait apparaître la créature convoquée et lui donne aussitôt ses 2 actions. */
export function summonCreature(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  rank: number,
  summonId: string | undefined,
  point: Pos | undefined,
): void {
  const combat = ctx.s.combat;
  if (!combat) fail('not_in_combat', 'Aucun combat en cours.');
  const t = ctx.world.templates[summonId ?? ''];
  if (!t || !summonChoices(spell, rank).some((x) => x.id === t.id))
    fail('invalid_target', `Créature impossible à convoquer avec ${spell.name} au rang ${rank}.`);
  const problem = summonCellProblem(ctx.s, ctx.world, caster, spell, point);
  if (problem || !point) fail('invalid_target', problem ?? 'Case invalide.');
  const same = ctx.s.creatures.filter((c) => c.summon && c.templateId === t.id).length;
  const id = `invoc-${ctx.s.rev + 1}`;
  const cell = mapOf(ctx.world, caster).cellAtPos(point);
  const c = newCreature(t, id, same > 0 ? `${t.name} ${same + 1}` : t.name, caster.mapId, {
    x: point.x,
    y: point.y,
    layer: cell?.layer ?? point.layer,
  });
  c.side = caster.side;
  c.summon = {
    casterId: caster.id,
    spellId: spell.id,
    rank,
    endsRound: combat.round + (spell.durationRounds ?? 10),
    sustainedRound: combat.round,
  };
  // Relique « Sceau d'appel ».
  if (caster.id === ctx.s.survival?.heroId && hasRelic(ctx.s, 'sceau')) c.tempHp = 10;
  face(c, caster.pos);
  c.facing = caster.facing;
  combat.reactionAvailable[id] = false;
  ctx.s.creatures.push(c);
  ctx.events.push({ type: 'summoned', creatureId: id, casterId: caster.id });
  log(ctx, 'info', `${c.name} apparaît (${t.summary}).`);
  // Trop de sbires : le plus ancien disparaît.
  const mine = summonsOf(ctx.s, caster.id);
  if (mine.length > MAX_MINIONS) {
    const oldest = mine[0];
    if (oldest) banishCreature(ctx, oldest, `${oldest.name} disparaît (4 sbires au plus).`);
  }
  startMinionActivation(ctx, c);
}

/** Le sbire prend la main : le tour du lanceur est suspendu. */
export function startMinionActivation(ctx: Ctx, minion: Creature): void {
  const combat = ctx.s.combat;
  if (!combat || !minion.summon) return;
  if (combat.minion) endMinionActivation(ctx);
  combat.minion = {
    id: minion.id,
    casterId: minion.summon.casterId,
    resume: {
      actionsLeft: combat.actionsLeft,
      attacksThisTurn: combat.attacksThisTurn,
      targetsAttackedThisTurn: [...combat.targetsAttackedThisTurn],
      diagonalParity: combat.diagonalParity,
      flourishUsed: combat.flourishUsed,
    },
  };
  combat.activeId = minion.id;
  combat.actionsLeft = turnActions(ctx.world, minion, true);
  combat.attacksThisTurn = 0;
  combat.targetsAttackedThisTurn = [];
  combat.diagonalParity = 0;
  combat.flourishUsed = false;
  ctx.events.push({
    type: 'minionTurn',
    creatureId: minion.id,
    casterId: minion.summon.casterId,
    started: true,
  });
  log(
    ctx,
    'info',
    `${minion.name} agit (${combat.actionsLeft} action${combat.actionsLeft > 1 ? 's' : ''}).`,
  );
}

/** Maintenir une convocation : 1 action du lanceur, une fois par round ; le sbire agit. */
export function sustainSummon(ctx: Ctx, caster: Creature, summonId: string | undefined): void {
  const combat = ctx.s.combat;
  if (!combat) fail('not_in_combat', 'Aucun combat en cours.');
  const mine = summonsOf(ctx.s, caster.id);
  const m = summonId ? mine.find((c) => c.id === summonId) : mine[0];
  if (!m?.summon) fail('not_allowed', 'Aucune créature convoquée à maintenir.');
  if (m.summon.sustainedRound >= combat.round)
    fail('not_allowed', `${m.name} a déjà agi ce round-ci.`);
  if (combat.round >= m.summon.endsRound)
    fail('not_allowed', `La convocation de ${m.name} a atteint sa durée maximale (1 minute).`);
  combat.actionsLeft -= 1;
  m.summon.sustainedRound = combat.round;
  log(ctx, 'info', `${caster.name} maintient la convocation de ${m.name}.`);
  startMinionActivation(ctx, m);
}

/**
 * Fin du tour d'une créature : ses convocations non maintenues ce round prennent fin, comme
 * celles dont le lanceur est mort.
 */
export function summonsAtTurnEnd(ctx: Ctx, c: Creature): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  for (const m of [...ctx.s.creatures]) {
    if (!m.summon || m.dead) continue;
    const caster = ctx.s.creatures.find((x) => x.id === m.summon?.casterId);
    if (!caster || caster.dead) {
      banishCreature(ctx, m, `${m.name} disparaît : son lanceur n’est plus là.`);
      continue;
    }
    if (m.summon.casterId !== c.id) continue;
    if (m.summon.sustainedRound < combat.round)
      banishCreature(ctx, m, `${m.name} disparaît : ${c.name} n’a pas maintenu le sort.`);
  }
}

/** Fin du combat : les créatures convoquées s'en vont. */
export function dismissAllSummons(ctx: Ctx): void {
  for (const m of [...ctx.s.creatures])
    if (m.summon) banishCreature(ctx, m, `${m.name} disparaît.`);
}

/** Début du tour d'une créature : guérison accélérée (la sienne, et celle de ses sbires). */
export function fastHealingAtTurnStart(ctx: Ctx, c: Creature): void {
  for (const x of [c, ...summonsOf(ctx.s, c.id)]) {
    const n = templateOf(ctx.world, x).abilities.fastHealing ?? 0;
    if (n > 0 && canAct(x) && x.hp < maxHpOf(ctx.world, x)) heal(ctx, x, n, 'guérison accélérée');
    const regen = templateOf(ctx.world, x).abilities.regeneration;
    if (regen && !x.regenOff && !x.dead && x.hp < maxHpOf(ctx.world, x))
      heal(ctx, x, regen.amount, 'régénération');
  }
}

/**
 * Fin du tour de `c` : ses afflictions progressent (nouveau jet de Vigueur) ; les empoignades qu'il
 * maintient (ou que maintiennent ses sbires) arrivent à échéance à la fin de son tour suivant.
 */
export function conditionsAtTurnEnd(ctx: Ctx, c: Creature): void {
  for (const a of [...c.afflictions]) {
    if (c.dead) break;
    const def = afflictionById(a.id);
    a.roundsLeft -= 1;
    if (a.roundsLeft <= 0) {
      c.afflictions = c.afflictions.filter((x) => x !== a);
      log(ctx, 'info', `${def.name} : durée maximale atteinte pour ${c.name}.`);
      ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `${def.name} : fin` });
      continue;
    }
    const degree = rollCheck(ctx, c, poisonSaveParts(ctx.world, c), a.dc ?? def.dc, {
      label: `Vigueur contre ${def.name}`,
    });
    const delta =
      degree === 'critSuccess' ? -2 : degree === 'success' ? -1 : degree === 'failure' ? 1 : 2;
    setAfflictionStage(ctx, c, a, a.stage + delta);
  }
  for (const x of ctx.s.creatures) {
    const r = x.restraint;
    if (!r || r.endsAfterTurnOf !== c.id) continue;
    if (r.turnStarted) {
      x.restraint = null;
      ctx.events.push({ type: 'conditionChanged', creatureId: x.id, text: 'Libéré' });
      log(ctx, 'info', `L’empoignade sur ${x.name} prend fin.`);
    } else {
      r.turnStarted = true;
    }
  }
}

/**
 * Après chaque action : une empoignade cesse si celui qui empoigne n'est plus au contact, ne peut
 * plus agir ou a disparu.
 */
export function checkRestraints(ctx: Ctx): void {
  for (const x of ctx.s.creatures) {
    const r = x.restraint;
    if (!r || r.kind !== 'grabbed' || !r.by) continue;
    const by = ctx.s.creatures.find((c) => c.id === r.by);
    if (!by || by.dead || !canAct(by) || !inMeleeReach(ctx.world, by, x)) {
      x.restraint = null;
      ctx.events.push({ type: 'conditionChanged', creatureId: x.id, text: 'Libéré' });
      log(ctx, 'info', `${x.name} n’est plus empoigné.`);
    }
  }
}

/** Athlétisme d'une créature (sinon Force) et DD d'Athlétisme (pour s'échapper). */
function athletics(world: World, c: Creature): number {
  const t = templateOf(world, c);
  return (t.athletics ?? rawSkill(t, 'str')) + wornSkillBonus(c, 'athletics');
}

/** Renversement (Croc-en-jambe) ou Empoignade (Saisir) juste après une Frappe réussie. */
export function followUp(
  ctx: Ctx,
  intent: Extract<Intent, { type: 'followUp' }>,
  last: { attackerId: string; targetId: string; effects: string[] } | null,
): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (combat.actionsLeft < 1) fail('no_actions_left', `${c.name} n’a plus d’action.`);
  const label = intent.kind === 'knockdown' ? 'Renversement' : 'Empoignade';
  if (!last || last.attackerId !== c.id || !last.effects.includes(intent.kind))
    fail('not_allowed', `${label} : seulement juste après une Frappe réussie qui le permet.`);
  const target = ctx.s.creatures.find((x) => x.id === last.targetId);
  if (!target || target.dead) fail('invalid_target', 'La cible n’est plus là.');
  if (!inMeleeReach(ctx.world, c, target))
    fail('out_of_range', `${target.name} n’est plus au contact.`);
  combat.actionsLeft -= 1;
  face(c, target.pos);
  const tt = templateOf(ctx.world, target);
  const parts: ModifierPart[] = [{ label: 'Athlétisme', value: athletics(ctx.world, c) }];
  if (intent.kind === 'knockdown') {
    const dc = 10 + tt.reflex;
    const degree = rollCheck(ctx, c, parts, dc, {
      label: `Renversement contre ${target.name} (Réflexes)`,
      sourceId: target.id,
    });
    if (isSuccess(degree)) {
      if (!target.prone) setProne(ctx, target, 'renversé');
      if (degree === 'critSuccess') {
        const r = rollDice(ctx, 1, 6);
        log(ctx, 'damage', `${target.name} chute lourdement : ${r.text} contondants.`);
        applyDamage(ctx, target, r.total, false, 0, 'bludgeoning');
      }
    } else if (degree === 'critFailure' && !c.prone) {
      setProne(ctx, c, 'perd l’équilibre');
    } else {
      log(ctx, 'info', `${target.name} reste debout (${DEGREE_LABELS[degree]}).`);
    }
    return;
  }
  const dc = 10 + tt.fortitude;
  const degree = rollCheck(ctx, c, parts, dc, {
    label: `Empoignade contre ${target.name} (Vigueur)`,
    sourceId: target.id,
  });
  if (isSuccess(degree)) {
    const owner = c.summon?.casterId ?? c.id;
    target.restraint = {
      kind: 'grabbed',
      by: c.id,
      dc: 10 + athletics(ctx.world, c),
      endsAfterTurnOf: owner,
      turnStarted: false,
    };
    ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Empoigné' });
    log(
      ctx,
      'info',
      `${c.name} empoigne ${target.name} (immobilisé, pris au dépourvu ; S’échapper : DD ${target.restraint.dc}).`,
    );
  } else if (degree === 'critFailure' && !c.prone) {
    setProne(ctx, c, 'tombe en voulant saisir');
  } else {
    log(ctx, 'info', `${target.name} échappe à la prise.`);
  }
}

/** S'échapper (1 action, attaque) : le meilleur de l'Athlétisme, des Acrobaties et de l'attaque à mains nues. */
export function escape(ctx: Ctx, intent: Extract<Intent, { type: 'escape' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (combat.actionsLeft < 1) fail('no_actions_left', `${c.name} n’a plus d’action.`);
  // Lot 7, étape 3 : immobilisé par un sort : S'échapper contre le DD du lanceur.
  const held = (c.effects ?? []).find((e) => e.kind === 'immobilized');
  const r = c.restraint ?? (held ? { dc: held.dc ?? 15 } : null);
  if (!r) fail('not_allowed', `${c.name} n’est ni empoigné ni immobilisé.`);
  combat.actionsLeft -= 1;
  const t = templateOf(ctx.world, c);
  // Lot 10, étape 3 : rune glissante : +1 d'objet en Acrobaties pour S'échapper ; étape 4 :
  // bracelet de vitesse (+1 d'objet en Acrobaties) : le meilleur des deux.
  const slick = Math.max(
    hasArmorProperty(c, 'rune-glissante') ? 1 : 0,
    wornSkillBonus(c, 'acrobatics'),
  );
  const options: ModifierPart[] = [
    { label: 'Athlétisme', value: athletics(ctx.world, c) },
    {
      label: slick ? 'Acrobaties (objet)' : 'Acrobaties',
      value: (t.skills?.acrobatics ?? rawSkill(t, 'dex')) + slick,
    },
  ];
  const best = options.reduce((a, b) => (b.value > a.value ? b : a));
  const parts: ModifierPart[] = [best];
  const n = combat.attacksThisTurn;
  if (n >= 1) parts.push({ label: 'attaques multiples', value: n === 1 ? -5 : -10 });
  const degree = rollCheck(ctx, c, parts, r.dc, { label: 'S’échapper' });
  combat.attacksThisTurn += 1;
  if (isSuccess(degree)) {
    // Contorsionniste (acrobate) : celui qui le tenait s'est découvert.
    const holder = c.restraint?.by;
    if (holder && t.abilities.contortionist && best.label.startsWith('Acrobaties')) {
      const o = ctx.s.creatures.find((x) => x.id === holder);
      if (o && !o.dead)
        addEffect(ctx, o, {
          kind: 'offGuard',
          value: 1,
          label: 'Il a glissé entre ses doigts',
          sourceId: c.id,
          vs: c.id,
          uses: 1,
          endsRound: combat.round + 1,
          atTurnEnd: true,
        });
    }
    if (c.restraint) c.restraint = null;
    else c.effects = (c.effects ?? []).filter((e) => e.kind !== 'immobilized');
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Libéré' });
    log(ctx, 'info', `${c.name} se libère.`);
  } else {
    log(ctx, 'info', `${c.name} ne parvient pas à se libérer.`);
  }
}

/** Souffle d'un diablotin : 2 actions, cône, Réflexes basique ; recharge 1d4 rounds. */
export function breathAttack(ctx: Ctx, intent: Extract<Intent, { type: 'breath' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  const b = templateOf(ctx.world, c).abilities.breath;
  if (!b) fail('not_allowed', `${c.name} n’a pas de souffle.`);
  if (combat.actionsLeft < 2) fail('no_actions_left', 'Il faut 2 actions.');
  if ((c.breathReadyRound ?? 0) > combat.round)
    fail('not_allowed', `${b.name} : pas avant le round ${c.breathReadyRound}.`);
  const cols = coneColumns(c.pos, intent.point, b.range);
  if (cols.length === 0) fail('invalid_target', 'Choisissez une direction.');
  combat.actionsLeft -= 2;
  face(c, intent.point);
  const targets = ctx.s.creatures.filter(
    (t) =>
      t.mapId === c.mapId &&
      !t.dead &&
      !t.structure &&
      t.id !== c.id &&
      inColumns(cols, t.pos) &&
      coverBetween(ctx.s, ctx.world, c, t) !== 'blocked',
  );
  const recharge = ctx.dice.die(4);
  c.breathReadyRound = combat.round + recharge + 1;
  const roll = rollDice(ctx, b.damage.count, b.damage.sides);
  ctx.events.push({
    type: 'spellCast',
    creatureId: c.id,
    spellId: 'breath',
    cells: columnsToCells(mapOf(ctx.world, c), cols),
    targetIds: targets.map((t) => t.id),
  });
  log(
    ctx,
    'info',
    `${c.name} utilise ${b.name} : ${roll.text} (prêt de nouveau dans ${recharge} round${recharge > 1 ? 's' : ''}).`,
  );
  for (const t of targets) {
    const cover = coverBetween(ctx.s, ctx.world, c, t);
    const degree = rollCheck(
      ctx,
      t,
      saveParts(ctx.world, t, 'reflex', areaCoverBonus(t, cover)),
      b.dc,
      { label: `Réflexes contre ${b.name}`, sourceId: c.id },
    );
    const factor =
      degree === 'critSuccess' ? 0 : degree === 'success' ? 0.5 : degree === 'critFailure' ? 2 : 1;
    const amount = Math.floor(roll.total * factor);
    applyDamage(ctx, t, amount, degree === 'critFailure', 0, b.damage.type);
    const now = ctx.s.creatures.find((x) => x.id === t.id);
    if (!now || now.dead || (degree !== 'failure' && degree !== 'critFailure')) continue;
    if (b.persistentOnFail) {
      const p = b.persistentOnFail;
      now.persistent.push({ amount: 0, type: p.type, dice: { count: p.count, sides: p.sides } });
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: now.id,
        text: `${p.count}d${p.sides} ${p.type === 'fire' ? 'feu' : p.type} persistant`,
      });
    }
    if (b.pushOnFail) pushCreature(ctx, c, now, b.pushOnFail);
  }
}

/** Où finit `t`, repoussé de `feet` pieds dans l'axe de `from` ; `over` : il bascule dans le vide. */
export function pushPath(
  s: GameState,
  world: World,
  from: Creature,
  t: Creature,
  feet: number,
): { path: Pos[]; over: boolean } {
  const index = mapOf(world, t);
  const dx = Math.sign(t.pos.x - from.pos.x);
  const dy = Math.sign(t.pos.y - from.pos.y);
  const path: Pos[] = [{ ...t.pos }];
  let cur = index.cellAtPos(t.pos);
  if (dx === 0 && dy === 0) return { path, over: false };
  for (let i = 0; i < Math.floor(feet / 5) && cur; i++) {
    const next = index
      .cellsAt(cur.x + dx, cur.y + dy)
      .find((n) => cur !== undefined && isValidStep(index, cur, n));
    // Rien où poser le pied : le vide d'un ravin.
    if (!next && isChasm(index, cur.x + dx, cur.y + dy)) return { path, over: true };
    // En poursuite, la route continue au-delà de la carte : le bord du char du large donne dessus.
    if (!next && s.road?.step === 'chase' && !s.road.scene && !s.road.walk) {
      const beyond = index.cellsAt(cur.x + dx, cur.y + dy).length === 0;
      if (beyond) return { path, over: true };
    }
    // Rogue Riders, à l'arrêt : du plancher d'un wagon, on tombe sur le sol.
    if (!next && s.road?.scene && cur.z > 0) {
      const low = index.cellsAt(cur.x + dx, cur.y + dy).find((n) => n.walkable && n.z === 0);
      if (low) return { path, over: true };
    }
    if (!next || occupant(s, t.mapId, next, t.id)) break;
    cur = next;
    path.push({ x: next.x, y: next.y, layer: next.layer });
  }
  return { path, over: false };
}

/** Repousse `t` de `feet` pieds dans l'axe de `from` (s'arrête au premier obstacle). */
export function pushCreature(ctx: Ctx, from: Creature, t: Creature, feet: number): void {
  const { path, over } = pushPath(ctx.s, ctx.world, from, t, feet);
  const end = path[path.length - 1];
  if (end && !samePos(end, t.pos)) {
    t.pos = { ...end };
    ctx.events.push({ type: 'pushed', creatureId: t.id, path });
    log(ctx, 'info', `${t.name} est repoussé de ${(path.length - 1) * 5} ft.`);
  }
  if (over) fallIntoChasm(ctx, t, { ...t.pos });
}

/** Le sbire rend la main à son lanceur. */
export function endMinion(ctx: Ctx, intent: Extract<Intent, { type: 'endMinion' }>): void {
  const combat = ctx.s.combat;
  if (!combat?.minion || combat.minion.id !== intent.creatureId)
    fail('not_allowed', 'Cette créature n’est pas en train d’agir.');
  endMinionActivation(ctx);
}

/** Après chaque action en combat : le sbire qui n'a plus d'action rend la main. */
export function afterCombatAction(ctx: Ctx): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  checkRestraints(ctx);
  const m = combat.minion;
  if (!m) return;
  const c = ctx.s.creatures.find((x) => x.id === m.id);
  if (!c || c.dead || !canAct(c) || combat.actionsLeft <= 0) endMinionActivation(ctx);
}
