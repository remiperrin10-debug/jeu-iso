/**
 * Lot 9, étape 3 : effets critiques spécialisés (Player Core p. 283). Ils ne s'appliquent que si
 * l'attaquant y a droit (règle officielle, au niveau 5) :
 * - guerrier : Maîtrise martiale du guerrier, armes du groupe choisi ;
 * - barbare : Brutalité, armes de corps à corps et mains nues, en rage ;
 * - rôdeur : Expertise martiale du rôdeur, armes simples et de guerre, contre sa proie ;
 * - roublard : Astuces martiales, critique contre une créature prise au dépourvu avec une arme
 *   agile ou de finesse (simple, de roublard) ou à mains nues.
 */
import type { WeaponDef, WeaponGroup } from '../data/items.ts';
import { isValidStep } from '../grid/neighbors.ts';
import { isSuccess } from '../rules/checks.ts';
import { inMeleeReach, mapOf } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import {
  adjustDamage,
  applyDamage,
  log,
  rollCheck,
  saveParts,
  setProne,
  templateOf,
} from './core.ts';
import { addEffect } from './effects.ts';
import { pushCreature } from './summons.ts';

/** Ce que fait le critique de chaque groupe (infobulles, fiche). */
export const CRIT_SPEC_TEXT: Readonly<Record<WeaponGroup, string>> = {
  axe: 'une créature voisine de la cible, dont la CA est sous le résultat, subit le dé de l’arme',
  bow: 'cible contre une paroi : clouée sur place (S’échapper DD 10)',
  brawling: 'Vigueur contre le DD de classe, ou ralenti 1 jusqu’à la fin de votre prochain tour',
  club: 'cible repoussée de 10 ft',
  crossbow: '1d8 saignement persistant',
  dart: '1d6 saignement persistant',
  flail: 'Réflexes contre le DD de classe, ou à terre',
  hammer: 'Vigueur contre le DD de classe, ou à terre',
  knife: '1d6 saignement persistant',
  pick: '+2 dégâts par dé de l’arme',
  polearm: 'cible déplacée de 5 ft',
  shield: 'cible repoussée de 5 ft',
  sling: 'Vigueur contre le DD de classe, ou étourdi 1',
  spear: 'maladroit 1 jusqu’au début de votre prochain tour',
  sword: 'pris au dépourvu jusqu’au début de votre prochain tour',
};

/** Armes de roublard (Player Core p. 158) en plus des armes simples. */
const ROGUE_WEAPONS = new Set(['rapier', 'sap', 'shortbow', 'shortsword']);

/** L'attaquant a-t-il droit à l'effet critique de cette arme contre cette cible ? */
export function critSpecApplies(
  world: World,
  attacker: Creature,
  target: Creature,
  weapon: WeaponDef,
  offGuard: boolean,
): boolean {
  const spec = templateOf(world, attacker).abilities.critSpec;
  const group = weapon.group;
  if (!spec || !group) return false;
  if (spec.groups?.includes(group)) return true;
  if (spec.twoHanded && weapon.kind === 'melee' && weapon.hands === 2) return true;
  if (spec.raging && attacker.raging && weapon.kind === 'melee') return true;
  if (spec.prey && attacker.preyId === target.id) return true;
  if (
    spec.offGuardAgile &&
    offGuard &&
    (weapon.agile || weapon.finesse) &&
    (weapon.category !== 'martial' || ROGUE_WEAPONS.has(weapon.id))
  )
    return true;
  return false;
}

/** DD de classe de l'attaquant (10 + attribut clé + maîtrise) ; 10 + niveau + 2 à défaut. */
export function classDc(world: World, c: Creature): number {
  const t = templateOf(world, c);
  return t.classDc ?? 12 + t.level - (t.worn ?? 0);
}

/**
 * Applique l'effet critique (après les dégâts du coup). `total` : résultat du jet d'attaque ;
 * `weaponDie` : ce qu'a donné le dé de l'arme (hache).
 */
