/** Dons du 24/12/2026 : magicien (4 à 8), Increvable, et dons fixés des renforts. */
import { describe, expect, it } from 'vitest';
import {
  FEATS,
  SCHOOLS,
  absorptionAt,
  applyCombatIntent,
  applyDamage,
  attacksOf,
  buildHeroTemplate,
  castableRanks,
  deathThreshold,
  defaultHeroSpec,
  endTurn,
  evaluateStrike,
  heal,
  isFlankedBy,
  buildPregen,
  companionSpec,
  spellById,
  startTurn,
  summonOptions,
  tryShieldBlock,
} from '../src/index.ts';
import type {
  Creature,
  Ctx,
  GameState,
  HeroSpec,
  Intent,
  Pos,
  World,
  pregenAtLevel,
} from '../src/index.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const base = arenaWorld(24, 24);
const heroSpec = (classFeats: string[], school: HeroSpec['school'] = 'battle'): HeroSpec => ({
  ...defaultHeroSpec(),
  school,
  ancestryFeats: ['nimble-elf', 'elf-step'],
  classFeats,
  generalFeats: ['toughness', 'diehard'],
});
const worldWith = (extra: Record<string, ReturnType<typeof pregenAtLevel>>): World => ({
  ...base,
  templates: { ...base.templates, ...extra },
});

interface Scene {
  s: GameState;
  world: World;
  ctx: Ctx;
  at: (id: string) => Creature;
  act: (intent: Intent) => void;
}
function scene(
  world: World,
  who: { id: string; templateId: string; pos: Pos; side?: 'party' | 'enemy' }[],
  active: string,
  die: number | number[] = 5,
): Scene {
  const s = combatState(
    world,
    who.map(({ id, templateId, pos }) => ({ id, templateId, pos })),
  );
  s.combat!.order = who.map((w) => w.id);
  s.combat!.activeId = active;
  s.combat!.actionsLeft = 3;
  for (const w of who) {
    creature(s, w.id).side = w.side ?? 'enemy';
    s.combat!.reactionAvailable[w.id] = true;
  }
  const ctx: Ctx = {
    ...ctxOf(world, s, Array.isArray(die) ? scripted(die) : constantRoller(die)),
    s,
  };
  return {
    s,
    world,
    ctx,
    at: (id) => creature(s, id),
    act: (intent) => {
      s.combat!.actionsLeft = Math.max(3, s.combat!.actionsLeft);
      applyCombatIntent(ctx, intent);
    },
  };
}
const mageScene = (spec: HeroSpec, foe = 'troll', foeAt = P(3, 10), die: number | number[] = 5) =>
  scene(
    worldWith({ 'magicien-survie': buildHeroTemplate(spec, 10) }),
    [
      { id: 'mage', templateId: 'magicien-survie', pos: P(2, 10), side: 'party' },
      { id: 'foe', templateId: foe, pos: foeAt },
    ],
    'mage',
    die,
  );
const cast = (
  sc: Scene,
  spellId: string,
  more: Partial<Extract<Intent, { type: 'castSpell' }>> = {},
): void => {
  const spell = spellById(spellId);
  const slots = sc.at(sc.s.combat!.activeId).spellcasting!.slots;
  const slot = slots.find((x) => x.rank === (more.rank ?? spell.rank) && !x.used);
  if (slot && !spell.focus && spell.rank > 0) slot.spellId = spellId;
  sc.act({
    type: 'castSpell',
    creatureId: sc.s.combat!.activeId,
    spellId,
    actions: spell.actions[0] ?? 2,
    ...more,
  });
};

