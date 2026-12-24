/**
 * Dons ajoutés le 24/12/2026 (Player Core et Player Core 2, relevés sur Archives of Nethys).
 *  - Magicien : Frappes ensorcelées, Arrivée explosive, Sort d'école avancé (Absorption d'énergie,
 *    Spirale d'horreurs, Forme changeante), Conservation du lien ; Increvable (don général).
 *  - Renforts : Blocage rapide (Kael 8), Combat à l'aveugle (Lyra 8), Tranchant (Bram 6), En bande
 *    et Coup de poignard opportun (Sora 6 et 8), Guérison partagée (Isaure 6), Chant funeste
 *    (Elio 6).
 * Combat à l'aveugle, En bande et Increvable tiennent en une ligne là où la règle s'applique
 * (core.ts, geometry.ts, conditions.ts).
 */
import { DAMAGE_TYPE_LABELS } from '../data/spells.ts';
import type { SpellDef } from '../data/spells.ts';
import { weaponById } from '../data/items.ts';
import { canAct, creaturesOnMap, distanceFeet, inMeleeReach } from '../rules/geometry.ts';
import type { Creature } from '../state/types.ts';
import { attacksOf } from '../inventory/hands.ts';
import { fearless } from '../survival/relics.ts';
import { forgetVision } from '../vision/view.ts';
import type { Ctx } from './core.ts';
import {
  applyDamage,
  decide,
  evaluateStrike,
  heal,
  log,
  performStrike,
  rollCheck,
  rollDice,
  saveParts,
  templateOf,
} from './core.ts';
import { addEffect, dropEffect } from './effects.ts';
import { maxHpOf } from './conditions.ts';

// ---------------------------------------------------------------------------
// Auras de peur : Chant funeste (barde) et Spirale d'horreurs (magicien)

/** Cette créature est-elle dans une aura de peur ennemie ? */
export function inDread(ctx: Ctx, c: Creature): Creature | undefined {
  if (c.structure || c.dead || fearless(ctx.s, c)) return undefined;
  if ((templateOf(ctx.world, c).traits ?? []).includes('mindless')) return undefined;
  return ctx.s.creatures.find(
    (x) =>
      x.dread &&
      x.side !== c.side &&
      !x.dead &&
      x.mapId === c.mapId &&
      distanceFeet(x.pos, c.pos) <= x.dread.radius,
  );
}

/** Effrayé 1 au moins pour qui se trouve dans l'aura. */
export function dreadTouch(ctx: Ctx, c: Creature): void {
  if (c.frightened >= 1) return;
  const by = inDread(ctx, c);
  if (!by?.dread) return;
  c.frightened = 1;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Effrayé 1' });
  log(ctx, 'info', `${c.name} est effrayé 1 (${by.dread.label}).`);
}

export function startDread(ctx: Ctx, caster: Creature, spell: SpellDef, rounds: number): void {
  const round = ctx.s.combat?.round ?? 0;
  caster.dread = {
    spellId: spell.id,
    label: spell.name,
    radius: spell.range,
    endsRound: round + rounds,
    ...(spell.composition ? {} : { sustainedRound: round }),
  };
  for (const c of [...ctx.s.creatures]) dreadTouch(ctx, c);
  log(
    ctx,
    'info',
    `${spell.name} : à ${spell.range} ft de ${caster.name}, les ennemis sont effrayés 1 et ne peuvent pas descendre en dessous.`,
  );
}

/** Maintenir la Spirale d'horreurs (1 action). Renvoie faux si ce n'est pas ce sort. */
export function sustainDread(ctx: Ctx, c: Creature, spellId: string): boolean {
  const combat = ctx.s.combat;
  if (!combat || c.dread?.spellId !== spellId || c.dread.sustainedRound === undefined) return false;
  if (c.dread.sustainedRound >= combat.round) return false;
  combat.actionsLeft -= 1;
  c.dread.sustainedRound = combat.round;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: c.dread.label });
  log(ctx, 'info', `${c.name} maintient ${c.dread.label}.`);
  for (const x of [...ctx.s.creatures]) dreadTouch(ctx, x);
  return true;
}

export function endDread(ctx: Ctx, c: Creature): void {
  if (!c.dread) return;
  log(ctx, 'info', `Fin du sort de ${c.name} : ${c.dread.label}.`);
  delete c.dread;
}

// ---------------------------------------------------------------------------
// Magicien

/** Frappes ensorcelées : après un sort (pas un tour de magie), +1d6 aux Frappes de ce tour. */
export function bespell(ctx: Ctx, caster: Creature, spell: SpellDef): void {
  const combat = ctx.s.combat;
  if (!combat || combat.activeId !== caster.id || spell.rank === 0) return;
  if (!templateOf(ctx.world, caster).abilities.bespellStrikes) return;
  // Une fois par tour : le premier sort du tour compte.
  if ((caster.effects ?? []).some((e) => e.kind === 'bespell')) return;
  const type = spell.damage?.type ?? 'force';
  addEffect(ctx, caster, {
    kind: 'bespell',
    value: 1,
    damageType: type,
    label: `Frappes ensorcelées (+1d6 ${DAMAGE_TYPE_LABELS[type] ?? type})`,
    sourceId: caster.id,
    endsRound: combat.round,
    atTurnEnd: true,
  });
}

