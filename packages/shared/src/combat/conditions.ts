/**
 * Lot 9, étape 4 : états du Player Core (p. 442-447) qui manquaient.
 *  - aveuglé : ne voit rien (les autres sont au mieux cachés : entendus) ; −4 de statut en
 *    Perception ; ébloui : tout lui est masqué (test nu DD 5) ;
 *  - assourdi : n'entend rien (une créature qu'il ne voit pas lui est non détectée) ; −2 de
 *    statut à l'initiative ;
 *  - fatigué : −1 de statut à la CA et aux sauvegardes, jusqu'au repos ;
 *  - drainé N : −N de statut aux tests de Constitution (Vigueur) ; PV max − N × niveau ;
 *  - condamné N : mort à mourant 4 − N ;
 *  - confus : pris au dépourvu, ni réaction ni Retarder ; frappe au hasard (lui-même s'il n'a
 *    pas d'autre cible) ; test nu DD 11 pour en sortir quand une attaque ou un sort le blesse ;
 *  - fasciné : −2 de statut en Perception et en compétences ; pas d'action de concentration sauf
 *    envers ce qui le fascine ; prend fin si l'on agit avec hostilité contre lui ou ses alliés ;
 *  - accéléré : une action de plus par tour, pour Frapper ou Marcher seulement.
 * Les sources (sorts, monstres) viendront avec les lots 10 et 12.
 */
import { inMeleeReach } from '../rules/geometry.ts';
import { isBlinded, isConfused, isDeafened, isFascinated } from './flags.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { evaluateStrike, fail, log, performStrike, strikeSelf, templateOf } from './core.ts';
import { attacksOf } from '../inventory/hands.ts';

export { hasEffect, isBlinded, isConfused, isDazzled, isDeafened, isFascinated } from './flags.ts';

/** PV maximum, moins le drainé (niveau × valeur), au moins 1. */
/** Rogue Riders : ce que coûte une chute à 0 PV (road/worn.ts). */
export const WORN_SHARE = 0.2;
export const WORN_MOST = 3;

export function maxHpOf(world: World, c: Creature): number {
  const t = templateOf(world, c);
  const whole = t.hpMax + (c.bonusHp ?? 0) - (c.drained ?? 0) * Math.max(1, t.level);
  return Math.max(1, c.worn ? Math.floor(whole * (1 - WORN_SHARE * c.worn)) : whole);
}

/** Valeur de mourant qui tue (4, ou 5 avec Increvable, moins condamné). */
export function deathThreshold(world: World, c: Creature): number {
  const base = templateOf(world, c).abilities.diehard ? 5 : 4;
  return Math.max(1, base - (c.doomed ?? 0));
}

/** Malus de statut à la Perception (le plus fort ; effrayé compris). */
export function perceptionStatusPenalty(c: Creature, initiative = false): number {
  return Math.max(
    c.frightened,
    isBlinded(c) ? 4 : 0,
    isFascinated(c) ? 2 : 0,
    initiative && isDeafened(c) ? 2 : 0,
    // Lot 12 : Chant gobelin.
    (c.effects ?? []).some((e) => e.kind === 'goblinSong') ? 1 : 0,
  );
}

/** Lot 10 : bonus de statut à la Perception (Héroïsme, fortifié). */
export function perceptionBonus(c: Creature): number {
  return Math.max(
    (c.effects ?? []).some((e) => e.kind === 'heroism') ? 1 : 0,
    (c.effects ?? []).reduce((m, e) => (e.kind === 'fortified' ? Math.max(m, e.value) : m), 0),
  );
}

/** Drainé : on garde la plus forte valeur ; les PV perdus suivent (niveau × écart). */
export function applyDrained(ctx: Ctx, c: Creature, value: number): void {
  const before = c.drained ?? 0;
  if (value <= before) return;
  const lvl = Math.max(1, templateOf(ctx.world, c).level);
  c.drained = value;
  c.hp = Math.max(
    c.dying > 0 ? 0 : 1,
    Math.min(c.hp - (value - before) * lvl, maxHpOf(ctx.world, c)),
  );
  if (c.dying === 0 && c.hp < 1) c.hp = 1;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: `Drainé ${value}` });
  log(ctx, 'info', `${c.name} est drainé ${value} (PV max ${maxHpOf(ctx.world, c)}).`);
}

/** Lot 9 : repos (entre deux vagues, nuit) : fatigué disparaît, drainé et condamné baissent de 1. */
export function restRecovery(c: Creature): void {
  delete c.fatigued;
  if (c.drained) c.drained -= 1;
  if (c.drained === 0) delete c.drained;
  if (c.doomed) c.doomed -= 1;
  if (c.doomed === 0) delete c.doomed;
}

/**
 * Confus, au début de son tour : chaque action sert à Frapper une créature au hasard à sa portée
 * (alliés compris) ; sans autre cible, il se frappe lui-même (touché d'office, sans critique).
 */
