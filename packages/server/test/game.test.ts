import { describe, expect, it } from 'vitest';
import type { Intent } from '@jeu-iso/shared';
import { planGroupMove } from '@jeu-iso/shared';
import { loadWorld } from '../src/context.ts';
import { PartieGame, animationDelay, newPartieData } from '../src/game.ts';
import { pendingReactionState } from './reaction-helper.ts';

const world = loadWorld();
const ALICE = 1;
const BOB = 2;

function newGame(): PartieGame {
  const data = newPartieData(world, 4242);
  data.names = { '1': 'Alice', '2': 'Bob' };
  return new PartieGame(world, data);
}

/** Un petit pas d'exploration pour ce personnage. */
function stepOf(g: PartieGame, id: string): Intent[] {
  const me = g.state.creatures.find((c) => c.id === id);
  if (!me) throw new Error(id);
  const index = world.maps[me.mapId];
  for (let dx = -3; dx <= 3; dx++)
    for (let dy = -3; dy <= 3; dy++)
      for (const cell of index?.cellsAt(me.pos.x + dx, me.pos.y + dy) ?? []) {
        if (!cell.walkable || (dx === 0 && dy === 0)) continue;
        const plan = planGroupMove(world, g.state, [id], cell);
        if (plan) return plan.intents;
      }
  throw new Error('aucun pas possible');
}