/** Arrivée explosive : 1d4 de feu par rang à 10 ft de la créature convoquée, Réflexes basique. */
export function explosiveArrival(
  ctx: Ctx,
  caster: Creature,
  summoned: Creature,
  rank: number,
  dc: number,
  factor: (degree: string) => number,
): void {
  const roll = rollDice(ctx, rank, 4);
  log(ctx, 'damage', `Arrivée explosive : ${roll.text} = ${roll.total} de feu.`);
  ctx.events.push({
    type: 'bossZone',
    creatureId: summoned.id,
    name: 'Arrivée explosive',
    damage: 'fire',
    cells: (ctx.world.maps[summoned.mapId]?.def.cells ?? [])
      .filter((c) => c.walkable && distanceFeet(c, summoned.pos) <= 10)
      .map((c) => ({ x: c.x, y: c.y, layer: c.layer })),
  });
  const near = creaturesOnMap(ctx.s, summoned.mapId).filter(
    (c) => c.id !== summoned.id && !c.dead && distanceFeet(c.pos, summoned.pos) <= 10,
  );
  for (const c of near) {
    if (c.dead || !ctx.s.creatures.includes(c)) continue;
    if (c.structure) {
      applyDamage(ctx, c, roll.total, false, 0, 'fire');
      continue;
    }
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), dc, {
      label: 'Réflexes contre Arrivée explosive',
      sourceId: caster.id,
    });
    const amount = Math.floor(roll.total * factor(degree));
    if (amount > 0) applyDamage(ctx, c, amount, degree === 'critFailure', 0, 'fire');
  }
}

const ABSORBED: readonly string[] = ['acid', 'cold', 'electricity', 'fire'];

/** Résistance d'Absorption d'énergie : 15 au rang 4, +5 par rang. */
export function absorptionAt(level: number): number {
  return 15 + 5 * Math.max(0, Math.ceil(level / 2) - 4);
}

/** Absorption d'énergie (réaction, 1 point de focalisation) : renvoie les dégâts restants. */
export function absorbEnergy(ctx: Ctx, target: Creature, amount: number, type: string): number {
  const combat = ctx.s.combat;
  const t = templateOf(ctx.world, target);
  if (
    !combat ||
    combat.outcome ||
    ctx.quietDamage ||
    amount <= 0 ||
    !ABSORBED.includes(type) ||
    !t.spellcasting?.focus?.spells.includes('energyAbsorption') ||
    (target.spellcasting?.focusPoints ?? 0) < 1 ||
    !combat.reactionAvailable[target.id] ||
    !canAct(target)
  )
    return amount;
  const res = absorptionAt(t.level);
  const label = DAMAGE_TYPE_LABELS[type] ?? type;
  const use = decide(ctx, {
    creatureId: target.id,
    reaction: 'energyAbsorption',
    title: 'Absorption d’énergie',
    text: `${target.name} va subir ${amount} dégâts (${label}). Absorption d’énergie en retire ${Math.min(res, amount)}, pour 1 point de focalisation.`,
    defaultYes: target.reactions.energyAbsorption ?? true,
  });
  if (!use || !target.spellcasting) return amount;
  combat.reactionAvailable[target.id] = false;
  target.spellcasting.focusPoints -= 1;
  const out = Math.max(0, amount - res);
  ctx.events.push({ type: 'reaction', creatureId: target.id, name: 'Absorption d’énergie' });
  log(ctx, 'reaction', `${target.name} absorbe l’énergie (${label}) : ${amount} → ${out}.`);
  return out;
}

/** Choix de la Forme changeante. */
export const SHIFTING_FORMS: readonly { id: string; name: string; tip: string }[] = [
  { id: 'speed', name: 'Jambes de cerf', tip: '+20 ft de Vitesse.' },
  { id: 'claws', name: 'Griffes', tip: 'Deux griffes : 1d8 tranchant, agiles, finesse.' },
  { id: 'darkvision', name: 'Yeux de hibou', tip: 'Vision dans le noir.' },
];

export function shiftForm(ctx: Ctx, caster: Creature, choice: string | undefined): void {
  const form = SHIFTING_FORMS.find((f) => f.id === choice) ?? SHIFTING_FORMS[0];
  if (!form) return;
  // Une seule forme à la fois.
  for (const e of [...(caster.effects ?? [])])
    if (e.label.startsWith('Forme changeante')) dropEffect(ctx, caster, e);
  addEffect(ctx, caster, {
    kind: form.id === 'claws' ? 'claws' : form.id === 'darkvision' ? 'darkvision' : 'speed',
    value: form.id === 'speed' ? 20 : 1,
    label: `Forme changeante : ${form.name}`,
    sourceId: caster.id,
    endsRound: (ctx.s.combat?.round ?? 0) + 10,
  });
  forgetVision(ctx.s);
}

