/** Sorts de rangs 2 à 5 (24/12/2026) : zones, murs, vol, paralysie, confusion, convocations. */
import { describe, expect, it } from 'vitest';
import {
  ARCANE_SPELLS,
  SCHOOLS,
  SPELLS,
  applyCombatIntent,
  applyDamage,
  buildHeroTemplate,
  canAct,
  defaultHeroSpec,
  detectionOf,
  endTurn,
  flies,
  offGuardReasons,
  pregenAtLevel,
  resolveSpell,
  spellById,
  spellForm,
  summonOptions,
  wallColumns,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, HeroSpec, Intent, Pos } from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const base = arenaWorld(24, 24);
const spec: HeroSpec = {
  ...defaultHeroSpec(),
  ancestryFeats: ['nimble-elf', 'elf-step', 'otherworldly-magic'],
  innateCantrip: 'light',
  classFeats: ['reach-spell', 'widen-spell', 'energy-ablation', 'counterspell', 'linked-focus'],
  generalFeats: ['toughness', 'fleet'],
};
const world = {
  ...base,
  templates: { ...base.templates, 'magicien-survie': buildHeroTemplate(spec, 10) },
};

interface Scene {
  s: GameState;
  ctx: Ctx;
  mage: Creature;
  foe: Creature;
  cast: (spellId: string, more?: Partial<Extract<Intent, { type: 'castSpell' }>>) => void;
}

/** Le magicien en (2, 10), un ennemi où l'on veut ; tous les dés donnent `die`. */
function scene(foeId = 'troll', at: Pos = P(8, 10), die = 5, rolls?: number[]): Scene {
  const s = combatState(world, [
    { id: 'mage', templateId: 'magicien-survie', pos: P(2, 10) },
    { id: 'foe', templateId: foeId, pos: at },
  ]);
  s.combat!.order = ['mage', 'foe'];
  s.combat!.activeId = 'mage';
  s.combat!.actionsLeft = 3;
  creature(s, 'foe').side = 'enemy';
  const ctx: Ctx = { ...ctxOf(world, s, rolls ? scripted(rolls) : constantRoller(die)), s };
  const mage = creature(s, 'mage');
  const cast: Scene['cast'] = (spellId, more = {}) => {
    const spell = spellById(spellId);
    // Le sort voulu, dans un emplacement du bon rang.
    const slot = mage.spellcasting!.slots.find((x) => x.rank === spell.rank && !x.used)!;
    slot.spellId = spellId;
    s.combat!.actionsLeft = 3;
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'mage',
      spellId,
      actions: spell.actions[0] ?? 2,
      rank: spell.rank,
      ...more,
    });
  };
  return { s, ctx, mage, foe: creature(s, 'foe'), cast };
}
const walk = (sc: Scene, path: Pos[]): void => {
  sc.s.combat!.activeId = 'foe';
  sc.s.combat!.actionsLeft = 3;
  applyCombatIntent(sc.ctx, { type: 'stride', creatureId: 'foe', path });
};
const line = (x0: number, x1: number, y = 10): Pos[] =>
  Array.from({ length: Math.abs(x1 - x0) + 1 }, (_, i) => P(x0 + Math.sign(x1 - x0) * i, y));

describe('répertoire', () => {
  it('dix-huit sorts de plus, chacun au livre du magicien ; un programme par rang', () => {
    expect(ARCANE_SPELLS.filter((id) => spellById(id).rank >= 4)).toHaveLength(11);
    for (const school of Object.values(SCHOOLS))
      for (const ids of Object.values(school.spells))
        for (const id of ids) expect(Object.keys(SPELLS)).toContain(id);
    const sc = buildHeroTemplate(spec, 10).spellcasting!;
    // Au rang 5, le programme de la magie de bataille prépare un sort de rang 5.
    expect(spellById(sc.defaultPrepared[19]!).rank).toBe(5);
  });

  it('convocations : de quoi appeler à chaque rang', () => {
    expect(summonOptions('animal', 3).some((t) => t.id === 'grizzly')).toBe(true);
    expect(summonOptions('undead', 3).some((t) => t.id === 'skeletal-giant')).toBe(true);
    expect(summonOptions('elemental', 5).some((t) => t.id === 'living-wildfire')).toBe(true);
  });
});