export function confusedTurn(ctx: Ctx, c: Creature): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  log(ctx, 'info', `${c.name} est confus : il frappe au hasard.`);
  for (let guard = 0; guard < 4; guard++) {
    const now = ctx.s.creatures.find((x) => x.id === c.id);
    if (!now || !ctx.s.combat || ctx.s.combat.activeId !== c.id) return;
    if (ctx.s.combat.actionsLeft < 1 || now.dead || now.unconscious || !isConfused(now)) return;
    const options = strikeOptions(ctx.s, ctx.world, now);
    ctx.s.combat.actionsLeft -= 1;
    ctx.s.combat.turnFresh = false;
    if (options.length > 0) {
      const pick = options[ctx.dice.die(options.length) - 1] ?? options[0];
      if (!pick) return;
      const target = ctx.s.creatures.find((x) => x.id === pick.targetId);
      if (target) performStrike(ctx, now, target, pick.weaponId);
      continue;
    }
    const melee = attacksOf(ctx.world, now).find((a) => !a.noDamage);
    if (!melee) {
      log(ctx, 'info', `${now.name} babille, l’esprit ailleurs.`);
      continue;
    }
    strikeSelf(ctx, now, melee.weaponId);
  }
}

/** Frappes possibles maintenant contre une autre créature (une par cible, la première arme). */
function strikeOptions(
  s: GameState,
  world: World,
  c: Creature,
): { targetId: string; weaponId: string }[] {
  const out: { targetId: string; weaponId: string }[] = [];
  for (const t of s.creatures) {
    if (t.id === c.id || t.dead || t.structure || t.mapId !== c.mapId) continue;
    for (const a of attacksOf(world, c)) {
      if (a.noDamage) continue;
      const ev = evaluateStrike(s, world, c, t, a.weaponId);
      if (!ev.possible) continue;
      // Au contact d'abord ; à distance seulement si personne n'est au contact.
      out.push({ targetId: t.id, weaponId: a.weaponId });
      break;
    }
  }
  const melee = out.filter((o) => {
    const t = s.creatures.find((x) => x.id === o.targetId);
    return t ? inMeleeReach(world, c, t) : false;
  });
  return melee.length > 0 ? melee : out;
}

/** Confus blessé par une attaque ou un sort : test nu DD 11 pour reprendre ses esprits. */
export function confusionRecovery(ctx: Ctx, c: Creature): void {
  if (!isConfused(c) || c.dead) return;
  const natural = ctx.dice.die(20);
  if (natural >= 11) {
    c.effects = (c.effects ?? []).filter((e) => e.kind !== 'confused');
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'N’est plus confus' });
    log(ctx, 'info', `${c.name} reprend ses esprits (test nu ${natural} contre DD 11).`);
  } else {
    log(ctx, 'info', `${c.name} reste confus (test nu ${natural} contre DD 11).`);
  }
}

/** Fasciné : une action hostile contre lui ou un allié y met fin (pour tout son camp). */
export function endFascination(ctx: Ctx, side: Creature['side']): void {
  for (const c of ctx.s.creatures) {
    if (c.side !== side || !isFascinated(c)) continue;
    c.effects = (c.effects ?? []).filter((e) => e.kind !== 'fascinated');
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'N’est plus fasciné' });
    log(ctx, 'info', `${c.name} n’est plus fasciné.`);
  }
}

/** Créatures visées par une intention (pour la fin de la fascination). */
export function intentTargets(intent: Intent): string[] {
  const out: string[] = [];
  if ('targetId' in intent && typeof intent.targetId === 'string') out.push(intent.targetId);
  if ('targetIds' in intent && Array.isArray(intent.targetIds)) out.push(...intent.targetIds);
  return out;
}

/** Actions de concentration (Player Core) que la fascination interdit, sauf envers sa source. */
const CONCENTRATE = new Set<Intent['type']>([
  'demoralize',
  'seek',
  'castSpell',
  'sustain',
  'huntPrey',
]);

/** Refuse une action de concentration d'un fasciné, sauf si elle ne vise que ce qui le fascine. */
export function checkFascinated(ctx: Ctx, intent: Intent): void {
  if (!CONCENTRATE.has(intent.type) || !('creatureId' in intent)) return;
  const c = ctx.s.creatures.find((x) => x.id === intent.creatureId);
  if (!c || !isFascinated(c)) return;
  const sources = new Set(
    (c.effects ?? []).filter((e) => e.kind === 'fascinated').map((e) => e.sourceId),
  );
  const targets = intentTargets(intent);
  if (targets.length > 0 && targets.every((id) => sources.has(id))) return;
  fail(
    'not_allowed',
    `${c.name} est fasciné : pas d’action de concentration (sauf envers ce qui le fascine).`,
  );
}

/** Accéléré : la Frappe et Marcher peuvent utiliser l'action en plus. */
export function quickenedQualifies(intent: Intent): boolean {
  return intent.type === 'strike' || intent.type === 'stride' || intent.type === 'strikeCell';
}
