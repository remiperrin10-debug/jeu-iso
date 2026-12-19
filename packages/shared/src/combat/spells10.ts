/**
 * Lot 10, étape 1 : effets des nouveaux sorts (Player Core, Remaster). Les sorts de dégâts à
 * Réflexes basique (Coup de tonnerre, Éclair) passent par le cas commun de combat/spells.ts.
 */
import { WEAPONS } from '../data/items.ts';
import type { SpellDef } from '../data/spells.ts';
import { DAMAGE_TYPE_LABELS, heightenSteps, spellById, spellDamageAt } from '../data/spells.ts';
import { isSuccess } from '../rules/checks.ts';
import { inMeleeReach } from '../rules/geometry.ts';
import type { Creature, Intent } from '../state/types.ts';
import { intentTargets } from './conditions.ts';
import type { Ctx } from './core.ts';
import {
  applyDamage,
  countAttack,
  evaluateStrike,
  fail,
  heal,
  log,
  rollCheck,
  rollDice,
  saveParts,
  templateOf,
  tryShieldBlock,
} from './core.ts';
import { addEffect } from './effects.ts';
import { isBlinded } from './flags.ts';
import type { SpellResolution } from './spells.ts';
import { alive, basicSaveFactor, spellAttackRoll, spellSave } from './spells.ts';

/** Énergies au choix de Résistance aux énergies (Player Core p. 353). */
export const RESIST_ENERGY_TYPES = ['acid', 'cold', 'electricity', 'fire', 'sonic'] as const;

/** « à l'acide », « au froid »… (Résistance aux énergies). */
export function energyWithArticle(energy: string): string {
  return (
    {
      acid: 'à l’acide',
      cold: 'au froid',
      electricity: 'à l’électricité',
      fire: 'au feu',
      sonic: 'au son',
    }[energy] ?? `à ${DAMAGE_TYPE_LABELS[energy] ?? energy}`
  );
}

/** La cible n'a pas d'esprit (sorts mentaux) ? */
function mindless(ctx: Ctx, t: Creature): boolean {
  return (templateOf(ctx.world, t).traits ?? []).includes('mindless');
}

/** L'arme en main de la créature (Arme runique). */
export function heldWeaponOf(c: Creature): string | null {
  return c.held.find((id) => !!WEAPONS[id] && !WEAPONS[id]?.natural) ?? null;
}

/** Fin d'effet « jusqu'au début de son prochain tour » (posé sur la cible elle-même). */
function untilOwnNextTurn(ctx: Ctx, t: Creature): number {
  const round = ctx.s.combat?.round ?? 0;
  return (ctx.s.combat?.acted ?? []).includes(t.id) ? round + 1 : round;
}

