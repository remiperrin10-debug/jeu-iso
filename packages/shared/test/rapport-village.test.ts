/** Décisions du test au village (24/12/2026) : ce qui a changé dans les règles de la survie. */
import { describe, expect, it } from 'vitest';
import {
  SHOP,
  applyDamage,
  bossPhase,
  buildHeroTemplate,
  buildTestMaps,
  careHpPerGold,
  createRoller,
  createSurvivalState,
  createWorld,
  defaultHeroSpec,
  enemyRoutes,
  newCreature,
  pactWorth,
  planNextAction,
  resolveSpell,
  rollPacts,
  runeUsers,
  shopProblem,
  spellDamageText,
  spellById,
  spellRangeOf,
  spellSummaryAt,
  spawnGap,
  waveRepelled,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, Pos } from '../src/index.ts';
import { P, apply, ctxOf } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());

function start(challenger = false): GameState {
  return apply(
    createSurvivalState(world, { seed: 5, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [],
      mapId: 'fortin',
      settings: { light: 'day', fog: false, ruined: false, challenger },
    },
    world,
  );
}
const live = (s: GameState): Ctx => ({ ...ctxOf(worldFor(world, s), s, createRoller(3)), s });
const mage = (s: GameState): Creature => s.creatures.find((c) => c.id === s.survival!.heroId)!;
const buy = (s: GameState, itemId: string): GameState =>
  apply(s, { type: 'survivalBuy', itemId }, world);

describe('boss (n° 4 et 5)', () => {
  function fight(): { ctx: Ctx; boss: Creature } {
    let s = start();
    s = apply(s, { type: 'nextWave' }, world);
    const boss = newCreature(
      world.templates['boss-karnoth']!,
      'karnoth',
      'Karnoth',
      s.mapId,
      P(5, 5),
      s.combat!.group,
    );
    s.creatures.push(boss);
    s.combat!.order.push(boss.id);
    s.survival!.boss = { id: 'karnoth', creatureId: boss.id, enraged: false, omen: null };
    return { ctx: live(s), boss };
  }

  it('un coup énorme ne saute pas la seconde phase : 1 PV, puis il peut mourir', () => {
    const { ctx, boss } = fight();
    applyDamage(ctx, boss, 500, true);
    expect(boss).toMatchObject({ hp: 1, dead: false });
    bossPhase(ctx);
    expect(ctx.s.survival!.boss!.enraged).toBe(true);
    applyDamage(ctx, boss, 500, true);
    expect(boss.dead).toBe(true);
  });
});

describe('sorts affichés (n° 6)', () => {
  it('portée avec Allonge, dégâts intensifiés et Cœur de braise : un seul calcul', () => {
    const s = start();
    const me = mage(s);
    const spell = spellById('breatheFire');
    const w = worldFor(world, s);
    expect(spellDamageText(s, w, me, spell, 2)).toBe('4d6 feu');
    expect(spellSummaryAt(spell, 2)).toContain('4d6');
    s.survival!.relics = ['braise', 'faucon'];
    expect(spellDamageText(s, w, me, spell, 1)).toBe('2d6 +3 (Cœur de braise) feu');
    const arc = spellById('electricArc');
    expect(spellRangeOf(s, me, arc)).toBe(60);
    me.spellshape = 'reach';
    expect(spellRangeOf(s, me, arc)).toBe(90);
    const far = s.creatures.find((c) => c.npcAlly)!;
    far.pos = { ...me.pos, x: me.pos.x + 22 };
    expect(resolveSpell(s, w, me, 'electricArc', 2, [far.id], undefined, false).reason).toMatch(
      /à \d+ ft, portée 90 ft/,
    );
  });
});

describe('métamagie (n° 17)', () => {
  it('se défait et rend l’action tant que rien n’a suivi', () => {
    let s = apply(start(), { type: 'nextWave' }, world);
    const me = mage(s);
    s.combat!.activeId = me.id;
    s.combat!.actionsLeft = 3;
    s = apply(s, { type: 'spellshape', creatureId: me.id, kind: 'reach' }, world);
    expect(s.combat!.actionsLeft).toBe(2);
    s = apply(s, { type: 'undoSpellshape', creatureId: me.id }, world);
    expect(s.combat!.actionsLeft).toBe(3);
    expect(mage(s).spellshape).toBeNull();
  });
});

describe('arrivées (n° 20 et 24)', () => {
  it('le trajet part de l’arrivée, finit au contact du cœur, et suit les ouvrages', () => {
    let s = start();
    const [r] = enemyRoutes(s, world);
    expect(r).toBeTruthy();
    const heart = s.creatures.find((c) => c.id === s.survival!.heartId)!;
    const near = (p: Pos): number =>
      Math.max(Math.abs(p.x - heart.pos.x), Math.abs(p.y - heart.pos.y));
    expect(near(r!.path[r!.path.length - 1]!)).toBe(1);
    expect(r!.breach.length).toBeGreaterThan(0);
    const step = r!.path[4]!;
    s = { ...s, creatures: [...s.creatures] };
    s.creatures.push(
      newCreature(world.templates['palissade']!, 'mur', 'Mur', s.mapId, step, 'fortin'),
    );
    expect(enemyRoutes(s, world)[0]!.path).not.toContainEqual(step);
  });

  it('fosse et baril à 15 ft d’une arrivée, le reste à 30 ft', () => {
    expect([spawnGap('pit'), spawnGap('barrel'), spawnGap('barricade')]).toEqual([3, 3, 6]);
  });
});

describe('ennemis qui traînent (n° 23)', () => {
  it('au 3e round, sans défenseur à 30 ft, il marche vers le cœur', () => {
    const s = apply(start(), { type: 'nextWave' }, world);
    const foe = s.creatures.find((c) => c.side === 'enemy')!;
    for (const c of s.creatures) if (c.structure && c.structure !== 'heart') c.dead = true;
    s.combat!.round = 3;
    s.combat!.activeId = foe.id;
    s.combat!.actionsLeft = 3;
    for (const c of s.creatures) if (c.side === 'party' && !c.structure) c.dead = true;
    const plan = planNextAction(s, worldFor(world, s));
    expect(plan).toMatchObject({
      type: 'stride',
      note: expect.stringMatching(/marche sur le cœur/),
    });
  });
});

describe('Intendance (n° 29 à 32)', () => {
  it('Challenger : 1 po rend 1 PV à un héros, 3 à un garde', () => {
    const s = start(true);
    expect(careHpPerGold(s, mage(s))).toBe(1);
    expect(
      careHpPerGold(
        s,
        s.creatures.find((c) => c.npcAlly),
      ),
    ).toBe(3);
  });

  it('gains de pactes : même valeur à poids égal, moins gros quand il reste peu de vagues', () => {
    const s = start();
    expect(pactWorth(s, 3, 2)).toBe(8000);
    expect(pactWorth(s, 3, 8)).toBeLessThan(pactWorth(s, 3, 6));
    s.survival!.wave = 4;
    for (let seed = 1; seed < 12; seed++) {
      const ctx = { ...live(s), dice: createRoller(seed) };
      for (const o of rollPacts(ctx) ?? []) {
        if (o.gain.kind === 'relic' || o.gain.id === 'pouvoir') continue;
        const weights = [1, 2, 3].map((w) => pactWorth(s, w as 1 | 2 | 3, 4));
        expect(weights.some((w) => Math.abs(w - (o.gain.worth ?? 0)) <= 500)).toBe(true);
      }
    }
  });

  it('une rune par héros : le magicien puis son renfort', () => {
    let s = start();
    delete s.survival!.market;
    s.money = 100_000;
    s = buy(s, 'renfort-kael');
    const id = 'rune-puissance-arme-1';
    expect(runeUsers(s, id).map((c) => c.name)).toContain('Kael');
    const n = runeUsers(s, id).length;
    for (let i = 0; i < n; i++) s = buy(s, id);
    expect(
      shopProblem(
        s,
        SHOP.find((e) => e.id === id)!,
      ),
    ).toMatch(/Déjà dans un sac/);
  });

  it('le sac d’un renfort mort revient au magicien, et figure au butin', () => {
    let s = start();
    s.money = 100_000;
    s = buy(s, 'renfort-kael');
    const kael = s.creatures.find((c) => c.companion === 'kael')!;
    kael.inventory.push({ itemId: 'potion-soins-inferieure', qty: 2 });
    kael.dead = true;
    kael.hp = 0;
    s.survival!.wave = 1;
    const kit = kael.held[0]!;
    waveRepelled(live(s), 'vague-1');
    const potions = mage(s).inventory.find((i) => i.itemId === 'potion-soins-inferieure');
    expect(potions?.qty).toBeGreaterThanOrEqual(2);
    expect(mage(s).inventory.some((i) => i.itemId === kit)).toBe(false);
    expect(s.survival!.report).toMatchObject({ wave: 1, bags: ['Kael'] });
  });
});