describe('dons du magicien', () => {
  it('chaque école a son sort avancé', () => {
    for (const s of Object.values(SCHOOLS)) expect(spellById(s.advancedSpell).focus).toBe(true);
    for (const id of ['bespell-strikes', 'explosive-arrival', 'bond-conservation', 'diehard'])
      expect(FEATS[id]).toBeDefined();
  });

  it('Frappes ensorcelées : +1d6 du type du sort, ce tour-ci seulement', () => {
    const sc = mageScene(heroSpec(['bespell-strikes']), 'ogre', P(3, 10), 12);
    const before = evaluateStrike(sc.s, sc.world, sc.at('mage'), sc.at('foe'), 'staff').averageHit;
    cast(sc, 'forceBarrage', { targetIds: ['foe'], rank: 1 });
    const after = evaluateStrike(sc.s, sc.world, sc.at('mage'), sc.at('foe'), 'staff').averageHit;
    expect(after - before).toBeCloseTo(3.5);
    endTurn(sc.ctx);
    expect(sc.at('mage').effects!.some((e) => e.kind === 'bespell')).toBe(false);
  });

  it('Arrivée explosive : 1d4 de feu par rang autour de la créature convoquée', () => {
    const sc = mageScene(heroSpec(['explosive-arrival']), 'ogre', P(8, 10), 3);
    const id = summonOptions('animal', 3)[0]!.id;
    sc.act({ type: 'spellshape', creatureId: 'mage', kind: 'arrival' });
    cast(sc, 'summonAnimal', { rank: 3, actions: 3, summonId: id, point: P(6, 10) });
    // Réflexes : échec critique avec un 3 ; 2 × (3 × 3) = 18.
    expect(sc.at('foe').hp).toBe(50 - 18);
    expect(sc.s.creatures.some((c) => c.summon?.casterId === 'mage' && c.hp > 0)).toBe(true);
  });

  it('Conservation du lien : un second drain, deux rangs plus bas', () => {
    const sc = mageScene(heroSpec(['bond-conservation']), 'troll', P(8, 10));
    const st = sc.at('mage').spellcasting!;
    const high = st.slots.find((x) => x.rank === 5)!;
    const low = st.slots.find((x) => x.rank === 3)!;
    Object.assign(high, { spellId: 'impalingSpike', used: true });
    Object.assign(low, { spellId: 'fireball', used: true });
    st.slots = [high, low];
    sc.act({ type: 'spellshape', creatureId: 'mage', kind: 'bond' });
    sc.act({
      type: 'castSpell',
      creatureId: 'mage',
      spellId: 'impalingSpike',
      actions: 2,
      rank: 5,
      targetIds: ['foe'],
    });
    expect(st.bondUsed).toBe(true);
    expect(castableRanks(sc.world, sc.at('mage'), 'impalingSpike')).toEqual([]);
    expect(castableRanks(sc.world, sc.at('mage'), 'fireball')).toEqual([3]);
    sc.act({
      type: 'castSpell',
      creatureId: 'mage',
      spellId: 'fireball',
      actions: 2,
      rank: 3,
      point: P(8, 10),
    });
    expect(castableRanks(sc.world, sc.at('mage'), 'fireball')).toEqual([]);
  });

  it('Absorption d’énergie : résistance 20 au rang 5, un point et la réaction', () => {
    expect([8, 9, 10].map(absorptionAt)).toEqual([15, 20, 20]);
    const sc = mageScene(heroSpec(['advanced-school-spell']));
    const mage = sc.at('mage');
    expect(mage.spellcasting!.focusPoints).toBe(2);
    const hp = mage.hp;
    applyDamage(sc.ctx, mage, 26, false, 0, 'fire');
    expect(mage.hp).toBe(hp - 6);
    expect(mage.spellcasting!.focusPoints).toBe(1);
    applyDamage(sc.ctx, mage, 10, false, 0, 'fire');
    expect(mage.hp).toBe(hp - 16);
    expect(() => cast(sc, 'energyAbsorption')).toThrow(/réaction/);
  });

  it('Spirale d’horreurs : effrayé 1 tant qu’on y reste, à maintenir', () => {
    const sc = mageScene(heroSpec(['advanced-school-spell'], 'boundary'), 'troll', P(6, 10));
    cast(sc, 'spiralOfHorrors');
    expect(sc.at('foe').frightened).toBe(1);
    endTurn(sc.ctx);
    endTurn(sc.ctx);
    expect(sc.at('foe').frightened).toBe(1);
    sc.act({ type: 'sustain', creatureId: 'mage', spellId: 'spiralOfHorrors' });
    endTurn(sc.ctx);
    sc.at('foe').pos = P(20, 20);
    endTurn(sc.ctx);
    expect(sc.at('foe').frightened).toBe(0);
    endTurn(sc.ctx);
    expect(sc.at('mage').dread).toBeUndefined();
  });

  it('Forme changeante : Vitesse, griffes ou vision', () => {
    const sc = mageScene(heroSpec(['advanced-school-spell'], 'protean'));
    const speed = sc.at('mage').speedFeet;
    cast(sc, 'shiftingForm', { energy: 'speed' });
    expect(sc.at('mage').speedFeet).toBe(speed + 20);
    cast(sc, 'shiftingForm', { energy: 'claws' });
    expect(sc.at('mage').speedFeet).toBe(speed);
    expect(attacksOf(sc.world, sc.at('mage')).map((a) => a.weaponId)).toContain('shiftedClaws');
  });

  it('Increvable : mort à mourant 5', () => {
    const sc = mageScene(heroSpec([]));
    expect(deathThreshold(sc.world, sc.at('mage'))).toBe(5);
    expect(deathThreshold(sc.world, { ...sc.at('mage'), doomed: 1 })).toBe(4);
  });
});

