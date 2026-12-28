/**
 * Bombes d'alchimiste (Player Core 2 p. 58-67 et 282-284). La bombardière prépare et lance en une
 * action (Bombardier rapide). Une bombe à formule coûte une dose ; la fiole instable (Quick Vial) ne
 * coûte rien : elle fait moins mal, mais prend le type de dégâts qui gêne le plus la cible.
 *
 *  - feu grégeois : 1d8 feu, feu persistant et éclaboussure égaux au nombre de dés ;
 *  - flacon de foudre : 1d6 électricité, la cible est prise au dépourvu jusqu'à votre prochain tour ;
 *  - fiole de givre : 1d6 froid, −5 ft de Vitesse (−10 ft au niveau 3) jusqu'à la fin de son prochain
 *    tour ;
 *  - deux dés et +1 d'objet au niveau 3 (fiole instable : 4), trois et +2 au 11 (12).
 *
 * Éclaboussure : la cible et ses voisins à 5 ft, touchés même quand la bombe rate (pas sur un échec
 * critique), jamais doublée. Bombardière : si un allié devait être éclaboussé, seule la cible l'est.
 */
import type { AttackProfile, CreatureTemplate } from '../data/templates.ts';
import { weaponById } from '../data/items.ts';
import type { WeaponDef } from '../data/items.ts';
import { distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { adjustDamage, applyDamage, bestDamageType, log, templateOf } from './core.ts';
import { addEffect, addPersistent } from './effects.ts';

export function dosesLeft(world: World, c: Creature): number {
  return c.doses ?? templateOf(world, c).abilities.bombs ?? 0;
}

/** Éclaboussure de cette bombe entre ces mains. */
export function splashOf(t: CreatureTemplate, attack: AttackProfile): number {
  const base = 1 + (attack.striking ?? 0);
  if (t.abilities.expandedSplash) return base + t.attributes.int;
  return t.abilities.splashInt ? Math.max(base, t.attributes.int) : base;
}

/** Qui sera éclaboussé si la bombe vise cette cible (la cible comprise). */
export function splashed(
  s: GameState,
  world: World,
  thrower: Creature,
  target: Creature,
): Creature[] {
  const feet = templateOf(world, thrower).abilities.expandedSplash ? 10 : 5;
  const near = s.creatures.filter(
    (c) =>
      c.id !== target.id &&
      c.mapId === target.mapId &&
      !c.dead &&
      !c.structure &&
      distanceFeet(c.pos, target.pos) <= feet,
  );
  return near.some((c) => c.side === thrower.side) ? [target] : [target, ...near];
}

/** Ce qu'une bombe fait de plus, en clair. */
export function bombText(t: CreatureTemplate, attack: AttackProfile): string {
  const w = weaponById(attack.weaponId);
  const n = 1 + (attack.striking ?? 0);
  const extra = {
    fire: `${n} feu persistant`,
    electricity: 'prend la cible au dépourvu',
    cold: `−${5 * n} ft de Vitesse`,
    vial: 'acide, froid, électricité ou feu : le pire pour la cible',
  }[w.bomb ?? 'vial'];
  return `${extra} ; éclaboussure ${splashOf(t, attack)}, même ratée`;
}

export function spendDose(ctx: Ctx, c: Creature, w: WeaponDef): void {
  if (w.bomb && w.bomb !== 'vial' && !w.shelf) c.doses = Math.max(0, dosesLeft(ctx.world, c) - 1);
}

/** Après le jet : effets sur la cible touchée, puis éclaboussure. */
export function bombBurst(
  ctx: Ctx,
  thrower: Creature,
  target: Creature,
  w: WeaponDef,
  attack: AttackProfile,
  degree: string,
): void {
  if (!w.bomb || degree === 'critFailure') return;
  const t = templateOf(ctx.world, thrower);
  const n = 1 + (attack.striking ?? 0);
  const round = ctx.s.combat?.round ?? 0;
  const type = bestDamageType(ctx.world, target, w);
  const splash = splashOf(t, attack);
  const hit = degree === 'success' || degree === 'critSuccess';
  if (hit && !target.dead && !target.structure) {
    const twice = degree === 'critSuccess' ? 2 : 1;
    let lasting = w.bomb === 'fire' ? n * twice : 0;
    if (t.abilities.stickyBomb && thrower.stickyRound !== round) {
      thrower.stickyRound = round;
      lasting += splash;
    }
    addPersistent(ctx, target, lasting, type);
    if (w.bomb === 'electricity')
      addEffect(ctx, target, {
        kind: 'offGuard',
        value: 0,
        label: 'Ébloui par la foudre',
        sourceId: thrower.id,
        endsRound: round + 1,
      });
    if (w.bomb === 'cold') {
      const order = ctx.s.combat?.order ?? [];
      const played = order.indexOf(target.id) < order.indexOf(thrower.id);
      addEffect(ctx, target, {
        kind: 'speed',
        value: -5 * n,
        label: `Givre (−${5 * n} ft)`,
        sourceId: target.id,
        endsRound: round + (played ? 1 : 0),
        atTurnEnd: true,
      });
    }
  }
  const all = splashed(ctx.s, ctx.world, thrower, target).filter((c) => !c.dead);
  if (all.length === 0) return;
  log(ctx, 'damage', `Éclaboussure : ${splash} à ${all.map((c) => c.name).join(', ')}.`);
  for (const c of all) applyDamage(ctx, c, adjustDamage(ctx, c, splash, type), false, 0, type);
}
