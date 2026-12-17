import type { MapIndex } from '../grid/mapIndex.ts';
import type { Facing, Pos } from '../grid/types.ts';

export interface Character {
  id: string;
  name: string;
  pos: Pos;
  speedFeet: number;
  facing: Facing;
}

/**
 * État de partie. Entièrement sérialisable : JSON.stringify puis JSON.parse le
 * restituent à l'identique (pas de classes, pas de Map).
 */
export interface GameState {
  rev: number;
  mapId: string;
  characters: Character[];
  selectedIds: string[];
}

export type Intent =
  /** `path` commence par la position actuelle du personnage et finit sur la case visée. */
  | { type: 'move'; characterId: string; path: Pos[] }
  | { type: 'select'; characterIds: string[] };

/**
 * Données statiques nécessaires pour valider une intention : les cartes indexées.
 * Construites une fois au chargement ; elles ne font pas partie du GameState.
 */
export interface World {
  maps: Readonly<Record<string, MapIndex>>;
}

export type GameEvent =
  | { type: 'moved'; characterId: string; path: Pos[]; costFeet: number; strides: number }
  | { type: 'selected'; characterIds: string[] }
  | { type: 'mapChanged'; fromMapId: string; toMapId: string; spawn: string; triggeredBy: string };

export type RejectReason =
  | 'unknown_map'
  | 'unknown_character'
  | 'path_too_short'
  | 'bad_start'
  | 'unknown_cell'
  | 'invalid_step'
  | 'destination_occupied'
  | 'invalid_selection'
  | 'bad_transition';

export type IntentResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; reason: RejectReason; message: string };