export function applyLot10Spell(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  targets: Creature[],
  r: SpellResolution,
  rank: number,
  extra: { energy?: string } = {},
): void {
  const dmg = spellDamageAt(spell, rank);
  const steps = heightenSteps(spell, rank);
  const round = ctx.s.combat?.round ?? 0;
  const label = (type: string): string => DAMAGE_TYPE_LABELS[type] ?? type;
  const first = targets[0];
  switch (spell.id) {
    case 'daze':
    case 'vitalityLash':
    case 'frostbite': {
      if (!first || !dmg) return;
      if (spell.mental && mindless(ctx, first)) {
        log(ctx, 'info', `${first.name}, sans esprit, ne ressent rien (${spell.name}).`);
        return;
      }
      const roll = rollDice(ctx, dmg.count, dmg.sides);
      log(ctx, 'damage', `${spell.name} : ${roll.text} ${label(dmg.type)} = ${roll.total}.`);
      const degree = spellSave(ctx, caster, first, spell, r.dc);
      const amount = Math.floor(roll.total * basicSaveFactor(degree));
      if (amount > 0) applyDamage(ctx, first, amount, degree === 'critFailure', 0, dmg.type);
      const still = alive(ctx, first.id);
      if (!still || degree !== 'critFailure') return;
      if (spell.id === 'daze') {
        still.stunned = Math.max(still.stunned ?? 0, 1);
        ctx.events.push({ type: 'conditionChanged', creatureId: still.id, text: 'Étourdi 1' });
        log(ctx, 'info', `${still.name} est étourdi 1.`);
      } else if (spell.id === 'vitalityLash') {
        addEffect(ctx, still, {
          kind: 'enfeebled',
          value: 1,
          label: 'Affaibli 1',
          sourceId: caster.id,
          endsRound: round + 1,
        });
      } else {
        addEffect(ctx, still, {
          kind: 'weakness',
          value: 1 + steps,
          damageType: 'bludgeoning',
          label: `Faiblesse ${1 + steps} (contondant)`,
          sourceId: caster.id,
          endsRound: round + 1,
        });
      }
      return;
    }
    case 'ignition': {
      if (!first || !dmg) return;
      // Au corps à corps (cible au contact), les dés deviennent des d6.
      const melee = inMeleeReach(ctx.world, caster, first);
      const sides = melee ? 6 : dmg.sides;
      const degree = spellAttackRoll(ctx, caster, first, spell, r.range);
      if (isSuccess(degree)) {
        const crit = degree === 'critSuccess';
        const roll = rollDice(ctx, dmg.count, sides);
        const amount = crit ? roll.total * 2 : roll.total;
        const blocked = tryShieldBlock(ctx, first, amount, false);
        log(
          ctx,
          'damage',
          `Dégâts${melee ? ' (au contact)' : ''} : ${crit ? `2 × [${roll.text}]` : roll.text} feu = ${amount}${blocked ? ` (−${blocked} bloqués)` : ''}.`,
        );
        applyDamage(ctx, first, amount - blocked, crit, blocked, 'fire');
        const still = alive(ctx, first.id);
        if (crit && still) {
          still.persistent.push({ amount: 0, type: 'fire', dice: { count: 1 + steps, sides } });
          ctx.events.push({ type: 'conditionChanged', creatureId: still.id, text: 'En feu' });
          log(ctx, 'info', `${still.name} brûle (${1 + steps}d${sides} feu persistant).`);
        }
      }
      countAttack(ctx, caster, first);
      return;
    }
    case 'guidance': {
      if (!first) return;
      addEffect(ctx, first, {
        kind: 'guidance',
        value: 1,
        label: 'Assistance divine (+1)',
        sourceId: caster.id,
        endsRound: round + 1,
      });
      log(ctx, 'info', `${first.name} aura +1 à son prochain jet (Assistance divine).`);
      return;
    }
    case 'command': {
      if (!first) return;
      const traits = templateOf(ctx.world, first).traits ?? [];
      if (traits.includes('mindless') || traits.includes('animal')) {
        log(ctx, 'info', `${first.name} ne comprend pas l’injonction.`);
        return;
      }
      const degree = spellSave(ctx, caster, first, spell, r.dc);
      if (isSuccess(degree)) return;
      const all = degree === 'critFailure';
      addEffect(ctx, first, {
        kind: 'commanded',
        value: all ? 3 : 1,
        label: all ? 'Injonction (tout le tour)' : 'Injonction (1 action)',
        sourceId: caster.id,
      });
      if (ctx.s.combat) ctx.s.combat.reactionAvailable[first.id] = false;
      log(
        ctx,
        'info',
        `${first.name} devra se jeter à terre${all ? ' et y passer tout son tour' : ' (sa première action)'}.`,
      );
      return;
    }
    case 'enfeeble': {
      if (!first) return;
      const degree = spellSave(ctx, caster, first, spell, r.dc);
      if (degree === 'critSuccess') return;
      const value = { success: 1, failure: 2, critFailure: 3 }[degree];
      addEffect(ctx, first, {
        kind: 'enfeebled',
        value,
        label: `Affaibli ${value}`,
        sourceId: caster.id,
        endsRound: round + (degree === 'success' ? 1 : 10),
      });
      log(ctx, 'info', `${first.name} est affaibli ${value}.`);
      return;
    }
    case 'dizzyingColors': {
      for (const t of targets) {
        if (t.dead) continue;
        if (isBlinded(t)) {
          log(ctx, 'info', `${t.name}, aveuglé, ne voit pas les couleurs.`);
          continue;
        }
        const degree = rollCheck(ctx, t, saveParts(ctx.world, t, 'will'), r.dc, {
          label: `Volonté contre ${spell.name}`,
          incapacitationRank: rank,
          sourceId: caster.id,
        });
        if (degree === 'critSuccess') continue;
        const blinded = (rounds: number | null): void =>
          addEffect(ctx, t, {
            kind: 'blinded',
            value: 1,
            label: 'Aveuglé',
            sourceId: caster.id,
            ...(rounds === null ? {} : { endsRound: round + rounds }),
          });
        const dazzled = (rounds: number): void =>
          addEffect(ctx, t, {
            kind: 'dazzled',
            value: 1,
            label: 'Ébloui',
            sourceId: caster.id,
            endsRound: round + rounds,
          });
        if (degree === 'success') dazzled(1);
        else if (degree === 'failure') {
          t.stunned = Math.max(t.stunned ?? 0, 1);
          blinded(1);
          dazzled(10);
        } else {
          // Étourdi pendant 1 round : il perd tout son prochain tour.
          t.stunned = Math.max(t.stunned ?? 0, 3);
          blinded(10);
        }
        if (degree !== 'success')
          ctx.events.push({
            type: 'conditionChanged',
            creatureId: t.id,
            text: degree === 'failure' ? 'Étourdi 1' : 'Étourdi (1 round)',
          });
      }
      return;
    }
    case 'sanctuary': {
      if (!first) return;
      addEffect(ctx, first, {
        kind: 'sanctuary',
        value: 1,
        label: 'Sanctuaire',
        sourceId: caster.id,
        endsRound: round + 10,
        dc: r.dc,
      });
      log(ctx, 'info', `${first.name} est sous la protection d’un Sanctuaire.`);
      return;
    }
    case 'soothe': {
      if (!first || !dmg) return;
      const roll = rollDice(ctx, dmg.count, dmg.sides, dmg.flat ?? 0);
      log(ctx, 'damage', `Apaisement : ${roll.text} = ${roll.total} PV.`);
      heal(ctx, first, roll.total, 'Apaisement');
      return;
    }
    case 'sureStrike': {
      addEffect(ctx, caster, {
        kind: 'sureStrike',
        value: 1,
        label: 'Frappe assurée',
        sourceId: caster.id,
        endsRound: round,
        atTurnEnd: true,
      });
      log(
        ctx,
        'info',
        `${caster.name} entrevoit l’avenir : sa prochaine attaque se lance deux fois.`,
      );
      return;
    }
    case 'runicWeapon': {
      if (!first) return;
      const weaponId = heldWeaponOf(first);
      if (!weaponId) return;
      first.effects = (first.effects ?? []).filter((e) => e.kind !== 'runicWeapon');
      addEffect(ctx, first, {
        kind: 'runicWeapon',
        value: 1,
        label: 'Arme runique (+1 de frappe)',
        sourceId: caster.id,
        endsRound: round + 10,
        itemId: weaponId,
      });
      log(
        ctx,
        'info',
        `${WEAPONS[weaponId]?.name ?? weaponId} de ${first.name} devient +1 de frappe pour 1 minute.`,
      );
      return;
    }
    case 'blur': {
      if (!first) return;
      addEffect(ctx, first, {
        kind: 'blur',
        value: 1,
        label: 'Flou (masqué)',
        sourceId: caster.id,
        endsRound: round + 10,
      });
      return;
    }
    case 'noiseBlast': {
      if (!dmg) return;
      const roll = rollDice(ctx, dmg.count, dmg.sides);
      log(ctx, 'damage', `${spell.name} : ${roll.text} son = ${roll.total}.`);
      for (const t of targets) {
        if (t.dead) continue;
        const degree = spellSave(ctx, caster, t, spell, r.dc);
        const amount = Math.floor(roll.total * basicSaveFactor(degree));
        if (amount > 0) applyDamage(ctx, t, amount, degree === 'critFailure', 0, 'sonic');
        const still = alive(ctx, t.id);
        if (!still || isSuccess(degree)) continue;
        addEffect(ctx, still, {
          kind: 'deafened',
          value: 1,
          label: 'Assourdi',
          sourceId: caster.id,
          endsRound: round + (degree === 'critFailure' ? 10 : 1),
        });
        if (degree === 'critFailure') {
          still.stunned = Math.max(still.stunned ?? 0, 1);
          ctx.events.push({ type: 'conditionChanged', creatureId: still.id, text: 'Étourdi 1' });
        }
      }
      return;
    }
    case 'resistEnergy': {
      if (!first) return;
      const energy = extra.energy ?? 'fire';
      if (!(RESIST_ENERGY_TYPES as readonly string[]).includes(energy))
        fail('not_allowed', 'Choisissez l’acide, le froid, l’électricité, le feu ou le son.');
      first.effects = (first.effects ?? []).filter(
        (e) => !(e.kind === 'resistance' && e.sourceId === caster.id),
      );
      addEffect(ctx, first, {
        kind: 'resistance',
        value: 5,
        damageType: energy,
        label: `Résistance (${label(energy)}) 5`,
        sourceId: caster.id,
        endsRound: round + 100,
      });
      log(
        ctx,
        'info',
        `${first.name} résiste ${energyWithArticle(energy)} (5) pendant 10 minutes.`,
      );
      return;
    }
    case 'haste': {
      if (!first) return;
      addEffect(ctx, first, {
        kind: 'quickened',
        value: 1,
        label: 'Accéléré (Frapper, Marcher)',
        sourceId: caster.id,
        endsRound: round + 10,
      });
      log(ctx, 'info', `${first.name} est accéléré pour 1 minute.`);
      return;
    }
    case 'blindness': {
      if (!first) return;
      const degree = rollCheck(ctx, first, saveParts(ctx.world, first, 'fortitude'), r.dc, {
        label: `Vigueur contre ${spell.name}`,
        incapacitationRank: rank,
        sourceId: caster.id,
      });
      if (degree === 'critSuccess') return;
      addEffect(ctx, first, {
        kind: 'blinded',
        value: 1,
        label: 'Aveuglé',
        ...(degree === 'success'
          ? { sourceId: first.id, endsRound: untilOwnNextTurn(ctx, first) }
          : degree === 'failure'
            ? { sourceId: caster.id, endsRound: round + 10 }
            : {}),
      });
      log(
        ctx,
        'info',
        `${first.name} est aveuglé ${degree === 'success' ? 'jusqu’au début de son tour' : degree === 'failure' ? 'pour 1 minute' : 'jusqu’à la fin du combat'}.`,
      );
      return;
    }
    case 'heroism': {
      if (!first) return;
      addEffect(ctx, first, {
        kind: 'heroism',
        value: 1,
        label: 'Héroïsme (+1)',
        sourceId: caster.id,
        endsRound: round + 100,
      });
      log(ctx, 'info', `${first.name} se sent héroïque : +1 à ses jets pendant 10 minutes.`);
      return;
    }
    default:
      fail('not_allowed', `Effet de ${spell.name} non codé.`);
  }
}

