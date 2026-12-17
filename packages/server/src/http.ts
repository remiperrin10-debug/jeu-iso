/**
 * Routes HTTP (JSON) : comptes, liste et création des parties, administration.
 * Le jeton de session voyage dans l'en-tête « Authorization: Bearer … ».
 * Le même serveur distribue aussi le jeu (dossier dist produit par `npm run build`).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { matchMaker } from '@colyseus/core';
import type { PublicUser } from './accounts.ts';
import { context, ROOT } from './context.ts';
import type { PartieData } from './game.ts';
import { newPartieData } from './game.ts';
import { MAX_PLAYERS, PartieRoom } from './partieRoom.ts';

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const DIST_DIR = path.join(ROOT, 'dist');

function newCode(): string {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)];
  return s;
}

const cleanCode = (c: unknown): string =>
  String(c ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);

function bearer(req: express.Request): string {
  const h = req.headers.authorization ?? '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}

type AuthedRequest = express.Request & { user?: PublicUser; token?: string };
type Handler = (req: AuthedRequest, res: express.Response) => Promise<unknown>;

/** Enveloppe : erreurs serveur propres, compte obligatoire si demandé, administrateur si demandé. */
function route(need: 'public' | 'user' | 'admin', fn: Handler): express.RequestHandler {
  return (req, res) => {
    void (async () => {
      try {
        const r = req as AuthedRequest;
        if (need !== 'public') {
          const token = bearer(req);
          const user = await context().accounts.resume(token);
          if (!user)
            return res
              .status(401)
              .json({ ok: false, error: 'Connecte-toi d’abord.', needAuth: true });
          if (need === 'admin' && !user.admin)
            return res.status(403).json({ ok: false, error: 'Réservé aux administrateurs.' });
          r.user = user;
          r.token = token;
        }
        await fn(r, res);
      } catch (e) {
        console.error(
          '[http]',
          req.method,
          req.path,
          (e as { code?: string }).code ?? (e as Error).message,
        );
        if (!res.headersSent)
          res
            .status(500)
            .json({ ok: false, error: 'Erreur du serveur, réessaie dans un instant.' });
      }
    })();
  };
}

/** Salle vivante d'une partie (sur ce processus), ou undefined. */
function liveRoom(code: string): PartieRoom | undefined {
  const r = matchMaker.getLocalRoomById(code) as unknown;
  return r instanceof PartieRoom ? r : undefined;
}

/** Ouvre la salle d'une partie sauvegardée si personne n'y est (un seul essai à la fois). */
const opening = new Map<string, Promise<void>>();
async function ensureRoom(code: string): Promise<void> {
  if (liveRoom(code)) return;
  let p = opening.get(code);
  if (!p) {
    p = matchMaker
      .createRoom('partie', { code })
      .then(() => undefined)
      .finally(() => opening.delete(code));
    opening.set(code, p);
  }
  await p;
}

function summary(
  row: {
    code: string;
    updatedAt: string;
    players: number[];
    createdBy: number | null;
    data: unknown;
  },
  me: number,
) {
  const live = liveRoom(row.code);
  const d = live ? live.liveData() : (row.data as PartieData);
  const names = d.names ?? {};
  const party = d.state.creatures.filter((c) => c.side === 'party');
  return {
    code: row.code,
    at: row.updatedAt,
    mine: row.createdBy === me,
    players: (live ? live.playerIds() : row.players).map((id) => names[String(id)] ?? '?'),
    online: live ? live.onlinePseudos() : [],
    map: d.state.mapId,
    combat: d.state.combat
      ? { round: d.state.combat.round, outcome: d.state.combat.outcome }
      : null,
    myCharacters: party.filter((c) => d.controllers[c.id] === me).map((c) => c.name),
    free: party.filter((c) => d.controllers[c.id] === undefined).length,
  };
}

