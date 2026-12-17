/**
 * Connexion à la salle Colyseus d'une partie : ouvre la partie (HTTP), rejoint la salle avec
 * le jeton de session, attend le premier état (message « init »).
 */
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import type { InitMessage } from '@jeu-iso/shared';
import { api, getToken, serverBase } from './api.ts';

/** La partie demandée se joue en solo, pas en ligne. */
export class SoloPartieError extends Error {}

export interface OnlineConnection {
  room: Room;
  init: InitMessage;
}

export async function connectPartie(code: string): Promise<OnlineConnection> {
  const opened = await api<{ code: string }>(`/api/parties/${code}/ouvrir`, {
    method: 'POST',
    timeoutMs: 60000,
  });
  if (!opened.ok) {
    // Lot 6 : une partie solo se reprend dans le navigateur (voir main.ts).
    if ((opened as { solo?: boolean }).solo) throw new SoloPartieError(opened.error);
    throw new Error(opened.error);
  }
  const client = new Client(serverBase());
  client.auth.token = getToken() ?? '';
  let room: Room;
  try {
    room = await client.joinById(code);
  } catch (e) {
    throw new Error(
      `Impossible de rejoindre la partie : ${(e as Error).message || 'erreur inconnue'}`,
      {
        cause: e,
      },
    );
  }
  // Après une coupure, reconnexion automatique dès qu'on a été connecté au moins une seconde.
  room.reconnection.minUptime = 1000;
  room.reconnection.maxRetries = 15;
  const init = await new Promise<InitMessage>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Le serveur ne répond pas.')), 20000);
    const off = room.onMessage('init', (m: InitMessage) => {
      window.clearTimeout(timer);
      off();
      resolve(m);
    });
  });
  return { room, init };
}
