/** Rayon d'armes, armes de lancer, Maëlys et Torvald (26/12/2026). */
import { describe, expect, it } from 'vitest';
import {
  BANDOLIER,
  SHOP,
  alwaysSold,
  applyIntent,
  attackFor,
  comesBack,
  companionTemplateId,
  createSurvivalState,
  etchProblem,
  evaluateStrike,
  inStance,
  itemById,
  multishotProblem,
  planNextAction,
  runeById,
  servesWhom,
  weaponRunesOf,
} from '../src/index.ts';
import type { GameState, World } from '../src/index.ts';
import { P, apply, arenaWorld, combatState, creature } from './helpers/combat.ts';

const world: World = arenaWorld(30, 12);
const M = (level: number) => companionTemplateId('maelys', level);
const T = (level: number) => companionTemplateId('torvald', level);

/** Le héros en premier, puis des gobelins solides aux cases données. */
function duel(templateId: string, foes: [number, number][], held?: string[]): GameState {
  const s = combatState(world, [
    { id: 'moi', templateId, pos: P(2, 5) },
    ...foes.map(([x, y], i) => ({ id: `g${i + 1}`, templateId: 'goblin-warrior', pos: P(x, y) })),
  ]);
  for (const c of s.creatures) if (c.side === 'enemy') c.hp = 500;
  if (held) creature(s, 'moi').held = held;
  return s;
}
const flat = (s: GameState, weaponId: string, thrown = false): number =>
  evaluateStrike(s, world, creature(s, 'moi'), creature(s, 'g1'), weaponId, { thrown }).averageHit;

describe('armes de jet et de trait', () => {
  it('Force aux dégâts : entière au lancer, la moitié avec un arc composite', () => {
    const s = duel(M(3), [[6, 5]]);
    const me = creature(s, 'moi');
    expect(attackFor(world, me, 'compositeShortbow')?.damageBonus).toBe(1);
    expect(attackFor(world, me, 'shortbow')?.damageBonus).toBe(0);
    expect(attackFor(world, me, 'javelin')?.damageBonus).toBe(2);
    // Au lancer, l'attaque suit la Dextérité.
    expect(attackFor(world, me, 'javelin')?.bonus).toBe(attackFor(world, me, 'shortbow')?.bonus);
  });

  it('un javelot lancé tombe près de la cible ; on prend le suivant pour une action', () => {
    let s = duel(T(3), [[7, 5]]);
    s = apply(s, { type: 'strike', creatureId: 'moi', targetId: 'g1', weaponId: 'javelin' }, world);
    const me = creature(s, 'moi');
    expect(me.held).toEqual(['spear']);
    expect(me.inventory.find((i) => i.itemId === 'javelin')?.qty).toBe(3);
    expect(me.dropped?.map((d) => d.itemId)).toEqual(['javelin']);
    s = apply(s, { type: 'wield', creatureId: 'moi', itemId: 'javelin' }, world);
    expect(creature(s, 'moi').held).toContain('javelin');
    expect(s.combat?.actionsLeft).toBe(1);
  });

  it('rune de retour : seulement sur une arme de lancer, et elle revient en main', () => {
    const rune = runeById('rune-retour')!;
    let s = duel(T(3), [[5, 5]]);
    const me = creature(s, 'moi');
    expect(etchProblem(me, rune, 'spear')).toMatch(/puissance/);
    me.runes = { weapons: { spear: { potency: 1, striking: 0, property: [] } } };
    expect(etchProblem(me, rune, 'spear')).toBeNull();
    me.runes.weapons!.longsword = { potency: 1, striking: 0, property: [] };
    expect(etchProblem(me, rune, 'longsword')).toMatch(/lancer/);
    me.runes.weapons!.spear!.property.push('rune-retour');
    expect(comesBack(world, me, 'spear')).toBe(true);
    s = apply(
      s,
      { type: 'strike', creatureId: 'moi', targetId: 'g1', weaponId: 'spear', thrown: true },
      world,
    );
    expect(creature(s, 'moi').held).toContain('spear');
    expect(creature(s, 'moi').dropped ?? []).toHaveLength(0);
  });

  it('bandoulière : +1, runes partagées entre armes de lancer, et rappel pour 2 actions', () => {
    let s = duel(T(3), [[7, 5]]);
    const me = creature(s, 'moi');
    expect(weaponRunesOf(me, 'javelin').potency).toBe(0);
    me.inventory.push({ itemId: BANDOLIER, qty: 1 });
    expect(weaponRunesOf(me, 'javelin').potency).toBe(1);
    expect(weaponRunesOf(me, 'longsword').potency).toBe(0);
    s = apply(s, { type: 'strike', creatureId: 'moi', targetId: 'g1', weaponId: 'javelin' }, world);
    s = apply(s, { type: 'activateItem', creatureId: 'moi', itemId: BANDOLIER }, world);
    expect(s.combat?.actionsLeft).toBe(0);
    expect(creature(s, 'moi').dropped ?? []).toHaveLength(0);
    expect(creature(s, 'moi').inventory.find((i) => i.itemId === 'javelin')?.qty).toBe(4);
    const own = creature(s, 'moi');
    own.runes = { weapons: { spear: { potency: 1, striking: 1, property: ['rune-retour'] } } };
    expect(weaponRunesOf(own, 'javelin')).toMatchObject({ striking: 1, property: ['rune-retour'] });
  });

  it('arbalète : se recharge en tirant, ou sans tirer', () => {
    let s = duel(M(3), [[7, 5]], ['arbalete']);
    creature(s, 'moi').inventory.push({ itemId: 'arbalete', qty: 1 });
    const shot = {
      type: 'strike',
      creatureId: 'moi',
      targetId: 'g1',
      weaponId: 'arbalete',
    } as const;
    s = apply(s, shot, world);
    s = apply(s, { type: 'reload', creatureId: 'moi', weaponId: 'arbalete' }, world);
    expect(s.combat?.actionsLeft).toBe(1);
    s = apply(s, shot, world);
    expect(applyIntent(s, shot, world).ok).toBe(false);
  });
});

