/**
 * Lot 10, étape 1 : effets des nouveaux sorts (Player Core, Remaster). Les sorts de dégâts à
 * Réflexes basique (Coup de tonnerre, Éclair) passent par le cas commun de combat/spells.ts.
 */
import { WEAPONS } from '../data/items.ts';
import type { SpellDef } from '../data/spells.ts';
import { DAMAGE_TYPE_LABELS, heightenSteps, spellById, spellDamageAt } from '../data/spells.ts';
import { isSuccess } from '../rules/checks.ts';
import { inMeleeReach } from '../rules/geometry.ts';
import type { Creature, GameState, Intent, TimedEffect, World } from '../state/types.ts';
import type { ModifierPart } from './core.ts';
import { canAct } from '../rules/geometry.ts';
import { ZONE_NAMES } from './zones.ts';
import { canPerceive, detectionOf, knowsWhere, setStealth } from '../vision/detection.ts';
import { forgetVision } from '../vision/view.ts';
import { intentTargets } from './conditions.ts';
import type { Ctx } from './core.ts';
import {
  applyDamage,
  banishCreature,
  countAttack,
  decide,
  evaluateStrike,
  fail,
  heal,
  log,
  rollCheck,
  rollDice,
  saveParts,
  skillCheckParts,
  templateOf,
  tryShieldBlock,
} from './core.ts';
import { addEffect, dropEffect } from './effects.ts';
import { isBlinded } from './flags.ts';
import type { SpellResolution } from './spells.ts';
import type { SpellExtra } from './spells11.ts';
import { addSpellStatus } from './spells11.ts';
import { alive, basicSaveFactor, spellAttackRoll, spellDc, spellSave } from './spells.ts';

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
  extra: SpellExtra = {},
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
      addSpellStatus(caster, extra, roll);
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
        addSpellStatus(caster, extra, roll);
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
          sense: 'visual',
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
    case 'layOnHands': {
      if (!first || !dmg) return;
      const amount = dmg.flat ?? 6;
      heal(ctx, first, amount, spell.name);
      log(ctx, 'info', `${caster.name} pose les mains sur ${first.name} : ${amount} PV.`);
      if (first.id !== caster.id)
        addEffect(ctx, first, {
          kind: 'scalyHide',
          value: 2,
          label: 'Imposition des mains (+2 CA)',
          sourceId: caster.id,
          endsRound: round + 1,
        });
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
      addSpellStatus(caster, extra, roll);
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
    // --- Lot 10, étape 2 ---
    case 'invisibility': {
      if (!first) return;
      // Ceux qui la voyaient savent où elle se trouvait : elle leur est cachée (précision de Paizo).
      const knew = ctx.s.creatures.filter(
        (o) =>
          o.side !== first.side &&
          !o.dead &&
          o.mapId === first.mapId &&
          canPerceive(o) &&
          knowsWhere(detectionOf(ctx.s, ctx.world, o, first)),
      );
      const lasting = rank >= 4;
      first.effects = (first.effects ?? []).filter((e) => e.kind !== 'invisible');
      addEffect(ctx, first, {
        kind: 'invisible',
        value: rank,
        label: 'Invisible',
        sourceId: caster.id,
        endsRound: round + (lasting ? 10 : 100),
      });
      for (const o of knew) setStealth(first, o.id, 'hidden');
      log(
        ctx,
        'info',
        `${first.name} devient invisible${lasting ? ' pour 1 minute' : ' (jusqu’à sa première action hostile)'}.`,
      );
      return;
    }
    case 'seeTheUnseen': {
      addEffect(ctx, caster, {
        kind: 'seeUnseen',
        value: 1,
        label: 'Voir l’invisible',
        sourceId: caster.id,
        endsRound: round + 100,
      });
      log(ctx, 'info', `${caster.name} voit les créatures invisibles (masquées pour lui).`);
      return;
    }
    case 'darkvision': {
      if (!first) return;
      addEffect(ctx, first, {
        kind: 'darkvision',
        value: 1,
        label: 'Vision dans le noir',
        sourceId: caster.id,
        endsRound: round + 600,
      });
      forgetVision(ctx.s);
      log(ctx, 'info', `${first.name} voit dans le noir pendant 1 heure.`);
      return;
    }
    case 'darkness': {
      ctx.s.zones.push({
        id: `tenebres-${caster.id}-${round}-${ctx.s.rev}-${ctx.s.zones.length}`,
        kind: 'darkness',
        mapId: caster.mapId,
        cells: r.columns.map((c) => ({ x: c.x, y: c.y, layer: 0 })),
        dc: r.dc,
        casterId: caster.id,
        endsRound: round + (spell.durationRounds ?? 10),
        rank,
      });
      forgetVision(ctx.s);
      log(ctx, 'info', `Des ténèbres tombent sur ${r.columns.length} cases pour 1 minute.`);
      return;
    }
    case 'dispelMagic': {
      const col = r.columns[0];
      const target = col ? dispelTargetAt(ctx.s, ctx.world, caster, col) : null;
      if (!target) {
        log(ctx, 'info', 'Il n’y a rien à dissiper ici.');
        return;
      }
      const ok = counteract(
        ctx,
        caster,
        spellAttackOf(ctx, caster),
        target.dc,
        rank,
        target.rank,
        `Dissipation contre ${target.label}`,
      );
      if (!ok) return;
      if (target.kind === 'effect') {
        const holder = ctx.s.creatures.find((x) => x.id === target.creatureId);
        const e = holder?.effects?.find((x) => x === target.effect);
        if (holder && e) dropEffect(ctx, holder, e);
        if (e?.kind === 'darkvision') forgetVision(ctx.s);
      } else if (target.kind === 'summon') {
        const m = ctx.s.creatures.find((x) => x.id === target.creatureId);
        if (m) banishCreature(ctx, m, `${m.name} est renvoyé (Dissipation de la magie).`);
      } else {
        ctx.s.zones = ctx.s.zones.filter((z) => z.id !== target.zoneId);
        forgetVision(ctx.s);
      }
      log(ctx, 'info', `${target.label} est dissipé.`);
      return;
    }
    default:
      fail('not_allowed', `Effet de ${spell.name} non codé.`);
  }
}

