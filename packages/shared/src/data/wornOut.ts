/**
 * Rogue Riders : ce que coûtent les chutes à 0 PV du Capitaine et de ses Riders (Rémi, 28/12/2026). Chaque
 * chute retire 1 à la CA, aux jets d'attaque, aux DD, aux sauvegardes, à la Perception et aux
 * compétences, jusqu'à ce qu'un soigneur s'en occupe. Le profil entier baisse, comme l'ajustement
 * « faible » de Monster Core p. 6 : le moteur, l'ordinateur et les fiches lisent les mêmes chiffres.
 */
import type { Creature, World } from '../state/types.ts';
import { DRILLS } from './drills.ts';
import type { DrillId } from './drills.ts';
import type { CreatureTemplate } from './templates.ts';

/** Le malus en cours, pour le Capitaine comme pour ses Riders. */
export const wornPenalty = (c: Creature): number => Math.floor(c.falls ?? c.worn ?? 0);

const lowered = new WeakMap<CreatureTemplate, Map<string, CreatureTemplate>>();

/** Ce qu'un Rider a appris chez les mercenaires (data/drills.ts). */
function learn(t: CreatureTemplate, drills: readonly DrillId[]): CreatureTemplate {
  const sum = (k: 'attack' | 'ac' | 'save' | 'damage'): number =>
    drills.reduce((n, id) => n + (DRILLS[id][k] ?? 0), 0);
  const [attack, ac, save, damage] = [sum('attack'), sum('ac'), sum('save'), sum('damage')];
  return {
    ...t,
    ac: t.ac + ac,
    fortitude: t.fortitude + save,
    reflex: t.reflex + save,
    will: t.will + save,
    ...(t.classDc !== undefined ? { classDc: t.classDc + attack } : {}),
    ...(t.spellcasting
      ? {
          spellcasting: {
            ...t.spellcasting,
            attack: t.spellcasting.attack + attack,
            dc: t.spellcasting.dc + attack,
          },
        }
      : {}),
    attacks: t.attacks.map((a) => ({
      ...a,
      bonus: a.bonus + attack,
      damageBonus: a.damageBonus + damage,
    })),
  };
}

function lower(t: CreatureTemplate, n: number): CreatureTemplate {
  return {
    ...t,
    worn: n,
    ac: t.ac - n,
    perception: t.perception - n,
    fortitude: t.fortitude - n,
    reflex: t.reflex - n,
    will: t.will - n,
    intimidation: t.intimidation - n,
    ...(t.athletics !== undefined ? { athletics: t.athletics - n } : {}),
    ...(t.classDc !== undefined ? { classDc: t.classDc - n } : {}),
    ...(t.skills
      ? {
          skills: Object.fromEntries(
            Object.entries(t.skills).map(([k, v]) => [k, (v ?? 0) - n]),
          ) as NonNullable<CreatureTemplate['skills']>,
        }
      : {}),
    ...(t.spellcasting
      ? {
          spellcasting: {
            ...t.spellcasting,
            attack: t.spellcasting.attack - n,
            dc: t.spellcasting.dc - n,
          },
        }
      : {}),
    attacks: t.attacks.map((a) => ({ ...a, bonus: a.bonus - n })),
  };
}

/** Le profil d'une créature, chutes comprises. */
export function profileOf(world: World, c: Creature): CreatureTemplate | undefined {
  const t = world.templates[c.templateId];
  const n = wornPenalty(c);
  const { drills = [] } = c;
  if (!t || (n < 1 && drills.length === 0)) return t;
  let by = lowered.get(t);
  if (!by) lowered.set(t, (by = new Map()));
  const key = `${n}|${drills.join()}`;
  let out = by.get(key);
  if (!out) {
    const taught = drills.length > 0 ? learn(t, drills) : t;
    by.set(key, (out = n < 1 ? taught : lower(taught, n)));
  }
  return out;
}

/** Compétence non entraînée : l'attribut seul, moins les chutes. */
export const rawSkill = (
  t: CreatureTemplate,
  attribute: keyof CreatureTemplate['attributes'],
): number => t.attributes[attribute] - (t.worn ?? 0);
