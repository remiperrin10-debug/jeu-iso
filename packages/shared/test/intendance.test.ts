/** Entre deux vagues et ouvrages : lot 5 des corrections du test joueur (n° 19, 31, 32 et 35). */
import { describe, expect, it } from 'vitest';
import {
  FAMILY_NAMES,
  SHOP,
  onSale,
  priceOf,
  CARE_HP_PER_GOLD,
  EVENTS,
  GUARD_PRICE,
  SURVIVAL_MAP_IDS,
  applyCombatIntent,
  applyDamage,
  applyIntent,
  carePrice,
  checkOutcome,
  coverBetween,
  createRoller,
  evaluateOil,
  itemById,
  maxHpOf,
  planNextAction,
  rollRewards,
  workProblem,
  worldFor,
} from '../src/index.ts';
import type { GameState, Intent, Pos, Reward } from '../src/index.ts';
import { P, apply, arenaWorld, creature, ctxOf } from './helpers/combat.ts';
import { constantRoller, survivalFight, survivalRun } from './helpers/survie.ts';

const world = arenaWorld(12, 12);
const heroOf = (s: GameState) => creature(s, s.survival!.heroId);
const refusal = (s: GameState, intent: Intent): string => {
  const r = applyIntent(s, intent, world);
  return r.ok ? '' : r.message;
};
/** Vague où le héros agit, avec les ennemis donnés. */
function fight(
  start: GameState,
  enemies: { id: string; templateId: string; pos: Pos }[],
  hero: Pos,
): GameState {
  let s = survivalFight(world, start, enemies, 'x');
  const id = s.survival!.heroId;
  creature(s, id).pos = hero;
  s = { ...s, combat: { ...s.combat!, activeId: id, order: [id, ...enemies.map((e) => e.id)] } };
  return s;
}
const gob = (id: string, pos: Pos) => ({ id, templateId: 'goblin-warrior', pos });

describe('n° 35 : la moitié des PV perdus', () => {
  const repelled = (hurt: (s: GameState) => void): GameState => {
    const s = fight(survivalRun(world, 'ponts'), [gob('gob', P(30, 30))], P(16, 16));
    hurt(s);
    const ctx = ctxOf(worldFor(world, s), s, constantRoller(10));
    applyDamage(ctx, creature(ctx.s, 'gob'), 100, false);
    checkOutcome(ctx);
    return ctx.s;
  };

  it('héros et gardes, arrondie en leur faveur ; les ouvrages sont réparés en entier', () => {
    const s = repelled((x) => {
      heroOf(x).hp -= 15;
      creature(x, 'garde-1').hp = 5;
      creature(x, x.survival!.heartId).hp = 10;
    });
    const w = worldFor(world, s);
    expect(heroOf(s).hp).toBe(maxHpOf(w, heroOf(s)) - 7);
    expect(creature(s, 'garde-1').hp).toBe(13);
    expect(creature(s, s.survival!.heartId).hp).toBe(80);
  });

  it('infirmerie : 1 po pour 5 PV, un seul blessé ou tous', () => {
    const s = {
      ...repelled((x) => {
        heroOf(x).hp -= 24;
        creature(x, 'garde-1').hp = 5;
      }),
      money: 1000,
    };
    const w = worldFor(world, s);
    const hero = heroOf(s);
    const missing = maxHpOf(w, hero) - hero.hp;
    expect(missing).toBe(12);
    expect(carePrice(s, w, [hero])).toBe(Math.ceil(12 / CARE_HP_PER_GOLD) * 100);
    const one = apply(s, { type: 'careFor', patientId: hero.id }, world);
    expect(one.money).toBe(1000 - 300);
    expect(heroOf(one).hp).toBe(maxHpOf(w, hero));
    expect(creature(one, 'garde-1').hp).toBe(13);
    const all = apply(s, { type: 'careFor', patientId: null }, world);
    expect(all.money).toBe(1000 - 300 - 200);
    expect(creature(all, 'garde-1').hp).toBe(20);
    expect(refusal(all, { type: 'careFor', patientId: null })).toMatch(/Personne/);
    expect(refusal({ ...s, money: 200 }, { type: 'careFor', patientId: hero.id })).toMatch(/or/);
  });
});

