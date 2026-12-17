import { indexMap } from '../grid/mapIndex.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { MapDef } from '../grid/types.ts';
import type { World } from './types.ts';

/** Indexe les cartes et vérifie que transitions et spawns pointent vers des cibles existantes. */
export function createWorld(defs: readonly MapDef[]): World {
  const maps: Record<string, MapIndex> = {};
  for (const def of defs) {
    if (maps[def.id]) throw new Error(`Deux cartes portent l'id ${def.id}.`);
    maps[def.id] = indexMap(def);
  }
  for (const def of defs) {
    for (const t of def.transitions) {
      const target = maps[t.targetMap];
      if (!target) {
        throw new Error(
          `Carte ${def.id} : la transition ${t.id} vise la carte inconnue ${t.targetMap}.`,
        );
      }
      if (!target.def.spawns[t.targetSpawn]) {
        throw new Error(
          `Carte ${def.id} : la transition ${t.id} vise le spawn inconnu ${t.targetSpawn} de ${t.targetMap}.`,
        );
      }
    }
  }
  return { maps };
}
