/**
 * Lucien, voleur élégant et beau parleur (demande de Rémi, 01/01/2027) : il prend sur la Route la place
 * de Sora, roublarde halfeline, et garde sa progression. Humain : 8 PV d'ascendance au lieu de 6, et
 * Formation générale → Initiative incroyable au lieu de la chance des halfelins.
 */
import type { PregenSpec } from './pregens.ts';

export function lucienFrom(specs: readonly PregenSpec[]): PregenSpec {
  const sora = specs.find((x) => x.id === 'sora');
  if (!sora) throw new Error('Fiche de Sora introuvable');
  const abilities = { ...sora.abilities, incredibleInitiative: true };
  delete abilities.halflingLuck;
  return {
    ...sora,
    id: 'lucien',
    name: 'Lucien',
    summary: 'Humain, roublard (voleur)',
    ancestry: { hp: 8, speed: 25 },
    abilities,
    feats: [
      ...(sora.feats ?? []).filter((f) => !f.name.includes('halfeline')),
      {
        name: 'Formation générale (General Training) → Initiative incroyable : +2 à l’initiative',
        source: 'don d’humain 1',
        coded: true,
      },
    ],
  };
}
