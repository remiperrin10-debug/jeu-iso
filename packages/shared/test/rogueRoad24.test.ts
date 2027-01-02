/**
 * Demandes du 02/01/2027, lot 1 : ce que le test de Tropiqueur a trouvé de faux ou de muet.
 */
import { describe, expect, it } from 'vitest';
import {
  HEAL_BARRED,
  REFUGEE_ROUND,
  ROAD_MAP,
  applyIntent,
  createRoadState,
  isRefugee,
  kitSpec,
  occupant,
  onConvoy,
  worldFor,
} from '../src/index.ts';
import type { GameState, World } from '../src/index.ts';
import { apply, arenaWorld, creature } from './helpers/combat.ts';

const world: World = arenaWorld(5, 5);

function start(companions: string[]): GameState {
  let s = createRoadState(world, { seed: 5 });
  s = apply(s, { type: 'configureHero', spec: kitSpec('tropiqueur'), prepared: [] }, world);
  return apply(s, { type: 'roadCrew', companions }, world);
}

describe('Soins en combat', () => {
  it('Guérison sur un allié est refusée avant d’être payée', () => {
    let s = createRoadState(world, { seed: 5, stage: 0 });
    s = apply(s, { type: 'configureHero', spec: kitSpec('tropiqueur'), prepared: [] }, world);
    s = apply(s, { type: 'roadCrew', companions: ['orme', 'ysolde'] }, world);
    s = apply(s, { type: 'roadDepart' }, world);
    if (s.road?.step === 'offer') s = apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
    if (!s.combat) throw new Error('pas de combat');
    Object.assign(s.combat, { activeId: 'orme', actionsLeft: 3, turnFresh: true });
    const me = creature(s, 'orme');
    const slot = me.spellcasting?.slots.find((x) => x.rank === 1);
    if (slot) slot.spellId = 'heal';
    me.hp = 5;
    const r = applyIntent(
      s,
      { type: 'castSpell', creatureId: 'orme', spellId: 'heal', actions: 2, targetIds: ['orme'] },
      world,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe(HEAL_BARRED);
  });
});

describe('Placement', () => {
  it('une case libre du convoi se prend, même derrière un ouvrage', () => {
    const s = start(['ysolde', 'orme']);
    if (!s.road) throw new Error('pas de route');
    s.road.step = 'salvo';
    const hero = creature(s, s.survival?.heroId ?? '');
    const index = worldFor(world, s).maps[ROAD_MAP];
    const far = index?.def.cells
      .filter((c) => c.walkable && onConvoy(c) && !occupant(s, ROAD_MAP, c))
      .sort((a, b) => Math.abs(b.x - hero.pos.x) - Math.abs(a.x - hero.pos.x))[0];
    if (!far) throw new Error('pas de case');
    const to = { x: far.x, y: far.y, layer: far.layer };
    const next = apply(s, { type: 'move', characterId: hero.id, path: [hero.pos, to] }, world);
    expect(creature(next, hero.id).pos).toEqual(to);
  });
});

describe('Le Wagon couché', () => {
  it('les rescapés ont trois rounds de répit', () => {
    expect(REFUGEE_ROUND).toBe(4);
    expect(isRefugee({ templateId: 'rescape' })).toBe(true);
  });
});