/** Lot 10, étape 2 : modificateur de contre-action d'un lanceur (attaque de sort, statuts compris). */
export function spellAttackOf(ctx: Ctx, c: Creature): ModifierPart[] {
  const attack = templateOf(ctx.world, c).spellcasting?.attack ?? 0;
  return skillCheckParts(ctx.s, c, { label: 'modificateur de sort', value: attack });
}

/**
 * Lot 10, étape 2 : test de contre-action (Player Core p. 431). Réussite critique : contre un effet
 * de rang + 3 au plus ; réussite : + 1 ; échec : un rang inférieur au sien ; échec critique : rien.
 */
export function counteract(
  ctx: Ctx,
  actor: Creature,
  parts: ModifierPart[],
  dc: number,
  myRank: number,
  targetRank: number,
  label: string,
): boolean {
  const degree = rollCheck(ctx, actor, parts, dc, {
    label: `${label} (rang ${myRank} contre rang ${targetRank})`,
  });
  const max =
    degree === 'critSuccess'
      ? myRank + 3
      : degree === 'success'
        ? myRank + 1
        : degree === 'failure'
          ? myRank - 1
          : -1;
  const ok = targetRank <= max;
  log(
    ctx,
    'info',
    ok
      ? `Contre-action réussie (rang ${targetRank} ≤ ${max}).`
      : `Contre-action ratée (${degree === 'critFailure' ? 'échec critique' : `rang ${targetRank} > ${max}`}).`,
  );
  return ok;
}

/** Ce que Dissipation de la magie viserait sur cette case. */
export type DispelTarget =
  | {
      kind: 'effect';
      creatureId: string;
      effect: TimedEffect;
      dc: number;
      rank: number;
      label: string;
    }
  | { kind: 'summon'; creatureId: string; dc: number; rank: number; label: string }
  | { kind: 'zone'; zoneId: string; dc: number; rank: number; label: string };

/**
 * Lot 10, étape 2 : cible de Dissipation de la magie sur une case : sur un allié, l'effet de sort
 * hostile le plus puissant ; sur un ennemi, son effet de sort bénéfique le plus puissant (sinon,
 * s'il est convoqué, la convocation) ; sur une case sans créature, des Ténèbres ou une Graisse.
 */
