/**
 * Lot 10, étape 2 : Invisibilité, Voir l'invisible, Vision dans le noir, Ténèbres, Dissipation
 * de la magie, Contresort (Player Core). Dés scriptés dans l'ordre où le moteur les lance.
 */
import { describe, expect, it } from 'vitest';
import type { CreatureTemplate, Ctx, GameState, Intent, Roller, World } from '../src/index.ts';
import { SEEN_NONE, applyCombatIntent, detectionOf, resolveSpell, sees } from '../src/index.ts';
import type { Placement } from './helpers/combat.ts';
import { P, arenaWorld, combatState, creature, ctxOf, scripted } from './helpers/combat.ts';

const world: World = arenaWorld(16, 16);
const fenn = world.templates.fenn as CreatureTemplate;
const templates = world.templates as Record<string, CreatureTemplate>;
// Magicienne d'essai (DD 17, attaque +7), avec Contresort ; et un mage ennemi.
templates.mage = {
  ...fenn,
  id: 'mage',
  name: 'Mage',
  abilities: { ...fenn.abilities, counterspell: true },
};
templates['mage-ennemi'] = { ...fenn, id: 'mage-ennemi', name: 'Mage ennemi', side: 'enemy' };

function state(placements: Placement[], slots: Record<string, [string, number][]> = {}): GameState {
  const s = combatState(world, placements);
  for (const c of s.creatures) {
    const mine = slots[c.id];
    if (mine && c.spellcasting)
      c.spellcasting.slots = mine.map(([spellId, rank]) => ({
        spellId,
        rank,
        kind: 'normal' as const,
        used: false,
      }));
  }
  return s;
}

function run(s: GameState, dice: Roller | number[], intent: Intent): Ctx {
  const ctx = ctxOf(world, s, Array.isArray(dice) ? scripted(dice) : dice);
  applyCombatIntent(ctx, intent);
  return ctx;
}

const cast = (
  creatureId: string,
  spellId: string,
  actions: number,
  extra: Partial<Extract<Intent, { type: 'castSpell' }>> = {},
): Intent => ({ type: 'castSpell', creatureId, spellId, actions, ...extra });

describe('Invisibilité et Voir l’invisible', () => {
  it('l’ennemi qui le voyait le sait caché ; il redevient visible après une Frappe', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(4, 4) },
        { id: 'kael', templateId: 'kael', pos: P(5, 4) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(6, 4) },
      ],
      { m: [['invisibility', 2]] },
    );
    const ctx = run(s, [], cast('m', 'invisibility', 2, { targetIds: ['kael'] }));
    const kael = creature(ctx.s, 'kael');
    expect(kael.effects).toContainEqual(
      expect.objectContaining({ kind: 'invisible', spellRank: 2, spellId: 'invisibility' }),
    );
    expect(detectionOf(ctx.s, world, creature(ctx.s, 'g'), kael)).toBe('hidden');
    // Tour de Kael : une Frappe (ratée : 1 naturel), puis il redevient visible.
    ctx.s.combat!.activeId = 'kael';
    ctx.s.combat!.actionsLeft = 3;
    ctx.dice = scripted([1]);
    applyCombatIntent(ctx, {
      type: 'strike',
      creatureId: 'kael',
      targetId: 'g',
      weaponId: 'longsword',
    });
    expect(creature(ctx.s, 'kael').effects?.some((e) => e.kind === 'invisible')).toBe(false);
    expect(detectionOf(ctx.s, world, creature(ctx.s, 'g'), creature(ctx.s, 'kael'))).toBe(
      'observed',
    );
  });

  it('sans l’avoir vu, il est non détecté ; Voir l’invisible le rend masqué', () => {
    const s = state([
      { id: 'kael', templateId: 'kael', pos: P(5, 4) },
      { id: 'g', templateId: 'goblin-warrior', pos: P(7, 4) },
    ]);
    const kael = creature(s, 'kael');
    const g = creature(s, 'g');
    kael.effects = [{ kind: 'invisible', value: 2, label: 'Invisible' }];
    expect(sees(s, world, g, kael)).toBe(SEEN_NONE);
    expect(detectionOf(s, world, g, kael)).toBe('undetected');
    g.effects = [{ kind: 'seeUnseen', value: 1, label: 'Voir l’invisible' }];
    expect(detectionOf(s, world, g, kael)).toBe('concealed');
  });
});

