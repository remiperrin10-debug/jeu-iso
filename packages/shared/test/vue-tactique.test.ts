/** Vue tactique : la carte à plat, où toute case praticable peut être visée en son centre. */
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildTestMaps,
  cellsUnder,
  createWorld,
  gridToScreen,
  pickGround,
  setMapViewMode,
} from '../src/index.ts';
import type { Cell, MapIndex } from '../src/index.ts';

const { maps } = createWorld(buildTestMaps());
// Cases de l'index : un personnage non joueur y rend la sienne infranchissable.
const walkable = (m: MapIndex): Cell[] =>
  m.def.cells.flatMap((c) => m.cellAt(c.x, c.y, c.layer) ?? []).filter((c) => c.walkable);

const aimed = (m: MapIndex, c: Cell): boolean => {
  const p = gridToScreen(c.x, c.y, c.z);
  return pickGround(m, p.x, p.y) === c;
};

afterEach(() => setMapViewMode('relief'));

describe('vue tactique', () => {
  it('toutes les cases du sol se visent, ponts compris', () => {
    setMapViewMode('sol');
    for (const [id, m] of Object.entries(maps))
      for (const c of walkable(m)) {
        const under = c.layer === 1 && !!m.cellAt(c.x, c.y, 0)?.walkable;
        expect(aimed(m, c), `${id} ${c.x},${c.y},${c.layer}`).toBe(!under);
      }
  });

  it('avec les étages : l’étage passe devant le sol qu’il couvre', () => {
    setMapViewMode('etage');
    for (const m of Object.values(maps))
      for (const c of walkable(m)) {
        const covered = c.layer === 0 && !!m.cellAt(c.x, c.y, 1);
        expect(aimed(m, c)).toBe(!covered);
        const p = gridToScreen(c.x, c.y, c.z);
        expect(cellsUnder(m, p.x, p.y)).toContain(c);
      }
  });

  it('en relief, la hauteur décale toujours les cases', () => {
    expect(gridToScreen(3, 4, 2).y).toBeLessThan(gridToScreen(3, 4, 0).y);
    setMapViewMode('sol');
    expect(gridToScreen(3, 4, 2)).toEqual(gridToScreen(3, 4, 0));
  });
});