export function configureHttp(app: express.Application, expressLib: typeof express): void {
  app.set('trust proxy', true);
  // Le jeton voyage dans un en-tête (pas de cookie) : on peut autoriser toute origine, ce qui
  // permet le développement local (Vite sur le port 5173, serveur sur le port 2567).
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE');
    if (req.method === 'OPTIONS') res.status(204).end();
    else next();
  });
  app.use('/api', expressLib.json({ limit: '32kb' }));
  const ipOf = (req: express.Request): string => String(req.ip ?? '');

  app.get('/health', (_req, res) => {
    res.json({ ok: true, base: context().store.kind });
  });
  app.get('/api/info', (_req, res) => {
    res.json({ ok: true, base: context().store.kind });
  });

  // ---- comptes
  app.post(
    '/api/auth/inscription',
    route('public', async (req, res) => {
      const b = (req.body ?? {}) as { pseudo?: unknown; password?: unknown };
      const r = await context().accounts.register(b.pseudo, b.password, ipOf(req));
      res.status(r.ok ? 200 : 400).json(r);
    }),
  );
  app.post(
    '/api/auth/connexion',
    route('public', async (req, res) => {
      const b = (req.body ?? {}) as { pseudo?: unknown; password?: unknown };
      const r = await context().accounts.login(b.pseudo, b.password, ipOf(req));
      res.status(r.ok ? 200 : 400).json(r);
    }),
  );
  app.post(
    '/api/auth/deconnexion',
    route('public', async (req, res) => {
      await context().accounts.logout(bearer(req));
      res.json({ ok: true });
    }),
  );
  app.get(
    '/api/auth/moi',
    route('user', async (req, res) => {
      res.json({ ok: true, user: req.user, base: context().store.kind });
    }),
  );
  app.post(
    '/api/auth/mot-de-passe',
    route('user', async (req, res) => {
      const b = (req.body ?? {}) as { old?: unknown; new?: unknown };
      const user = req.user as PublicUser;
      const r = await context().accounts.changePassword(user.id, b.old, b.new, req.token ?? '');
      res.status(r.ok ? 200 : 400).json(r);
    }),
  );

  // ---- parties
  app.get(
    '/api/parties',
    route('user', async (req, res) => {
      const me = (req.user as PublicUser).id;
      const rows = await context().store.listPartiesOf(me);
      res.json({ ok: true, parties: rows.map((r) => summary(r, me)) });
    }),
  );
  app.post(
    '/api/parties',
    route('user', async (req, res) => {
      const user = req.user as PublicUser;
      const mine = await context().store.listPartiesOf(user.id);
      if (mine.filter((p) => p.createdBy === user.id).length >= 20)
        return res
          .status(400)
          .json({ ok: false, error: '20 parties créées au maximum : supprime-en une.' });
      const data = newPartieData(context().world, crypto.randomInt(1, 1_000_000));
      data.names[String(user.id)] = user.pseudo;
      for (let attempt = 0; attempt < 20; attempt++) {
        const code = newCode();
        if (await context().store.createPartie(code, user.id, data))
          return res.json({ ok: true, code });
      }
      res.status(500).json({ ok: false, error: 'Impossible de trouver un code libre, réessaie.' });
    }),
  );
  app.post(
    '/api/parties/:code/ouvrir',
    route('user', async (req, res) => {
      const user = req.user as PublicUser;
      const code = cleanCode(req.params.code);
      const row = await context().store.getPartie(code);
      if (!row)
        return res
          .status(404)
          .json({ ok: false, error: 'Partie introuvable (code erroné, ou partie supprimée).' });
      const live = liveRoom(code);
      const players = live ? live.playerIds() : row.players;
      if (!players.includes(user.id) && players.length >= MAX_PLAYERS)
        return res.status(403).json({ ok: false, error: 'Partie complète (6 joueurs).' });
      await ensureRoom(code);
      res.json({ ok: true, code });
    }),
  );
  app.delete(
    '/api/parties/:code',
    route('user', async (req, res) => {
      const user = req.user as PublicUser;
      const code = cleanCode(req.params.code);
      const row = await context().store.getPartie(code);
      if (!row) return res.status(404).json({ ok: false, error: 'Partie introuvable.' });
      const others = row.players.filter((id) => id !== user.id);
      if (!user.admin && (!row.players.includes(user.id) || others.length > 0))
        return res.status(403).json({
          ok: false,
          error: 'Tu ne peux supprimer que tes parties sans autre joueur.',
        });
      const live = liveRoom(code);
      if (live) await live.close('La partie a été supprimée.');
      await context().store.deletePartie(code);
      console.log(`[parties] ${code} supprimée par ${user.pseudo}`);
      res.json({ ok: true });
    }),
  );

  // ---- administration
  app.get(
    '/api/admin/comptes',
    route('admin', async (_req, res) => {
      res.json({ ok: true, users: await context().accounts.adminUsers() });
    }),
  );
  app.post(
    '/api/admin/comptes/:id/mot-de-passe',
    route('admin', async (req, res) => {
      const r = await context().accounts.adminReset(
        Number(req.params.id),
        (req.body as { password?: unknown })?.password,
      );
      res.status(r.ok ? 200 : 400).json(r);
    }),
  );
  app.post(
    '/api/admin/comptes/:id/role',
    route('admin', async (req, res) => {
      const r = await context().accounts.adminRole(
        Number(req.params.id),
        !!(req.body as { admin?: unknown })?.admin,
        (req.user as PublicUser).id,
      );
      res.status(r.ok ? 200 : 400).json(r);
    }),
  );
  app.get(
    '/api/admin/parties',
    route('admin', async (req, res) => {
      const me = (req.user as PublicUser).id;
      res.json({
        ok: true,
        parties: (await context().store.listAllParties()).map((r) => summary(r, me)),
      });
    }),
  );
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Route inconnue.' });
  });

  // ---- le jeu (fichiers produits par `npm run build`)
  if (fs.existsSync(DIST_DIR)) {
    app.use(expressLib.static(DIST_DIR, { index: 'index.html', maxAge: '1h' }));
    app.get(/^\/(?!api\/|matchmake\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.type('text/plain').send('Serveur Jeu iso : lancez « npm run build » pour servir le jeu.');
    });
  }
}
