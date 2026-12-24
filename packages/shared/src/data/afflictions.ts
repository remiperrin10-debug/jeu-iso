/**
 * Lot 7 : poisons des créatures convoquées (Monster Core, licence ORC).
 * Vipère : https://2e.aonprd.com/Monsters.aspx?ID=379 (p. 316)
 * Araignée chasseresse : https://2e.aonprd.com/Monsters.aspx?ID=3207 (p. 320)
 *
 * Règle des afflictions (Player Core p. 430) : sur un coup qui inflige des dégâts, jet de Vigueur.
 * Réussite : aucun effet ; échec : stade 1 ; échec critique : stade 2. À la fin de chaque tour de
 * la victime, nouveau jet : réussite critique −2 stades, réussite −1, échec +1, échec critique +2.
 * Au stade 0, ou après la durée maximale, l'affliction prend fin.
 */

export interface AfflictionStage {
  damage?: { count: number; sides: number; type: string };
  /** Prise au dépourvu tant que ce stade dure. */
  offGuard?: boolean;
  /** Maladroit N : −N à la CA et aux jets de Réflexes. */
  clumsy?: number;
  /** Lot 7, étape 3 : affaibli N : −N aux jets et dégâts fondés sur la Force. */
  enfeebled?: number;
}

export interface AfflictionDef {
  id: string;
  name: string;
  dc: number;
  /** Durée maximale en rounds. */
  maxRounds: number;
  stages: AfflictionStage[];
}

export const AFFLICTIONS: Readonly<Record<string, AfflictionDef>> = {
  'viper-venom': {
    id: 'viper-venom',
    name: 'Venin de vipère',
    dc: 16,
    maxRounds: 4,
    stages: [{ damage: { count: 1, sides: 8, type: 'poison' } }],
  },
  'spider-venom': {
    id: 'spider-venom',
    name: 'Venin d’araignée chasseresse',
    dc: 16,
    maxRounds: 6,
    stages: [
      { damage: { count: 1, sides: 4, type: 'poison' }, offGuard: true },
      { damage: { count: 1, sides: 6, type: 'poison' }, offGuard: true, clumsy: 1 },
      { damage: { count: 1, sides: 6, type: 'poison' }, offGuard: true, clumsy: 2 },
    ],
  },
  // Venin de wyverne (Monster Core) et sa variante faible (DD −2).
  'wyvern-venom': {
    id: 'wyvern-venom',
    name: 'Venin de wyverne',
    dc: 22,
    maxRounds: 6,
    stages: [
      { damage: { count: 2, sides: 6, type: 'poison' } },
      { damage: { count: 3, sides: 6, type: 'poison' } },
      { damage: { count: 4, sides: 6, type: 'poison' } },
    ],
  },
  'wyvern-venom-weak': {
    id: 'wyvern-venom-weak',
    name: 'Venin de wyverne',
    dc: 20,
    maxRounds: 6,
    stages: [
      { damage: { count: 2, sides: 6, type: 'poison' } },
      { damage: { count: 3, sides: 6, type: 'poison' } },
      { damage: { count: 4, sides: 6, type: 'poison' } },
    ],
  },
  // Lot 12 : venin d'araignée ogre (Monster Core 2 p. 302).
  'ogre-spider-venom': {
    id: 'ogre-spider-venom',
    name: 'Venin d’araignée ogre',
    dc: 22,
    maxRounds: 6,
    stages: [
      { damage: { count: 1, sides: 6, type: 'poison' } },
      { damage: { count: 1, sides: 6, type: 'poison' }, clumsy: 1, enfeebled: 1 },
      { damage: { count: 2, sides: 6, type: 'poison' }, clumsy: 1, enfeebled: 1 },
      { damage: { count: 2, sides: 6, type: 'poison' }, clumsy: 2, enfeebled: 2 },
    ],
  },
  // Lot 12 : venin de l'araignée ogre faible (Monster Core p. 6 : DD −2).
  'ogre-spider-venom-weak': {
    id: 'ogre-spider-venom-weak',
    name: 'Venin d’araignée ogre',
    dc: 20,
    maxRounds: 6,
    stages: [
      { damage: { count: 1, sides: 6, type: 'poison' } },
      { damage: { count: 1, sides: 6, type: 'poison' }, clumsy: 1, enfeebled: 1 },
      { damage: { count: 2, sides: 6, type: 'poison' }, clumsy: 1, enfeebled: 1 },
      { damage: { count: 2, sides: 6, type: 'poison' }, clumsy: 2, enfeebled: 2 },
    ],
  },
  // Lot 7, étape 3 : venin du sort Piqûre d'araignée (Player Core p. 358) ; DD du lanceur.
  'spider-sting-venom': {
    id: 'spider-sting-venom',
    name: 'Venin d’araignée',
    dc: 15,
    maxRounds: 4,
    stages: [
      { damage: { count: 1, sides: 4, type: 'poison' }, enfeebled: 1 },
      { damage: { count: 1, sides: 4, type: 'poison' }, enfeebled: 2 },
    ],
  },
};

export function afflictionById(id: string): AfflictionDef {
  const a = AFFLICTIONS[id];
  if (!a) throw new Error(`Affliction inconnue : ${id}`);
  return a;
}
