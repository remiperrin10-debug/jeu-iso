/** Survie, étape A : choix de la prochaine menace et pactes. */
import { describe, expect, it } from 'vitest';
import {
  PACTS,
  THREAT_THEMES,
  WAVE_COUNT,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  cursedDef,
  defaultHeroSpec,
  goldOf,
  lightAt,
  pressureAt,
  destinations,
  priceOf,
  rollPacts,
  SHOP,
  threatDef,
  waveRepelled,
  waveRoster,
  worldFor,
} from '../src/index.ts';
import type { GameState, SurvivalMapId } from '../src/index.ts';
import { P, apply, creature, ctxOf, goOut, launchWave } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const prepared = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];

/** Run dont la vague `wave` vient d'être repoussée. */
function after(wave: number, mapId: SurvivalMapId = 'village', seed = 7): GameState {
  const s = apply(
    createSurvivalState(world, { seed, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared,
      mapId,
      settings: { light: 'night', fog: false, ruined: false },
    },
    world,
  );
  s.survival!.wave = wave;
  const ctx = ctxOf(worldFor(world, s), s, createRoller(seed));
  waveRepelled(ctx, `vague-${wave}`);
  const out = ctx.s;
  // La montée de niveau et la récompense ne sont pas le sujet ici.
  out.survival!.pendingLevel = null;
  out.survival!.offer = null;
  out.survival!.eventId = null;
  return out;
}

const withPact = (s: GameState, id: string): GameState => {
  const t = structuredClone(s);
  t.survival!.pactOffer = [
    {
      pactId: id,
      gain: { kind: 'consumable', id: 'or', qty: 2500, label: '25 po', description: '' },
    },
  ];
  return apply(t, { type: 'choosePact', index: 0 }, world);
};

describe('prochaine menace', () => {
  it('chaque lieu en vue porte sa menace, sauf avant un boss', () => {
    for (let w = 1; w < WAVE_COUNT; w++)
      for (const seed of [1, 2, 3]) {
        const run = after(w, 'village', seed).survival!;
        const open = run.region!.places.filter((p) => p.seen === 2 && !p.state);
        expect(open.length).toBeGreaterThan(2);
        expect(run.threats).toBeNull();
        for (const p of open) {
          expect(!!p.threat, `vague ${w}`).toBe(w !== 4 && w !== 9);
          if (p.threat) expect(p.threat.danger).toBe(p.danger);
          if (p.threat?.danger === 1) expect(p.threat.bonus).toBeNull();
          if (p.threat?.danger === 3) expect(p.threat.bonus).not.toBeNull();
        }
      }
  });

  it('il faut sortir, puis la vague a la composition annoncée par le lieu', () => {
    let s = after(1);
    expect(applyIntent(s, { type: 'nextWave' }, world).ok).toBe(false);
    const place = destinations(s.survival!.region!)[1]!;
    const threat = s.survival!.region!.places[place]!.threat!;
    s = apply(goOut(s, world, place), { type: 'nextWave' }, world);
    expect(s.survival!.threat).toEqual(threat);
    const def = threatDef(2, threat);
    const foes = s.creatures.filter((c) => c.side === 'enemy');
    expect(foes.length).toBeGreaterThan(0);
    for (const c of foes) expect([...def.pool, ...(def.fixed ?? [])]).toContain(c.templateId);
  });

  it('chaque thème donne des ennemis à toutes ses vagues, à tous les dangers', () => {
    for (const t of THREAT_THEMES)
      for (let w = t.from; w <= t.to; w++)
        for (const danger of [1, 2, 3] as const) {
          const def = threatDef(w, { themeId: t.id, danger, bonus: null });
          const n = waveRoster(world, w, 3, createRoller(w), def).length;
          expect(n, `${t.id} vague ${w} danger ${danger}`).toBeGreaterThan(0);
        }
  });

  it('danger faible : moitié moins d’or', () => {
    const s = after(1);
    const full = goldOf(s, 3);
    s.survival!.threat = { themeId: 'meute', danger: 1, bonus: null };
    expect(goldOf(s, 3)).toBe(Math.round(full / 200) * 100);
  });

  it('la prime est donnée quand la vague est repoussée', () => {
    const s = after(1);
    s.survival!.wave = 2;
    s.survival!.threat = {
      themeId: 'meute',
      danger: 2,
      bonus: { kind: 'reinforcement', id: 'pieces', qty: 5, label: '5 pièces', description: '' },
    };
    const before = s.survival!.works!.points;
    const ctx = ctxOf(worldFor(world, s), s, createRoller(1));
    waveRepelled(ctx, 'vague-2');
    // 5 de prime et 4 de la vague.
    expect(ctx.s.survival!.works!.points).toBe(before + 9);
  });
});

describe('pactes', () => {
  it('proposés à l’autel seulement ; il faut répondre, et l’on peut refuser', () => {
    for (let w = 1; w < WAVE_COUNT; w++) expect(after(w).survival!.pactOffer ?? null).toBeNull();
    const s = after(2);
    s.survival!.pactOffer = rollPacts(ctxOf(worldFor(world, s), s, createRoller(1)));
    expect(s.survival!.pactOffer).toHaveLength(3);
    const place = destinations(s.survival!.region!)[0]!;
    expect(applyIntent(s, { type: 'travel', place }, world).ok).toBe(false);
    const t = apply(s, { type: 'choosePact', index: null }, world);
    expect(t.survival!.pacts ?? []).toEqual([]);
    expect(applyIntent(t, { type: 'travel', place }, world).ok).toBe(true);
  });

  it('le gain est immédiat, le pacte reste, et on ne le repropose pas', () => {
    const s = after(2);
    const t = withPact(s, 'horde');
    expect(t.money).toBe(s.money + 2500);
    expect(t.survival!.pacts).toEqual(['horde']);
    t.survival!.pacts = PACTS.slice(0, -2).map((p) => p.id);
    t.survival!.wave = 4;
    const ctx = ctxOf(worldFor(world, t), t, createRoller(2));
    expect(
      rollPacts(ctx)!
        .map((o) => o.pactId)
        .sort(),
    ).toEqual(
      PACTS.slice(-2)
        .map((p) => p.id)
        .sort(),
    );
  });

  it('chaque malus fait ce qu’il annonce', () => {
    const s = after(2);
    const def = threatDef(3, null);
    expect(cursedDef(withPact(s, 'horde'), 3, def).budget).toBe(
      Math.round(def.budget * pressureAt(s, 3) * 1.2),
    );
    expect(cursedDef(withPact(s, 'encerclement'), 3, def).sides).toBe(4);
    expect(cursedDef(withPact(s, 'ailes'), 7, def).extra).toEqual(['giant-bat', 'giant-bat']);
    const item = SHOP[0]!;
    expect(priceOf(withPact(s, 'marche-noir'), item)).toBeGreaterThan(item.price);
    expect(goldOf(withPact(s, 'dette'), 4)).toBe(goldOf(s, 4) / 2);
    expect(withPact(s, 'brume').survival!.settings!.fog).toBe(true);
    const heart = creature(withPact(s, 'coeur'), s.survival!.heartId);
    expect(heart.hp).toBe(creature(s, s.survival!.heartId).hp / 2);
    const gate = s.creatures.find((c) => c.structure === 'barricade')!;
    expect(creature(withPact(s, 'vermoulu'), gate.id).hp).toBe(gate.hp / 2);
    const dark = withPact(s, 'nuit');
    expect(lightAt(s, world, 'village', P(5, 20))).toBe(2);
    expect(lightAt(dark, world, 'village', P(5, 20))).toBeLessThan(2);
  });

  it('ennemis plus rapides et endurcis à leur arrivée', () => {
    let s = withPact(after(2), 'fievre');
    s = withPact(s, 'endurcis');
    s = launchWave(s, world);
    // Un engin de siège n'est pas une créature : le pacte ne le change pas.
    const foes = s.creatures.filter(
      (x) => x.side === 'enemy' && !world.templates[x.templateId]?.engine,
    );
    expect(foes.length).toBeGreaterThan(2);
    for (const c of foes) {
      expect(c.tempHp).toBe(4);
      expect(c.speedFeet).toBe((world.templates[c.templateId]?.speedFeet ?? 0) + 10);
    }
  });

  it('pas de brume dans la crypte', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = after(4, 'crypte', seed);
      const offer = rollPacts(ctxOf(worldFor(world, s), s, createRoller(seed)))!;
      expect(offer.map((o) => o.pactId)).not.toContain('brume');
    }
  });
});