export function dispelTargetAt(
  s: GameState,
  world: World,
  caster: Creature,
  p: { x: number; y: number },
): DispelTarget | null {
  const sideOf = (id?: string): string | undefined => s.creatures.find((x) => x.id === id)?.side;
  const c = s.creatures.find(
    (x) =>
      x.mapId === caster.mapId && !x.dead && !x.structure && x.pos.x === p.x && x.pos.y === p.y,
  );
  if (c) {
    const friendly = c.side === caster.side;
    const pick = (c.effects ?? [])
      .filter((e) => e.spellRank !== undefined)
      .filter((e) => (friendly ? sideOf(e.sourceId) !== c.side : sideOf(e.sourceId) === c.side))
      .sort((a, b) => (b.spellRank ?? 0) - (a.spellRank ?? 0))[0];
    if (pick)
      return {
        kind: 'effect',
        creatureId: c.id,
        effect: pick,
        dc: pick.dc ?? 15,
        rank: pick.spellRank ?? 1,
        label: `${pick.label} (${c.name})`,
      };
    if (c.summon && !friendly) {
      const summoner = s.creatures.find((x) => x.id === c.summon?.casterId);
      return {
        kind: 'summon',
        creatureId: c.id,
        dc: summoner ? spellDc(world, summoner) : 15,
        rank: c.summon.rank,
        label: `la convocation de ${c.name}`,
      };
    }
    return null;
  }
  const zone =
    s.zones.find(
      (z) =>
        z.kind === 'darkness' &&
        z.mapId === caster.mapId &&
        z.cells.some((q) => q.x === p.x && q.y === p.y),
    ) ??
    s.zones.find(
      (z) => z.mapId === caster.mapId && z.cells.some((q) => q.x === p.x && q.y === p.y),
    );
  if (!zone) return null;
  return {
    kind: 'zone',
    zoneId: zone.id,
    dc: zone.dc,
    rank: zone.rank ?? 1,
    label: ZONE_NAMES[zone.kind],
  };
}

/**
 * Lot 10, étape 2 : Contresort (don de magicien 1, Player Core p. 186). Quand une créature lance
 * un sort, un ennemi qui l'a préparé (emplacement non dépensé), qui voit le lanceur et qui a sa
 * réaction peut dépenser cet emplacement pour tenter de contrer le sort. Renvoie vrai si contré.
 */
export function tryCounterspell(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  castRank: number,
): boolean {
  const combat = ctx.s.combat;
  if (!combat || spell.rank === 0) return false;
  for (const w of ctx.s.creatures) {
    if (w.side === caster.side || w.dead || w.mapId !== caster.mapId || !canAct(w)) continue;
    if (!templateOf(ctx.world, w).abilities.counterspell) continue;
    if (!combat.reactionAvailable[w.id]) continue;
    const slots = (w.spellcasting?.slots ?? []).filter((x) => x.spellId === spell.id && !x.used);
    if (slots.length === 0) continue;
    const seen = detectionOf(ctx.s, ctx.world, w, caster);
    if (seen !== 'observed' && seen !== 'concealed') continue;
    // Le plus haut emplacement du sort : la meilleure contre-action.
    const slot = slots.reduce((a, b) => (b.rank > a.rank ? b : a));
    const yes = decide(ctx, {
      creatureId: w.id,
      otherId: caster.id,
      reaction: 'counterspell',
      title: 'Contresort',
      text: `${caster.name} lance ${spell.name} (rang ${castRank}). Dépenser votre ${spell.name} de rang ${slot.rank} pour tenter de le contrer ?`,
      defaultYes: w.reactions.counterspell ?? true,
    });
    if (!yes) continue;
    slot.used = true;
    combat.reactionAvailable[w.id] = false;
    ctx.events.push({ type: 'reaction', creatureId: w.id, name: 'Contresort' });
    log(ctx, 'reaction', `${w.name} tente un Contresort (${spell.name} de rang ${slot.rank}).`);
    const ok = counteract(
      ctx,
      w,
      spellAttackOf(ctx, w),
      spellDc(ctx.world, caster),
      slot.rank,
      castRank,
      `Contresort contre ${caster.name}`,
    );
    if (ok) {
      log(ctx, 'info', `Le sort de ${caster.name} est contré : ${spell.name} n’a aucun effet.`);
      return true;
    }
  }
  return false;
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
  const sanctuary = (actor.effects ?? []).some((e) => e.kind === 'sanctuary');
  // Lot 10, étape 2 : Invisibilité (rang 2 ou 3) cesse aussi après une action hostile.
  const invisible = (actor.effects ?? []).some((e) => e.kind === 'invisible' && e.value < 4);
  if (!sanctuary && !invisible) return;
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
  if (sanctuary) {
    actor.effects = (actor.effects ?? []).filter((e) => e.kind !== 'sanctuary');
    log(ctx, 'info', `${actor.name} agit avec hostilité : son Sanctuaire prend fin.`);
  }
  if (invisible) {
    actor.effects = (actor.effects ?? []).filter((e) => !(e.kind === 'invisible' && e.value < 4));
    ctx.events.push({ type: 'conditionChanged', creatureId: actor.id, text: 'Visible' });
    log(ctx, 'info', `${actor.name} agit avec hostilité : il redevient visible.`);
  }
}
