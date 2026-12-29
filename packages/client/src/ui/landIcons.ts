/** Carte de la Route : icône de chaque halte et de chaque paysage. */
import type { LandId, StopKind } from '@jeu-iso/shared';

export const STOP_ICONS: Readonly<Record<StopKind, string>> = {
  chasse: 'danger-1',
  arret: 'porte',
  pied: 'marcher',
  marchand: 'or',
  gisement: 'relique-braise',
  epave: 'lieu-epave',
  abri: 'abri',
  autel: 'pacte-dette',
  captif: 'summonAnimal',
  lieu: 'lieu-ruine',
  col: 'danger-3',
};
/** Un paysage, tant qu'on ne sait pas ce qu'il cache. */
export const LAND_ICONS: Readonly<Record<LandId, string>> = {
  piste: 'pas',
  borne: 'lieu-borne',
  camp: 'lieu-camp',
  puits: 'lieu-puits',
  ruine: 'lieu-ruine',
  os: 'lieu-os',
  epave: 'lieu-epave',
  noir: 'lieu-noir',
};
