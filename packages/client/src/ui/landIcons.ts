/** La Route : icône de chaque halte et de chaque paysage, images des paysages et des sujets. */
import type { LandId, PropId, StopKind } from '@jeu-iso/shared';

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

/** Hauteur de chaque sujet, en part de la fenêtre. */
export const TALL: Readonly<Record<PropId, number>> = {
  convoi: 34,
  homme: 62,
  foule: 60,
  table: 50,
  caisse: 50,
  puits: 70,
  borne: 72,
  tentes: 48,
  feu: 46,
  machine: 76,
  tombe: 34,
  armures: 60,
  os: 80,
  eclat: 62,
  char: 66,
  wagon: 64,
  bottes: 44,
  chaise: 50,
  cloche: 70,
  bete: 56,
};
export const landImage = (land: LandId): string => `images/paysages/${land}.webp`;
export const propImage = (prop: PropId): string => `images/sujets/${prop}.webp`;
export const PROP_IDS = Object.keys(TALL) as readonly PropId[];
