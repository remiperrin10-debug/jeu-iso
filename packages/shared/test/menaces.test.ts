/** Survie, étape A : choix de la prochaine menace et pactes. */
import { describe, expect, it } from 'vitest';
import {
  PACTS,
  PACT_WAVES,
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
  priceOf,
  SHOP,
  threatDef,
  waveRepelled,
  waveRoster,
  worldFor,
} from '../src/index.ts';
import type { GameState, SurvivalMapId } from '../src/index.ts';
import { P, apply, creature, ctxOf } from './helpers/combat.ts';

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
  it('trois thèmes différents, du danger faible au danger élevé, à toutes les vagues', () => {
    for (let w = 1; w < WAVE_COUNT - 1; w++) {
      if (w === 4) continue; // vague 5 : un boss
      for (const seed of [1, 2, 3]) {
        const t = after(w, 'village', seed).survival!.threats!;
        expect(t.map((x) => x.danger)).toEqual([1, 2, 3]);
        expect(new Set(t.map((x) => x.themeId)).size).toBe(3);
        expect(t[0]!.bonus).toBeNull();
        expect(t[2]!.bonus).not.toBeNull();
      }
    }
  });

  it('avant un boss : pas de choix', () => {
    expect(after(4).survival!.threats).toBeNull();
    expect(after(9).survival!.threats).toBeNull();
  });

  it('il faut choisir, puis la vague a la bonne composition', () => {
    let s = after(1);
    expect(applyIntent(s, { type: 'nextWave' }, world).ok).toBe(false);
    s = apply(s, { type: 'chooseThreat', index: 0 }, world);
    s = apply(s, { type: 'chooseThreat', index: 2 }, world);
    const threat = s.survival!.threats![2]!;
    s = apply(s, { type: 'nextWave' }, world);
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
  it('proposés après les vagues 2, 4, 6 et 8 seulement ; on peut refuser', () => {
    for (let w = 1; w < WAVE_COUNT; w++) {
      const run = after(w).survival!;
      expect(run.pactOffer?.length ?? 0).toBe(PACT_WAVES.includes(w) ? 3 : 0);
    }
    let s = apply(after(2), { type: 'chooseThreat', index: 0 }, world);
    expect(applyIntent(s, { type: 'nextWave' }, world).ok).toBe(false);
    s = apply(s, { type: 'choosePact', index: null }, world);
    expect(s.survival!.pacts ?? []).toEqual([]);
    expect(applyIntent(s, { type: 'nextWave' }, world).ok).toBe(true);
  });

  it('le gain est immédiat, le pacte reste, et on ne le repropose pas', () => {
    const s = after(2);
    const t = withPact(s, 'horde');
    expect(t.money).toBe(s.money + 2500);
    expect(t.survival!.pacts).toEqual(['horde']);
    t.survival!.pacts = PACTS.slice(0, -2).map((p) => p.id);
    t.survival!.wave = 4;
    const ctx = ctxOf(worldFor(world, t), t, createRoller(2));
    waveRepelled(ctx, 'vague-4');
    expect(ctx.s.survival!.pactOffer!.map((o) => o.pactId).sort()).toEqual(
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
    s = apply(s, { type: 'chooseThreat', index: 1 }, world);
    s = apply(s, { type: 'nextWave' }, world);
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
    for (let seed = 1; seed < 30; seed++)
      expect(after(4, 'crypte', seed).survival!.pactOffer!.map((o) => o.pactId)).not.toContain(
        'brume',
      );
  });
});