describe('Ténèbres et Vision dans le noir', () => {
  it('sans vision dans le noir, on ne voit ni dedans ni au travers ; le gobelin, si', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(1, 8) },
        { id: 'kael', templateId: 'kael', pos: P(2, 8) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(8, 8) },
        { id: 'g2', templateId: 'goblin-warrior', pos: P(14, 8) },
      ],
      { m: [['darkness', 2]] },
    );
    expect(sees(s, world, creature(s, 'kael'), creature(s, 'g2'))).not.toBe(SEEN_NONE);
    // Explosion de 20 ft autour du coin de la case (8, 8).
    const ctx = run(s, [], cast('m', 'darkness', 3, { point: P(8, 8) }));
    expect(ctx.s.zones).toContainEqual(expect.objectContaining({ kind: 'darkness', rank: 2 }));
    const kael = creature(ctx.s, 'kael');
    const zone = ctx.s.zones[0]?.cells ?? [];
    // Kael et le second gobelin sont hors de la zone, de part et d'autre.
    expect(zone.some((c) => c.x === kael.pos.x && c.y === kael.pos.y)).toBe(false);
    expect(zone.some((c) => c.x === 14 && c.y === 8)).toBe(false);
    expect(zone.some((c) => c.x === 8 && c.y === 8)).toBe(true);
    expect(sees(ctx.s, world, kael, creature(ctx.s, 'g'))).toBe(SEEN_NONE);
    expect(sees(ctx.s, world, kael, creature(ctx.s, 'g2'))).toBe(SEEN_NONE);
    expect(detectionOf(ctx.s, world, kael, creature(ctx.s, 'g'))).toBe('hidden');
    // Le gobelin voit dans le noir.
    expect(sees(ctx.s, world, creature(ctx.s, 'g'), kael)).not.toBe(SEEN_NONE);
  });

  it('Vision dans le noir : sur soi au rang 2 (pas sur un allié) ; on voit dans les Ténèbres', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 8) },
        { id: 'kael', templateId: 'kael', pos: P(3, 8) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(8, 8) },
      ],
      { m: [['darkvision', 2]] },
    );
    s.zones.push({
      id: 'tenebres',
      kind: 'darkness',
      mapId: 'arene',
      cells: [P(7, 8), P(8, 8), P(9, 8)],
      dc: 17,
      casterId: 'g',
      endsRound: 10,
      rank: 2,
    });
    const m = creature(s, 'm');
    expect(resolveSpell(s, world, m, 'darkvision', 2, ['kael']).ok).toBe(false);
    expect(sees(s, world, m, creature(s, 'g'))).toBe(SEEN_NONE);
    const ctx = run(s, [], cast('m', 'darkvision', 2, { targetIds: ['m'] }));
    expect(sees(ctx.s, world, creature(ctx.s, 'm'), creature(ctx.s, 'g'))).not.toBe(SEEN_NONE);
  });
});

describe('Dissipation de la magie', () => {
  it('retire l’effet hostile d’un allié (contre-action réussie)', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'kael', templateId: 'kael', pos: P(4, 2) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(9, 9) },
      ],
      { m: [['dispelMagic', 2]] },
    );
    creature(s, 'kael').effects = [
      {
        kind: 'enfeebled',
        value: 2,
        label: 'Affaibli 2',
        sourceId: 'g',
        endsRound: 10,
        dc: 15,
        spellId: 'enfeeble',
        spellRank: 1,
      },
    ];
    // 10 + 7 = 17 contre DD 15 : réussite : rang 3 au plus.
    const ctx = run(s, [10], cast('m', 'dispelMagic', 2, { point: P(4, 2) }));
    expect(creature(ctx.s, 'kael').effects ?? []).toHaveLength(0);
  });

  it('dissipe des Ténèbres ; refusée s’il n’y a rien à dissiper', () => {
    const s = state(
      [
        { id: 'm', templateId: 'mage', pos: P(2, 2) },
        { id: 'g', templateId: 'goblin-warrior', pos: P(12, 12) },
      ],
      { m: [['dispelMagic', 2]] },
    );
    expect(resolveSpell(s, world, creature(s, 'm'), 'dispelMagic', 2, [], P(6, 2)).ok).toBe(false);
    s.zones.push({
      id: 'tenebres',
      kind: 'darkness',
      mapId: 'arene',
      cells: [P(6, 2)],
      dc: 18,
      casterId: 'g',
      endsRound: 10,
      rank: 2,
    });
    // 1 naturel : échec critique → rien ; puis 20 naturel : réussite critique.
    let ctx = run(s, [1], cast('m', 'dispelMagic', 2, { point: P(6, 2) }));
    expect(ctx.s.zones).toHaveLength(1);
    const again = ctx.s;
    again.combat!.actionsLeft = 3;
    again.creatures.find((c) => c.id === 'm')!.spellcasting!.slots[0]!.used = false;
    ctx = run(again, [20], cast('m', 'dispelMagic', 2, { point: P(6, 2) }));
    expect(ctx.s.zones).toHaveLength(0);
  });
});

describe('Contresort', () => {
  it('le magicien dépense le même sort préparé et contre celui de l’ennemi', () => {
    const s = state(
      [
        { id: 'e', templateId: 'mage-ennemi', pos: P(2, 2) },
        { id: 'm', templateId: 'mage', pos: P(5, 2) },
        { id: 'kael', templateId: 'kael', pos: P(4, 4) },
      ],
      { e: [['command', 1]], m: [['command', 1]] },
    );
    // Contre-action : 15 + 7 = 22 contre DD 17 : réussite, rang 1 contre rang 1.
    const ctx = run(s, [15], cast('e', 'command', 2, { targetIds: ['kael'] }));
    expect(creature(ctx.s, 'm').spellcasting?.slots[0]?.used).toBe(true);
    expect(ctx.s.combat?.reactionAvailable.m).toBe(false);
    expect(creature(ctx.s, 'kael').effects?.some((e) => e.kind === 'commanded') ?? false).toBe(
      false,
    );
    expect(ctx.s.log.map((l) => l.text).join('\n')).toContain('est contré');
  });

  it('sans le sort préparé, pas de Contresort', () => {
    const s = state(
      [
        { id: 'e', templateId: 'mage-ennemi', pos: P(2, 2) },
        { id: 'm', templateId: 'mage', pos: P(5, 2) },
        { id: 'kael', templateId: 'kael', pos: P(4, 4) },
      ],
      { e: [['command', 1]], m: [['sleep', 1]] },
    );
    // Volonté de Kael : 1 naturel → échec critique.
    const ctx = run(s, [1], cast('e', 'command', 2, { targetIds: ['kael'] }));
    expect(ctx.s.combat?.reactionAvailable.m).toBe(true);
    expect(creature(ctx.s, 'kael').effects).toContainEqual(
      expect.objectContaining({ kind: 'commanded', spellRank: 1 }),
    );
  });
});