describe('partie multijoueur (sans réseau)', () => {
  it('personnages libres : tout le monde peut les jouer ; pris : seul leur joueur', () => {
    const g = newGame();
    expect(g.canControl(BOB, 'kael')).toBe(true);
    expect(g.claim(ALICE, 'kael', new Set([ALICE, BOB])).changed).toBe(true);
    expect(g.canControl(ALICE, 'kael')).toBe(true);
    expect(g.canControl(BOB, 'kael')).toBe(false);
    const refused = g.apply(BOB, stepOf(g, 'kael'));
    expect(refused).toMatchObject({ ok: false, error: 'Kael est joué par Alice.', changed: false });
    const rev = g.state.rev;
    expect(g.apply(ALICE, stepOf(g, 'kael')).ok).toBe(true);
    expect(g.state.rev).toBeGreaterThan(rev);
    // Bob ne peut pas prendre Kael tant qu'Alice est là, il le peut quand elle est partie.
    expect(g.claim(BOB, 'kael', new Set([ALICE, BOB])).ok).toBe(false);
    expect(g.claim(BOB, 'kael', new Set([BOB])).ok).toBe(true);
    expect(g.controllerOf('kael')).toBe(BOB);
    expect(g.release(ALICE, 'kael').ok).toBe(false);
    expect(g.release(BOB, 'kael').ok).toBe(true);
    expect(g.controllerOf('kael')).toBeNull();
  });

  it('les ennemis ne se commandent pas ; la sélection reste chez chaque joueur', () => {
    const g = newGame();
    const goblin = g.state.creatures.find((c) => c.side === 'enemy');
    expect(goblin).toBeDefined();
    expect(g.claim(ALICE, goblin?.id ?? '', new Set()).ok).toBe(false);
    const rev = g.state.rev;
    const r = g.apply(ALICE, [{ type: 'select', characterIds: ['kael'] }]);
    expect(r).toMatchObject({ ok: true, changed: false });
    expect(g.state.rev).toBe(rev);
    expect(g.apply(ALICE, 'n’importe quoi').ok).toBe(false);
    expect(g.apply(ALICE, new Array(13).fill({ type: 'endTurn', creatureId: 'kael' })).ok).toBe(
      false,
    );
  });

  it('combat : état d’avant gardé, IA ennemie jouée par le serveur, rencontre recommencée', () => {
    const g = newGame();
    const goblin = g.state.creatures.find((c) => c.side === 'enemy');
    const before = g.state;
    expect(g.apply(ALICE, [{ type: 'engage', targetId: goblin?.id ?? '' }]).ok).toBe(true);
    expect(g.state.combat).not.toBeNull();
    expect(g.data.beforeCombat).toBe(before);
    // Quelques tours : les héros (libres) passent, l'IA joue les gobelins.
    let aiActions = 0;
    for (let i = 0; i < 400 && g.state.combat && g.state.combat.round < 3; i++) {
      if (g.pendingReaction) {
        expect(g.answerReactionDefault().ok).toBe(true);
      } else if (g.aiPending()) {
        expect(g.aiStep().changed).toBe(true);
        aiActions++;
      } else {
        const active = g.state.combat.activeId;
        expect(g.apply(BOB, [{ type: 'endTurn', creatureId: active }]).ok).toBe(true);
      }
    }
    expect(aiActions).toBeGreaterThan(5);
    const r = g.restart();
    expect(r).toMatchObject({ ok: true, reset: true });
    expect(g.state.combat).toBeNull();
    expect(g.state.creatures).toEqual(before.creatures);
    // Tout l'état reste sérialisable (sauvegarde en base).
    expect(JSON.parse(JSON.stringify(g.data))).toEqual(g.data);
  });

  it('conversation : seul le joueur qui l’a lancée choisit les répliques (sauf s’il est parti)', () => {
    const g = newGame();
    const sora = g.state.creatures.find((c) => c.id === 'sora');
    if (!sora) throw new Error('sora');
    sora.pos = { x: 11, y: 10, layer: 0 };
    const both = new Set([ALICE, BOB]);
    expect(
      g.apply(ALICE, [{ type: 'talk', creatureId: 'sora', npcId: 'brunehilde' }], both).ok,
    ).toBe(true);
    expect(g.talker).toBe(ALICE);
    const choose = [{ type: 'dialogueChoose', creatureId: 'sora', index: 0 }];
    expect(g.apply(BOB, choose, both)).toMatchObject({
      ok: false,
      error: 'C’est Alice qui mène la conversation.',
    });
    expect(g.apply(BOB, [{ type: 'dialogueEnd', creatureId: 'sora' }], new Set([BOB])).ok).toBe(
      true,
    );
    expect(g.talker).toBeNull();
  });

  it('une partie sauvegardée avant le lot 5 est mise à niveau au chargement', () => {
    const data = newPartieData(world, 3);
    const old = JSON.parse(JSON.stringify(data)) as { state: Record<string, unknown> };
    delete old.state['npcs'];
    delete old.state['money'];
    const g = new PartieGame(world, old as unknown as typeof data);
    expect(g.state.npcs).toHaveLength(3);
    expect(g.state.money).toBe(1500);
  });

  it('réaction en direct : l’IA attend, seul le joueur du héros répond, sinon la fiche décide', () => {
    const g = newGame();
    g.data.state = pendingReactionState(world, g);
    g.data.controllers.kael = ALICE;
    expect(g.pendingReaction?.question.creatureId).toBe('kael');
    expect(g.aiPending()).toBe(false);
    // Bob ne répond pas pour Kael ; une autre action attend aussi.
    const refused = g.apply(BOB, [{ type: 'react', creatureId: 'kael', use: false }]);
    expect(refused).toMatchObject({ ok: false, error: 'Kael est joué par Alice.' });
    const waiting = g.apply(ALICE, [{ type: 'endTurn', creatureId: 'kael' }]);
    expect(waiting.error).toContain('En attente de la réaction de Kael');
    // Personne ne répond : le serveur applique la case de la fiche (oui pour Kael).
    const out = g.answerReactionDefault();
    expect(out.ok).toBe(true);
    expect(g.pendingReaction).toBeNull();
    expect(g.state.log.some((l) => l.text.includes('Frappe réactive'))).toBe(true);
    // Deuxième réponse arrivée trop tard : ignorée sans erreur.
    expect(g.apply(ALICE, [{ type: 'react', creatureId: 'kael', use: true }]).ok).toBe(true);
  });

  it('points de sauvegarde : instantané, retour en arrière, héros pris conservés', () => {
    const g = newGame();
    g.data.controllers.kael = ALICE;
    const snap = g.snapshot();
    const goblin = g.state.creatures.find((c) => c.side === 'enemy');
    expect(g.apply(ALICE, [{ type: 'engage', targetId: goblin?.id ?? '' }]).ok).toBe(true);
    g.data.controllers.lyra = BOB;
    const rev = g.state.rev;
    const out = g.loadPoint(snap);
    expect(out).toMatchObject({ ok: true, reset: true });
    expect(g.state.combat).toBeNull();
    expect(g.data.beforeCombat).toBeNull();
    expect(g.state.rev).toBe(rev + 1);
    expect(g.state.askReactions).toBe(true);
    expect(g.data.controllers).toEqual({ kael: ALICE, lyra: BOB });
  });

  it('lot 7 : une créature convoquée obéit au joueur de son lanceur', () => {
    const g = newGame();
    g.data.controllers.fenn = ALICE;
    const fenn = g.state.creatures.find((c) => c.id === 'fenn');
    if (!fenn) throw new Error('fenn');
    g.data.state = {
      ...g.state,
      creatures: [
        ...g.state.creatures,
        {
          ...fenn,
          id: 'invoc-1',
          name: 'Loup',
          templateId: 'wolf',
          summon: {
            casterId: 'fenn',
            spellId: 'summonAnimal',
            rank: 2,
            endsRound: 11,
            sustainedRound: 1,
          },
        },
      ],
    };
    expect(g.canControl(ALICE, 'invoc-1')).toBe(true);
    expect(g.canControl(BOB, 'invoc-1')).toBe(false);
    // On ne « prend » pas une créature convoquée.
    expect(g.claim(BOB, 'invoc-1', new Set([ALICE, BOB])).ok).toBe(false);
  });

  it('délai d’animation borné', () => {
    expect(animationDelay([])).toBe(450);
    const long = Array.from({ length: 50 }, () => ({
      type: 'spellCast' as const,
      creatureId: 'a',
      spellId: 'x',
      cells: [],
    }));
    expect(animationDelay(long)).toBe(6000);
  });
});