describe('Maëlys et Torvald', () => {
  it('Posture à bout portant : +2 dans le premier facteur, pas de salve à l’arc long', () => {
    let s = duel(M(3), [[7, 5]]);
    const before = flat(s, 'compositeShortbow');
    s = apply(s, { type: 'stance', creatureId: 'moi' }, world);
    expect(inStance(creature(s, 'moi'))).toBe(true);
    expect(flat(s, 'compositeShortbow')).toBe(before + 2);
    creature(s, 'g1').pos = P(16, 5);
    expect(flat(s, 'compositeShortbow')).toBe(before);
    creature(s, 'g1').pos = P(4, 5);
    creature(s, 'moi').held = ['longbow'];
    const parts = evaluateStrike(s, world, creature(s, 'moi'), creature(s, 'g1'), 'longbow');
    expect(parts.modifierParts.some((p) => p.label === 'salve')).toBe(false);
    expect(applyIntent(s, { type: 'stance', creatureId: 'moi' }, world).ok).toBe(false);
  });

  it('Double tir : deux cibles à −2, malus d’attaques multiples après les deux seulement', () => {
    const s = duel(M(4), [
      [7, 5],
      [7, 7],
    ]);
    const me = creature(s, 'moi');
    const bow = 'compositeShortbow';
    expect(multishotProblem(s, world, me, bow, 2, ['g1', 'g1'])).toMatch(/différentes/);
    expect(multishotProblem(s, world, me, bow, 3, [])).not.toBeNull();
    const after = apply(
      s,
      { type: 'multishot', creatureId: 'moi', weaponId: bow, targetIds: ['g1', 'g2'] },
      world,
    );
    expect(after.combat).toMatchObject({ actionsLeft: 1, attacksThisTurn: 2, flourishUsed: true });
    const rolls = after.log.map((l) => l.text).filter((t) => /double tir/.test(t));
    expect(rolls).toHaveLength(2);
    expect(rolls.some((t) => /attaques multiples/.test(t))).toBe(false);
  });

  it('Triple tir au niveau 6 : trois flèches à −4 sur la même cible', () => {
    const s = apply(
      duel(M(6), [[7, 5]]),
      {
        type: 'multishot',
        creatureId: 'moi',
        weaponId: 'compositeShortbow',
        targetIds: ['g1', 'g1', 'g1'],
      },
      world,
    );
    expect(s.combat).toMatchObject({ actionsLeft: 0, attacksThisTurn: 3 });
    expect(s.log.filter((l) => /triple tir/.test(l.text)).length).toBe(3);
  });

  it('Lanceur enragé : la rage compte au lancer ; pas pour Bram', () => {
    const s = duel(T(3), [[5, 5]]);
    const calm = [flat(s, 'javelin'), flat(s, 'spear', true)];
    creature(s, 'moi').raging = true;
    expect(flat(s, 'javelin')).toBe(calm[0]! + 3);
    expect(flat(s, 'spear', true)).toBe(calm[1]! + 3);
    const kael = duel(companionTemplateId('bram', 3), [[5, 5]], ['javelin']);
    const plain = flat(kael, 'javelin');
    creature(kael, 'moi').raging = true;
    expect(flat(kael, 'javelin')).toBe(plain);
  });

  it('l’ordinateur sait les jouer : posture, puis tirs ; lancers, puis il en reprend une', () => {
    let s = duel(M(4), [
      [7, 5],
      [7, 7],
    ]);
    expect(planNextAction(s, world).type).toBe('stance');
    s = apply(s, { type: 'stance', creatureId: 'moi' }, world);
    expect(planNextAction(s, world).type).toBe('multishot');
    const t = duel(T(3), [[8, 5]]);
    expect(planNextAction(t, world)).toMatchObject({ type: 'strike' });
    creature(t, 'moi').held = [];
    expect(planNextAction(t, world).type).toBe('wield');
  });
});

describe('rayon « Armes »', () => {
  it('toujours ouvert, à chaque vague, avec des prix du livre', () => {
    const arms = SHOP.filter((e) => e.category === 'weapon');
    expect(arms.map((e) => e.id)).toEqual(
      expect.arrayContaining(['javelin', 'longbow', 'compositeShortbow', 'rune-retour', BANDOLIER]),
    );
    expect(arms.every((e) => alwaysSold(e) && e.minWave === 0)).toBe(true);
    expect(itemById('compositeShortbow').price).toBe(1400);
    expect(itemById('rune-retour').price).toBe(5500);
    expect(itemById(BANDOLIER).price).toBe(6000);
  });

  it('Maëlys et Torvald s’engagent, et la boutique dit à qui sert une arme', () => {
    let s = createSurvivalState(world, { seed: 3 });
    s.money = 100000;
    for (const id of ['maelys', 'torvald'])
      s = apply(s, { type: 'survivalBuy', itemId: `renfort-${id}` }, world);
    expect(servesWhom(s, world, 'compositeLongbow')).toContain('Maëlys');
    expect(servesWhom(s, world, 'javelin')).toContain('Torvald');
    expect(servesWhom(s, world, BANDOLIER)).toEqual(['Torvald']);
    s = apply(s, { type: 'survivalBuy', itemId: 'javelin', qty: 5, forId: 'torvald' }, world);
    expect(creature(s, 'torvald').inventory.find((i) => i.itemId === 'javelin')?.qty).toBe(9);
  });
});
