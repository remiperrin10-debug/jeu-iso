/**
 * Lucien, l'Escamoteur (demandes de Rémi, 01/01/2027) : kleptomane, assassin et beau parleur. Il prend
 * sur la Route la place de Sora, roublarde halfeline, et garde sa progression. Humain : 8 PV d'ascendance
 * au lieu de 6, et Formation générale → Initiative incroyable au lieu de la chance des halfelins. Une
 * épée courte dans une main, une arbalète de poing dans l'autre (combat/twin.ts).
 */
import type { PregenSpec } from './pregens.ts';

const ARMS = ['shortsword', 'arbaletePoing'];

export function lucienFrom(specs: readonly PregenSpec[]): PregenSpec {
  const sora = specs.find((x) => x.id === 'sora');
  if (!sora) throw new Error('Fiche de Sora introuvable');
  const abilities = {
    ...sora.abilities,
    incredibleInitiative: true,
    twinShot: true,
    sleightReload: true,
  };
  delete abilities.halflingLuck;
  return {
    ...sora,
    id: 'lucien',
    name: 'Lucien',
    summary: 'Humain, roublard (l’Escamoteur)',
    ancestry: { hp: 8, speed: 25 },
    attributes: { ...sora.attributes, wis: 0, cha: 3 },
    abilities,
    weapons: ARMS,
    kit: {
      items: [
        ...ARMS.map((itemId) => ({ itemId, qty: 1 })),
        { itemId: 'dagger', qty: 1 },
        { itemId: 'leather', qty: 1 },
      ],
      held: ARMS,
    },
    levels: {
      ...sora.levels,
      5: { ...sora.levels?.[5], attributes: { con: 2, wis: 1, cha: 4 } },
    },
    feats: [
      ...(sora.feats ?? []).filter((f) => !f.name.includes('halfeline')),
      {
        name: 'Formation générale (General Training) → Initiative incroyable : +2 à l’initiative',
        source: 'don d’humain 1',
        coded: true,
      },
      {
        name: 'Lame et carreau : une Frappe d’épée et un tir d’arbalète pour 2 actions',
        source: 'l’Escamoteur',
        coded: true,
      },
      {
        name: 'Tour de main : l’arbalète de poing se recharge au début de son tour, sans action',
        source: 'l’Escamoteur',
        coded: true,
      },
    ],
  };
}
