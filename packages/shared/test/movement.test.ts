import { describe, expect, it } from 'vitest';
import type { Cell, DiagonalParity } from '../src/index.ts';
import {
  diagonalsCost,
  dijkstraCost,
  formatMoveCost,
  movementHeuristic,
  neighborsOf,
  pathCostFeet,
  stepCost,
  stridesNeeded,
} from '../src/index.ts';
import { P, cellOf, openMap, rng } from './helpers/fixtures.ts';

describe('règles de déplacement PF2e', () => {
  it('coût des diagonales : 1 = 5 ft, 2 = 15 ft, 3 = 20 ft, 4 = 30 ft', () => {
    expect([1, 2, 3, 4].map(diagonalsCost)).toEqual([5, 15, 20, 30]);
    const index = openMap(6, 6);
    const diag = [0, 1, 2, 3, 4].map((i) => cellOf(index, i, i));
    expect(pathCostFeet(diag.slice(0, 2))).toBe(5);
    expect(pathCostFeet(diag.slice(0, 3))).toBe(15);
    expect(pathCostFeet(diag.slice(0, 4))).toBe(20);
    expect(pathCostFeet(diag)).toBe(30);
  });

  it('le décompte des diagonales court sur tout le trajet, lignes droites comprises', () => {
    const index = openMap(6, 6);
    // diagonale (5), droite (5), diagonale (10), droite (5)
    const path = [P(0, 0), P(1, 1), P(2, 1), P(3, 2), P(4, 2)].map((p) => cellOf(index, p.x, p.y));
    expect(pathCostFeet(path)).toBe(25);
  });

  it('terrain difficile : +5 ft par case de boue entrée', () => {
    const index = openMap(6, 3, (patch) => patch(1, 0, 3, 0, { terrain: 'difficult' }));
    const line = [0, 1, 2, 3, 4].map((x) => cellOf(index, x, 0));
    // 3 cases de boue entrées (10 ft chacune) + 1 case normale en sortant (5 ft)
    expect(pathCostFeet(line)).toBe(35);
  });

  it('terrain très difficile : +10 ft par case entrée, sans majoration en diagonale', () => {
    expect(stepCost(false, 0, 'greaterDifficult').feet).toBe(15);
    expect(stepCost(true, 0, 'greaterDifficult').feet).toBe(15);
    expect(stepCost(true, 1, 'greaterDifficult').feet).toBe(20);
    expect(stepCost(true, 0, 'difficult').feet).toBe(10);
    expect(stepCost(true, 1, 'difficult').feet).toBe(15);
  });

  it('nombre d’actions Marcher = ceil(coût / vitesse)', () => {
    expect(stridesNeeded(0, 25)).toBe(0);
    expect(stridesNeeded(25, 25)).toBe(1);
    expect(stridesNeeded(30, 25)).toBe(2);
    expect(stridesNeeded(35, 25)).toBe(2);
    expect(stridesNeeded(55, 25)).toBe(3);
    expect(formatMoveCost(35, 2)).toBe('35 ft · 2 actions Marcher');
    expect(formatMoveCost(5, 1)).toBe('5 ft · 1 action Marcher');
  });

  it('heuristique avec parité : exacte sur terrain dégagé, pour les deux parités', () => {
    const index = openMap(10, 10);
    const start = P(0, 0);
    for (let x = 0; x < 10; x++) {
      for (let y = 0; y < 10; y++) {
        expect(movementHeuristic(start, P(x, y), 0)).toBe(dijkstraCost(index, start, P(x, y)));
      }
    }
    // Parité 1 : la prochaine diagonale coûte 10 ft.
    expect(movementHeuristic(P(0, 0), P(1, 1), 1)).toBe(10);
    expect(movementHeuristic(P(0, 0), P(2, 2), 1)).toBe(15);
  });

  it('heuristique cohérente : h(n) ≤ coût du pas + h(n’) sur 2 000 pas tirés au hasard', () => {
    const index = openMap(12, 12, (patch) => {
      patch(2, 2, 4, 4, { terrain: 'difficult' });
      patch(6, 6, 7, 7, { terrain: 'greaterDifficult' });
    });
    const rand = rng(42);
    const pick = (): Cell => cellOf(index, Math.floor(rand() * 12), Math.floor(rand() * 12));
    for (let i = 0; i < 2000; i++) {
      const from = pick();
      const goal = pick();
      const parity: DiagonalParity = rand() < 0.5 ? 0 : 1;
      for (const n of neighborsOf(index, from)) {
        const step = stepCost(n.diagonal, parity, n.cell.terrain);
        expect(movementHeuristic(from, goal, parity)).toBeLessThanOrEqual(
          step.feet + movementHeuristic(n.cell, goal, step.parity),
        );
      }
    }
  });

  it('l’heuristique du cahier des charges (sans parité) n’est pas cohérente', () => {
    // h(0,0 → 2,2) = 15 ; après une diagonale à 5 ft, h(1,1 → 2,2) = 5 : 15 > 5 + 5.
    const naive = (dx: number, dy: number): number =>
      5 * (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2));
    expect(naive(2, 2)).toBeGreaterThan(5 + naive(1, 1));
  });
});