describe('cartes de vague : trois familles, trois raretés', () => {
  const offers = (wave: number, seed: number): { s: GameState; offer: Reward[] } => {
    const s = structuredClone(survivalRun(world, 'ponts'));
    s.survival!.wave = wave;
    const offer = rollRewards(ctxOf(worldFor(world, s), s, createRoller(seed)), wave);
    s.survival!.offer = offer;
    return { s, offer };
  };

  it('trois cartes de familles différentes, et toutes les familles sortent', () => {
    const seen = new Set<string>();
    const rare = new Set<number>();
    for (let wave = 1; wave <= 9; wave++)
      for (let seed = 1; seed <= 40; seed++) {
        const { offer } = offers(wave, seed);
        expect(offer).toHaveLength(3);
        expect(new Set(offer.map((r) => r.family)).size).toBe(3);
        for (const r of offer) {
          seen.add(r.family!);
          rare.add(r.rarity!);
        }
      }
    // Les cartes de héros n'existent que pour un héros prétiré (heroes.test.ts).
    expect([...seen].sort()).toEqual(
      Object.keys(FAMILY_NAMES)
        .filter((f) => f !== 'heros')
        .sort(),
    );
    expect([...rare].sort()).toEqual([1, 2, 3]);
  });

  it('chaque carte se prend sans erreur et fait ce qu’elle annonce', () => {
    for (let wave = 1; wave <= 9; wave += 2)
      for (let seed = 1; seed <= 40; seed++) {
        const { s, offer } = offers(wave, seed);
        offer.forEach((r, index) => {
          const t = apply(s, { type: 'chooseReward', index }, world);
          const run = t.survival!;
          const what = r.id.slice(r.id.indexOf('-') + 1);
          if (r.family === 'sort') expect(run.hero!.extraSpells).toContain(what);
          if (r.family === 'don') expect(run.hero!.extraFeats).toContain(what);
          if (r.family === 'ouvrage') expect(run.upgrades).toContain(what);
          if (r.family === 'mineure') expect(run.minors).toContain(what);
          if (r.family === 'contrat') expect(run.contract).toMatchObject({ id: what });
          expect(t.money).toBe(s.money + (r.id === 'or' ? r.qty : (r.gold ?? 0)));
        });
      }
  });

  it('une rune proposée se grave tout de suite', () => {
    let runes = 0;
    for (let wave = 1; wave <= 9; wave++)
      for (let seed = 1; seed <= 60; seed++) {
        const { s, offer } = offers(wave, seed);
        const index = offer.findIndex((x) => x.id.startsWith('rune-'));
        const r = offer[index];
        if (!r) continue;
        runes++;
        const got = apply(s, { type: 'chooseReward', index }, world);
        const hero = heroOf(got);
        const weaponId = hero.held.find((id) => id !== 'lanterne');
        const etched = applyIntent(
          got,
          {
            type: 'etchRune',
            creatureId: hero.id,
            itemId: r.id,
            ...(weaponId ? { weaponId } : {}),
          },
          world,
        );
        expect(etched.ok ? '' : `${r.label} : ${etched.message}`).toBe('');
      }
    expect(runes).toBeGreaterThan(10);
  });

  it('la relance coûte 10 po, puis le double, et change les cartes', () => {
    const { s, offer } = offers(4, 3);
    s.money = 5000;
    const a = apply(s, { type: 'rerollOffer' }, world);
    expect(a.money).toBe(4000);
    expect(a.survival!.offer).not.toEqual(offer);
    const b = apply(a, { type: 'rerollOffer' }, world);
    expect(b.money).toBe(2000);
    expect(refusal({ ...b, money: 100 }, { type: 'rerollOffer' })).toMatch(/or/);
  });
});

describe('prix d’un garde', () => {
  it('les réfugiés à armer coûtent un peu plus que la valeur d’un garde', () => {
    const e = EVENTS.find((x) => x.id === 'refugies')!;
    expect(e.choices[0]!.cost!.gold! * 100).toBe(GUARD_PRICE + 500);
  });
});

describe('l’étal : six articles tirés, un en promotion', () => {
  it('soins et renforts toujours là ; le reste seulement s’il est à l’étal', () => {
    const s = { ...survivalRun(world, 'ponts'), money: 100_000 };
    const market = s.survival!.market!;
    expect(market.ids).toHaveLength(6);
    expect(market.ids).toContain(market.promo);
    const entry = (id: string) => SHOP.find((e) => e.id === id)!;
    const promo = entry(market.promo!);
    expect(priceOf(s, promo)).toBeLessThan(promo.price * 0.65);
    for (const id of ['potion-soins-mineure', 'elixir-vie-mineur', 'renfort-kael'])
      expect(onSale(s, entry(id))).toBe(true);
    const away = SHOP.find((e) => !onSale(s, e) && e.minWave === 0)!;
    expect(refusal(s, { type: 'survivalBuy', itemId: away.id })).toMatch(/étal/);
    const next = apply(s, { type: 'rerollMarket' }, world);
    expect(next.money).toBe(99_000);
    expect(next.survival!.market!.ids.some((id) => market.ids.includes(id))).toBe(false);
  });
});

