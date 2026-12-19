/**
 * Lot 8, étape 1 : ligne de vue en trois dimensions, ouvertures, lumière et sens.
 */
import { describe, expect, it } from 'vitest';
import type { GameState, World } from '../src/index.ts';
import {
  LIGHT_BRIGHT,
  LIGHT_DARK,
  LIGHT_DIM,
  SEEN_CLEAR,
  SEEN_CONCEALED,
  SEEN_DARKVISION,
  SEEN_NONE,
  addLight,
  coverBetween,
  createDraft,
  createWorld,
  finalizeDraft,
  lightGrid,
  patchRect,
  sees,
  viewOf,
} from '../src/index.ts';
import { P, combatState, creature } from './helpers/combat.ts';
import type { MapDraft } from '../src/maps/builder.ts';

function world(edit: (d: MapDraft) => void): World {
  const d = createDraft('arene', 16, 16);
  edit(d);
  return createWorld([finalizeDraft(d)]);
}

function at(w: World, s: GameState, x: number, y: number): number {
  return lightGrid(s, w, 'arene')[y * 16 + x] ?? -1;
}

describe('ligne de vue en 3D', () => {
  it('un mur de 10 ft cache, un muret de 5 ft donne un abri', () => {
    const w = world((d) => {
      patchRect(d, 5, 0, 5, 3, { z: 2, walkable: false });
      patchRect(d, 5, 8, 5, 10, { z: 1, walkable: false });
    });
    const s = combatState(w, [
      { id: 'a', templateId: 'kael', pos: P(2, 2) },
      { id: 'b', templateId: 'goblin-warrior', pos: P(8, 2) },
      { id: 'c', templateId: 'goblin-warrior', pos: P(8, 9) },
      { id: 'd', templateId: 'kael', pos: P(2, 9) },
    ]);
    expect(coverBetween(s, w, creature(s, 'a'), creature(s, 'b'))).toBe('blocked');
    expect(coverBetween(s, w, creature(s, 'd'), creature(s, 'c'))).toBe('standard');
    expect(sees(s, w, creature(s, 'a'), creature(s, 'b'))).toBe(SEEN_NONE);
    expect(sees(s, w, creature(s, 'd'), creature(s, 'c'))).toBe(SEEN_CLEAR);
  });

  it('du haut d’un chemin de ronde, on voit par-dessus le parapet (et on est vu, à l’abri)', () => {
    // Palissade de 15 ft en x = 6 ; chemin de ronde à 10 ft en x = 7 ; cour au sol en x ≥ 8.
    const w = world((d) => {
      patchRect(d, 6, 0, 6, 15, { z: 3, walkable: false });
      patchRect(d, 7, 0, 7, 15, { z: 2 });
    });
    const s = combatState(w, [
      { id: 'garde', templateId: 'kael', pos: P(7, 5) },
      { id: 'cour', templateId: 'kael', pos: P(10, 5) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(2, 5) },
    ]);
    expect(coverBetween(s, w, creature(s, 'garde'), creature(s, 'gob'))).toBe('standard');
    expect(coverBetween(s, w, creature(s, 'gob'), creature(s, 'garde'))).toBe('standard');
    expect(coverBetween(s, w, creature(s, 'gob'), creature(s, 'cour'))).toBe('blocked');
  });

  it('une meurtrière laisse voir et tirer : abri important', () => {
    const w = world((d) => {
      patchRect(d, 5, 0, 5, 15, { z: 3, walkable: false });
      patchRect(d, 5, 5, 5, 5, { z: 3, walkable: false, opening: 'slit' });
      patchRect(d, 5, 10, 5, 10, { z: 3, walkable: false, opening: 'window' });
    });
    const s = combatState(w, [
      { id: 'archer', templateId: 'kael', pos: P(6, 5) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(1, 5) },
      { id: 'mage', templateId: 'kael', pos: P(6, 10) },
      { id: 'gob2', templateId: 'goblin-warrior', pos: P(1, 10) },
    ]);
    expect(coverBetween(s, w, creature(s, 'gob'), creature(s, 'archer'))).toBe('greater');
    expect(coverBetween(s, w, creature(s, 'gob2'), creature(s, 'mage'))).toBe('standard');
    expect(sees(s, w, creature(s, 'archer'), creature(s, 'gob'))).toBe(SEEN_CLEAR);
  });
});

describe('lumière et sens', () => {
  it('la nuit : une torche éclaire 20 ft en lumière vive, 40 ft en lumière faible, pas à travers un mur', () => {
    const w = world((d) => {
      d.ambient = 'dark';
      addLight(d, 'brasero', 4, 8, 20);
      patchRect(d, 8, 0, 8, 15, { z: 3, walkable: false });
    });
    const s = combatState(w, [{ id: 'a', templateId: 'kael', pos: P(0, 0) }]);
    expect(at(w, s, 4, 8)).toBe(LIGHT_BRIGHT);
    expect(at(w, s, 4, 12)).toBe(LIGHT_BRIGHT);
    expect(at(w, s, 4, 13)).toBe(LIGHT_DIM);
    expect(at(w, s, 4, 0)).toBe(LIGHT_DIM);
    expect(at(w, s, 0, 0)).toBe(LIGHT_DARK);
    expect(at(w, s, 10, 8)).toBe(LIGHT_DARK);
  });

  it('vision normale, nocturne, dans le noir ; une lanterne tenue éclaire autour du porteur', () => {
    const w = world((d) => {
      d.ambient = 'dark';
      addLight(d, 'brasero', 10, 2, 10);
    });
    const s = combatState(w, [
      { id: 'humain', templateId: 'kael', pos: P(2, 2) },
      { id: 'elfe', templateId: 'lyra', pos: P(2, 3) },
      { id: 'gob', templateId: 'goblin-warrior', pos: P(10, 12) },
      { id: 'pres', templateId: 'goblin-warrior', pos: P(10, 5) },
      { id: 'loin', templateId: 'goblin-warrior', pos: P(10, 2) },
    ]);
    const h = creature(s, 'humain');
    expect(sees(s, w, h, creature(s, 'loin'))).toBe(SEEN_CLEAR);
    expect(sees(s, w, h, creature(s, 'pres'))).toBe(SEEN_CONCEALED);
    expect(sees(s, w, creature(s, 'elfe'), creature(s, 'pres'))).toBe(SEEN_CLEAR);
    expect(sees(s, w, h, creature(s, 'gob'))).toBe(SEEN_NONE);
    expect(sees(s, w, creature(s, 'gob'), h)).toBe(SEEN_DARKVISION);
    // Le guerrier prend une lanterne : il voit autour de lui, et on le voit de loin.
    const lit: GameState = {
      ...s,
      creatures: s.creatures.map((c) =>
        c.id === 'humain' ? { ...c, held: [...c.held.slice(0, 1), 'lanterne'] } : c,
      ),
    };
    expect(at(w, lit, 2, 8)).toBe(LIGHT_BRIGHT);
    const view = viewOf(lit, w, creature(lit, 'humain'));
    expect(view.filter((v) => v > SEEN_NONE).length).toBeGreaterThan(100);
  });
});
