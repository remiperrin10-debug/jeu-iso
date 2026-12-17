/**
 * Bout en bout : vrai serveur (HTTP + Colyseus) et deux joueurs connectés avec le SDK client.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Room } from '@colyseus/sdk';
import { Client } from '@colyseus/sdk';
import type { Server } from '@colyseus/core';
import { startServer } from '../src/index.ts';
import type { EtatMessage, InitMessage } from '@jeu-iso/shared';
import { MemoryStore } from '../src/store.ts';
import { resetLimits } from '../src/accounts.ts';

const PORT = 2600 + Math.floor(Math.random() * 300);
const BASE = `http://localhost:${PORT}`;
let server: Server;
let store: MemoryStore;

async function api(path: string, token: string | null, method = 'GET', body?: unknown) {
  const r = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
}

interface Player {
  token: string;
  id: number;
  room: Room;
  messages: [string, unknown][];
}

async function register(pseudo: string): Promise<{ token: string; id: number }> {
  const r = await api('/api/auth/inscription', null, 'POST', { pseudo, password: 'secret12' });
  expect(r.body.ok).toBe(true);
  return { token: r.body.token as string, id: (r.body.user as { id: number }).id };
}

async function join(code: string, who: { token: string; id: number }): Promise<Player> {
  expect((await api(`/api/parties/${code}/ouvrir`, who.token, 'POST')).body.ok).toBe(true);
  const client = new Client(BASE);
  client.auth.token = who.token;
  const room = await client.joinById(code);
  const messages: [string, unknown][] = [];
  room.onMessage('*', (type, payload) => messages.push([String(type), payload]));
  await until(() => messages.some((m) => m[0] === 'init'));
  return { ...who, room, messages };
}

async function until(test: () => boolean, ms = 8000): Promise<void> {
  const t0 = Date.now();
  while (!test()) {
    if (Date.now() - t0 > ms) throw new Error('délai dépassé');
    await new Promise((r) => setTimeout(r, 25));
  }
}

const last = (p: Player, type: string): unknown =>
  p.messages.filter((m) => m[0] === type).at(-1)?.[1];

beforeAll(async () => {
  resetLimits();
  store = new MemoryStore();
  await store.init();
  server = await startServer(PORT, store);
});

afterAll(async () => {
  await server.gracefullyShutdown(false);
});

describe('serveur multijoueur', () => {
  it('santé, routes protégées, salle refusée sans compte', async () => {
    expect((await api('/health', null)).body).toEqual({ ok: true, base: 'memoire' });
    expect((await api('/api/parties', null)).status).toBe(401);
    expect((await api('/api/parties', 'jeton-invalide-mais-assez-long-pour-passer')).status).toBe(
      401,
    );
    const client = new Client(BASE);
    await expect(client.joinById('ZZZZ')).rejects.toBeDefined();
  });

  it('deux joueurs : prise de personnage, refus, combat et IA, sauvegarde, suppression', async () => {
    const alice = await register('Alice');
    const bob = await register('Bob');
    const created = await api('/api/parties', alice.token, 'POST');
    const code = created.body.code as string;
    expect(code).toMatch(/^[A-Z]{4}$/);

    const a = await join(code, alice);
    const init = last(a, 'init') as InitMessage;
    expect(init.code).toBe(code);
    expect(init.me).toBe(alice.id);
    expect(init.state.creatures.filter((c) => c.side === 'party')).toHaveLength(6);

    const b = await join(code, bob);
    await until(
      () => (last(a, 'membres') as { online: unknown[] } | undefined)?.online.length === 2,
    );

    // Alice prend Kael : les deux le voient.
    a.room.send('prendre', { id: 'kael' });
    await until(() => (last(b, 'etat') as EtatMessage | undefined)?.controllers.kael === alice.id);

    // Bob ne peut pas faire agir Kael ; il peut faire agir un personnage libre.
    const kael = init.state.creatures.find((c) => c.id === 'kael');
    b.room.send('intents', { intents: [{ type: 'endTurn', creatureId: kael?.id }] });
    await until(() => last(b, 'refus') !== undefined);
    expect((last(b, 'refus') as { message: string }).message).toBe('Kael est joué par Alice.');
    expect(last(a, 'refus')).toBeUndefined();

    // Coupure réseau de Bob : reconnexion automatique, état complet renvoyé, Kael toujours à Alice.
    const inits = b.messages.filter((m) => m[0] === 'init').length;
    b.room.reconnection.minUptime = 0; // le SDK attend 5 s de connexion avant de se reconnecter seul
    void b.room.leave(false);
    await until(() => b.messages.filter((m) => m[0] === 'init').length > inits, 15000);
    expect((last(b, 'init') as InitMessage).controllers).toEqual({ kael: alice.id });

    // La liste des parties de Bob la montre, avec les joueurs en ligne.
    const list = await api('/api/parties', bob.token);
    expect(list.body.parties).toMatchObject([
      { code, players: ['Alice', 'Bob'], online: ['Alice', 'Bob'] },
    ]);

    // Combat : déclenché par Bob, vu par Alice ; le serveur joue les gobelins.
    const goblin = init.state.creatures.find((c) => c.side === 'enemy');
    b.room.send('intents', { intents: [{ type: 'engage', targetId: goblin?.id }] });
    await until(() => !!(last(a, 'etat') as EtatMessage | undefined)?.state.combat);
    const etat = last(a, 'etat') as EtatMessage;
    expect(etat.by).toBe('Bob');
    expect(etat.canRestart).toBe(true);
    // Les héros libres passent leur tour jusqu'à ce que l'IA ait joué au moins une fois.
    await until(() => {
      const s = (last(a, 'etat') as EtatMessage).state;
      const active = s.combat?.activeId ?? '';
      const c = s.creatures.find((x) => x.id === active);
      if (c?.side === 'party') {
        const p = active === 'kael' ? a : b;
        if (!p.messages.some((m) => m[0] === 'sent' && m[1] === `${s.rev}`)) {
          p.messages.push(['sent', `${s.rev}`]);
          p.room.send('intents', { intents: [{ type: 'endTurn', creatureId: active }] });
        }
      }
      return a.messages.some(
        (m) =>
          m[0] === 'etat' &&
          (m[1] as EtatMessage).by === null &&
          (m[1] as EtatMessage).events.length > 0,
      );
    }, 20000);

    // Recommencer : retour à l'exploration pour tous.
    a.room.send('recommencer');
    await until(() => {
      const e = last(b, 'etat') as EtatMessage;
      return e.reset && e.state.combat === null;
    });

    // Départ des deux joueurs : la salle se ferme et la partie est sauvegardée.
    await a.room.leave();
    await b.room.leave();
    await new Promise((r) => setTimeout(r, 300));
    const row = await store.getPartie(code);
    expect(row?.players).toEqual([alice.id, bob.id]);
    expect((row?.data as { controllers: Record<string, number> }).controllers).toEqual({
      kael: alice.id,
    });

    // Reprise : on retrouve l'état sauvegardé.
    const a2 = await join(code, alice);
    expect((last(a2, 'init') as InitMessage).controllers).toEqual({ kael: alice.id });
    await a2.room.leave();

    // Suppression : refusée à Bob (il n'est pas seul), acceptée pour Alice (administratrice).
    expect((await api(`/api/parties/${code}`, bob.token, 'DELETE')).status).toBe(403);
    expect((await api(`/api/parties/${code}`, alice.token, 'DELETE')).body.ok).toBe(true);
    expect((await api(`/api/parties/${code}/ouvrir`, alice.token, 'POST')).status).toBe(404);
  }, 60000);
});
