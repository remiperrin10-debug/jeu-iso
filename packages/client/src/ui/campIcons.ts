/** Images de l'Intendance : visage de chaque menace, icône de chaque ouvrage. */
import type { WorkKind } from '@jeu-iso/shared';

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
  // Provisoire : l'icône de la Toile, en attendant la sienne.
  net: 'web',
  barrel: 'ouvrage-baril',
  standard: 'ouvrage-etendard',
};
