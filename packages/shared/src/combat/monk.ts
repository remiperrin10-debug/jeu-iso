/**
 * Moine (Player Core 2 p. 114-123) :
 *  - Déluge de coups (Flurry of Blows, p. 116) : 1 action, déluge : deux Frappes à mains nues, au
 *    malus d'attaques multiples normal. Hypothèse du jeu : une seule cible au choix ; si le premier
 *    coup la met hors de combat, le second va à l'ennemi voisin le plus blessé ; les deux dégâts ne
 *    sont pas additionnés avant les résistances ;
 *  - Coups étourdissants (Stunning Blows, don 2, p. 121) : si l'une des deux blesse, Vigueur contre
 *    le DD de classe : échec, étourdi 1 ; échec critique, étourdi 3 (incapacité) ;
 *  - Posture du tigre (Tiger Stance, don 1, p. 119) : 1 action, voir ranged.ts (takeStance) ;
 *  - Entaille du tigre (Tiger Slash, don 6, p. 123) : 2 actions, en posture : deux dés de plus, et la
 *    cible est repoussée de 5 ft ; au critique, la Force s'ajoute au saignement.
 */
import type { Creature, GameState, World } from '../state/types.ts';
import { canAct, inMeleeReach } from '../rules/geometry.ts';
import { attacksOf } from '../inventory/hands.ts';
import { weaponById } from '../data/items.ts';
import type { Ctx } from './core.ts';
import {
  evaluateStrike,
  fail,
  getCreature,
  log,
  performStrike,
  rollCheck,
  saveParts,
  templateOf,
} from './core.ts';
import { classDc } from './critSpec.ts';
import { hasEffect } from './flags.ts';
import { pushCreature } from './summons.ts';

/** L'attaque à mains nues qu'il peut porter maintenant. */
export function bareHands(world: World, c: Creature): string | null {
  return (
    attacksOf(world, c).find((a) => weaponById(a.weaponId).category === 'unarmed')?.weaponId ?? null
  );
}

export function flurryBlocked(s: GameState, world: World, c: Creature): string | null {
  if (!templateOf(world, c).abilities.flurryOfBlows) return 'Il ne connaît pas ce déluge.';
  if (s.combat?.flourishUsed) return 'Une seule action de déluge par tour';
  return bareHands(world, c) ? null : 'Il faut une main libre';
}

export function flurryOfBlows(ctx: Ctx, c: Creature, targetId: string): void {
  const { s, world } = ctx;
  const combat = s.combat;
  const why = flurryBlocked(s, world, c);
  const weaponId = bareHands(world, c);
  if (why || !weaponId || !combat) fail('not_allowed', why ?? 'Impossible.');
  const first = getCreature(s, targetId);
  const ev = evaluateStrike(s, world, c, first, weaponId);
  if (!ev.possible) fail(ev.reasonCode ?? 'invalid_target', ev.reason ?? 'Cible impossible.');
  combat.actionsLeft -= 1;
  combat.flourishUsed = true;
  log(ctx, 'info', `${c.name} : Déluge de coups.`);
  const hurt = new Set<string>();
  let target: Creature | undefined = first;
  for (let i = 0; i < 2 && target; i++) {
    const before: number = target.hp + target.tempHp;
    performStrike(ctx, c, target, weaponId);
    if (target.hp + target.tempHp < before) hurt.add(target.id);
    if (!canAct(c)) return;
    if (target.dead || target.unconscious) target = nextTarget(ctx, c, weaponId);
  }
  if (!templateOf(world, c).abilities.stunningBlows) return;
  for (const id of hurt) stun(ctx, c, id);
}

function nextTarget(ctx: Ctx, c: Creature, weaponId: string): Creature | undefined {
  return ctx.s.creatures
    .filter(
      (x) =>
        x.side !== c.side &&
        !x.structure &&
        !x.dead &&
        !x.unconscious &&
        x.mapId === c.mapId &&
        inMeleeReach(ctx.world, c, x) &&
        evaluateStrike(ctx.s, ctx.world, c, x, weaponId).possible,
    )
    .sort((a, b) => a.hp - b.hp)[0];
}

function stun(ctx: Ctx, c: Creature, id: string): void {
  const t = ctx.s.creatures.find((x) => x.id === id);
  if (!t || t.dead || t.unconscious || t.structure) return;
  const degree = rollCheck(ctx, t, saveParts(ctx.world, t, 'fortitude'), classDc(ctx.world, c), {
    label: 'Vigueur contre les Coups étourdissants',
    sourceId: c.id,
    // Incapacité : une cible de plus haut niveau que lui améliore son résultat.
    incapacitationRank: templateOf(ctx.world, c).level / 2,
  });
  const n = degree === 'critFailure' ? 3 : degree === 'failure' ? 1 : 0;
  if (n === 0) return;
  t.stunned = Math.max(t.stunned ?? 0, n);
  ctx.events.push({ type: 'conditionChanged', creatureId: t.id, text: `Étourdi ${n}` });
  log(ctx, 'info', `${t.name} est étourdi ${n}.`);
}

export function slashBlocked(world: World, c: Creature): string | null {
  if (!templateOf(world, c).abilities.tigerSlash) return 'Il ne connaît pas cette entaille.';
  if (!hasEffect(c, 'tigerStance')) return 'Il faut la Posture du tigre';
  return bareHands(world, c) ? null : 'Il faut une main libre';
}

/** Dés d'arme en plus de l'Entaille du tigre. */
export const SLASH_DICE = 2;

export function tigerSlash(ctx: Ctx, c: Creature, targetId: string): void {
  const { s, world } = ctx;
  const why = slashBlocked(world, c);
  const weaponId = bareHands(world, c);
  if (why || !weaponId || !s.combat) fail('not_allowed', why ?? 'Impossible.');
  const target = getCreature(s, targetId);
  const ev = evaluateStrike(s, world, c, target, weaponId, { extraDice: SLASH_DICE });
  if (!ev.possible) fail(ev.reasonCode ?? 'invalid_target', ev.reason ?? 'Cible impossible.');
  s.combat.actionsLeft -= 2;
  log(ctx, 'info', `${c.name} : Entaille du tigre.`);
  const degree = performStrike(ctx, c, target, weaponId, { extraDice: SLASH_DICE });
  if (degree !== 'success' && degree !== 'critSuccess') return;
  if (degree === 'critSuccess') {
    const bleed = target.persistent.find((p) => p.type === 'bleed' && p.dice);
    if (bleed) bleed.amount = Math.max(bleed.amount, templateOf(world, c).attributes.str);
  }
  if (!target.dead && !target.structure && canAct(c)) pushCreature(ctx, c, target, 5);
}
