import { describe, expect, it } from 'vitest';
import { findPath, isValidStep, neighborsOf } from '../src/index.ts';
import { P, cellOf, mapIndexOf, openMap, testWorld } from './helpers/fixtures.ts';

describe('voisinage et hauteurs', () => {
  it('montée sans escalier : refusée', () => {
    const index = openMap(4, 1, (patch) => patch(2, 0, 3, 0, { z: 1 }));
    expect(isValidStep(index, cellOf(index, 1, 0), cellOf(index, 2, 0))).toBe(false);
    expect(findPath(index, P(0, 0), P(3, 0))).toBeNull();
  });

  it('montée par escalier : acceptée, Δz = 1', () => {
    const index = openMap(4, 1, (patch) => {
      patch(2, 0, 2, 0, { z: 1, stairs: true });
      patch(3, 0, 3, 0, { z: 2 });
    });
    const a = cellOf(index, 1, 0);
    const b = cellOf(index, 2, 0);
    expect(b.z - a.z).toBe(1);
    expect(isValidStep(index, a, b)).toBe(true);
    // Depuis la marche (z = 1), on rejoint z = 2 : la case de départ est un escalier.
    expect(isValidStep(index, b, cellOf(index, 3, 0))).toBe(true);
    expect(findPath(index, P(0, 0), P(3, 0))?.path).toHaveLength(4);
  });

  it('un dénivelé de 2 est refusé, même avec un escalier', () => {
    const index = openMap(3, 1, (patch) => patch(1, 0, 1, 0, { z: 2, stairs: true }));
    expect(isValidStep(index, cellOf(index, 0, 0), cellOf(index, 1, 0))).toBe(false);
  });

  it('une case bloquée n’est jamais atteinte', () => {
    const index = openMap(3, 1, (patch) => patch(1, 0, 1, 0, { walkable: false }));
    expect(isValidStep(index, cellOf(index, 0, 0), cellOf(index, 1, 0))).toBe(false);
  });

  it('pas de diagonale qui coupe un coin de mur ou d’une terrasse', () => {
    const wall = openMap(3, 3, (patch) => patch(1, 0, 1, 0, { walkable: false }));
    // (0,0) → (1,1) longe le mur en (1,0) : interdit.
    expect(isValidStep(wall, cellOf(wall, 0, 0), cellOf(wall, 1, 1))).toBe(false);
    // Loin du mur, les diagonales restent permises.
    expect(isValidStep(wall, cellOf(wall, 0, 1), cellOf(wall, 1, 2))).toBe(true);
    expect(isValidStep(wall, cellOf(wall, 2, 1), cellOf(wall, 1, 2))).toBe(true);
    const corner = openMap(3, 3, (patch) => patch(1, 0, 2, 0, { z: 2 }));
    // (0,1) → (1,0) est un dénivelé ; (0,0) → (1,1) longe la terrasse en (1,0) : interdit.
    expect(isValidStep(corner, cellOf(corner, 0, 0), cellOf(corner, 1, 1))).toBe(false);
  });

  it('pont : un chemin passe dessous à z = 0, un autre dessus à z = 2, sans mélange', () => {
    const ext = mapIndexOf(testWorld(), 'exterieur');
    // Dessous : on longe le chemin creux d'ouest en est.
    const below = findPath(ext, P(16, 14), P(23, 14));
    expect(below).not.toBeNull();
    for (const p of below?.path ?? []) {
      expect(p.layer).toBe(0);
      expect(cellOf(ext, p.x, p.y, p.layer).z).toBe(0);
    }
    expect(below?.path.some((p) => p.x === 19 || p.x === 20)).toBe(true);

    // Dessus : du nord au sud par le pont.
    const above = findPath(ext, P(19, 10), P(19, 19));
    expect(above).not.toBeNull();
    const crossing = (above?.path ?? []).filter((p) => p.y >= 13 && p.y <= 16);
    expect(crossing.length).toBeGreaterThan(0);
    for (const p of crossing) {
      expect(p.layer).toBe(1);
      expect(cellOf(ext, p.x, p.y, 1).z).toBe(2);
    }

    // Aucun lien direct entre le pont et le chemin qu'il enjambe.
    const pathCell = cellOf(ext, 19, 14, 0);
    expect(neighborsOf(ext, pathCell).some((n) => n.cell.layer === 1)).toBe(false);
    const deckCell = cellOf(ext, 19, 14, 1);
    expect(neighborsOf(ext, deckCell).every((n) => n.cell.z === 2)).toBe(true);
  });

  it('la terrasse n’est accessible que par son escalier', () => {
    const ext = mapIndexOf(testWorld(), 'exterieur');
    const res = findPath(ext, P(12, 5), P(5, 5));
    expect(res).not.toBeNull();
    expect(res?.path.some((p) => p.x === 10 && (p.y === 5 || p.y === 6))).toBe(true);
  });
});
