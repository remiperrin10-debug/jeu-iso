/**
 * Lot 7 (mode survie) : pièges posés sur la carte.
 *
 * Chausse-trappes (Player Core p. 287) : la première créature qui entre dans la case doit réussir
 * un test d'Acrobaties DD 14, sinon elle subit 1d4 dégâts perforants et 1 dégât de saignement
 * persistant ; tant qu'elle saigne ainsi, sa Vitesse baisse de 5 ft. Dès qu'elles ont fait des
 * dégâts, les chausse-trappes sont trop abîmées : la case redevient sûre.
 *
 * Hypothèses : le piège vaut pour tout le monde (alliés compris) ; le déplacement continue après le
 * test ; les ennemis ne contournent pas les pièges, les gardes si (26/12/2026).
 */
import { rawSkill } from '../data/wornOut.ts';
import { wornSkillBonus } from '../data/worn.ts';
import type { Pos } from '../grid/types.ts';
import { isSuccess } from '../rules/checks.ts';
import { hasRelic, hasUpgrade } from '../survival/relics.ts';
import { basicSaveFactor } from './spells.ts';
import { levelDc } from './spells11.ts';
import type { Creature, GameState, Trap } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { addEffect } from './effects.ts';
import {
  adjustDamage,
  applyDamage,
  countToll,
  log,
  rollCheck,
  rollDice,
  saveParts,
  setProne,
  templateOf,
} from './core.ts';

export const CALTROPS_DC = 14;

export function trapAt(s: GameState, mapId: string, p: Pos): Trap | undefined {
  return (s.traps ?? []).find(
    (t) => !t.spent && t.kind !== 'net' && t.mapId === mapId && t.pos.x === p.x && t.pos.y === p.y,
  );
}

/** Filet tendu à 5 ft de cette case (il ne prend que ce qui vole, au-dessus d'un sol). */
export function netAt(s: GameState, mapId: string, p: Pos): Trap | undefined {
  return (s.traps ?? []).find(
    (t) =>
      !t.spent &&
      t.kind === 'net' &&
      t.mapId === mapId &&
      Math.max(Math.abs(t.pos.x - p.x), Math.abs(t.pos.y - p.y)) <= 1,
  );
}

/**
 * Filet anti-volants (invention du jeu, d'après Lien terrestre) : une fois par vague. Renvoie vrai
 * si la créature est clouée au sol.
 */
export function triggerNet(ctx: Ctx, c: Creature, trap: Trap): boolean {
  const level = ctx.s.survival?.level ?? 3;
  ctx.s.traps = (ctx.s.traps ?? []).map((t) => (t.id === trap.id ? { ...t, spent: true } : t));
  ctx.events.push({
    type: 'trapTriggered',
    trapId: trap.id,
    kind: trap.kind,
    creatureId: c.id,
    spent: true,
  });
  const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), levelDc(level), {
    label: 'Réflexes (filet)',
  });
  if (isSuccess(degree)) {
    log(ctx, 'info', `${c.name} se dégage du filet.`);
    return false;
  }
  const endsRound = (ctx.s.combat?.round ?? 0) + (degree === 'critFailure' ? 50 : 2);
  const until = { sourceId: c.id, endsRound };
  addEffect(ctx, c, { kind: 'grounded', value: 1, label: 'Pris au filet', ...until });
  const land = templateOf(ctx.world, c).landSpeedFeet ?? 5;
  if (land < c.speedFeet)
    addEffect(ctx, c, {
      kind: 'speed',
      value: land - c.speedFeet,
      label: `Au sol (${land} ft)`,
      ...until,
    });
  log(ctx, 'info', `${c.name} est pris dans un filet et s’écrase au sol.`);
  if (!c.prone) setProne(ctx, c, 'filet');
  return true;
}

/** La créature entre dans la case d'un piège. */
export function triggerTrap(ctx: Ctx, c: Creature, trap: Trap): void {
  if (trap.kind === 'pit') return fallInPit(ctx, c, trap);
  const t = templateOf(ctx.world, c);
  const acrobatics = (t.skills?.acrobatics ?? rawSkill(t, 'dex')) + wornSkillBonus(c, 'acrobatics');
  const degree = rollCheck(ctx, c, [{ label: 'Acrobaties', value: acrobatics }], CALTROPS_DC, {
    label: 'Acrobaties (chausse-trappes)',
  });
  if (isSuccess(degree)) {
    log(ctx, 'info', `${c.name} évite les chausse-trappes.`);
    ctx.events.push({
      type: 'trapTriggered',
      trapId: trap.id,
      kind: trap.kind,
      creatureId: c.id,
      spent: false,
    });
    return;
  }
  const roll = rollDice(ctx, hasUpgrade(ctx.s, 'barbeles') ? 3 : 1, 4);
  const dealt = adjustDamage(ctx, c, roll.total, 'piercing');
  log(ctx, 'damage', `${c.name} marche sur des chausse-trappes : ${roll.text} = ${dealt} dégâts.`);
  const spent = dealt > 0 && !hasRelic(ctx.s, 'ressort');
  if (spent) ctx.s.traps = (ctx.s.traps ?? []).filter((x) => x.id !== trap.id);
  ctx.events.push({
    type: 'trapTriggered',
    trapId: trap.id,
    kind: trap.kind,
    creatureId: c.id,
    spent,
  });
  countToll(ctx, 'caltrops', c, () => applyDamage(ctx, c, dealt, false));
  if (c.dead || !ctx.s.creatures.includes(c) || dealt <= 0) return;
  // Saignement persistant (sauf immunité), et −5 ft de Vitesse tant qu'il dure.
  if (t.immunities?.includes('bleed') || c.persistent.some((p) => p.type === 'bleed')) return;
  c.persistent.push({ amount: 1, type: 'bleed', slowFeet: 5 });
  c.speedFeet = Math.max(5, c.speedFeet - 5);
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Saigne (−5 ft)' });
  log(ctx, 'info', `${c.name} saigne (1 dégât persistant, −5 ft de Vitesse).`);
}

/** Fosse à pieux (invention du jeu) : une fois par vague, Réflexes de base au DD du niveau. */
function fallInPit(ctx: Ctx, c: Creature, trap: Trap): void {
  const level = ctx.s.survival?.level ?? 3;
  ctx.s.traps = (ctx.s.traps ?? []).map((t) => (t.id === trap.id ? { ...t, spent: true } : t));
  ctx.events.push({
    type: 'trapTriggered',
    trapId: trap.id,
    kind: trap.kind,
    creatureId: c.id,
    spent: true,
  });
  const roll = rollDice(ctx, level + (hasUpgrade(ctx.s, 'fosses') ? 2 : 0), 6);
  const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), levelDc(level), {
    label: 'Réflexes (fosse à pieux)',
  });
  const amount = Math.floor(roll.total * basicSaveFactor(degree));
  log(ctx, 'damage', `${c.name} tombe dans une fosse à pieux : ${roll.text}, ${amount} dégâts.`);
  if (amount > 0)
    countToll(ctx, 'pit', c, () =>
      applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'piercing'), degree === 'critFailure'),
    );
  if (!isSuccess(degree) && !c.dead && ctx.s.creatures.includes(c) && !c.prone)
    setProne(ctx, c, 'fosse à pieux');
}
