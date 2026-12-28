/**
 * Lot 11 : barde (muse maître de musique) et ensorceleur (lignage draconique), Player Core et
 * Player Core 2 (Remaster, licence ORC).
 *  - Hymne de courage (Player Core p. 370) : composition, +1 de statut aux attaques, aux dégâts
 *    et aux sauvegardes contre la terreur ; une composition par tour.
 *  - Composition persistante (Player Core p. 371) : test de Représentation contre le DD standard
 *    du niveau de la cible la plus haute : 4 rounds (critique), 3 (réussite), sinon 1 round et le
 *    point de focalisation n'est pas dépensé.
 *  - Contre-représentation : dans combat/core.ts (rollCheck), car elle remplace une sauvegarde.
 *  - Volée de griffes (Player Core 2 p. 263) : deux attaques de sort, comptées pour deux.
 *  - Peau écailleuse (magie du sang draconique, Player Core 2 p. 150) : +1 de statut à la CA.
 *  - Puissance ensorcelée (Player Core 2 p. 146) : bonus de statut = rang aux dégâts d'un sort
 *    lancé depuis un emplacement.
 */
import { rawSkill } from '../data/wornOut.ts';
import { endDread, shiftForm, startDread } from './feats24.ts';
import { raiseSpirits } from './spirits.ts';
import type { SpellDef } from '../data/spells.ts';
import { heightenSteps, spellDamageAt } from '../data/spells.ts';
import { isSuccess } from '../rules/checks.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature } from '../state/types.ts';
import type { Ctx } from './core.ts';
import {
  ANTHEM_LABEL,
  applyDamage,
  countAttack,
  fail,
  log,
  rollCheck,
  rollDice,
  skillCheckParts,
  templateOf,
  tryShieldBlock,
} from './core.ts';
import { addEffect, dropEffect } from './effects.ts';
import { hasEffect } from './flags.ts';
import type { SpellResolution } from './spells.ts';
import { alive, spellAttackRoll } from './spells.ts';

/** Ce que le lancement transmet aux effets du sort. */
export interface SpellExtra {
  /** Lot 10 : énergie choisie (Résistance aux énergies). */
  energy?: string;
  /** Lot 11 : Puissance ensorcelée : rang du sort lancé depuis un emplacement (sinon 0). */
  potency?: number;
  /** Lot 11 : durée de l'Hymne de courage (Composition persistante). */
  anthemRounds?: number;
}

/** DD standard par niveau (Player Core p. 503), niveaux −1 à 25. */
const LEVEL_DCS = [
  13, 14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27, 28, 30, 31, 32, 34, 35, 36, 38, 39, 40, 42, 44,
  46, 48, 50,
];

export function levelDc(level: number): number {
  return LEVEL_DCS[Math.max(-1, Math.min(25, level)) + 1] ?? 14;
}

/**
 * Bonus de statut aux dégâts d'un sort : Puissance ensorcelée (rang, sorts d'emplacement) ou
 * Hymne de courage (+1). Ils ne se cumulent pas : le plus fort.
 */
export function spellStatusBonus(
  caster: Creature,
  extra: SpellExtra = {},
): { value: number; label: string } | null {
  const potency = extra.potency ?? 0;
  const anthem = hasEffect(caster, 'anthem') ? 1 : 0;
  if (potency <= 0 && anthem <= 0) return null;
  return potency >= anthem
    ? { value: potency, label: 'Puissance ensorcelée' }
    : { value: anthem, label: ANTHEM_LABEL };
}

/** Ajoute le bonus de statut aux dégâts lancés (une seule fois par cible : le jet est commun). */
export function addSpellStatus(
  caster: Creature,
  extra: SpellExtra,
  roll: { total: number; text: string },
  other = 0,
  otherLabel = '',
): void {
  const b = spellStatusBonus(caster, extra);
  const value = Math.max(b?.value ?? 0, other);
  if (value <= 0) return;
  const label = b && b.value >= other ? b.label : otherLabel;
  roll.total += value;
  roll.text = `${roll.text} + ${value} (${label})`;
}

