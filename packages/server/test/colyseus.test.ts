/**
 * Bout en bout : vrai serveur (HTTP + Colyseus) et deux joueurs connectés avec le SDK client.
 */
import { dailyDate } from '@jeu-iso/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Room } from '@colyseus/sdk';
import { Client } from '@colyseus/sdk';
import type { Server } from '@colyseus/core';
import { startServer } from '../src/index.ts';
import type { EtatMessage, InitMessage } from '@jeu-iso/shared';
import { MemoryStore } from '../src/store.ts';
import { resetLimits } from '../src/accounts.ts';
import { loadWorld } from '../src/context.ts';
import type { PartieData } from '../src/game.ts';
import { PartieGame } from '../src/game.ts';
import { pendingReactionState } from './reaction-helper.ts';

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

  it('lot 6 : partie solo gardée sur le compte, points de sauvegarde', async () => {
    const chloe = await register('Chloé');
    const dan = await register('Dan');
    const created = await api('/api/parties', chloe.token, 'POST', { mode: 'solo' });
    expect(created.body).toMatchObject({ ok: true, mode: 'solo' });
    const code = created.body.code as string;
    // Une partie solo ne s'ouvre pas en ligne ; elle n'est lisible que par sa joueuse.
    expect((await api(`/api/parties/${code}/ouvrir`, chloe.token, 'POST')).body.solo).toBe(true);
    expect((await api(`/api/parties/${code}/solo`, dan.token)).status).toBe(403);
    const got = await api(`/api/parties/${code}/solo`, chloe.token);
    const state = got.body.state as EtatMessage['state'];
    expect(state.askReactions).toBe(true);
    expect(got.body.beforeCombat).toBeNull();

    // Sauvegarde automatique : la plus récente gagne, une ancienne arrivée en retard est ignorée.
    const richer = { ...state, rev: state.rev + 5, money: 99 };
    expect(
      (await api(`/api/parties/${code}/solo`, chloe.token, 'PUT', { state: richer })).body.ok,
    ).toBe(true);
    const late = await api(`/api/parties/${code}/solo`, chloe.token, 'PUT', { state });
    expect(late.body.stale).toBe(true);
    expect(
      (await api(`/api/parties/${code}/solo`, chloe.token, 'PUT', { state: { x: 1 } })).status,
    ).toBe(400);
    expect(
      ((await api(`/api/parties/${code}/solo`, chloe.token)).body.state as { money: number }).money,
    ).toBe(99);

    // Point de sauvegarde : l'état envoyé devient aussi la sauvegarde courante.
    const point = await api(`/api/parties/${code}/points`, chloe.token, 'POST', {
      name: '  Avant la forêt ',
      state: { ...richer, rev: richer.rev + 1 },
      beforeCombat: null,
    });
    expect(point.body.ok).toBe(true);
    await api(`/api/parties/${code}/solo`, chloe.token, 'PUT', {
      state: { ...richer, rev: richer.rev + 2, money: 1 },
    });
    const points = await api(`/api/parties/${code}/points`, chloe.token);
    expect(points.body.points).toMatchObject([{ name: 'Avant la forêt', by: 'Chloé' }]);
    expect((await api(`/api/parties/${code}/points`, dan.token)).status).toBe(403);
    const loaded = await api(
      `/api/parties/${code}/points/${point.body.id}/charger`,
      chloe.token,
      'POST',
    );
    expect((loaded.body.state as { money: number; rev: number }).money).toBe(99);
    expect((loaded.body.state as { rev: number }).rev).toBe(richer.rev + 3);
    expect(
      ((await api(`/api/parties/${code}/solo`, chloe.token)).body.state as { money: number }).money,
    ).toBe(99);
    expect(
      (await api(`/api/parties/${code}/points/${point.body.id}`, chloe.token, 'DELETE')).body.ok,
    ).toBe(true);
    expect((await api(`/api/parties/${code}/points`, chloe.token)).body.points).toEqual([]);
    const list = await api('/api/parties', chloe.token);
    expect(list.body.parties).toMatchObject([{ code, mode: 'solo' }]);
  }, 30000);

  it('lot 7 : run du mode survie gardée sur le compte, sans point de sauvegarde', async () => {
    const gil = await register('Gil');
    const created = await api('/api/parties', gil.token, 'POST', { mode: 'survie' });
    expect(created.body).toMatchObject({ ok: true, mode: 'survie' });
    const code = created.body.code as string;
    expect((await api(`/api/parties/${code}/ouvrir`, gil.token, 'POST')).body.solo).toBe(true);
    const got = await api(`/api/parties/${code}/solo`, gil.token);
    const state = got.body.state as EtatMessage['state'];
    expect(state.mapId).toBe('fortin');
    // Lot 7, étape 3 : une nouvelle run commence par la création du magicien.
    expect(state.survival).toMatchObject({ wave: 0, phase: 'setup', heroId: 'fenn' });
    // Sauvegarde automatique : l'état d'avant le combat n'est jamais gardé (pas de retour arrière).
    const next = { ...state, rev: state.rev + 3 };
    expect(
      (
        await api(`/api/parties/${code}/solo`, gil.token, 'PUT', {
          state: next,
          beforeCombat: state,
        })
      ).body.ok,
    ).toBe(true);
    expect((await api(`/api/parties/${code}/solo`, gil.token)).body.beforeCombat).toBeNull();
    // Une partie de campagne ne remplace pas une run.
    expect(
      (
        await api(`/api/parties/${code}/solo`, gil.token, 'PUT', {
          state: { ...next, rev: next.rev + 1, survival: null },
        })
      ).status,
    ).toBe(400);
    const point = await api(`/api/parties/${code}/points`, gil.token, 'POST', {
      name: 'Avant la vague',
      state: next,
      beforeCombat: null,
    });
    expect(point.status).toBe(400);
    const list = await api('/api/parties', gil.token);
    expect(list.body.parties).toMatchObject([
      { code, mode: 'survie', survival: { wave: 0, phase: 'setup', hero: null } },
    ]);
    // Étape 4 : la run se termine : son score entre au tableau, une seule fois, et elle reste finie.
    expect((await api(`/api/parties/${code}/score`, gil.token)).body.score).toBeNull();
    const run = next.survival;
    if (!run) throw new Error('run');
    const lost = {
      ...next,
      rev: next.rev + 5,
      survival: {
        ...run,
        wave: 6,
        phase: 'lost',
        kills: 31,
        xp: 520,
        lostReason: 'Le cœur du fortin est détruit.',
      },
    };
    expect(
      (await api(`/api/parties/${code}/solo`, gil.token, 'PUT', { state: lost })).body.ok,
    ).toBe(true);
    expect((await api(`/api/parties/${code}/score`, gil.token)).body.score).toEqual({
      rank: 1,
      total: 1,
      challenger: false,
    });
    const again = { ...lost, rev: lost.rev + 1, survival: { ...lost.survival, phase: 'prep' } };
    expect(
      (await api(`/api/parties/${code}/solo`, gil.token, 'PUT', { state: again })).status,
    ).toBe(400);
    const scores = await api('/api/scores', gil.token);
    expect(scores.body.scores).toMatchObject([
      { rank: 1, pseudo: 'Gil', wave: 6, won: false, kills: 31, xp: 520, mine: true },
    ]);
    // Étape E : défi du jour, puis victoire poursuivie en mode sans fin.
    const defi = (await api('/api/parties', gil.token, 'POST', { mode: 'survie', daily: true }))
      .body.code as string;
    const sd = (await api(`/api/parties/${defi}/solo`, gil.token)).body
      .state as EtatMessage['state'];
    expect(sd.survival?.daily).toBe(dailyDate());
    const put = (survival: object, rev: number) =>
      api(`/api/parties/${defi}/solo`, gil.token, 'PUT', {
        state: { ...sd, rev, survival: { ...sd.survival, daily: '1999-01-01', ...survival } },
      });
    const win = { wave: 10, phase: 'won', victory: true, xp: 1500 };
    expect((await put(win, 50)).body.ok).toBe(true);
    expect((await put({ ...win, phase: 'prep' }, 51)).status).toBe(400);
    expect((await put({ ...win, phase: 'prep', endless: true }, 52)).body.ok).toBe(true);
    expect(
      (await put({ ...win, phase: 'lost', wave: 13, xp: 2400, endless: true }, 60)).body.ok,
    ).toBe(true);
    const day = await api('/api/scores?defi=1', gil.token);
    expect(day.body.date).toBe(dailyDate());
    expect(day.body.scores).toMatchObject([{ rank: 1, pseudo: 'Gil', wave: 13, won: true }]);
    // Une victoire invraisemblable (vague 4) n'entre pas au tableau.
    const code2 = (await api('/api/parties', gil.token, 'POST', { mode: 'survie' })).body
      .code as string;
    await api(`/api/parties/${code2}/ouvrir`, gil.token, 'POST');
    const st2 = (await api(`/api/parties/${code2}/solo`, gil.token)).body
      .state as EtatMessage['state'];
    const fake = { ...st2, rev: st2.rev + 1, survival: { ...st2.survival, wave: 4, phase: 'won' } };
    await api(`/api/parties/${code2}/solo`, gil.token, 'PUT', { state: fake });
    expect((await api(`/api/parties/${code2}/score`, gil.token)).body.score).toBeNull();
    // Mode Challenger : son propre classement.
    const code3 = (await api('/api/parties', gil.token, 'POST', { mode: 'survie' })).body
      .code as string;
    const hard = {
      ...st2,
      rev: st2.rev + 2,
      survival: {
        ...st2.survival,
        wave: 3,
        phase: 'lost',
        settings: { light: 'night', fog: false, ruined: false, challenger: true },
      },
    };
    expect(
      (await api(`/api/parties/${code3}/solo`, gil.token, 'PUT', { state: hard })).body.ok,
    ).toBe(true);
    const table = await api('/api/scores?challenger=1', gil.token);
    expect(table.body.scores).toMatchObject([{ rank: 1, pseudo: 'Gil', wave: 3 }]);
    expect((await api('/api/scores', gil.token)).body.scores).toHaveLength(2);
  }, 30000);

  it('lot 6 en ligne : réaction en direct, point de sauvegarde rechargé pour tous', async () => {
    const eva = await register('Eva');
    const fred = await register('Fred');
    const code = (await api('/api/parties', eva.token, 'POST')).body.code as string;
    // Préparation : un gobelin quitte le contact de Kael, joué par Eva ; Kael doit répondre.
    const row = await store.getPartie(code);
    const data = row?.data as PartieData;
    const world = loadWorld();
    data.state = pendingReactionState(world, new PartieGame(world, structuredClone(data)));
    data.controllers = { kael: eva.id };
    await store.savePartie(code, data, [eva.id]);

    const e = await join(code, eva);
    const f = await join(code, fred);
    const init = last(e, 'init') as InitMessage;
    expect(init.state.pendingReaction?.question.title).toBe('Frappe réactive');
    // Fred ne répond pas pour Kael ; Eva répond non : le gobelin passe.
    f.room.send('intents', { intents: [{ type: 'react', creatureId: 'kael', use: true }] });
    await until(() => last(f, 'refus') !== undefined);
    e.room.send('intents', { intents: [{ type: 'react', creatureId: 'kael', use: false }] });
    await until(() => (last(f, 'etat') as EtatMessage | undefined)?.state.pendingReaction === null);
    expect((last(f, 'etat') as EtatMessage).by).toBe('Eva');

    // Un point pris en direct, puis rechargé par Fred : tout le monde revient en arrière.
    const point = await api(`/api/parties/${code}/points`, fred.token, 'POST', {
      name: 'Gobelin parti',
    });
    expect(point.body.ok).toBe(true);
    const rev = (last(e, 'etat') as EtatMessage).state.rev;
    await api(`/api/parties/${code}/points/${point.body.id}/charger`, fred.token, 'POST');
    await until(() => (last(e, 'info') as { message?: string } | undefined) !== undefined);
    expect((last(e, 'info') as { message: string }).message).toBe(
      'Fred recharge le point « Gobelin parti ».',
    );
    await until(() => (last(e, 'etat') as EtatMessage).state.rev > rev);
    expect((last(e, 'etat') as EtatMessage).reset).toBe(true);

    // Point (glissé directement en base) où une réaction attend : Kael est à Fred, qui est parti.
    // Personne ne peut répondre : le serveur applique la fiche sans attendre les 10 secondes.
    const id = await store.createPoint(code, 'Piège', eva.id, {
      state: data.state,
      beforeCombat: null,
    });
    e.room.send('rendre', { id: 'kael' });
    await until(() => (last(f, 'etat') as EtatMessage).controllers.kael === undefined);
    f.room.send('prendre', { id: 'kael' });
    await until(() => (last(e, 'etat') as EtatMessage).controllers.kael === fred.id);
    await f.room.leave();
    await api(`/api/parties/${code}/points/${id}/charger`, eva.token, 'POST');
    await until(() => !!(last(e, 'etat') as EtatMessage).state.pendingReaction);
    const t0 = Date.now();
    await until(() => (last(e, 'etat') as EtatMessage).state.pendingReaction === null, 4000);
    expect(Date.now() - t0).toBeLessThan(3000);
    const after = last(e, 'etat') as EtatMessage;
    expect(after.by).toBeNull();
    expect(after.state.log.some((l) => l.text.includes('Frappe réactive'))).toBe(true);
    await e.room.leave();
  }, 40000);
});