describe('murs', () => {
  it('en travers de la visée ; R le tourne', () => {
    const across = wallColumns({ x: 2, y: 10 }, { x: 8, y: 10 }, 12);
    expect(new Set(across.map((c) => c.x))).toEqual(new Set([8]));
    const turned = wallColumns({ x: 2, y: 10 }, { x: 8, y: 10 }, 12, true);
    expect(new Set(turned.map((c) => c.y))).toEqual(new Set([10]));
  });

  it('mur de feu : 4d6 à qui le traverse, une fois par déplacement, et au début du tour', () => {
    const sc = scene('troll', P(12, 10));
    sc.cast('wallOfFire', { point: P(8, 10) });
    expect(sc.s.zones[0]!.cells).toHaveLength(12);
    walk(sc, line(12, 7));
    // 4 × 5, faiblesse au feu 10.
    expect(sc.foe.hp).toBe(125 - 30);
    expect(sc.foe.pos).toMatchObject({ x: 7, y: 10 });
    expect(sc.foe.regenOff).toBe(true);
  });

  it('épines : terrain difficile (le déplacement s’arrête plus tôt) et 3d4', () => {
    const sc = scene('troll', P(9, 10));
    sc.cast('wallOfThorns', { point: P(8, 10) });
    // Six cases : 30 ft, plus 5 ft pour la case d'épines.
    walk(sc, line(9, 3));
    expect(sc.foe.hp).toBe(125 - 12);
    expect(sc.foe.pos).toMatchObject({ x: 4, y: 10 });
  });

  it('pierre : 50 PV et Solidité 14 par case, bloque le passage, s’effondre après la vague', () => {
    const sc = scene('troll', P(12, 10));
    sc.cast('wallOfStone', { point: P(8, 10) });
    const walls = sc.s.creatures.filter((c) => c.structure === 'stoneWall');
    expect(walls).toHaveLength(12);
    expect(() => walk(sc, line(12, 7))).toThrow(/ouvrage/);
    applyDamage(sc.ctx, walls[0]!, 30, false, 0, 'slashing');
    expect(walls[0]!.hp).toBe(50 - 16);
    applyDamage(sc.ctx, sc.foe, 900, false, 0, 'fire');
    endTurn(sc.ctx);
    expect(sc.s.creatures.some((c) => c.structure === 'stoneWall')).toBe(false);
  });
});

describe('zones', () => {
  it('brume : masqué dans les deux sens', () => {
    const sc = scene('troll', P(8, 10));
    expect(detectionOf(sc.s, world, sc.mage, sc.foe)).toBe('observed');
    sc.cast('mist', { point: P(8, 10) });
    expect(detectionOf(sc.s, world, sc.mage, sc.foe)).toBe('concealed');
    expect(detectionOf(sc.s, world, sc.foe, sc.mage)).toBe('concealed');
  });

  it('toile : échec critique, collé sur place ; échec, −10 ft', () => {
    const sc = scene('troll', P(12, 10), 1);
    sc.cast('web', { point: P(7, 10) });
    walk(sc, line(12, 6));
    expect(sc.foe.pos).toMatchObject({ x: 9, y: 10 });
    expect(sc.foe.effects!.map((e) => e.kind)).toContain('immobilized');
  });

  it('flamme flottante : maintenue, elle suit l’ennemi ; oubliée, elle s’éteint', () => {
    const sc = scene('troll', P(8, 10));
    sc.cast('floatingFlame', { point: P(7, 10) });
    const hp = sc.foe.hp;
    endTurn(sc.ctx);
    endTurn(sc.ctx);
    expect(sc.s.combat!.activeId).toBe('mage');
    applyCombatIntent(sc.ctx, { type: 'sustain', creatureId: 'mage', spellId: 'floatingFlame' });
    expect(sc.s.zones[0]!.cells[0]).toMatchObject({ x: 8, y: 10 });
    expect(sc.foe.hp).toBeLessThan(hp);
    endTurn(sc.ctx);
    endTurn(sc.ctx);
    endTurn(sc.ctx);
    expect(sc.s.zones).toHaveLength(0);
  });

  it('nuage toxique : blesse au début du tour, puis dérive loin du lanceur', () => {
    const sc = scene('troll', P(10, 10));
    sc.cast('toxicCloud', { point: P(9, 10) });
    endTurn(sc.ctx);
    // 6 × 5 = 30 ; Vigueur +17 contre DD 29 avec un 5 : échec. Puis régénération 20.
    expect(sc.foe.hp).toBe(125 - 30 + 20);
    endTurn(sc.ctx);
    expect(sc.s.zones[0]!.center).toMatchObject({ x: 11, y: 10 });
  });
});

