/**
 * Rogue Riders : ce que coûtent les chutes à 0 PV d'un Rider (demande de Rémi, 28/12/2026). Chaque
 * chute retire 1 à la CA, aux jets d'attaque, aux DD, aux sauvegardes, à la Perception et aux
 * compétences, jusqu'à la défaite du boss de l'acte. Le profil entier baisse, comme l'ajustement
 * « faible » de Monster Core p. 6 : le moteur, l'ordinateur et les fiches lisent les mêmes chiffres.
 */
import type { Creature, World } from '../state/types.ts';
import type { CreatureTemplate } from './templates.ts';

/** Le malus en cours. Le Capitaine n'en a pas : ses chutes ne lui coûtent que des PV maximum. */
export const wornPenalty = (c: Creature): number =>
  c.companion ? Math.floor(c.falls ?? c.worn ?? 0) : 0;

const lowered = new WeakMap<CreatureTemplate, Map<number, CreatureTemplate>>();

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
  if (!t || n < 1) return t;
  let by = lowered.get(t);
  if (!by) lowered.set(t, (by = new Map()));
  let out = by.get(n);
  if (!out) by.set(n, (out = lower(t, n)));
  return out;
}

/** Compétence non entraînée : l'attribut seul, moins les chutes. */
export const rawSkill = (
  t: CreatureTemplate,
  attribute: keyof CreatureTemplate['attributes'],
): number => t.attributes[attribute] - (t.worn ?? 0);
