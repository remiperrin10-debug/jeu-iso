/** Mode Challenger, et pactes et reliques ajoutés avec lui (24/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  COMPANION_IDS,
  PACTS,
  RELICS,
  SHOP,
  WORKS,
  applyDamage,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  carePrice,
  createRoller,
  grantReward,
  maxGuards,
  createSurvivalState,
  createWorld,
  cursedDef,
  damagedWorks,
  dailyChallenge,
  defaultHeroSpec,
  defenseParts,
  evaluateStrike,
  fearless,
  heal,
  itemById,
  leaderOf,
  maxHpOf,
  mendCost,
  offGuardReasons,
  offered,
  priceOf,
  relicsLeft,
  resolveSpell,
  rollEvent,
  rollRewards,
  saveParts,
  shopProblem,
  templateOf,
  threatDef,
  waveRepelled,
  workPointsPerWave,
  worldFor,
  destinations,
  EVENTS,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, Intent } from '../src/index.ts';
import { P, apply, creature, ctxOf, launchWave } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const prepared = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];

function start(challenger = true): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared,
      mapId: 'fortin',
      settings: { light: 'night', fog: false, ruined: false, challenger },
    },
    world,
  );
}
const ctxFor = (s: GameState, seed = 3): Ctx => ({
  ...ctxOf(worldFor(world, s), s, createRoller(seed)),
  s,
});
const heroOf = (s: GameState): Creature => creature(s, s.survival!.heroId);
const heartOf = (s: GameState): Creature => creature(s, s.survival!.heartId);
const foesOf = (s: GameState): Creature[] => s.creatures.filter((c) => c.side === 'enemy');
const aliveGuards = (s: GameState): number =>
  s.creatures.filter((c) => c.npcAlly && !c.dead).length;
const problem = (s: GameState, i: Intent): string | null => {
  const r = applyIntent(s, i, world);
  return r.ok ? null : r.message;
};
function recruit(s: GameState, id: string): GameState {
  const rich = { ...structuredClone(s), money: 100000 };
  return apply(rich, { type: 'survivalBuy', itemId: `renfort-${id}` }, world);
}
/** Vague en cours avec ces pactes et ces reliques. */
function fight(o: { pacts?: string[]; relics?: string[]; challenger?: boolean }): GameState {
  const s = start(o.challenger ?? false);
  s.survival!.pacts = o.pacts ?? [];
  s.survival!.relics = o.relics ?? [];
  return launchWave(s, world);
}

