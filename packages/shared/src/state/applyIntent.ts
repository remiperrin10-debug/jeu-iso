import { facingFromStep } from '../grid/directions.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import { isValidStep } from '../grid/neighbors.ts';
import type { Cell } from '../grid/types.ts';
import { pathCostFeet, stridesNeeded } from '../rules/movement.ts';
import { placeAround } from './formation.ts';
import type {
  Character,
  GameEvent,
  GameState,
  Intent,
  IntentResult,
  RejectReason,
  World,
} from './types.ts';

function reject(reason: RejectReason, message: string): IntentResult {
  return { ok: false, reason, message };
}

/**
 * Seul point d'entrée qui fait évoluer l'état. Le client (et plus tard le serveur Colyseus)
 * lui envoie une intention ; il la valide et renvoie le nouvel état, sans jamais modifier
 * l'état reçu.
 */
export function applyIntent(state: GameState, intent: Intent, world: World): IntentResult {
  switch (intent.type) {
    case 'select':
      return applySelect(state, intent.characterIds);
    case 'move':
      return applyMove(state, intent.characterId, intent, world);
  }
}

function applySelect(state: GameState, characterIds: readonly string[]): IntentResult {
  const unique: string[] = [];
  for (const id of characterIds) {
    if (!state.characters.some((c) => c.id === id)) {
      return reject('invalid_selection', `Personnage inconnu : ${id}.`);
    }
    if (!unique.includes(id)) unique.push(id);
  }
  return {
    ok: true,
    state: { ...state, rev: state.rev + 1, selectedIds: unique },
    events: [{ type: 'selected', characterIds: [...unique] }],
  };
}

function applyMove(
  state: GameState,
  characterId: string,
  intent: Extract<Intent, { type: 'move' }>,
  world: World,
): IntentResult {
  const index = world.maps[state.mapId];
  if (!index) return reject('unknown_map', `Carte inconnue : ${state.mapId}.`);
  const mover = state.characters.find((c) => c.id === characterId);
  if (!mover) return reject('unknown_character', `Personnage inconnu : ${characterId}.`);
  if (intent.path.length < 2) {
    return reject('path_too_short', 'Le chemin doit contenir au moins deux cases.');
  }

  const cells: Cell[] = [];
  for (const p of intent.path) {
    const cell = index.cellAtPos(p);
    if (!cell) {
      return reject('unknown_cell', `Case inexistante (${p.x}, ${p.y}, couche ${p.layer}).`);
    }
    cells.push(cell);
  }
  const first = cells[0] as Cell;
  const last = cells[cells.length - 1] as Cell;
  if (!samePos(first, mover.pos)) {
    return reject('bad_start', 'Le chemin ne part pas de la position du personnage.');
  }
  for (let i = 1; i < cells.length; i++) {
    const from = cells[i - 1] as Cell;
    const to = cells[i] as Cell;
    if (!isValidStep(index, from, to)) {
      return reject(
        'invalid_step',
        `Pas impossible de (${from.x}, ${from.y}) à (${to.x}, ${to.y}) : mur, coin, ou dénivelé sans escalier.`,
      );
    }
  }
  if (state.characters.some((c) => c.id !== mover.id && samePos(c.pos, last))) {
    return reject('destination_occupied', 'La case d’arrivée est occupée par un allié.');
  }

  const costFeet = pathCostFeet(cells);
  const prev = cells[cells.length - 2] as Cell;
  const facing = facingFromStep(last.x - prev.x, last.y - prev.y) ?? mover.facing;
  const moved: Character = { ...mover, pos: toPos(last), facing };
  let characters = state.characters.map((c) => (c.id === mover.id ? moved : c));
  let mapId = state.mapId;

  const events: GameEvent[] = [
    {
      type: 'moved',
      characterId: mover.id,
      path: cells.map(toPos),
      costFeet,
      strides: stridesNeeded(costFeet, mover.speedFeet),
    },
  ];

  // Transition : un personnage qui finit sur une case de transition emmène tout le groupe.
  if (last.transitionId !== undefined) {
    const transition = index.def.transitions.find((t) => t.id === last.transitionId);
    const target = transition ? world.maps[transition.targetMap] : undefined;
    const spawn = transition ? target?.def.spawns[transition.targetSpawn] : undefined;
    if (!transition || !target || !spawn) {
      return reject('bad_transition', `Transition ${last.transitionId} mal définie.`);
    }
    const order = [moved, ...characters.filter((c) => c.id !== mover.id)];
    const spots = placeAround(target, spawn, order.length);
    const placed = new Map(order.map((c, i) => [c.id, spots[i] ?? spawn]));
    characters = characters.map((c) => ({ ...c, pos: toPos(placed.get(c.id) ?? spawn) }));
    events.push({
      type: 'mapChanged',
      fromMapId: state.mapId,
      toMapId: target.def.id,
      spawn: transition.targetSpawn,
      triggeredBy: mover.id,
    });
    mapId = target.def.id;
  }

  return { ok: true, state: { ...state, rev: state.rev + 1, mapId, characters }, events };
}
