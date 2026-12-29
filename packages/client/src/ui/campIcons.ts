/** Images de l'Intendance : visage de chaque menace, icône des ouvrages et des cartes. */
import type { WorkKind } from '@jeu-iso/shared';
import ICONS from '../render/icones.json' with { type: 'json' };

/**
 * Icône de chaque amélioration d'ouvrage (atelier-*), carte de héros, serment, loi, malédiction, relique
 * mineure et contrat : chacune a la sienne, du même nom que sa clé.
 */
export const PERK_ICONS: Readonly<Record<string, string>> = Object.fromEntries(
  (ICONS as readonly string[])
    .filter((id) => /^(atelier|heros|serment|loi|malediction|mineure|contrat)-/.test(id))
    .map((id) => [id.replace(/^atelier-/, 'ouvrage-'), id]),
);

/** Le Locataire : Gourde, Maître Sourcil, Mouche. */
export const SOUL_ICONS: readonly string[] = ['rage', 'relique-grimoire', 'furtif'];

/** Portrait de la créature qui mène chaque menace. */
export const THREAT_FACES: Readonly<Record<string, string>> = {
  gobelins: 'goblin-warrior',
  meute: 'wolf',
  nuee: 'giant-bat',
  kobolds: 'kobold-warrior',
  squelettes: 'skeleton-guard',
  toiles: 'ogre-spider',
  orques: 'orc-scrapper',
  commando: 'goblin-commando',
  mage: 'skeletal-mage',
  harpie: 'harpy',
  pierre: 'gargoyle',
  ogres: 'ogre',
  trolls: 'troll',
  ailes: 'wyvern',
  'chef-ogre': 'ogre-boss',
  collines: 'hill-giant',
  'guerre-trolls': 'troll',
  wyvernes: 'wyvern',
  'geants-pierre': 'stone-giant',
  givre: 'frost-giant',
  forge: 'fire-giant',
};

/** Icône de chaque ouvrage à bâtir. */
export const WORK_ICONS: Readonly<Record<WorkKind, string>> = {
  barricade: 'ouvrage-barricade',
  palisade: 'ouvrage-palissade',
  brazier: 'ouvrage-brasero',
  ballista: 'ouvrage-baliste',
  caltrops: 'ouvrage-chausse-trappes',
  oil: 'ouvrage-chaudron',
  portcullis: 'ouvrage-herse',
  pit: 'ouvrage-fosse',
  net: 'ouvrage-filet',
  barrel: 'ouvrage-baril',
  standard: 'ouvrage-etendard',
  shelf: 'ouvrage-etagere',
};
