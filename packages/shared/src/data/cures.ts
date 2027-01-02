/**
 * Rogue Riders : les soins en bouteille (demande de Rémi, 02/01/2027). Une réserve commune, dans la
 * caisse du convoi : chacun rend toujours la même somme, la moyenne de ses dés arrondie au plus
 * proche, et se boit à la halte. Les noms et les dés sont ceux de Pathfinder 2e (Player Core) ; la
 * décoction est une invention du jeu, comme les prix.
 */
import { itemById } from './equipment.ts';

export type CureId =
  | 'decoction'
  | 'potion-soins-mineure'
  | 'elixir-vie-mineur'
  | 'potion-soins-inferieure'
  | 'elixir-vie-inferieur'
  | 'potion-soins-moderee'
  | 'potion-soins-superieure';

export interface CureDef {
  id: CureId;
  name: string;
  /** PV rendus, toujours. */
  hp: number;
  /** Prix chez un soigneur, en po, à l'unité. */
  gold: number;
}

const mean = (id: string): number => {
  const x = itemById(id).heal;
  return x ? Math.round((x.dice * (x.die + 1)) / 2 + x.bonus) : 0;
};
const bottle = (id: Exclude<CureId, 'decoction'>, name: string, gold: number): CureDef => ({
  id,
  name,
  hp: mean(id),
  gold,
});

/** Du plus faible au plus fort. */
export const CURES: readonly CureDef[] = [
  bottle('elixir-vie-mineur', 'Élixir de vie mineur', 2),
  bottle('potion-soins-mineure', 'Potion de soins mineure', 3),
  { id: 'decoction', name: 'Décoction de la Serre', hp: 10, gold: 6 },
  bottle('potion-soins-inferieure', 'Potion de soins inférieure', 8),
  bottle('elixir-vie-inferieur', 'Élixir de vie inférieur', 10),
  bottle('potion-soins-moderee', 'Potion de soins modérée', 14),
  bottle('potion-soins-superieure', 'Potion de soins supérieure', 27),
];
export const cureById = (id: string): CureDef | undefined => CURES.find((x) => x.id === id);
export const isCureItem = (id: string): id is CureId => id !== 'decoction' && !!cureById(id);