describe('états', () => {
  it('paralysie : échec, un round sans agir, au dépourvu', () => {
    const sc = scene('ogre-boss', P(6, 10), 8);
    sc.cast('paralyze', { targetIds: ['foe'] });
    // Volonté +15 + 8 = 23 contre DD 29 : échec ; créature 7, sort de rang 3 (incapacité) : réussite.
    expect(sc.foe.stunned).toBe(1);
    const low = scene('orc-veteran', P(6, 10), 8);
    low.cast('paralyze', { targetIds: ['foe'] });
    expect(canAct(low.foe)).toBe(false);
    expect(offGuardReasons(low.s, world, low.mage, low.foe, true)).toContain('paralysé');
  });

  it('confusion : un nouveau jet à la fin de chaque tour', () => {
    const sc = scene('ogre', P(6, 10), 15);
    sc.cast('confusion', { targetIds: ['foe'] });
    expect(sc.foe.effects!.find((e) => e.kind === 'confused')).toMatchObject({ saveEnds: 'end' });
  });

  it('vol, puis lien terrestre', () => {
    const sc = scene('wyvern', P(6, 10), 3);
    expect(flies(world, sc.mage)).toBe(false);
    sc.cast('fly', { targetIds: ['mage'] });
    expect(flies(world, sc.mage)).toBe(true);
    sc.cast('earthbind', { targetIds: ['foe'] });
    expect(flies(world, sc.foe)).toBe(false);
    expect(sc.foe.speedFeet).toBe(20);
    const ground = scene('troll', P(6, 10));
    expect(() => ground.cast('earthbind', { targetIds: ['foe'] })).toThrow(/vole/);
  });

  it('translocation : sur une case libre', () => {
    const sc = scene();
    expect(() => sc.cast('translocate', { point: P(8, 10) })).toThrow(/libre/);
    sc.cast('translocate', { point: P(12, 4) });
    expect(sc.mage.pos).toMatchObject({ x: 12, y: 4 });
  });

  it('résilience de la montagne : −5 à chaque coup', () => {
    const sc = scene();
    sc.cast('mountainResilience', { targetIds: ['mage'] });
    const hp = sc.mage.hp;
    applyDamage(sc.ctx, sc.mage, 12, false, 0, 'slashing');
    expect(sc.mage.hp).toBe(hp - 7);
  });
});

describe('Guérison', () => {
  it('un dé et 8 PV de plus par rang', () => {
    const w = { ...world, templates: { ...world.templates, isaure: pregenAtLevel('isaure', 5) } };
    const s = combatState(w, [
      { id: 'isaure', templateId: 'isaure', pos: P(2, 10) },
      { id: 'foe', templateId: 'troll', pos: P(20, 10) },
    ]);
    creature(s, 'foe').side = 'enemy';
    const c = creature(s, 'isaure');
    c.hp = 1;
    s.combat!.order = ['isaure', 'foe'];
    s.combat!.activeId = 'isaure';
    s.combat!.actionsLeft = 3;
    const ctx: Ctx = { ...ctxOf(w, s, constantRoller(1)), s };
    applyCombatIntent(ctx, {
      type: 'castSpell',
      creatureId: 'isaure',
      spellId: 'heal',
      actions: 2,
      rank: 3,
      targetIds: ['isaure'],
    });
    expect(c.hp).toBe(1 + 3 + 24);
  });
});

describe('dégâts', () => {
  it('blizzard : cône en 2 actions, explosion à 500 ft en 3', () => {
    expect(spellForm(spellById('howlingBlizzard'), 2).targeting).toBe('cone');
    expect(spellForm(spellById('howlingBlizzard'), 3)).toMatchObject({
      targeting: 'burst',
      range: 500,
    });
    const sc = scene('troll', P(6, 10), 3);
    sc.cast('howlingBlizzard', { point: P(3, 10) });
    expect(sc.s.zones.some((z) => z.kind === 'snow')).toBe(true);
    expect(sc.foe.hp).toBeLessThan(125);
    const far = scene('troll', P(20, 10), 3);
    far.cast('howlingBlizzard', { actions: 3, point: P(19, 10) });
    expect(far.foe.hp).toBeLessThan(125);
  });

  it('poigne acide : dégâts, acide persistant et recul', () => {
    const sc = scene('troll', P(6, 10), 9);
    sc.cast('acidGrip', { targetIds: ['foe'] });
    expect(sc.foe.hp).toBe(125 - 16);
    expect(sc.foe.pos).toMatchObject({ x: 8, y: 10 });
    expect(sc.foe.persistent[0]).toMatchObject({ type: 'acid' });
    expect(sc.foe.speedFeet).toBe(20);
  });

  it('pointe d’empalement : immobilisé tant qu’il ne s’échappe pas', () => {
    const sc = scene('troll', P(6, 10), 5);
    sc.cast('impalingSpike', { targetIds: ['foe'] });
    expect(sc.foe.effects!.some((e) => e.kind === 'immobilized')).toBe(true);
  });

  it('tempête d’armes : quatre dés du bâton à deux mains', () => {
    const sc = scene('ogre', P(4, 10), 4);
    expect(resolveSpell(sc.s, world, sc.mage, 'weaponStorm', 2, [], P(3, 10), false).ok).toBe(true);
    sc.cast('weaponStorm', { point: P(3, 10) });
    expect(sc.foe.hp).toBeLessThanOrEqual(50 - 16);
  });
});