describe('mode Challenger', () => {
  it('se choisit au lancement ; le défi du jour l’impose, au premier palier', () => {
    expect(start().survival!.settings?.challenger).toBe(true);
    expect(start(false).survival!.settings?.challenger).toBeUndefined();
    const date = '2026-12-24';
    const daily = apply(
      createSurvivalState(world, { seed: 5, setup: true, daily: date }),
      {
        type: 'configureHero',
        spec: defaultHeroSpec(),
        prepared,
        settings: { light: 'night', fog: false, ruined: false, challenger: true, tier: 4 },
      },
      world,
    );
    expect(daily.survival!.settings).toMatchObject({ challenger: true, tier: 1 });
    expect(daily.survival!.mapId).toBe(dailyChallenge(date).mapId);
  });

  it('seules les potions soignent un défenseur ; hors Challenger, tout soigne', () => {
    for (const hard of [true, false]) {
      const s = start(hard);
      const ctx = ctxFor(s);
      heroOf(s).hp = 5;
      heal(ctx, heroOf(s), 4, 'Guérison', 'spell');
      expect(heroOf(s).hp).toBe(hard ? 5 : 9);
      heal(ctx, heroOf(s), 4, 'Potion', 'potion');
      expect(heroOf(s).hp).toBe(hard ? 9 : 13);
    }
    let s = start();
    heroOf(s).hp = 5;
    s = apply(
      s,
      {
        type: 'useItem',
        creatureId: heroOf(s).id,
        targetId: heroOf(s).id,
        itemId: 'potion-soins-mineure',
      } as Intent,
      world,
    );
    expect(heroOf(s).hp).toBeGreaterThan(5);
  });

  it('ni prêtre, ni gants du guérisseur, ni reliques qui soignent', () => {
    const s = start();
    s.money = 100000;
    s.survival!.wave = 5;
    const priest = SHOP.find((e) => e.id === 'renfort-isaure')!;
    expect(shopProblem(s, priest)).not.toBeNull();
    expect(offered(s, 'gants-guerisseur')).toBe(false);
    expect(offered(start(false), 'gants-guerisseur')).toBe(true);
    const ids = relicsLeft(s).map((r) => r.id);
    expect(ids).not.toContain('crane');
    expect(ids).not.toContain('pierre');
    expect(ids).toHaveLength(RELICS.length - 2);
    for (let seed = 1; seed <= 40; seed++)
      for (const r of rollRewards(ctxFor(structuredClone(s), seed), 5))
        expect(['renfort-isaure', 'gants-guerisseur']).not.toContain(r.id);
  });

  it('Lyra, Elio, Aldis et Orme perdent leur soin, à tous les niveaux ; les autres ne changent pas', () => {
    const w = worldFor(world, start());
    for (const id of COMPANION_IDS)
      for (const level of [3, 4, 5]) {
        const t = w.templates[`renfort-${id}-${level}`]!;
        const base = world.templates[`renfort-${id}-${level}`]!;
        if (id === 'isaure') continue;
        expect(t.abilities.battleMedicine, id).toBeUndefined();
        expect(t.spellcasting?.repertoire ?? [], id).not.toContain('soothe');
        expect(t.spellcasting?.spontaneous?.signature ?? [], id).not.toContain('soothe');
        if (!['lyra', 'elio', 'aldis', 'orme'].includes(id)) expect(t).toBe(base);
        else expect(t.hpMax).toBe(base.hpMax);
      }
    expect(world.templates['renfort-lyra-3']!.abilities.battleMedicine).toBe(true);
  });

  it('un renfort meurt à 0 PV ; le magicien passe par mourant', () => {
    for (const hard of [true, false]) {
      const s = launchWave(recruit(start(hard), 'kael'), world);
      const kael = s.creatures.find((c) => c.companion === 'kael')!;
      const ctx = ctxFor(s);
      applyDamage(ctx, kael, 500, false);
      expect(kael.dead).toBe(hard);
      applyDamage(ctx, heroOf(s), heroOf(s).hp, false);
      expect(heroOf(s).dead).toBe(false);
      expect(heroOf(s).dying).toBeGreaterThan(0);
    }
  });

  it('fin de vague : aucun PV rendu ; le magicien à terre repart à 1 PV', () => {
    for (const down of [false, true]) {
      let s = launchWave(recruit(start(), 'kael'), world);
      const kael = s.creatures.find((c) => c.companion === 'kael')!;
      const guard = s.creatures.find((c) => c.npcAlly)!;
      const hero = heroOf(s);
      kael.hp = 7;
      guard.hp = 3;
      if (down) Object.assign(hero, { hp: 0, dying: 2, unconscious: true });
      else hero.hp = 9;
      s.combat!.activeId = kael.id;
      for (const c of foesOf(s)) c.dead = true;
      s = apply(s, { type: 'endTurn', creatureId: kael.id }, world);
      expect(s.combat).toBeNull();
      expect(s.survival!.phase).toBe('prep');
      expect(heroOf(s).hp).toBe(down ? 1 : 9);
      expect(heroOf(s).dying).toBe(0);
      expect(creature(s, kael.id).hp).toBe(7);
      expect(creature(s, guard.id).hp).toBe(3);
    }
  });

  it('infirmerie : 1 po par PV, ou pour 3 PV d’un garde', () => {
    const s = start();
    const guard = s.creatures.find((c) => c.npcAlly)!;
    guard.hp -= 7;
    expect(carePrice(s, world, [guard])).toBe(300);
    s.money = 300;
    const t = apply(s, { type: 'careFor', patientId: guard.id }, world);
    expect(creature(t, guard.id).hp).toBe(maxHpOf(world, guard));
    expect(t.money).toBe(0);
    expect(carePrice(start(false), world, [guard])).toBe(200);
  });
});

