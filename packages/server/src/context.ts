/**
 * Ce que partagent la salle Colyseus et les routes HTTP : stockage, comptes, monde (cartes).
 * Rempli une seule fois au démarrage (index.ts, ou les tests).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { World } from '@jeu-iso/shared';
import { createWorld, parseTmj } from '@jeu-iso/shared';
import { Accounts } from './accounts.ts';
import type { Store } from './store.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** Mêmes fichiers Tiled que ceux lus par le navigateur : une seule source pour les cartes. */
export const MAPS_DIR = path.join(ROOT, 'packages', 'client', 'public', 'maps');
export const MAP_FILES = [
  'exterieur',
  'interieur',
  'fortin',
  'village',
  'ponts',
  'crypte',
  'escalier',
] as const;

export function loadWorld(dir = MAPS_DIR): World {
  return createWorld(
    MAP_FILES.map((id) =>
      parseTmj(JSON.parse(fs.readFileSync(path.join(dir, `${id}.tmj`), 'utf8'))),
    ),
  );
}

export interface ServerContext {
  store: Store;
  accounts: Accounts;
  world: World;
}

let current: ServerContext | null = null;

export function setContext(store: Store, world: World = loadWorld()): ServerContext {
  current = { store, accounts: new Accounts(store), world };
  return current;
}

export function context(): ServerContext {
  if (!current) throw new Error('Contexte du serveur non initialisé.');
  return current;
}
