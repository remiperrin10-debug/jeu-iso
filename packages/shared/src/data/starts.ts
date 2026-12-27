/** Rogue Road, lot 8 : les convois de départ. Les boss vaincus en ouvrent d'autres ; aucun bonus. */
import type { WagonKind } from '../road/types.ts';

export type StartId = 'postale' | 'menagerie' | 'escadrille' | 'arsenal' | 'couvent';

export interface StartDef {
  id: StartId;
  name: string;
  wagons: readonly WagonKind[];
  text: string;
  /** Pièces et braise au départ. */
  works: number;
  fuel: number;
  buggy?: boolean;
  /** Second emplacement de baliste sur la Tour. */
  guns?: boolean;
  /** Ce qui l'ouvre, et comment on le dit. */
  opens: string;
}

export const STARTS: readonly StartDef[] = [
  {
    id: 'postale',
    name: 'La Postale',
    wagons: ['plateau', 'dortoir', 'tour'],
    text: 'Le convoi de toujours : de la place, deux recrues, une baliste.',
    works: 6,
    fuel: 4,
    opens: '',
  },
  {
    id: 'menagerie',
    name: 'La Ménagerie',
    wagons: ['plateau', 'cage', 'dortoir'],
    text: 'Une bête des sables à lâcher, deux recrues, et pas de baliste : la salve se passera sans vous.',
    works: 6,
    fuel: 4,
    opens: 'Battez la Douane roulante.',
  },
  {
    id: 'escadrille',
    name: 'L’Escadrille',
    wagons: ['plateau', 'tour'],
    text: 'Deux wagons seulement, une seule recrue, mais la Guêpe est déjà arrimée, et la braise ne manque pas.',
    works: 8,
    fuel: 7,
    buggy: true,
    opens: 'Battez Monseigneur Midi au Miroir.',
  },
  {
    id: 'arsenal',
    name: 'L’Arsenal',
    wagons: ['plateau', 'forge', 'tour'],
    text: 'Deux balistes, une Forge, une seule recrue. On tire deux fois avant l’abordage.',
    works: 7,
    fuel: 4,
    guns: true,
    opens: 'Menez une Route à son terme.',
  },
  {
    id: 'couvent',
    name: 'Le Couvent',
    wagons: ['chapelle', 'serre', 'dortoir'],
    text: 'Un vœu avant chaque poursuite, 10 PV rendus après chacune, deux recrues, aucune baliste, et peu de planches solides.',
    works: 6,
    fuel: 5,
    opens: 'Menez une Route à son terme au degré 1.',
  },
];
export const startById = (id: string | undefined): StartDef =>
  STARTS.find((x) => x.id === id) ?? (STARTS[0] as StartDef);
