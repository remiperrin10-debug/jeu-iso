/**
 * Demandes du 01/01/2027, 23 h 03, lot 2 : Ysolde convoque des morts-vivants.
 */
import { describe, expect, it } from 'vitest';
import {
  ROAD_MAP,
  createRoadState,
  distanceFeet,
  kitSpec,
  occupant,
  onConvoy,
  spellById,
  summonChoices,
  summonsOf,
  templateOf,
  worldFor,
} from '../src/index.ts';
import type { GameState, Pos, World } from '../src/index.ts';
import { apply, arenaWorld, creature } from './helpers/combat.ts';

const world: World = arenaWorld(5, 5);

/** Une poursuite engagée, Ysolde à bord, à elle de jouer. */
function chase(): GameState {
  let s = createRoadState(world, { seed: 5, stage: 0 });
  s = apply(s, { type: 'configureHero', spec: kitSpec('tropiqueur'), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['ysolde', 'lucien'] }, world);
  s = apply(s, { type: 'roadDepart' }, world);
  if (s.road?.step === 'offer') s = apply(s, { type: 'roadAnswer', answer: 'refuse' }, world);
  if (s.road?.step === 'salvo') s = apply(s, { type: 'roadSalvo' }, world);
  if (!s.combat) throw new Error(`pas de combat : ${s.road?.step}`);
  Object.assign(s.combat, {
    activeId: 'ysolde',
    actionsLeft: 3,
    attacksThisTurn: 0,
    turnFresh: true,
  });
  return s;
}

/** Une case libre du convoi, à portée du sort. */
function freeDeck(s: GameState, from: Pos): Pos {
  const index = worldFor(world, s).maps[ROAD_MAP];
  const cell = index?.def.cells.find(
    (c) =>
      c.walkable &&
      onConvoy(c) &&
      !occupant(s, ROAD_MAP, { x: c.x, y: c.y, layer: c.layer ?? 0 }) &&
      distanceFeet(from, { x: c.x, y: c.y, layer: c.layer ?? 0 }) <= 30 &&
      distanceFeet(from, { x: c.x, y: c.y, layer: c.layer ?? 0 }) >= 10,
  );
  if (!cell) throw new Error('pas de case libre');
  return { x: cell.x, y: cell.y, layer: cell.layer ?? 0 };
}

describe('Ysolde convoque', () => {
  it('elle connaît Convocation de mort-vivant, sort emblématique, sans rien perdre', () => {
    const s = chase();
    const sc = templateOf(worldFor(world, s), creature(s, 'ysolde')).spellcasting;
    expect(sc?.repertoire).toContain('summonUndead');
    for (const kept of ['fear', 'forceBarrage', 'noiseBlast', 'invisibility'])
      expect(sc?.repertoire).toContain(kept);
    expect(sc?.spontaneous?.signature).toContain('summonUndead');
    // Au rang 2, un mort-vivant de niveau 1 ; au rang 1, de niveau −1.
    const spell = spellById('summonUndead');
    expect(summonChoices(spell, 1).length).toBeGreaterThan(0);
    expect(summonChoices(spell, 2).length).toBeGreaterThan(summonChoices(spell, 1).length);
    expect(summonChoices(spell, 2).every((t) => t.level <= 1)).toBe(true);
  });

  it('sur le convoi : le mort-vivant apparaît, de son côté, et elle le maintient', () => {
    const s = chase();
    const me = creature(s, 'ysolde');
    const spell = spellById('summonUndead');
    const pick = summonChoices(spell, 2).at(-1);
    if (!pick) throw new Error();
    const point = freeDeck(s, me.pos);
    const cast = apply(
      s,
      {
        type: 'castSpell',
        creatureId: 'ysolde',
        spellId: 'summonUndead',
        actions: 3,
        rank: 2,
        point,
        summonId: pick.id,
      },
      world,
    );
    const [minion] = summonsOf(cast, 'ysolde');
    expect(minion).toBeDefined();
    expect(minion).toMatchObject({ side: 'party', templateId: pick.id, mapId: ROAD_MAP });
    expect(minion?.pos).toMatchObject({ x: point.x, y: point.y });
  });
});