describe('réparer entre les vagues (Challenger)', () => {
  /** Vague 1 repoussée avec un cœur, une palissade et une barricade abîmés ou détruits. */
  function wrecked(hard = true): { s: GameState; wall: string; barricade: string } {
    const s = start(hard);
    const wall = s.creatures.find((c) => c.structure === 'palisade')!;
    const barricade = s.creatures.find((c) => c.structure === 'barricade')!;
    heartOf(s).hp = 45;
    wall.hp = 25;
    Object.assign(barricade, { hp: 0, dead: true, unconscious: true });
    s.survival!.wave = 1;
    waveRepelled(ctxFor(s), 'vague-1');
    const out = s;
    out.survival!.works!.points = 10;
    return { s: out, wall: wall.id, barricade: barricade.id };
  }

  it('rien n’est réparé tout seul ; hors Challenger, tout l’est', () => {
    const { s, wall, barricade } = wrecked();
    expect(heartOf(s).hp).toBe(45);
    expect(creature(s, wall).hp).toBe(25);
    expect(creature(s, barricade).dead).toBe(true);
    expect(damagedWorks(s, world).map((c) => c.structure)).toEqual([
      'heart',
      'palisade',
      'barricade',
    ]);
    const easy = wrecked(false);
    expect(heartOf(easy.s).hp).toBe(80);
    expect(creature(easy.s, easy.barricade).dead).toBe(false);
    expect(damagedWorks(easy.s, world)).toEqual([]);
    expect(problem(easy.s, { type: 'mendWork' })).not.toBeNull();
  });

  it('le cœur : une pièce par PV, un clic à la fois', () => {
    const { s, wall } = wrecked();
    expect(mendCost(s, world, heartOf(s))).toBe(35);
    let t = apply(s, { type: 'mendWork', kind: 'heart' }, world);
    expect(heartOf(t).hp).toBe(46);
    expect(t.survival!.works!.points).toBe(9);
    t = apply(t, { type: 'mendWork', pos: heartOf(t).pos }, world);
    expect(heartOf(t).hp).toBe(47);
    expect(t.survival!.works!.points).toBe(8);
    expect(creature(t, wall).hp).toBe(25);
  });

  it('les ouvrages : 20 PV par pièce, sur la carte ou tous ensemble, sans le cœur', () => {
    const { s, wall, barricade } = wrecked();
    let t = apply(s, { type: 'mendWork', pos: creature(s, wall).pos }, world);
    expect(creature(t, wall).hp).toBe(40);
    expect(t.survival!.works!.points).toBe(9);
    t = apply(s, { type: 'mendWork' }, world);
    expect(damagedWorks(t, world).map((c) => c.structure)).toEqual(['heart']);
    expect(heartOf(t).hp).toBe(45);
    expect(creature(t, barricade)).toMatchObject({ dead: false, hp: 12 });
    expect(t.survival!.works!.points).toBe(10 - 1 - 1);
  });

  it('plus de pièces : plus de réparation', () => {
    const { s } = wrecked();
    s.survival!.works!.points = 1;
    const t = apply(s, { type: 'mendWork', kind: 'heart' }, world);
    expect(heartOf(t).hp).toBe(46);
    expect(t.survival!.works!.points).toBe(0);
    expect(problem(t, { type: 'mendWork' })).toMatch(/pièces/);
    expect(problem(t, { type: 'mendWork', kind: 'heart' })).toMatch(/pièces/);
  });

  it('case prise : la ruine attend ; démonter un ouvrage abîmé ne rend pas tout', () => {
    const { s, barricade } = wrecked();
    const spot = creature(s, barricade).pos;
    heroOf(s).pos = { ...spot };
    expect(problem(s, { type: 'mendWork', pos: spot })).toMatch(/occupée/);
    let t = start();
    const free = { ...creature(t, barricade).pos };
    t.creatures = t.creatures.filter((c) => c.id !== barricade);
    t = apply(t, { type: 'buildWork', kind: 'palisade', pos: free }, world);
    const points = t.survival!.works!.points;
    const mine = t.creatures.find((c) => c.id === t.survival!.works!.placed[0])!;
    mine.hp = 30;
    expect(apply(t, { type: 'removeWork', pos: free }, world).survival!.works!.points).toBe(
      points + 1,
    );
    // Détruit : on le repaie en entier.
    Object.assign(mine, { hp: 0, dead: true });
    expect(mendCost(t, world, mine)).toBe(WORKS.palisade.cost);
    expect(apply(t, { type: 'removeWork', pos: free }, world).survival!.works!.points).toBe(points);
  });

  it('herse tombée : la réparer refait la porte', () => {
    let s = start();
    const gate = s.creatures.find((c) => c.structure === 'gate')!;
    s = apply(s, { type: 'buildWork', kind: 'portcullis', pos: gate.pos }, world);
    s = launchWave(s, world);
    applyDamage(ctxFor(s), creature(s, gate.id), 500, false);
    expect(creature(s, gate.id).templateId).toBe('herse');
    s.combat = null;
    waveRepelled(ctxFor(s), 'vague-1');
    expect(creature(s, gate.id).templateId).toBe('herse');
    s.survival!.works!.points = 10;
    expect(problem(s, { type: 'removeWork', pos: gate.pos })).toMatch(/Réparez/);
    const t = apply(s, { type: 'mendWork', pos: gate.pos }, world);
    expect(creature(t, gate.id)).toMatchObject({ templateId: gate.templateId, hp: gate.hp });
    expect(t.survival!.works!.points).toBe(9);
  });
});

