/** Une arme en chiffres, pour la fiche et le sac : ce que dit le profil, runes comprises. */
import type { Creature, World } from '@jeu-iso/shared';
import {
  DAMAGE_TYPE_LABELS,
  RUNES,
  WEAPON_GROUP_LABELS,
  attackFor,
  weaponById,
  weaponRunesOf,
  weaponTraitsText,
} from '@jeu-iso/shared';

export const sign = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export interface WeaponFigures {
  /** Bonus au jet d'attaque. */
  bonus: string;
  /** « 2d8+4 ». */
  dice: string;
  /** « tranchants », puis ce qu'ajoutent les runes : « +1d6 feu ». */
  type: string;
  extra: string[];
  traits: string[];
}

export function weaponFigures(world: World, c: Creature, id: string): WeaponFigures | null {
  const x = attackFor(world, c, id);
  if (!x) return null;
  const w = weaponById(x.weaponId);
  const runes = weaponRunesOf(c, id);
  return {
    bonus: sign(x.bonus + Math.max(0, runes.potency - (x.potency ?? 0))),
    dice: `${1 + Math.max(x.striking ?? 0, runes.striking)}d${w.die}${x.damageBonus ? sign(x.damageBonus) : ''}`,
    type: DAMAGE_TYPE_LABELS[w.damageType] ?? w.damageType,
    extra: runes.property.flatMap((p) => {
      const d = RUNES[p]?.damage;
      return d ? [`+1d${d.sides} ${DAMAGE_TYPE_LABELS[d.type] ?? d.type}`] : [];
    }),
    traits: [
      ...weaponTraitsText(w),
      w.rangeIncrement ? `portée ${w.rangeIncrement} ft` : '',
      w.group ? `groupe ${WEAPON_GROUP_LABELS[w.group]}` : '',
    ].filter(Boolean),
  };
}
