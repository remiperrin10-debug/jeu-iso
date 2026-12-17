import { describe, expect, it } from 'vitest';
import type { Cell } from '../src/index.ts';
import { dijkstraCost, findPath, indexMap, isValidStep, pathCostFeet } from '../src/index.ts';
import { P, cellOf, openMap, randomMap, rng } from './helpers/fixtures.ts';

describe('A* avec hauteurs et coût PF2e', () => {
  it('optimalité : même coût qu’un Dijkstra brut sur 200 grilles aléatoires 12 × 12', () => {
    let reachable = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const index = indexMap(randomMap(seed));
      const rand = rng(seed * 7919);
      const walkable = index.def.cells.filter((c) => c.walkable);
      for (let k = 0; k < 5; k++) {
        const from = walkable[Math.floor(rand() * walkable.length)] as Cell;
        const to = walkable[Math.floor(rand() * walkable.length)] as Cell;
        const expected = dijkstraCost(index, from, to);
        const res = findPath(index, from, to);
        if (expected === Infinity) {
          expect(res).toBeNull();
          continue;
        }
        reachable++;
        expect(res?.costFeet).toBe(expected);
        // Le chemin rendu est valide pas à pas et son coût recalculé est identique.
        const cells = (res?.path ?? []).map((p) => cellOf(index, p.x, p.y, p.layer));
        for (let i = 1; i < cells.length; i++) {
          expect(isValidStep(index, cells[i - 1] as Cell, cells[i] as Cell)).toBe(true);
        }
        expect(pathCostFeet(cells)).toBe(expected);
      }
    }
    // Garde-fou : le test porte bien sur de nombreux trajets atteignables.
    expect(reachable).toBeGreaterThan(300);
  });

  it('renvoie le chemin, son coût et le nombre d’actions Marcher', () => {
    const index = openMap(10, 10);
    const res = findPath(index, P(0, 0), P(7, 0), { speedFeet: 25 });
    expect(res?.costFeet).toBe(35);
    expect(res?.strides).toBe(2);
    expect(res?.path[0]).toEqual(P(0, 0));
    expect(res?.path.at(-1)).toEqual(P(7, 0));
  });

  it('alliés : case traversable, mais pas occupable en fin de trajet', () => {
    // Couloir d'une case de large ; un allié se tient au milieu.
    const index = openMap(5, 3, (patch) => {
      patch(0, 0, 4, 0, { walkable: false });
      patch(0, 2, 4, 2, { walkable: false });
    });
    const ally = cellOf(index, 2, 1);
    const isOccupied = (c: Cell): boolean => c === ally;
    expect(findPath(index, P(0, 1), P(4, 1), { isOccupied })?.costFeet).toBe(20);
    expect(findPath(index, P(0, 1), P(2, 1), { isOccupied })).toBeNull();
  });

  it('cible inaccessible ou bloquée : null', () => {
    const index = openMap(5, 5, (patch) => {
      patch(2, 0, 2, 4, { walkable: false });
      patch(4, 4, 4, 4, { walkable: false });
    });
    expect(findPath(index, P(0, 0), P(4, 0))).toBeNull();
    expect(findPath(index, P(0, 0), P(4, 4))).toBeNull();
    expect(findPath(index, P(0, 0), P(9, 9))).toBeNull();
  });

  it('préfère contourner la boue quand c’est moins cher', () => {
    const index = openMap(7, 3, (patch) => patch(2, 1, 4, 1, { terrain: 'greaterDifficult' }));
    const res = findPath(index, P(0, 1), P(6, 1));
    expect(res?.costFeet).toBe(dijkstraCost(index, P(0, 1), P(6, 1)));
    expect(res?.path.every((p) => cellOf(index, p.x, p.y).terrain === 'normal')).toBe(true);
  });
});