describe('n° 19 et 31 : achats par lots, pièces vendues', () => {
  it('des potions par lots, ni gardes ni chausse-trappes en vente', () => {
    const s = { ...survivalRun(world, 'ponts'), money: 10000 };
    const a = apply(s, { type: 'survivalBuy', itemId: 'potion-soins-mineure', qty: 12 }, world);
    expect(a.money).toBe(10000 - 12 * itemById('potion-soins-mineure').price);
    expect(refusal(s, { type: 'survivalBuy', itemId: 'chausse-trappes' })).toMatch(/inconnu/);
    expect(refusal(s, { type: 'survivalBuy', itemId: 'garde' })).toMatch(/inconnu/);
    expect(refusal(s, { type: 'survivalBuy', itemId: 'rune-frappe', qty: 2 })).not.toBe('');
    for (const qty of [0, -3, 1.5, Number.NaN])
      expect(refusal(s, { type: 'survivalBuy', itemId: 'potion-soins-mineure', qty })).not.toBe('');
    expect(
      refusal(
        { ...s, money: 100 },
        { type: 'survivalBuy', itemId: 'potion-soins-mineure', qty: 12 },
      ),
    ).toMatch(/or/);
  });

  it('deux pièces de construction se vendent 1 po', () => {
    const s = survivalRun(world, 'ponts');
    const a = apply(s, { type: 'sellPieces', qty: 5 }, world);
    expect(a.money).toBe(s.money + 250);
    expect(a.survival!.works!.points).toBe(s.survival!.works!.points - 5);
    for (const qty of [0, -1, 2.5, 99])
      expect(refusal(s, { type: 'sellPieces', qty })).not.toBe('');
  });
});

describe('n° 31 : huile bouillante', () => {
  /** Chaudron derrière la porte est, héros à côté ; le pont est de l'autre côté de la porte. */
  const boiling = (enemies: { id: string; templateId: string; pos: Pos }[]) => {
    const built = apply(
      survivalRun(world, 'ponts'),
      { type: 'buildWork', kind: 'oil', pos: P(22, 17) },
      world,
    );
    const s = fight(built, enemies, P(21, 17));
    const oil = s.creatures.find((c) => c.structure === 'cauldron')!;
    return { s, oil, w: worldFor(world, s) };
  };

  it('par-dessus la porte, sur quatre cases ; une fois par vague', () => {
    const { s, oil } = boiling([
      gob('g1', P(24, 17, 1)),
      gob('g2', P(25, 18, 1)),
      gob('loin', P(30, 30)),
    ]);
    const pour: Intent = {
      type: 'pourOil',
      creatureId: s.survival!.heroId,
      cauldronId: oil.id,
      point: P(24, 17, 1),
    };
    const ctx = ctxOf(worldFor(world, s), s, constantRoller(3));
    applyCombatIntent(ctx, pour);
    // 4d6 = 12, échec : 12 dégâts à chacun des deux.
    expect(creature(ctx.s, 'g1').dead).toBe(true);
    expect(creature(ctx.s, 'g2').dead).toBe(true);
    expect(creature(ctx.s, 'loin').hp).toBe(6);
    expect(ctx.s.combat!.actionsLeft).toBe(1);
    ctx.s.combat!.actionsLeft = 3;
    expect(refusal(ctx.s, pour)).toMatch(/vide/);
  });

  it('refus : trop loin, ou un mur entre les deux', () => {
    const { s, oil, w } = boiling([gob('g1', P(30, 17))]);
    expect(evaluateOil(s, w, oil, P(30, 17)).reason).toMatch(/15 ft/);
    // De (20, 16) à (17, 16) : le mur du donjon.
    expect(evaluateOil(s, w, { ...oil, pos: P(20, 16) }, P(17, 16)).reason).toMatch(/mur/);
  });

  it('un garde à côté le verse tout seul, jamais sur un allié', () => {
    const { s, oil } = boiling([gob('g1', P(24, 17, 1)), gob('g2', P(24, 18, 1))]);
    const guard = creature(s, 'garde-1');
    guard.pos = P(22, 18);
    s.combat!.activeId = guard.id;
    s.combat!.order.push(guard.id);
    expect(planNextAction(s, worldFor(world, s))).toMatchObject({
      type: 'pourOil',
      creatureId: guard.id,
      cauldronId: oil.id,
    });
    // Un allié au milieu d'eux : pas d'huile.
    const mixed = structuredClone(s);
    creature(mixed, 'garde-2').pos = P(25, 17, 1);
    creature(mixed, 'g1').pos = P(25, 18, 1);
    creature(mixed, 'g2').pos = P(26, 17, 1);
    heroOf(mixed).pos = P(26, 18, 1);
    expect(planNextAction(mixed, worldFor(world, mixed)).type).not.toBe('pourOil');
  });
});

