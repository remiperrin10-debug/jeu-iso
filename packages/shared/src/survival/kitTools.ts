/** Petites aides pour écrire les fiches des héros (heroes.ts, heroes2.ts). */
import type { HeroSpec } from './hero.ts';
import type { KitId } from './heroes.ts';

/** Fiche de choix d'un héros qui n'est pas magicien : les champs du magicien restent vides. */
export const plainSpec = (name: string, color: string, kit: KitId): HeroSpec => ({
  name,
  color,
  kit,
  ancestry: 'human',
  school: 'battle',
  ancestryFeats: [],
  classFeats: [],
  generalFeats: [],
  cantrips: [],
  curriculumCantrip: '',
  weapon: '',
});

export const coded = (
  name: string,
  source: string,
): { name: string; source: string; coded: true } => ({ name, source, coded: true });
