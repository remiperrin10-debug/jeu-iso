/** Rogue Riders, demandes du 28/12/2026 (10 h 55), étape 1 : parchemins, baguettes, chasseurs. */
import { describe, expect, it } from 'vitest';
import {
  ITEMS,
  MIGHTY_SCROLLS,
  createRoadState,
  kitSpec,
  openScene,
  setScene,
  spellById,
  goodOffers,
  summonChoices,
  worldFor,
} from '../src/index.ts';
import type { Ctx, GameState, World } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const ctxOf = (s: GameState, die = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die),
  events: [],
});
const fresh = (hero: 'couturiere' | 'ost'): GameState => {
  let s = createRoadState(world, { seed: 5, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec(hero), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: ['bram', 'aldis'] }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};

describe('Parchemins et baguettes', () => {
  it('une baguette ne sert qu’à convoquer ou à blesser', () => {
    const wands = Object.values(ITEMS).flatMap((i) => (i.wand ? [i.wand.spellId] : []));
    expect(wands.length).toBeGreaterThan(6);
    for (const id of wands) {
      const spell = spellById(id);
      expect(!!spell.summon || !!spell.damage || /Fire|Blizzard|Barrage/.test(id), id).toBe(true);
    }
  });

  it('chaque convocation vendue amène plus fort que le rang d’avant', () => {
    for (const rank of [4, 5] as const)
      for (const id of MIGHTY_SCROLLS[rank]) {
        const scroll = ITEMS[id]?.scroll;
        expect(scroll?.rank, id).toBe(rank);
        const spell = spellById(scroll?.spellId ?? '');
        if (spell.summon)
          expect(summonChoices(spell, rank).length, id).toBeGreaterThan(
            summonChoices(spell, rank - 1).length,
          );
      }
  });

  it('le marchand vend un parchemin au-dessus du rang de l’équipe à qui sait le lire', () => {
    const above = [...MIGHTY_SCROLLS[3], ...MIGHTY_SCROLLS[4]] as string[];
    const s = fresh('couturiere');
    const seen = Array.from({ length: 30 }, (_, k) => goodOffers(ctxOf(s, k + 1)));
    expect(seen.flat().some((id) => above.includes(id))).toBe(true);
    for (const goods of seen) expect(new Set(goods).size).toBe(goods.length);
  });
});

describe('À l’arrêt', () => {
  it('personne ne fonce sur Grand-Mère', () => {
    for (const id of ['barrage', 'gue', 'pillage'] as const) {
      const s = fresh('ost');
      const ctx = ctxOf(s);
      if (!s.road) throw new Error();
      openScene(ctx, s.road, id);
      const foes = setScene(ctx);
      expect(foes.length).toBeGreaterThan(0);
      expect(foes.every((c) => c.role === 'hunter')).toBe(true);
    }
  });
});