/**
 * Avant de dépenser quoi que ce soit : une composition par tour ; la Composition persistante
 * demande le don, un point de focalisation et une composition de 1 round.
 */
export function checkComposition(ctx: Ctx, caster: Creature, spell: SpellDef, lingering: boolean) {
  const round = ctx.s.combat?.round ?? 0;
  if (lingering) {
    if (!templateOf(ctx.world, caster).abilities.lingeringComposition)
      fail('not_allowed', `${caster.name} n’a pas la Composition persistante.`);
    if (!spell.composition || spell.durationRounds !== 1)
      fail('not_allowed', 'La Composition persistante prolonge une composition de 1 round.');
    if ((caster.spellcasting?.focusPoints ?? 0) < 1)
      fail('not_allowed', 'Plus de point de focalisation pour la Composition persistante.');
  }
  if (spell.composition && caster.compositionRound === round)
    fail('not_allowed', 'Une seule composition par tour.');
}

/**
 * Composition persistante : test de Représentation contre le DD standard du niveau de l'allié le
 * plus haut dans la zone ; renvoie la durée de la composition.
 */
export function lingeringRounds(
  ctx: Ctx,
  caster: Creature,
  targets: readonly Creature[],
  foes = false,
): number {
  const t = templateOf(ctx.world, caster);
  // Chant funeste vise les ennemis, l'Hymne de courage les alliés.
  const heard = targets.filter((x) => !x.structure && (x.side === caster.side) !== foes);
  const level = Math.max(t.level, ...heard.map((x) => templateOf(ctx.world, x).level));
  const dc = levelDc(level);
  const base = t.skills?.performance ?? rawSkill(t, 'cha');
  const degree = rollCheck(
    ctx,
    caster,
    skillCheckParts(ctx.s, caster, { label: 'Représentation', value: base }),
    dc,
    { label: 'Composition persistante (Représentation)' },
  );
  if (isSuccess(degree)) {
    if (caster.spellcasting) caster.spellcasting.focusPoints -= 1;
    const rounds = degree === 'critSuccess' ? 4 : 3;
    log(
      ctx,
      'info',
      `Composition persistante : elle durera ${rounds} rounds (1 point de focalisation).`,
    );
    return rounds;
  }
  log(
    ctx,
    'info',
    'Composition persistante ratée : 1 round seulement, le point de focalisation est gardé.',
  );
  return 1;
}