describe('dons des renforts', () => {
  const world = worldWith(
    Object.fromEntries(
      ['kael', 'lyra', 'bram', 'sora', 'isaure', 'elio'].map((id) => [
        id,
        buildPregen(companionSpec(id), 8),
      ]),
    ),
  );

  it('Kael : deux blocages au bouclier par round', () => {
    const sc = scene(
      world,
      [
        { id: 'kael', templateId: 'kael', pos: P(2, 10), side: 'party' },
        { id: 'foe', templateId: 'ogre', pos: P(3, 10) },
      ],
      'foe',
    );
    const kael = sc.at('kael');
    kael.shieldRaised = true;
    kael.reactions.shieldBlock = true;
    expect(tryShieldBlock(sc.ctx, kael, 6, true)).toBeGreaterThan(0);
    expect(sc.s.combat!.reactionAvailable['kael']).toBe(true);
    expect(tryShieldBlock(sc.ctx, kael, 6, true)).toBeGreaterThan(0);
    expect(sc.s.combat!.reactionAvailable['kael']).toBe(false);
    expect(tryShieldBlock(sc.ctx, kael, 6, true)).toBe(0);
    startTurn(sc.ctx, 'kael');
    expect(kael.quickBlockSpent).toBeUndefined();
  });

  it('Lyra : pas de test nu contre une cible masquée', () => {
    const sc = scene(
      world,
      [
        { id: 'lyra', templateId: 'lyra', pos: P(2, 10), side: 'party' },
        { id: 'kael', templateId: 'kael', pos: P(2, 11), side: 'party' },
        { id: 'foe', templateId: 'ogre', pos: P(3, 10) },
      ],
      'lyra',
    );
    sc.at('foe').effects = [{ kind: 'blur', value: 1, label: 'Flou', endsRound: 99 }];
    const dc = (id: string, w: string): number =>
      evaluateStrike(sc.s, sc.world, sc.at(id), sc.at('foe'), w).flatDc;
    expect(dc('kael', 'longsword')).toBe(5);
    expect(dc('lyra', 'compositeShortbow')).toBe(0);
  });

  it('Bram : un ennemi abattu, une Frappe sur son voisin', () => {
    const sc = scene(
      world,
      [
        { id: 'bram', templateId: 'bram', pos: P(2, 10), side: 'party' },
        { id: 'a', templateId: 'ogre', pos: P(3, 10) },
        { id: 'b', templateId: 'troll', pos: P(3, 11) },
      ],
      'bram',
      15,
    );
    sc.at('bram').raging = true;
    sc.at('bram').rageRoundsLeft = 5;
    sc.at('a').hp = 5;
    sc.act({ type: 'strike', creatureId: 'bram', targetId: 'a', weaponId: 'greataxe' });
    expect(sc.at('a').dead).toBe(true);
    expect(sc.at('b').hp).toBeLessThan(125);
    expect(sc.s.combat!.reactionAvailable['bram']).toBe(false);
    expect(sc.s.combat!.attacksThisTurn).toBe(2);
  });

  it('Sora : tenaille sans être en face, et Frappe quand un allié touche', () => {
    const sc = scene(
      world,
      [
        { id: 'kael', templateId: 'kael', pos: P(2, 10), side: 'party' },
        { id: 'sora', templateId: 'sora', pos: P(3, 9), side: 'party' },
        { id: 'foe', templateId: 'troll', pos: P(3, 10) },
      ],
      'kael',
      15,
    );
    expect(isFlankedBy(sc.s, sc.world, sc.at('foe'), sc.at('sora'))).toBe(true);
    expect(isFlankedBy(sc.s, sc.world, sc.at('foe'), sc.at('kael'))).toBe(false);
    sc.act({ type: 'strike', creatureId: 'kael', targetId: 'foe', weaponId: 'longsword' });
    expect(sc.s.combat!.reactionAvailable['sora']).toBe(false);
    expect(sc.ctx.events.filter((e) => e.type === 'reaction').map((e) => e.name)).toContain(
      'Coup de poignard opportun',
    );
  });

  it('Isaure : Guérison rend le rang du sort à un autre blessé', () => {
    const sc = scene(
      world,
      [
        { id: 'isaure', templateId: 'isaure', pos: P(2, 10), side: 'party' },
        { id: 'kael', templateId: 'kael', pos: P(3, 10), side: 'party' },
        { id: 'foe', templateId: 'troll', pos: P(20, 10) },
      ],
      'isaure',
      1,
    );
    sc.at('isaure').hp = 10;
    sc.at('kael').hp = 10;
    sc.act({
      type: 'castSpell',
      creatureId: 'isaure',
      spellId: 'heal',
      actions: 2,
      rank: 4,
      targetIds: ['kael'],
    });
    expect(sc.at('kael').hp).toBe(10 + 4 + 32);
    expect(sc.at('isaure').hp).toBe(14);
    heal(sc.ctx, sc.at('isaure'), 1, 'essai');
  });

  it('Elio : le Chant funeste remplace l’hymne', () => {
    const sc = scene(
      world,
      [
        { id: 'elio', templateId: 'elio', pos: P(2, 10), side: 'party' },
        { id: 'foe', templateId: 'troll', pos: P(6, 10) },
      ],
      'elio',
    );
    cast(sc, 'courageousAnthem');
    delete sc.at('elio').compositionRound;
    cast(sc, 'dirgeOfDoom');
    expect(sc.at('foe').frightened).toBe(1);
    expect(sc.at('elio').effects!.some((e) => e.kind === 'anthem')).toBe(false);
    endTurn(sc.ctx);
    endTurn(sc.ctx);
    // La composition a pris fin au début du tour d'Elio ; la peur part à la fin du suivant.
    expect(sc.at('elio').dread).toBeUndefined();
    endTurn(sc.ctx);
    endTurn(sc.ctx);
    expect(sc.at('foe').frightened).toBe(0);
  });
});
