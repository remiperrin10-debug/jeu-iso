import { describe, expect, it } from 'vitest';
import type { GameState, Intent, IntentResult, Pos } from '../src/index.ts';
import { applyIntent, createInitialState, findPath, planGroupMove, samePos } from '../src/index.ts';
import { P, cellOf, mapIndexOf, testWorld } from './helpers/fixtures.ts';

const world = testWorld();
const ext = mapIndexOf(world, 'exterieur');

/** État de test : les 4 personnages placés à des positions choisies. */
function stateAt(positions: Pos[], mapId = 'exterieur'): GameState {
  const s = createInitialState(world, 'exterieur', 'depart');
  return {
    ...s,
    mapId,
    creatures: s.creatures.map((c, i) =>
      c.side === 'party' ? { ...c, pos: positions[i] ?? c.pos } : c,
    ),
  };
}

function expectOk(r: IntentResult): Extract<IntentResult, { ok: true }> {
  if (!r.ok) throw new Error(`intention refusée : ${r.reason} — ${r.message}`);
  return r;
}

const move = (characterId: string, path: Pos[]): Intent => ({ type: 'move', characterId, path });

describe('applyIntent', () => {
  const base = stateAt([P(12, 10), P(5, 10), P(6, 10), P(7, 10)]);

  it('accepte un chemin valide et met à jour position, orientation et révision', () => {
    const r = expectOk(applyIntent(base, move('kael', [P(12, 10), P(13, 10), P(14, 11)]), world));
    const kael = r.state.creatures.find((c) => c.id === 'kael');
    expect(kael?.pos).toEqual(P(14, 11));
    expect(kael?.facing).toBe(3);
    expect(r.state.rev).toBe(base.rev + 1);
    expect(r.events[0]).toMatchObject({ type: 'moved', costFeet: 10, strides: 1 });
  });

  it('ne modifie jamais l’état reçu', () => {
    const before = JSON.stringify(base);
    applyIntent(base, move('kael', [P(12, 10), P(13, 10)]), world);
    expect(JSON.stringify(base)).toBe(before);
  });

  it('rejette un chemin qui traverse un mur', () => {
    const s = stateAt([P(21, 5), P(5, 10), P(6, 10), P(7, 10)]);
    const r = applyIntent(s, move('kael', [P(21, 5), P(22, 5), P(23, 5)]), world);
    expect(r).toMatchObject({ ok: false, reason: 'invalid_step' });
  });

  it('rejette un chemin qui saute un niveau', () => {
    // Du sol (z = 0) directement sur le bord de la terrasse (z = 2).
    const s = stateAt([P(2, 5), P(5, 10), P(6, 10), P(7, 10)]);
    expect(cellOf(ext, 3, 5).z).toBe(2);
    const r = applyIntent(s, move('kael', [P(2, 5), P(3, 5)]), world);
    expect(r).toMatchObject({ ok: false, reason: 'invalid_step' });
  });

  it('rejette un chemin qui finit sur un allié, mais accepte de le traverser', () => {
    const s = stateAt([P(4, 10), P(5, 10), P(8, 10), P(9, 10)]);
    expect(applyIntent(s, move('kael', [P(4, 10), P(5, 10)]), world)).toMatchObject({
      ok: false,
      reason: 'destination_occupied',
    });
    expectOk(applyIntent(s, move('kael', [P(4, 10), P(5, 10), P(6, 10)]), world));
  });

  it('rejette un chemin trop court, mal ancré ou hors carte, et un personnage inconnu', () => {
    expect(applyIntent(base, move('kael', [P(12, 10)]), world)).toMatchObject({
      reason: 'path_too_short',
    });
    expect(applyIntent(base, move('kael', [P(13, 10), P(14, 10)]), world)).toMatchObject({
      reason: 'bad_start',
    });
    expect(applyIntent(base, move('kael', [P(12, 10), P(12, 11, 1)]), world)).toMatchObject({
      reason: 'unknown_cell',
    });
    expect(applyIntent(base, move('inconnu', [P(1, 1), P(2, 2)]), world)).toMatchObject({
      reason: 'unknown_character',
    });
  });

  it('transition : finir sur la porte emmène tout le groupe à l’intérieur', () => {
    const s = stateAt([P(24, 10), P(5, 10), P(6, 10), P(7, 10)]);
    const r = expectOk(applyIntent(s, move('kael', [P(24, 10), P(24, 9), P(24, 8)]), world));
    expect(r.state.mapId).toBe('interieur');
    const inside = mapIndexOf(world, 'interieur');
    const spawn = inside.def.spawns['porte_entree'];
    expect(r.state.creatures.find((c) => c.id === 'kael')?.pos).toEqual(spawn);
    const positions = r.state.creatures.filter((c) => c.side === 'party').map((c) => c.pos);
    for (const [i, p] of positions.entries()) {
      const cell = inside.cellAtPos(p);
      expect(cell?.walkable).toBe(true);
      expect(cell?.transitionId).toBeUndefined();
      expect(positions.findIndex((q) => samePos(p, q))).toBe(i);
    }
    expect(r.events.map((e) => e.type)).toEqual(['moved', 'mapChanged']);

    // Retour : la porte de sortie ramène le groupe devant la maison.
    const kael = r.state.creatures.find((c) => c.id === 'kael');
    const back = findPath(inside, kael?.pos ?? P(0, 0), P(6, 9), {
      isOccupied: (c) =>
        r.state.creatures.some(
          (ch) => ch.mapId === 'interieur' && ch.id !== 'kael' && samePos(ch.pos, c),
        ),
    });
    expect(back).not.toBeNull();
    const r2 = expectOk(applyIntent(r.state, move('kael', back?.path ?? []), world));
    expect(r2.state.mapId).toBe('exterieur');
    expect(r2.state.creatures.find((c) => c.id === 'kael')?.pos).toEqual(
      ext.def.spawns['porte_maison'],
    );
  });

  it('sélection : accepte des personnages connus, sans doublon, refuse les inconnus', () => {
    const r = expectOk(
      applyIntent(base, { type: 'select', characterIds: ['lyra', 'kael', 'lyra'] }, world),
    );
    expect(r.state.selectedIds).toEqual(['lyra', 'kael']);
    expect(applyIntent(base, { type: 'select', characterIds: ['personne'] }, world)).toMatchObject({
      ok: false,
      reason: 'invalid_selection',
    });
  });

  it('déplacement de groupe : le premier sur la cible, les autres sur les cases libres les plus proches', () => {
    const s = createInitialState(world, 'exterieur', 'depart');
    const ids = s.creatures.filter((c) => c.side === 'party').map((c) => c.id);
    const target = P(14, 22);
    const plan = planGroupMove(world, s, ids, target);
    expect(plan).not.toBeNull();
    expect(plan?.intents).toHaveLength(4);
    let state = s;
    for (const intent of plan?.intents ?? [])
      state = expectOk(applyIntent(state, intent, world)).state;
    const leader = state.creatures.find((c) => c.id === ids[0]);
    expect(leader?.pos).toEqual(target);
    const ends = state.creatures.filter((c) => c.side === 'party').map((c) => c.pos);
    expect(new Set(ends.map((p) => `${p.x},${p.y},${p.layer}`)).size).toBe(4);
    // Les suiveurs sont à côté de la cible (au plus 2 cases).
    for (const p of ends) {
      expect(Math.max(Math.abs(p.x - target.x), Math.abs(p.y - target.y))).toBeLessThanOrEqual(2);
    }
  });

  it('déplacement de groupe vers une porte : le meneur passe en dernier et déclenche la transition', () => {
    const s = stateAt([P(24, 11), P(23, 12), P(24, 12), P(25, 12)]);
    const plan = planGroupMove(world, s, ['kael', 'lyra', 'bram', 'sora'], P(24, 8));
    const intents = plan?.intents ?? [];
    expect(intents.at(-1)).toMatchObject({ characterId: 'kael' });
    let state = s;
    for (const intent of intents) state = expectOk(applyIntent(state, intent, world)).state;
    expect(state.mapId).toBe('interieur');
  });
});
