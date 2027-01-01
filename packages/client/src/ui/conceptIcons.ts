/** Les icônes des notions du jeu, et leur nom (ui/concepts.ts les affiche). */
export const ICONS = {
  avance: ['c-avance', 'Avance sur la nuit'],
  or: ['c-or', 'Or'],
  braise: ['c-braise', 'De quoi gagner du temps'],
  pieces: ['c-pieces', 'Ferraille'],
  blessure: ['c-blessure', 'Blessures'],
  soin: ['c-soin', 'Soins'],
  butin: ['c-butin', 'Objet'],
  combat: ['c-combat', 'Combat'],
  danger: ['c-danger', 'Danger'],
  gens: ['c-gens', 'Des gens'],
  convoi: ['c-convoi', 'Wagons'],
  xp: ['c-xp', 'Expérience'],
  quete: ['c-quete', 'Une histoire'],
  romance: ['c-romance', 'Affaires de cœur'],
  bete: ['c-bete', 'Grand-Mère'],
  casse: ['c-casse', 'Dégâts aux wagons'],
  marchand: ['c-marchand', 'Marchand'],
  inconnu: ['c-inconnu', 'Inconnu'],
  carte: ['c-carte', 'Carte'],
  allie: ['c-allie', 'Réputation'],
  dispute: ['c-dispute', 'Brouille'],
  repos: ['c-repos', 'Repos'],
  garde: ['c-garde', 'Garde'],
  courage: ['c-de', 'Point d’héroïsme'],
} as const satisfies Readonly<Record<string, readonly [string, string]>>;
export type Concept = keyof typeof ICONS;
export const CONCEPT_ICONS = Object.values(ICONS).map(([id]) => id);
