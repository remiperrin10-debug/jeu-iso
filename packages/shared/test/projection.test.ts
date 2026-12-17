import { describe, expect, it } from 'vitest';
import {
  Z_MAX,
  depthOf,
  gridToScreen,
  pickCell,
  screenToCellCoords,
  screenToGrid,
} from '../src/index.ts';
import { cellOf, mapIndexOf, testWorld } from './helpers/fixtures.ts';

const world = testWorld();

describe('projection isométrique', () => {
  it('screenToGrid est l’inverse exact de gridToScreen', () => {
    for (let z = 0; z <= Z_MAX; z++) {
      for (let x = -3; x < 30; x++) {
        for (let y = -3; y < 30; y++) {
          const s = gridToScreen(x, y, z);
          const g = screenToGrid(s.x, s.y, z);
          expect(g.x).toBeCloseTo(x, 10);
          expect(g.y).toBeCloseTo(y, 10);
        }
      }
    }
  });

  it('un point du losange, même près du bord, revient à sa case', () => {
    const c = gridToScreen(5, 7, 2);
    for (const [dx, dy] of [
      [0, 0],
      [30, 0],
      [-30, 0],
      [0, 14],
      [0, -14],
      [14, 7],
    ] as const) {
      expect(screenToCellCoords(c.x + dx, c.y + dy, 2)).toEqual({ x: 5, y: 7 });
    }
  });

  it('aller-retour case → écran → case → écran sans écart, y compris sur une terrasse', () => {
    const ext = mapIndexOf(world, 'exterieur');
    for (const [x, y] of [
      [3, 3],
      [5, 5],
      [8, 8],
      [14, 9],
    ] as const) {
      const cell = cellOf(ext, x, y);
      const s = gridToScreen(cell.x, cell.y, cell.z);
      const picked = pickCell(ext, s.x, s.y);
      expect(picked).toBe(cell);
      const back = gridToScreen(picked?.x ?? NaN, picked?.y ?? NaN, picked?.z ?? NaN);
      expect(back).toEqual(s);
    }
  });

  it('sur toutes les cases des deux cartes, le clic au centre donne la case ou la case visible qui la cache', () => {
    for (const id of ['exterieur', 'interieur']) {
      const index = mapIndexOf(world, id);
      let exact = 0;
      for (const cell of index.def.cells) {
        const s = gridToScreen(cell.x, cell.y, cell.z);
        const picked = pickCell(index, s.x, s.y);
        expect(picked).toBeDefined();
        // Lot 5 : les cases des personnages non joueurs sont des copies dans l'index.
        if (picked && picked.x === cell.x && picked.y === cell.y && picked.layer === cell.layer) {
          exact++;
        } else {
          // Une case masquée ne peut l'être que par une case plus haute, ou par le pont.
          expect((picked?.z ?? -1) > cell.z || picked?.layer === 1).toBe(true);
        }
      }
      // Les cases cachées sont celles situées juste derrière un mur, une terrasse ou un meuble.
      expect(exact / index.def.cells.length).toBeGreaterThan(0.75);
    }
  });

  it('un clic sur le pont donne la case du pont (couche 1), pas le chemin dessous', () => {
    const ext = mapIndexOf(world, 'exterieur');
    const deck = cellOf(ext, 19, 14, 1);
    const s = gridToScreen(deck.x, deck.y, deck.z);
    expect(pickCell(ext, s.x, s.y)).toBe(deck);
  });

  it('profondeur : personnage sous le pont masqué, personnage sur le pont visible', () => {
    const under = depthOf(19, 14, 0, true);
    const deck = depthOf(19, 14, 2, false);
    const onDeck = depthOf(19, 14, 2, true);
    expect(under).toBeLessThan(deck);
    expect(onDeck).toBeGreaterThan(deck);
    // Un personnage derrière une terrasse est dessiné avant elle.
    expect(depthOf(2, 5, 0, true)).toBeLessThan(depthOf(3, 5, 2, false));
  });
});