describe('pactes', () => {
  const accept = (s: GameState, id: string): GameState => {
    const t = structuredClone(s);
    const gain = { kind: 'consumable' as const, id: 'or', qty: 100, label: '', description: '' };
    t.survival!.pactOffer = [{ pactId: id, gain }];
    return apply(t, { type: 'choosePact', index: 0 }, world);
  };

  it('textes et identifiants uniques', () => {
    expect(new Set(PACTS.map((p) => p.id)).size).toBe(PACTS.length);
    expect(new Set(RELICS.map((r) => r.id)).size).toBe(RELICS.length);
    expect(PACTS.length).toBeGreaterThanOrEqual(11 + 20);
    expect(RELICS.length).toBeGreaterThanOrEqual(14 + 10);
  });

  it('Mauvais œil, Écailles noires, Esprits voilés : +1 partout', () => {
    const plain = fight({});
    const s = fight({ pacts: ['oeil', 'ecailles', 'voiles'] });
    const w = worldFor(world, s);
    const strike = (x: GameState): number => {
      const foe = foesOf(x)[0]!;
      foe.pos = P(heroOf(x).pos.x + 1, heroOf(x).pos.y);
      const weapon = templateOf(w, foe).attacks[0]!.weaponId;
      return evaluateStrike(x, w, foe, heroOf(x), weapon).modifier;
    };
    expect(strike(s)).toBe(strike(plain) + 1);
    const total = (parts: { value: number }[]): number => parts.reduce((n, p) => n + p.value, 0);
    const [a, b] = [foesOf(s)[0]!, foesOf(plain)[0]!];
    expect(total(defenseParts(w, a, 'none', []))).toBe(total(defenseParts(w, b, 'none', [])) + 1);
    expect(total(saveParts(w, a, 'will'))).toBe(total(saveParts(w, b, 'will')) + 1);
  });

  it('Dernier souffle : un ennemi sur quatre tient une fois à 1 PV', () => {
    const s = fight({ pacts: ['souffle', 'horde'] });
    const foes = foesOf(s);
    expect(foes.filter((c) => c.lastBreath)).toHaveLength(Math.floor(foes.length / 4));
    const foe = foes[0]!;
    foe.lastBreath = true;
    const ctx = ctxFor(s);
    applyDamage(ctx, foe, 500, false);
    expect(foe).toMatchObject({ hp: 1, dead: false });
    applyDamage(ctx, foe, 500, false);
    expect(foe.dead).toBe(true);
  });

  it('Le meneur : une élite du genre de la vague, sans coffre', () => {
    const s = fight({ pacts: ['meneur'] });
    const boss = foesOf(s).filter((c) => c.leader);
    expect(boss).toHaveLength(1);
    expect(boss[0]!.templateId).toBe('goblin-blade-elite');
    for (const e of ['goblin-warrior', 'giant-bat', 'gargoyle'])
      expect(leaderOf({ name: '', budget: 1, pool: [e], sides: 1 })).toBe(`${e}-elite`);
  });

  it('Sang corrosif, Sang de troll, Sapeurs, Avant-garde', () => {
    const s = fight({ pacts: ['corrosif', 'troll', 'sapeurs'] });
    const hero = heroOf(s);
    const [foe, other] = foesOf(s) as [Creature, Creature];
    const ctx = ctxFor(s);
    s.combat!.activeId = foe.id;
    const wall = s.creatures.find((c) => c.structure === 'palisade')!;
    applyDamage(ctx, wall, 12, false, 0, 'slashing');
    expect(wall.hp).toBe(40 - (12 + 3 - 10));
    s.combat!.activeId = hero.id;
    foe.pos = P(hero.pos.x + 1, hero.pos.y);
    const hp = hero.hp;
    applyDamage(ctx, foe, 500, false);
    expect(hero.hp).toBe(hp - 2);
    other.hp = 1;
    let t: GameState = s;
    for (let i = 0; t.combat && t.combat.round === 1 && i < 30; i++)
      t = apply(t, { type: 'endTurn', creatureId: t.combat.activeId }, world);
    expect(creature(t, other.id).hp).toBe(3);
    const init = (pacts: string[]): number => {
      const x = fight({ pacts });
      return x.combat!.initiative[foesOf(x)[0]!.id]!;
    };
    expect(init(['avant-garde'])).toBe(init([]) + 4);
  });

  it('Fanatisme : ni la relique, ni un sort n’effraie', () => {
    const s = fight({ pacts: ['fanatisme'], relics: ['masque'] });
    expect(foesOf(s).every((c) => c.frightened === 0)).toBe(true);
    expect(fearless(s, foesOf(s)[0]!)).toBe(true);
    expect(fearless(s, heroOf(s))).toBe(false);
  });

  it('Train de siège : un engin de plus dès la vague 3', () => {
    const s = start(false);
    s.survival!.pacts = ['train'];
    const def = threatDef(3, { themeId: 'kobolds', danger: 2, engines: ['ram'], bonus: null });
    expect(cursedDef(s, 3, def).engines).toEqual(['ram', 'catapult']);
    expect(cursedDef(s, 2, threatDef(2, null)).engines ?? []).toEqual([]);
  });

  it('Chair offerte, Désertion : tout de suite', () => {
    const s = start(false);
    const max = maxHpOf(worldFor(world, s), heroOf(s));
    const t = accept(s, 'chair');
    expect(maxHpOf(worldFor(world, t), heroOf(t))).toBe(max - 10);
    expect(heroOf(t).hp).toBe(max - 10);
    let u: GameState = { ...structuredClone(s), money: 100000 };
    const recruits = ctxOf(worldFor(world, u), u, createRoller(3));
    grantReward(
      recruits,
      { kind: 'reinforcement', id: 'garde', qty: 3, label: '', description: '' },
      'essai',
    );
    u = recruits.s;
    expect(aliveGuards(u)).toBe(5);
    u = accept(u, 'desertion');
    expect(aliveGuards(u)).toBe(3);
    expect(maxGuards(u)).toBe(3);
    const ally = SHOP.find((e) => e.id === 'renfort-kael')!;
    expect(priceOf(accept(s, 'solde'), ally)).toBe(ally.price * 2);
  });

  it('Jambes de plomb, Source tarie, Page arrachée : au début de la vague', () => {
    const plain = heroOf(fight({}));
    const s = fight({ pacts: ['jambes', 'source', 'page'] });
    const hero = heroOf(s);
    expect(hero.speedFeet).toBe(plain.speedFeet - 5);
    expect(hero.spellcasting!.focusPoints).toBe(plain.spellcasting!.focusPoints - 1);
    expect(hero.spellcasting!.slots.filter((x) => x.used).map((x) => x.rank)).toEqual([1]);
    s.combat = null;
    waveRepelled(ctxFor(s), 'vague-1');
    expect(heroOf(s).speedFeet).toBe(templateOf(worldFor(world, s), heroOf(s)).speedFeet);
    expect(heroOf(s).spellcasting!.slots.some((x) => x.used)).toBe(false);
  });

  it('Mauvaise étoile, Outils rouillés, Route coupée : à la fin de la vague', () => {
    const end = (pacts: string[]): GameState => {
      const s = start(false);
      s.survival!.pacts = pacts;
      s.survival!.wave = 1;
      waveRepelled(ctxFor(s), 'vague-1');
      s.survival!.pendingLevel = null;
      return s;
    };
    const out = (s: GameState): GameState =>
      apply(s, { type: 'travel', place: destinations(s.survival!.region!)[0]! }, world);
    const [a, b] = [end([]), end(['etoile', 'outils', 'route'])];
    expect(heroOf(a).heroPoints).toBe(2);
    expect(heroOf(b).heroPoints ?? 1).toBe(1);
    expect(b.survival!.works!.points).toBe(a.survival!.works!.points - 2);
    // Un événement en chemin, ou tout droit jusqu'au lieu.
    expect(EVENTS.some((e) => e.id === out(a).survival!.eventId)).toBe(true);
    expect(EVENTS.some((e) => e.id === out(b).survival!.eventId)).toBe(false);
  });
});

