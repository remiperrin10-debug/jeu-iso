import { DEFAULT_SPEED_FEET } from '../constants.ts';
import { placeAround } from './formation.ts';
import type { GameState, World } from './types.ts';

export interface PartyMember {
  id: string;
  name: string;
}

/** Groupe de test du lot 1 : 4 personnages aux initiales distinctes. */
export const DEFAULT_PARTY: readonly PartyMember[] = [
  { id: 'kael', name: 'Kael' },
  { id: 'lyra', name: 'Lyra' },
  { id: 'bram', name: 'Bram' },
  { id: 'sora', name: 'Sora' },
];

/** État de départ : le groupe placé autour du spawn, le premier personnage sélectionné. */
export function createInitialState(
  world: World,
  mapId: string,
  spawnName: string,
  party: readonly PartyMember[] = DEFAULT_PARTY,
): GameState {
  const index = world.maps[mapId];
  if (!index) throw new Error(`Carte inconnue : ${mapId}.`);
  const spawn = index.def.spawns[spawnName];
  if (!spawn) throw new Error(`Spawn inconnu sur ${mapId} : ${spawnName}.`);
  const spots = placeAround(index, spawn, party.length);
  return {
    rev: 0,
    mapId,
    characters: party.map((m, i) => ({
      id: m.id,
      name: m.name,
      pos: spots[i] ?? spawn,
      speedFeet: DEFAULT_SPEED_FEET,
      facing: 3,
    })),
    selectedIds: party[0] ? [party[0].id] : [],
  };
}
