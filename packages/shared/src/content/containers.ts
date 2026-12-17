/**
 * Lot 5 : coffres posés sur les cartes (calque « conteneurs ») et butin laissé par chaque groupe
 * d'ennemis vaincu (un seul tas par groupe, là où le combat s'est terminé).
 */
import type { ContainerState, ItemStack } from '../state/types.ts';

export interface ContainerDef {
  id: string;
  name: string;
  kind: ContainerState['kind'];
  items: ItemStack[];
  /** Pièces de cuivre. */
  money: number;
}

export const CONTAINER_DEFS: Readonly<Record<string, ContainerDef>> = {
  'chariot-brunehilde': {
    id: 'chariot-brunehilde',
    name: 'Chariot renversé',
    kind: 'caisse',
    items: [{ itemId: 'marchandises-brunehilde', qty: 1 }],
    money: 35,
  },
  'coffre-aldric': {
    id: 'coffre-aldric',
    name: 'Vieux coffre',
    kind: 'coffre',
    items: [
      { itemId: 'bague-cuivre', qty: 1 },
      { itemId: 'dagger', qty: 1 },
    ],
    money: 120,
  },
};

/** Butin d'un groupe vaincu. */
export const GROUP_LOOT: Readonly<Record<string, Omit<ContainerDef, 'id' | 'kind'>>> = {
  'gobelins-boue': {
    name: 'Butin des gobelins',
    items: [
      { itemId: 'amulette-mira', qty: 1 },
      { itemId: 'potion-soins-mineure', qty: 2 },
      { itemId: 'dogslicer', qty: 4 },
      { itemId: 'shortbow', qty: 2 },
    ],
    money: 380,
  },
};