/** Lot 10 : Résistance aux énergies : libellés pour l'interface. */
export function resistEnergyChoices(): { id: string; name: string }[] {
  return RESIST_ENERGY_TYPES.map((id) => ({ id, name: DAMAGE_TYPE_LABELS[id] ?? id }));
}

/**
 * Lot 10 : Sanctuaire (Player Core p. 355) : avant une action d'attaque (Frappe, manœuvre,
 * attaque de sort) contre une créature protégée, jet de Volonté de l'attaquant. Renvoie vrai si
 * l'action est perdue (échec).
 */
export function sanctuaryBlocks(ctx: Ctx, intent: Intent): boolean {
  const combat = ctx.s.combat;
  if (!combat || !('creatureId' in intent)) return false;
  const actor = ctx.s.creatures.find((x) => x.id === intent.creatureId);
  if (!actor || combat.activeId !== actor.id) return false;
  let cost = 0;
  if (intent.type === 'strike' || intent.type === 'maneuver') cost = 1;
  else if (intent.type === 'castSpell' && spellById(intent.spellId).attack) cost = intent.actions;
  if (cost === 0 || combat.actionsLeft < cost) return false;
  // Une Frappe impossible (hors d'allonge…) est refusée normalement, sans jet de Volonté.
  if (intent.type === 'strike') {
    const t = ctx.s.creatures.find((x) => x.id === intent.targetId);
    if (
      !t ||
      !evaluateStrike(ctx.s, ctx.world, actor, t, intent.weaponId, {
        ...(intent.thrown ? { thrown: true } : {}),
      }).possible
    )
      return false;
  }
  for (const id of intentTargets(intent)) {
    const t = ctx.s.creatures.find((x) => x.id === id);
    if (!t || t.id === actor.id) continue;
    const eff = (t.effects ?? []).find((e) => e.kind === 'sanctuary');
    if (!eff) continue;
    const round = combat.round;
    if ((eff.bars?.[actor.id] ?? -1) >= round)
      fail('not_allowed', `${t.name} est sous Sanctuaire : ${actor.name} ne peut pas l’attaquer.`);
    if (eff.passes?.[actor.id] === round) continue;
    const degree = rollCheck(ctx, actor, saveParts(ctx.world, actor, 'will'), eff.dc ?? 15, {
      label: 'Volonté contre Sanctuaire',
      ...(eff.sourceId ? { sourceId: eff.sourceId } : {}),
    });
    if (degree === 'critSuccess') {
      t.effects = (t.effects ?? []).filter((e) => e !== eff);
      log(ctx, 'info', `Le Sanctuaire de ${t.name} se dissipe.`);
      continue;
    }
    if (degree === 'success') {
      eff.passes = { ...(eff.passes ?? {}), [actor.id]: round };
      continue;
    }
    eff.bars = { ...(eff.bars ?? {}), [actor.id]: degree === 'critFailure' ? 9999 : round };
    combat.actionsLeft -= cost;
    combat.turnFresh = false;
    log(
      ctx,
      'info',
      `${actor.name} n’ose pas attaquer ${t.name} (Sanctuaire) : action perdue${degree === 'critFailure' ? ', et plus jamais pendant le sort' : ''}.`,
    );
    return true;
  }
  return false;
}

/** Lot 10 : une action hostile de la créature protégée met fin à son Sanctuaire. */
export function endOwnSanctuary(ctx: Ctx, actor: Creature, intent: Intent): void {
  if (!(actor.effects ?? []).some((e) => e.kind === 'sanctuary')) return;
  const hostileSpell =
    intent.type === 'castSpell' &&
    (() => {
      const sp = spellById(intent.spellId);
      return (
        (sp.attack || !!sp.save || sp.targeting === 'enemy' || sp.damage !== undefined) &&
        sp.targeting !== 'ally'
      );
    })();
  const hostile =
    hostileSpell ||
    intentTargets(intent).some((id) => {
      const t = ctx.s.creatures.find((x) => x.id === id);
      return !!t && t.side !== actor.side;
    });
  if (!hostile || intent.type === 'huntPrey' || intent.type === 'battleMedicine') return;
  actor.effects = (actor.effects ?? []).filter((e) => e.kind !== 'sanctuary');
  log(ctx, 'info', `${actor.name} agit avec hostilité : son Sanctuaire prend fin.`);
}