describe('n° 31 : réparer pendant la vague', () => {
  it('2 pièces et 2 actions : 15 PV au cœur, sans dépasser son maximum', () => {
    const s = fight(survivalRun(world, 'ponts'), [gob('gob', P(30, 30))], P(17, 18));
    const heart = creature(s, s.survival!.heartId);
    heart.hp = 40;
    const fix: Intent = {
      type: 'repairWork',
      creatureId: s.survival!.heroId,
      workId: heart.id,
    };
    const a = apply(s, fix, world);
    expect(creature(a, heart.id).hp).toBe(55);
    expect(a.survival!.works!.points).toBe(s.survival!.works!.points - 2);
    expect(a.combat!.actionsLeft).toBe(1);
    heart.hp = 72;
    expect(creature(apply(s, fix, world), heart.id).hp).toBe(80);
    heart.hp = 80;
    expect(refusal(s, fix)).toMatch(/Rien à réparer/);
    heart.hp = 40;
    s.survival!.works!.points = 1;
    expect(refusal(s, fix)).toMatch(/pièces/);
  });

  it('Cœur fêlé : pas plus que son nouveau maximum', () => {
    const s = fight(survivalRun(world, 'ponts'), [gob('gob', P(30, 30))], P(17, 18));
    s.survival!.pacts = ['coeur'];
    const heart = creature(s, s.survival!.heartId);
    heart.hp = 35;
    const a = apply(
      s,
      { type: 'repairWork', creatureId: s.survival!.heroId, workId: heart.id },
      world,
    );
    expect(creature(a, heart.id).hp).toBe(40);
  });
});

describe('n° 31 : herse', () => {
  const north = P(17, 12);
  const withHerse = () =>
    apply(
      survivalRun(world, 'ponts'),
      { type: 'buildWork', kind: 'portcullis', pos: north },
      world,
    );
  const gateOf = (s: GameState) =>
    s.creatures.find((c) => c.structure === 'gate' && c.pos.x === 17 && c.pos.y === 12)!;

  it('se pose sur une porte extérieure, une seule fois, et se reprend', () => {
    const s = survivalRun(world, 'ponts');
    expect(workProblem(s, world, 'portcullis', P(16, 16))).toMatch(/porte extérieure/);
    const a = withHerse();
    expect(a.survival!.works!.points).toBe(s.survival!.works!.points - 4);
    expect(workProblem(a, world, 'portcullis', north)).toMatch(/déjà/);
    const b = apply(a, { type: 'removeWork', pos: north }, world);
    expect(b.survival!.works).toMatchObject({ points: s.survival!.works!.points, herses: [] });
    // Aucune porte extérieure dans la crypte.
    const crypt = survivalRun(world, 'crypte');
    expect(crypt.creatures.some((c) => c.structure === 'gate')).toBe(false);
  });

  it('la porte cède : la grille tombe, bloque, et laisse voir ; tout revient après la vague', () => {
    const s = fight(withHerse(), [gob('gob', P(17, 11, 1)), gob('loin', P(30, 30))], P(17, 14));
    const ctx = ctxOf(worldFor(world, s), s, constantRoller(10));
    const gate = gateOf(ctx.s);
    expect(coverBetween(ctx.s, ctx.world, heroOf(ctx.s), creature(ctx.s, 'gob'))).toBe('blocked');
    applyDamage(ctx, gate, 100, false);
    expect(gate).toMatchObject({ dead: false, name: 'Herse', templateId: 'herse', hp: 40 });
    expect(ctx.events.some((e) => e.type === 'portcullis')).toBe(true);
    // Même partie, nouvel état : on voit à travers, on ne passe pas.
    const seen = structuredClone(ctx.s);
    expect(coverBetween(seen, worldFor(world, seen), heroOf(seen), creature(seen, 'gob'))).not.toBe(
      'blocked',
    );
    expect(
      refusal(
        { ...seen, combat: { ...seen.combat!, activeId: 'gob' } },
        { type: 'stride', creatureId: 'gob', path: [P(17, 11, 1), P(17, 12), P(17, 13)] },
      ),
    ).not.toBe('');
    applyDamage(ctx, gate, 100, false);
    expect(gate.dead).toBe(true);
    for (const id of ['gob', 'loin']) applyDamage(ctx, creature(ctx.s, id), 100, false);
    checkOutcome(ctx);
    expect(gateOf(ctx.s)).toMatchObject({
      dead: false,
      name: 'Porte',
      templateId: 'porte-fortin',
      hp: 20,
    });
    expect(ctx.s.survival!.works!.herses).toHaveLength(1);
  });

  it('les portes extérieures n’existent que sur deux cartes', () => {
    const maps = SURVIVAL_MAP_IDS.filter((id) =>
      survivalRun(world, id).creatures.some((c) => c.structure === 'gate'),
    );
    expect(maps).toEqual(['fortin', 'ponts']);
  });
});