export function applyLot11Spell(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  targets: Creature[],
  r: SpellResolution,
  rank: number,
  extra: SpellExtra = {},
): boolean {
  const round = ctx.s.combat?.round ?? 0;
  switch (spell.id) {
    // Chant funeste (barde 6) : la composition précédente prend fin.
    case 'dirgeOfDoom':
      for (const c of ctx.s.creatures)
        for (const e of [...(c.effects ?? [])])
          if (e.kind === 'anthem' && e.sourceId === caster.id) dropEffect(ctx, c, e);
      startDread(ctx, caster, spell, extra.anthemRounds ?? 1);
      return true;
    case 'spiritShields':
      raiseSpirits(ctx, caster, rank);
      return true;
    case 'spiralOfHorrors':
      startDread(ctx, caster, spell, 10);
      return true;
    case 'shiftingForm':
      shiftForm(ctx, caster, extra.energy);
      return true;
    case 'courageousAnthem': {
      const rounds = extra.anthemRounds ?? 1;
      if (caster.dread) endDread(ctx, caster);
      // Une seule composition active : l'hymne précédent de ce barde prend fin.
      for (const c of ctx.s.creatures)
        for (const e of [...(c.effects ?? [])])
          if (e.kind === 'anthem' && e.sourceId === caster.id) dropEffect(ctx, c, e);
      const allies = targets.filter((t) => t.side === caster.side && !t.structure && !t.dead);
      for (const t of allies)
        addEffect(ctx, t, {
          kind: 'anthem',
          value: 1,
          label: ANTHEM_LABEL,
          sourceId: caster.id,
          endsRound: round + rounds,
        });
      log(
        ctx,
        'info',
        `${allies.map((t) => t.name).join(', ')} : +1 aux attaques, aux dégâts et contre la terreur (${rounds} round${rounds > 1 ? 's' : ''}).`,
      );
      return true;
    }
    case 'flurryOfClaws': {
      const dmg = spellDamageAt(spell, rank);
      const steps = heightenSteps(spell, rank);
      if (!dmg) return true;
      // Les deux attaques ont le même malus d'attaques multiples : elles comptent après.
      for (const first of targets) {
        const t = alive(ctx, first.id);
        if (!t) continue;
        const degree = spellAttackRoll(ctx, caster, t, spell, r.range);
        if (!isSuccess(degree)) continue;
        const crit = degree === 'critSuccess';
        const claws = rollDice(ctx, dmg.count, dmg.sides);
        addSpellStatus(caster, extra, claws);
        const force = rollDice(
          ctx,
          (spell.extraDamage?.count ?? 1) + steps,
          spell.extraDamage?.sides ?? 4,
        );
        const a = crit ? claws.total * 2 : claws.total;
        const b = crit ? force.total * 2 : force.total;
        const blocked = tryShieldBlock(ctx, t, a, true);
        log(
          ctx,
          'damage',
          `Griffes sur ${t.name} : ${crit ? `2 × [${claws.text}]` : claws.text} tranchant = ${a}${blocked ? ` (−${blocked} bloqués)` : ''}, ${crit ? `2 × [${force.text}]` : force.text} force = ${b}.`,
        );
        applyDamage(ctx, t, a - blocked, crit, blocked, 'slashing');
        const still = alive(ctx, t.id);
        if (still && b > 0) applyDamage(ctx, still, b, crit, 0, 'force');
      }
      for (const t of targets) {
        countAttack(ctx, caster, t);
      }
      if (targets.length === 1 && targets[0]) countAttack(ctx, caster, targets[0]);
      return true;
    }
    default:
      return false;
  }
}

/** Volée de griffes : les deux cibles à 10 ft au plus l'une de l'autre. */
export function flurryProblem(targets: readonly Creature[]): string | null {
  const [a, b] = targets;
  if (a && b && distanceFeet(a.pos, b.pos) > 10)
    return 'Volée de griffes : les deux cibles doivent être à 10 ft au plus l’une de l’autre.';
  return null;
}

/**
 * Peau écailleuse (magie du sang du lignage draconique) : après un sort de lignage (sort de don
 * lancé depuis un emplacement, ou sort de focalisation du lignage), +1 de statut à la CA pendant
 * 1 round, pour un allié visé par le sort, sinon pour l'ensorceleur.
 */
export function bloodMagic(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  targets: readonly Creature[],
): void {
  const bm = templateOf(ctx.world, caster).abilities.bloodMagic;
  if (!bm || !bm.spells.includes(spell.id)) return;
  const me = alive(ctx, caster.id);
  if (!me) return;
  const ally = targets
    .map((t) => alive(ctx, t.id))
    .find((t): t is Creature => !!t && t.id !== me.id && t.side === me.side && !t.structure);
  const who = ally ?? me;
  const round = ctx.s.combat?.round ?? 0;
  addEffect(ctx, who, {
    kind: 'scalyHide',
    value: 1,
    label: 'Peau écailleuse (+1 CA)',
    sourceId: me.id,
    endsRound: round + 1,
  });
  ctx.events.push({ type: 'reaction', creatureId: me.id, name: 'Magie du sang' });
  log(
    ctx,
    'info',
    `Magie du sang : des écailles de dragon couvrent ${who.name} (+1 de statut à la CA, 1 round).`,
  );
}