export function applyCritSpec(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  weapon: WeaponDef,
  total: number,
  weaponDie: number,
): void {
  const group = weapon.group;
  if (!group) return;
  const name = `effet critique (${weapon.name})`;
  const round = ctx.s.combat?.round ?? 1;
  const dc = classDc(ctx.world, attacker);
  const alive = !target.dead;
  const save = (kind: 'fortitude' | 'reflex'): boolean => {
    const d = rollCheck(ctx, target, saveParts(ctx.world, target, kind), dc, {
      label: `${kind === 'fortitude' ? 'Vigueur' : 'Réflexes'} (${name})`,
      sourceId: attacker.id,
    });
    return isSuccess(d);
  };
  switch (group) {
    case 'axe': {
      const other = ctx.s.creatures.find(
        (x) =>
          x.id !== target.id &&
          x.id !== attacker.id &&
          !x.dead &&
          !x.structure &&
          x.side !== attacker.side &&
          inMeleeReach(ctx.world, x, target) &&
          inMeleeReach(ctx.world, attacker, x) &&
          templateOf(ctx.world, x).ac < total,
      );
      if (!other) return;
      const dmg = adjustDamage(ctx, other, weaponDie, weapon.damageType);
      log(ctx, 'damage', `${capital(name)} : ${other.name} subit ${dmg} dégât(s).`);
      applyDamage(ctx, other, dmg, false);
      return;
    }
    case 'bow': {
      if (!alive || !againstSurface(ctx.s, ctx.world, target)) return;
      addEffect(ctx, target, {
        kind: 'immobilized',
        value: 0,
        label: 'Cloué par une flèche',
        dc: 10,
      });
      log(ctx, 'info', `${capital(name)} : ${target.name} est cloué sur place (DD 10).`);
      return;
    }
    case 'brawling':
      if (alive && !save('fortitude'))
        addEffect(ctx, target, {
          kind: 'slowed',
          value: 1,
          label: 'Ralenti 1',
          sourceId: attacker.id,
          endsRound: round + 1,
          atTurnEnd: true,
        });
      return;
    case 'club':
      if (alive) pushCreature(ctx, attacker, target, 10);
      return;
    case 'polearm':
    case 'shield':
      if (alive) pushCreature(ctx, attacker, target, 5);
      return;
    case 'crossbow':
      return bleed(ctx, target, 8, name);
    case 'dart':
    case 'knife':
      return bleed(ctx, target, 6, name);
    case 'flail':
      if (alive && !save('reflex')) setProne(ctx, target, name);
      return;
    case 'hammer':
      if (alive && !save('fortitude')) setProne(ctx, target, name);
      return;
    case 'pick': {
      if (!alive) return;
      const dmg = adjustDamage(ctx, target, 2, weapon.damageType);
      log(ctx, 'damage', `${capital(name)} : +${dmg} dégât(s).`);
      applyDamage(ctx, target, dmg, false);
      return;
    }
    case 'sling':
      if (alive && !save('fortitude')) {
        target.stunned = Math.max(target.stunned ?? 0, 1);
        ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Étourdi 1' });
        log(ctx, 'info', `${target.name} est étourdi 1.`);
      }
      return;
    case 'spear':
      if (alive)
        addEffect(ctx, target, {
          kind: 'clumsy',
          value: 1,
          label: 'Maladroit 1',
          sourceId: attacker.id,
          endsRound: round + 1,
        });
      return;
    case 'sword':
      if (alive)
        addEffect(ctx, target, {
          kind: 'offGuard',
          value: 0,
          label: 'Déséquilibré',
          sourceId: attacker.id,
          endsRound: round + 1,
        });
      return;
  }
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Saignement persistant (1dX), sans cumul avec un saignement plus fort. */
function bleed(ctx: Ctx, target: Creature, sides: number, name: string): void {
  if (target.dead) return;
  const t = templateOf(ctx.world, target);
  if (t.immunities?.includes('bleed')) {
    log(ctx, 'info', `${target.name} ne saigne pas (${name}).`);
    return;
  }
  const avg = (sides + 1) / 2;
  const current = target.persistent.find((p) => p.type === 'bleed');
  const currentAvg = current
    ? current.dice
      ? (current.dice.count * (current.dice.sides + 1)) / 2
      : current.amount
    : 0;
  if (current && currentAvg >= avg) return;
  target.persistent = target.persistent.filter((p) => p !== current);
  target.persistent.push({ amount: 0, type: 'bleed', dice: { count: 1, sides } });
  ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Saigne' });
  log(ctx, 'info', `${capital(name)} : ${target.name} saigne (1d${sides} persistant).`);
}

/** Une paroi (mur, case infranchissable) touche-t-elle la case de la cible ? */
function againstSurface(s: GameState, world: World, target: Creature): boolean {
  void s;
  const index = mapOf(world, target);
  const here = index.cellAtPos(target.pos);
  if (!here) return false;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const next = index.cellsAt(here.x + dx, here.y + dy);
      if (next.length === 0 || !next.some((n) => isValidStep(index, here, n))) return true;
    }
  return false;
}
