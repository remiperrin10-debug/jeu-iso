/** Gobelins et squelettes à lame ou archers (demande de Rémi, 26/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  weaponById,
  WAVES,
  armRoster,
  buildTestMaps,
  createRoller,
  createSurvivalState,
  createWorld,
  loreKey,
  planNextAction,
  waveRoster,
} from '../src/index.ts';
import { P, arenaWorld, combatState, launchWave } from './helpers/combat.ts';

const world = createWorld(buildTestMaps());
const isRanged = (weaponId: string): boolean => weaponById(weaponId).kind === 'ranged';

describe('lames et archers', () => {
  it('chacun n’a que ses armes, et les chiffres du profil complet', () => {
    for (const [full, kin] of [
      ['goblin-warrior', 'goblin'],
      ['skeleton-guard', 'skeleton'],
    ] as const) {
      const t = world.templates[full]!;
      const blade = world.templates[`${kin}-blade`]!;
      const archer = world.templates[`${kin}-archer`]!;
      expect(blade.attacks.some((a) => isRanged(a.weaponId))).toBe(false);
      expect(archer.attacks.filter((a) => isRanged(a.weaponId))).toHaveLength(1);
      // Au contact, l'archer n'a que ses poings ou ses griffes (1d4 ou à peine plus).
      expect(archer.attacks).toHaveLength(2);
      for (const x of [blade, archer]) {
        expect([x.level, x.hpMax, x.ac, x.side]).toEqual([t.level, t.hpMax, t.ac, 'enemy']);
        expect(x.summon).toBeUndefined();
      }
    }
  });

  it('cinq gobelins : trois lames et deux arcs ; les autres espèces ne changent pas', () => {
    const five = armRoster(Array.from({ length: 5 }, () => 'goblin-warrior'));
    expect(five.filter((x) => x === 'goblin-blade')).toHaveLength(3);
    expect(five.filter((x) => x === 'goblin-archer')).toHaveLength(2);
    expect(armRoster(['wolf', 'goblin-warrior-elite', 'skeleton-guard'])).toEqual([
      'wolf',
      'goblin-blade-elite',
      'skeleton-blade',
    ]);
    // Première vague : la troupe tirée au budget garde son nombre.
    const roster = waveRoster(world, 1, 3, createRoller(4), WAVES[0]);
    expect(armRoster(roster)).toHaveLength(roster.length);
  });

  it('l’archer serré de près fait un pas, puis tire ; ce qu’on sait de l’un vaut pour l’autre', () => {
    const arena = arenaWorld();
    const s = combatState(arena, [
      { id: 'g', templateId: 'goblin-archer', pos: P(5, 4) },
      { id: 'kael', templateId: 'kael', pos: P(4, 4) },
    ]);
    expect(planNextAction(s, arena).type).toBe('step');
    s.creatures.find((c) => c.id === 'g')!.pos = P(8, 4);
    expect(planNextAction(s, arena)).toMatchObject({ type: 'strike', weaponId: 'shortbow' });
    // Ses flèches tirées, il ne court pas au contact.
    s.combat!.attacksThisTurn = 2;
    s.combat!.actionsLeft = 1;
    expect(['strike', 'endTurn']).toContain(planNextAction(s, arena).type);
    const foe = s.creatures.find((c) => c.id === 'g')!;
    expect(loreKey(foe)).toBe(loreKey({ ...foe, templateId: 'goblin-blade-elite' }));
  });

  it('la première vague mêle les deux, sans gobelin aux deux armes', () => {
    const s = launchWave(createSurvivalState(world, { seed: 3 }), world);
    const foes = s.creatures.filter((c) => c.side === 'enemy' && !c.structure);
    expect(foes.length).toBeGreaterThan(3);
    expect(foes.some((c) => c.templateId === 'goblin-warrior')).toBe(false);
    expect(foes.some((c) => c.templateId === 'goblin-archer')).toBe(true);
    expect(foes.filter((c) => c.templateId === 'goblin-blade').length).toBeGreaterThan(
      foes.filter((c) => c.templateId === 'goblin-archer').length - 1,
    );
  });
});
