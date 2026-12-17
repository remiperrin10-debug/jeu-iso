/**
 * Serveur Jeu iso : Colyseus (WebSocket) + routes HTTP (comptes, parties) + fichiers du jeu,
 * sur un seul port (celui que donne Render dans PORT, 2567 en local).
 * Lancement : `npm start` à la racine (Node ≥ 22.18 exécute le TypeScript directement).
 */
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ROOT, setContext } from './context.ts';
import { openStore } from './db.ts';
import { configureHttp } from './http.ts';
import { PartieRoom } from './partieRoom.ts';
import type { Store } from './store.ts';

export async function startServer(port: number, givenStore?: Store): Promise<Server> {
  const store = givenStore ?? (await openStore());
  const ctx = setContext(store);
  // Les parties sans activité depuis 30 jours sont supprimées.
  const purge = async (): Promise<void> => {
    const n = await ctx.store.deleteOldParties(30).catch(() => 0);
    if (n > 0) console.log(`[parties] ${n} partie(s) inactive(s) supprimée(s)`);
  };
  void purge();
  const purgeTimer = setInterval(() => void purge(), 6 * 3600e3);
  purgeTimer.unref();

  const server = new Server({
    transport: new WebSocketTransport({ pingInterval: 20000 }),
    express: (app) => configureHttp(app, express),
    greet: false,
  });
  server.define('partie', PartieRoom);
  server.onShutdown(() => clearInterval(purgeTimer));
  await server.listen(port);
  console.log(`Jeu iso : serveur prêt sur le port ${port} (comptes : ${store.kind})`);
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  // En local, un fichier .env.local (ou .env) à la racine peut fournir DATABASE_URL.
  for (const f of ['.env.local', '.env']) {
    const file = path.join(ROOT, f);
    if (fs.existsSync(file)) process.loadEnvFile(file);
  }
  void startServer(Number(process.env.PORT ?? 2567));
}