describe('reliques', () => {
  it('Cape, Lanterne, Dé, Sablier, Cloche : au début de la vague', () => {
    const plain = fight({});
    const s = fight({ relics: ['cape', 'lanterne', 'de', 'cloche'] });
    const w = worldFor(world, s);
    expect(heroOf(s).edge).toMatchObject({ ac: 1 });
    expect(s.creatures.find((c) => c.npcAlly)!.edge).toMatchObject({ attack: 1, damage: 2 });
    expect(heroOf(s).heroPoints).toBe((heroOf(plain).heroPoints ?? 1) + 1);
    const foe = foesOf(s)[0]!;
    expect(offGuardReasons(s, w, heroOf(s), foe, false)).toContain('cloche d’alarme');
    s.combat!.round = 2;
    expect(offGuardReasons(s, w, heroOf(s), foe, false)).not.toContain('cloche d’alarme');
    let t = fight({ relics: ['sablier'] });
    for (let i = 0; t.combat!.activeId !== heroOf(t).id && i < 20; i++)
      t = apply(t, { type: 'endTurn', creatureId: t.combat!.activeId }, world);
    expect(t.combat).toMatchObject({ round: 1, actionsLeft: 4 });
  });

  it('Livre de comptes, Enclume naine, Aimant de guerre', () => {
    const s = start(false);
    const guard = SHOP.find((e) => e.id === 'renfort-kael')!;
    expect(workPointsPerWave(s)).toBe(4);
    s.survival!.relics = ['comptes', 'enclume', 'aimant'];
    expect(priceOf(s, guard)).toBe(guard.price * 0.8);
    expect(workPointsPerWave(s)).toBe(6);
    s.survival!.wave = 2;
    s.survival!.threats = [{ themeId: 'kobolds', danger: 2, engines: ['ram'], bonus: null }];
    s.survival!.nextThreat = 0;
    const t = apply(s, { type: 'nextWave' }, world);
    const ram = foesOf(t).find((c) => c.templateId === 'belier')!;
    expect(ram.hp).toBe(Math.ceil(world.templates['belier']!.hpMax / 2));
  });

  it('Œil de faucon : +30 ft, pas aux sorts de contact', () => {
    const range = (relics: string[], spell: string): number => {
      const s = fight({ relics });
      const w = worldFor(world, s);
      return resolveSpell(s, w, heroOf(s), spell, 2, [foesOf(s)[0]!.id], undefined, false).range;
    };
    expect(range(['faucon'], 'electricArc')).toBe(range([], 'electricArc') + 30);
    expect(range(['faucon'], 'shield')).toBe(range([], 'shield'));
  });

  it('Dent de givre et Bottes de brume, par les vraies intentions', () => {
    let s = fight({ relics: ['givre', 'bottes'] });
    const hero = heroOf(s);
    const foe = foesOf(s)[0]!;
    foe.pos = P(hero.pos.x + 2, hero.pos.y);
    foe.hp = 500;
    const speed = foe.speedFeet;
    s.combat!.activeId = hero.id;
    s.combat!.actionsLeft = 3;
    const slot = hero.spellcasting!.slots.find((x) => x.spellId === 'forceBarrage');
    if (!slot) hero.spellcasting!.slots[0]!.spellId = 'forceBarrage';
    s = apply(
      s,
      {
        type: 'castSpell',
        creatureId: hero.id,
        spellId: 'forceBarrage',
        actions: 1,
        targetIds: [foe.id],
      } as Intent,
      world,
    );
    expect(creature(s, foe.id).hp).toBeLessThan(500);
    expect(creature(s, foe.id).speedFeet).toBe(speed - 10);
  });
});

describe('ce que donne un événement est connu d’avance', () => {
  it('relique et objet permanent montrés, puis reçus tels quels', () => {
    let relics = 0;
    for (let seed = 1; seed < 80 && relics < 3; seed++) {
      const s = start(false);
      s.survival!.wave = 1;
      rollEvent(ctxFor(s, seed));
      const gift = s.survival!.eventGifts?.relic;
      if (s.survival!.eventId !== 'autel' && s.survival!.eventId !== 'marchand') continue;
      relics += 1;
      expect(gift?.description).toBe(RELICS.find((r) => r.id === gift?.id)?.effect);
      s.money = 100000;
      const t = apply(s, { type: 'chooseEvent', index: 0 }, world);
      expect(t.survival!.relics).toEqual([gift!.id]);
      expect(t.survival!.eventGifts).toBeNull();
    }
    expect(relics).toBe(3);
    expect(itemById('potion-soins-mineure').heal).toBeDefined();
  });
});
