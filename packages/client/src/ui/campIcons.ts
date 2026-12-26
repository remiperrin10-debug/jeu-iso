/** Images de l'Intendance : visage de chaque menace, icône des ouvrages et des cartes. */
import type { WorkKind } from '@jeu-iso/shared';

/** Icône de chaque amélioration d'ouvrage, relique mineure et contrat (celles d'autres objets). */
export const PERK_ICONS: Readonly<Record<string, string>> = {
  'ouvrage-barbeles': 'ouvrage-chausse-trappes',
  'ouvrage-fosses': 'ouvrage-fosse',
  'ouvrage-poudre': 'ouvrage-baril',
  'ouvrage-etoffe': 'ouvrage-etendard',
  'ouvrage-madriers': 'ouvrage-palissade',
  'ouvrage-carreaux': 'baliste-tir',
  'ouvrage-cottes': 'bouclier',
  'ouvrage-double-fond': 'ouvrage-chaudron',
  'ouvrage-cliquet': 'recharger',
  'mineure-fiole': 'infirmerie',
  'mineure-plume': 'relique-vent',
  'mineure-bouton': 'relique-passeur',
  'mineure-corde': 'echelle',
  'mineure-gousset': 'or',
  'mineure-equerre': 'pieces',
  'mineure-ardoise': 'relique-comptes',
  'mineure-sifflet': 'relique-cloche',
  'mineure-semelles': 'relique-bottes',
  'mineure-dent': 'ignition',
  'contrat-coeur': 'relique-pierre',
  'contrat-garnison': 'relique-banniere',
  'contrat-eclair': 'relique-sablier',
  'contrat-mage': 'relique-grimoire',
  'contrat-horde': 'pacte-horde',
};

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