// ---------------------------------------------------------------------------
// Renforts

/** Guérison partagée : un autre blessé à portée regagne le rang du sort (le plus atteint). */
export function communalHealing(
  ctx: Ctx,
  caster: Creature,
  healed: Creature,
  rank: number,
  range: number,
): void {
  if (!templateOf(ctx.world, caster).abilities.communalHealing) return;
  const other = creaturesOnMap(ctx.s, caster.mapId)
    .filter(
      (c) =>
        c.id !== healed.id &&
        c.side === caster.side &&
        !c.dead &&
        !c.structure &&
        c.hp < maxHpOf(ctx.world, c) &&
        distanceFeet(c.pos, caster.pos) <= range,
    )
    .sort((a, b) => a.hp / maxHpOf(ctx.world, a) - b.hp / maxHpOf(ctx.world, b))[0];
  if (other) heal(ctx, other, rank, 'Guérison partagée', 'spell');
}

const meleeWeapon = (ctx: Ctx, c: Creature): string | undefined =>
  attacksOf(ctx.world, c).find((a) => weaponById(a.weaponId).kind === 'melee')?.weaponId;

/**
 * Tranchant (barbare 6, réaction, en rage) : sa Frappe au contact vient d'abattre un ennemi : une
 * Frappe contre un autre, à côté de celui-ci et à portée. À son tour, la pénalité d'attaques
 * multiples s'applique.
 */
export function cleave(ctx: Ctx, attacker: Creature, fallen: Creature, weaponId: string): void {
  const combat = ctx.s.combat;
  if (
    !combat ||
    combat.activeId !== attacker.id ||
    !attacker.raging ||
    !templateOf(ctx.world, attacker).abilities.cleave ||
    !combat.reactionAvailable[attacker.id] ||
    !canAct(attacker)
  )
    return;
  const next = creaturesOnMap(ctx.s, attacker.mapId)
    .filter(
      (c) =>
        c.id !== fallen.id &&
        c.side !== attacker.side &&
        !c.dead &&
        !c.structure &&
        distanceFeet(c.pos, fallen.pos) <= 5 &&
        evaluateStrike(ctx.s, ctx.world, attacker, c, weaponId).possible,
    )
    .sort((a, b) => a.hp - b.hp)[0];
  if (!next) return;
  const use = decide(ctx, {
    creatureId: attacker.id,
    reaction: 'cleave',
    title: 'Tranchant',
    text: `${attacker.name} vient d’abattre ${fallen.name}. Il peut frapper ${next.name} dans le même élan (la pénalité d’attaques multiples compte).`,
    defaultYes: attacker.reactions.cleave ?? true,
  });
  if (!use) return;
  combat.reactionAvailable[attacker.id] = false;
  ctx.events.push({ type: 'reaction', creatureId: attacker.id, name: 'Tranchant' });
  log(ctx, 'reaction', `${attacker.name} poursuit son geste (Tranchant).`);
  performStrike(ctx, attacker, next, weaponId);
}

/** Coup de poignard opportun (roublard 8, réaction) : un allié touche au contact, elle frappe. */
export function opportuneBackstab(ctx: Ctx, attacker: Creature, target: Creature): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  for (const r of creaturesOnMap(ctx.s, target.mapId)) {
    if (target.dead || !ctx.s.creatures.includes(target)) return;
    if (
      r.id === attacker.id ||
      r.side !== attacker.side ||
      r.side === target.side ||
      !templateOf(ctx.world, r).abilities.opportuneBackstab ||
      !combat.reactionAvailable[r.id] ||
      !canAct(r) ||
      !inMeleeReach(ctx.world, r, target)
    )
      continue;
    const weaponId = meleeWeapon(ctx, r);
    if (
      !weaponId ||
      !evaluateStrike(ctx.s, ctx.world, r, target, weaponId, { reaction: true }).possible
    )
      continue;
    const use = decide(ctx, {
      creatureId: r.id,
      reaction: 'opportuneBackstab',
      title: 'Coup de poignard opportun',
      text: `${attacker.name} vient de toucher ${target.name}. ${r.name} peut le frapper à son tour, sans pénalité d’attaques multiples.`,
      defaultYes: r.reactions.opportuneBackstab ?? true,
    });
    if (!use) continue;
    combat.reactionAvailable[r.id] = false;
    ctx.events.push({ type: 'reaction', creatureId: r.id, name: 'Coup de poignard opportun' });
    log(ctx, 'reaction', `${r.name} profite de l’ouverture contre ${target.name}.`);
    performStrike(ctx, r, target, weaponId, { reaction: true });
  }
}
