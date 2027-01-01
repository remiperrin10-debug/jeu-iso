/**
 * Routes HTTP (JSON) : comptes, liste et création des parties, administration.
 * Le jeton de session voyage dans l'en-tête « Authorization: Bearer … ».
 * Le même serveur distribue aussi le jeu (dossier dist produit par `npm run build`).
 */
import { dailyDate, isDailyDate } from '@jeu-iso/shared';
import { isSurvivalMap } from '@jeu-iso/shared';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { matchMaker } from '@colyseus/core';
import type { PublicUser } from './accounts.ts';
import { context, ROOT } from './context.ts';
import type { GameState } from '@jeu-iso/shared';
import {
  SECOND_HALF,
  WAVE_COUNT,
  cleanRoadScore,
  cleanTier,
  compareRoad,
  ROAD_SEASON,
  progressOf,
  kitById,
  upgradeState,
} from '@jeu-iso/shared';
import type { PartieData } from './game.ts';
import { newPartieData, newSurvivalData } from './game.ts';
import type { NewScore, PartieMode, PartieRow } from './store.ts';
import { better, isChallengerScore, roadTable, tierOf, playedInBrowser } from './store.ts';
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

/** Ce que le navigateur envoie et reçoit pour une partie solo ou un point de sauvegarde. */
interface Saved {
  state: GameState;
  beforeCombat: GameState | null;
}

/** Lot 6 : vérifie (et met à jour) un état envoyé par un navigateur ; null s'il est invalide. */
function checkState(x: unknown): GameState | null {
  if (typeof x !== 'object' || x === null) return null;
  const s = x as Partial<GameState>;
  if (!Array.isArray(s.creatures) || typeof s.mapId !== 'string') return null;
  if (!context().world.maps[s.mapId] || typeof s.rev !== 'number') return null;
  try {
    return { ...upgradeState(s as GameState, context().world), askReactions: true };
  } catch {
    return null;
  }
}

function checkSaved(x: unknown): Saved | null {
  const b = (x ?? {}) as { state?: unknown; beforeCombat?: unknown };
  const state = checkState(b.state);
  if (!state) return null;
  if (b.beforeCombat === null || b.beforeCombat === undefined) return { state, beforeCombat: null };
  const beforeCombat = checkState(b.beforeCombat);
  return beforeCombat ? { state, beforeCombat } : null;
}

/**
 * Lot 7, étape 4 : score d'une run terminée (victoire ou défaite), d'après l'état envoyé par le
 * navigateur. Hypothèse : la run se joue dans le navigateur, le serveur ne la rejoue pas ; il
 * vérifie seulement que les chiffres sont plausibles.
 */
function scoreOf(code: string, user: PublicUser, state: GameState): NewScore | null {
  const run = state.survival;
  if (!run || (run.phase !== 'won' && run.phase !== 'lost')) return null;
  // Une victoire poursuivie en mode sans fin reste une victoire.
  const won = run.phase === 'won' || run.victory === true;
  const int = (v: unknown, max: number): number | null =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : null;
  const wave = int(run.wave, won && run.endless ? 200 : WAVE_COUNT);
  const kills = int(run.kills, won ? 5000 : 500);
  const xp = int(run.xp, won ? 5_000_000 : 20000);
  if (wave === null || kills === null || xp === null || wave < 1) return null;
  if (won && wave < WAVE_COUNT) return null;
  // Un seul tableau pour toutes les cartes : le nom de la carte suit le score (colonne « hero »).
  const map = isSurvivalMap(String(run.mapId)) ? String(run.mapId) : 'fortin';
  const extra = {
    map,
    // La vague 20 repoussée : seconde victoire.
    ...(won && run.triumph === true && wave >= SECOND_HALF ? { triumph: true } : {}),
    ...(isDailyDate(run.daily) ? { daily: run.daily } : {}),
    ...(run.settings?.challenger === true
      ? { challenger: true, tier: cleanTier(run.settings.tier) }
      : {}),
  };
  const hero = run.hero
    ? {
        ...extra,
        name: cleanName(run.hero.name).slice(0, 24),
        ancestry: String(run.hero.ancestry).slice(0, 12),
        school: String(run.hero.school).slice(0, 12),
        ...(kitById(run.hero.kit) ? { kit: run.hero.kit } : {}),
        level: int(run.level, 20) ?? 3,
      }
    : extra;
  return {
    code,
    userId: user.id,
    pseudo: user.pseudo,
    wave,
    won,
    reason: won ? null : cleanName(run.lostReason ?? '').slice(0, 80) || null,
    kills,
    xp,
    hero,
  };
}

/** Lot 7 : la survie s'enregistre toute seule, sans retour en arrière. */
const NO_POINTS =
  'Pas de point de sauvegarde en mode survie : la run s’enregistre toute seule, sans retour en arrière.';

const cleanName = (x: unknown): string =>
  [...String(x ?? '')]
    .map((ch) => (ch.charCodeAt(0) < 32 ? ' ' : ch))
    .join('')
    .trim()
    .slice(0, 40);

/** Partie dont l'utilisateur est joueur (ou administrateur) ; sinon répond l'erreur et renvoie null. */
async function myPartie(
  req: express.Request & { user?: PublicUser },
  res: express.Response,
): Promise<PartieRow | null> {
  const user = req.user as PublicUser;
  const row = await context().store.getPartie(cleanCode(req.params.code));
  if (!row) {
    res.status(404).json({ ok: false, error: 'Partie introuvable.' });
    return null;
  }
  const live = liveRoom(row.code);
  const players = live ? live.playerIds() : row.players;
  if (!players.includes(user.id) && !user.admin) {
    res.status(403).json({ ok: false, error: 'Tu ne fais pas partie de cette partie.' });
    return null;
  }
  return row;
}

function summary(
  row: {
    code: string;
    updatedAt: string;
    players: number[];
    createdBy: number | null;
    mode?: PartieMode;
    data: unknown;
  },
  me: number,
) {
  const live = liveRoom(row.code);
  const d = live ? live.liveData() : (row.data as PartieData);
  const names = d.names ?? {};
  const party = d.state.creatures.filter((c) => c.side === 'party' && !c.summon);
  return {
    code: row.code,
    mode: row.mode ?? 'multi',
    at: row.updatedAt,
    mine: row.createdBy === me,
    players: (live ? live.playerIds() : row.players).map((id) => names[String(id)] ?? '?'),
    online: live ? live.onlinePseudos() : [],
    map: d.state.mapId,
    combat: d.state.combat
      ? { round: d.state.combat.round, outcome: d.state.combat.outcome }
      : null,
    // Lot 7 : où en est la run de survie.
    survival: d.state.survival
      ? {
          wave: d.state.survival.wave,
          phase: d.state.survival.phase,
          kills: d.state.survival.kills,
          xp: d.state.survival.xp,
          challenger: d.state.survival.settings?.challenger === true,
          // Lot 7, étape 3 : le magicien créé par le joueur.
          hero: d.state.survival.hero
            ? { name: d.state.survival.hero.name, level: d.state.survival.level ?? 3 }
            : null,
        }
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
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    if (req.method === 'OPTIONS') res.status(204).end();
    else next();
  });
  // Lot 6 : une partie solo (état complet) pèse plus lourd que les autres requêtes.
  app.use(
    ['/api/parties/:code/solo', '/api/parties/:code/points'],
    expressLib.json({ limit: '3mb' }),
  );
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
      const asked = (req.body as { mode?: unknown })?.mode;
      const mode: PartieMode = asked === 'solo' || asked === 'survie' ? asked : 'multi';
      // Étape E : défi du jour (essais illimités).
      const daily = mode === 'survie' && (req.body as { daily?: unknown })?.daily === true;
      const created = mine.filter((p) => p.createdBy === user.id);
      if (created.length >= 20) {
        // En survie, la plus ancienne run perdue laisse sa place (son score reste au tableau).
        const old =
          mode === 'survie'
            ? created
                .filter(
                  (p) =>
                    p.mode === 'survie' && (p.data as PartieData).state.survival?.phase === 'lost',
                )
                .at(-1)
            : undefined;
        if (!old)
          return res
            .status(400)
            .json({ ok: false, error: '20 parties créées au maximum : supprime-en une.' });
        await context().store.deletePartie(old.code);
      }
      const seed = crypto.randomInt(1, 1_000_000);
      // Lot 7 : une run du mode survie part du fortin, avec le magicien niveau 3.
      const data =
        mode === 'survie'
          ? newSurvivalData(context().world, seed, daily ? dailyDate() : undefined)
          : newPartieData(context().world, seed);
      data.names[String(user.id)] = user.pseudo;
      // En solo (et en survie), le joueur mène tous les héros.
      if (playedInBrowser(mode))
        for (const c of data.state.creatures)
          if (c.side === 'party') data.controllers[c.id] = user.id;
      for (let attempt = 0; attempt < 20; attempt++) {
        const code = newCode();
        if (await context().store.createPartie(code, user.id, data, mode))
          return res.json({ ok: true, code, mode });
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
      if (playedInBrowser(row.mode))
        return res.status(400).json({
          ok: false,
          error:
            row.mode === 'survie'
              ? 'C’est une run du mode survie : reprends-la depuis « Mes parties ».'
              : 'Cette partie se joue en solo : reprends-la depuis « Mes parties ».',
          solo: true,
        });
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

  // ---- lot 6 : parties solo (jouées dans le navigateur, gardées ici)
  app.get(
    '/api/parties/:code/solo',
    route('user', async (req, res) => {
      const row = await myPartie(req, res);
      if (!row) return;
      if (!playedInBrowser(row.mode))
        return res.status(400).json({ ok: false, error: 'Cette partie se joue en ligne.' });
      const d = row.data as PartieData;
      const saved = checkSaved({ state: d.state, beforeCombat: d.beforeCombat });
      if (!saved) return res.status(500).json({ ok: false, error: 'Sauvegarde illisible.' });
      res.json({ ok: true, code: row.code, ...saved });
    }),
  );
  app.put(
    '/api/parties/:code/solo',
    route('user', async (req, res) => {
      const row = await myPartie(req, res);
      if (!row) return;
      if (!playedInBrowser(row.mode))
        return res.status(400).json({ ok: false, error: 'Cette partie se joue en ligne.' });
      const saved = checkSaved(req.body);
      if (!saved) return res.status(400).json({ ok: false, error: 'Sauvegarde invalide.' });
      // Lot 7 : en survie, pas de retour en arrière : rien n'est gardé d'avant le combat.
      if (row.mode === 'survie') {
        if (!saved.state.survival)
          return res.status(400).json({ ok: false, error: 'Ce n’est pas une run de survie.' });
        saved.beforeCombat = null;
        // La date du défi est celle donnée par le serveur à la création.
        const date = (row.data as PartieData).state.survival?.daily;
        if (date) saved.state.survival.daily = date;
        else delete saved.state.survival.daily;
      }
      const d = row.data as PartieData;
      // Une sauvegarde plus ancienne arrivée en retard ne remplace pas la plus récente.
      if (saved.state.rev < d.state.rev) return res.json({ ok: true, stale: true });
      // Étape 4 : une run terminée le reste (son score est déjà au tableau).
      const ended = (p: string | undefined): boolean => p === 'won' || p === 'lost';
      if (
        row.mode === 'survie' &&
        ended(d.state.survival?.phase) &&
        saved.state.survival?.phase !== d.state.survival?.phase &&
        // Sauf une victoire que l'on poursuit en mode sans fin.
        !(d.state.survival?.phase === 'won' && saved.state.survival?.endless === true)
      )
        return res.status(400).json({ ok: false, error: 'Cette run est terminée.' });
      await context().store.savePartie(row.code, { ...d, ...saved }, row.players);
      // Étape 4 : run terminée : son score entre au tableau (une seule fois).
      if (row.mode === 'survie') {
        const score = scoreOf(row.code, req.user as PublicUser, saved.state);
        if (score) await context().store.addScore(score);
      }
      res.json({ ok: true });
    }),
  );

  // ---- lot 7, étape 4 : tableau des meilleurs scores du mode survie
  app.get(
    '/api/scores',
    route('user', async (req, res) => {
      const me = (req.user as PublicUser).id;
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
      // Étape E : ?defi=1 : le classement du jour (un essai par joueur, le meilleur).
      const daily = req.query.defi ? dailyDate() : null;
      const rows = daily
        ? await context().store.listDaily(daily, limit)
        : // ?challenger=1 : le classement du mode Challenger, à part.
          await context().store.listScores(limit, !!req.query.challenger);
      let rank = 0;
      const scores = rows.map((r, i) => {
        const prev = rows[i - 1];
        if (!prev || better(prev, r)) rank = i + 1;
        return {
          rank,
          pseudo: r.pseudo,
          wave: r.wave,
          won: r.won,
          reason: r.reason,
          kills: r.kills,
          xp: r.xp,
          at: r.createdAt,
          map: (r.hero as { map?: string } | null)?.map ?? 'fortin',
          daily: (r.hero as { daily?: string } | null)?.daily ?? null,
          tier: tierOf(r),
          triumph: (r.hero as { triumph?: boolean } | null)?.triumph === true,
          mine: r.userId === me,
        };
      });
      res.json({ ok: true, scores, ...(daily ? { date: daily } : {}) });
    }),
  );
  // Paliers du mode Challenger : le plus haut gagné par ce joueur.
  app.get(
    '/api/palier',
    route('user', async (req, res) => {
      res.json({ ok: true, won: await context().store.bestTier((req.user as PublicUser).id) });
    }),
  );
  // Héros ouverts, et réponses à la question de leur victoire.
  app.get(
    '/api/heros',
    route('user', async (req, res) => {
      const record = await context().store.heroRecord((req.user as PublicUser).id);
      res.json({ ok: true, ...record });
    }),
  );
  app.post(
    '/api/heros',
    route('user', async (req, res) => {
      const b = (req.body ?? {}) as { hero?: unknown; variant?: unknown };
      const kit = kitById(String(b.hero));
      const variant = String(b.variant);
      if (!kit || !kit.variants.some((v) => v.id === variant)) {
        res.status(400).json({ ok: false, error: 'Réponse inconnue.' });
        return;
      }
      await context().store.addAnswer((req.user as PublicUser).id, kit.id, variant);
      res.json({ ok: true });
    }),
  );
  // Rogue Riders : le classement, et ce que ce joueur a déjà battu.
  app.get(
    '/api/route',
    route('user', async (req, res) => {
      const me = (req.user as PublicUser).id;
      const rows = await context().store.listRoad();
      const mine = await context().store.listRoad(me);
      const season = mine
        .filter((r) => r.season === ROAD_SEASON)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const table = roadTable(rows).slice(0, 20);
      let rank = 0;
      res.json({
        ok: true,
        scores: table.map((r, i) => {
          const prev = table[i - 1];
          if (!prev || compareRoad(prev, r) !== 0) rank = i + 1;
          return { ...r, userId: undefined, seed: undefined, rank, mine: r.userId === me };
        }),
        record: {
          // Remis à zéro le 1er janvier 2027 : seules comptent les parties de cette saison.
          ...progressOf(season),
          winners: season.flatMap((r) => (r.won ? [r.kit ?? 'custom'] : [])),
        },
      });
    }),
  );
  app.post(
    '/api/route',
    route('user', async (req, res) => {
      const score = cleanRoadScore(req.body);
      if (!score) {
        res.status(400).json({ ok: false, error: 'Partie illisible.' });
        return;
      }
      const me = req.user as PublicUser;
      await context().store.addRoad(me.id, me.pseudo, score);
      const table = roadTable(await context().store.listRoad());
      const at = table.findIndex((r) => r.userId === me.id);
      res.json({ ok: true, rank: at + 1, total: table.length });
    }),
  );
  app.get(
    '/api/parties/:code/score',
    route('user', async (req, res) => {
      const row = await myPartie(req, res);
      if (!row) return;
      const s = await context().store.scoreOf(row.code);
      res.json({
        ok: true,
        score: s ? { rank: s.rank, total: s.total, challenger: isChallengerScore(s.score) } : null,
      });
    }),
  );

  // ---- lot 6 : points de sauvegarde (solo et en ligne)
  app.get(
    '/api/parties/:code/points',
    route('user', async (req, res) => {
      const row = await myPartie(req, res);
      if (!row) return;
      const live = liveRoom(row.code);
      const names = (live ? live.liveData() : (row.data as PartieData)).names ?? {};
      const points = await context().store.listPoints(row.code);
      res.json({
        ok: true,
        points: points.map((p) => ({
          id: p.id,
          name: p.name,
          at: p.createdAt,
          by: p.createdBy === null ? '?' : (names[String(p.createdBy)] ?? '?'),
        })),
      });
    }),
  );
  app.post(
    '/api/parties/:code/points',
    route('user', async (req, res) => {
      const user = req.user as PublicUser;
      const row = await myPartie(req, res);
      if (!row) return;
      if (row.mode === 'survie') return res.status(400).json({ ok: false, error: NO_POINTS });
      const body = (req.body ?? {}) as { name?: unknown; state?: unknown; beforeCombat?: unknown };
      const name = cleanName(body.name);
      if (!name) return res.status(400).json({ ok: false, error: 'Donne un nom au point.' });
      let saved: Saved;
      if (row.mode === 'solo') {
        // Le navigateur envoie l'état du moment : il devient aussi la sauvegarde courante.
        const s = checkSaved(body);
        if (!s) return res.status(400).json({ ok: false, error: 'Sauvegarde invalide.' });
        saved = s;
        await context().store.savePartie(
          row.code,
          { ...(row.data as PartieData), ...s },
          row.players,
        );
      } else {
        const live = liveRoom(row.code);
        const d = row.data as PartieData;
        saved = live ? live.snapshot() : { state: d.state, beforeCombat: d.beforeCombat };
      }
      if (saved.state.pendingReaction)
        return res
          .status(400)
          .json({ ok: false, error: 'Attends la fin de la réaction en cours pour sauvegarder.' });
      const id = await context().store.createPoint(row.code, name, user.id, saved);
      console.log(`[points] ${row.code} : point ${id} par ${user.pseudo}`);
      res.json({ ok: true, id });
    }),
  );
  app.post(
    '/api/parties/:code/points/:id/charger',
    route('user', async (req, res) => {
      const user = req.user as PublicUser;
      const row = await myPartie(req, res);
      if (!row) return;
      if (row.mode === 'survie') return res.status(400).json({ ok: false, error: NO_POINTS });
      const point = await context().store.getPoint(Number(req.params.id));
      if (!point || point.code !== row.code)
        return res.status(404).json({ ok: false, error: 'Point de sauvegarde introuvable.' });
      const saved = checkSaved(point.data);
      if (!saved) return res.status(500).json({ ok: false, error: 'Point illisible.' });
      const live = row.mode === 'multi' ? liveRoom(row.code) : undefined;
      if (live) {
        live.loadPoint(saved, user.pseudo, point.name);
        return res.json({ ok: true });
      }
      // Partie fermée (ou solo) : on remplace la sauvegarde courante.
      const d = row.data as PartieData;
      const next: Saved = {
        state: { ...saved.state, rev: d.state.rev + 1 },
        beforeCombat: saved.beforeCombat,
      };
      await context().store.savePartie(row.code, { ...d, ...next, talker: null }, row.players);
      console.log(`[points] ${row.code} : point ${point.id} rechargé par ${user.pseudo}`);
      res.json({ ok: true, ...(row.mode === 'solo' ? next : {}) });
    }),
  );
  app.delete(
    '/api/parties/:code/points/:id',
    route('user', async (req, res) => {
      const row = await myPartie(req, res);
      if (!row) return;
      const point = await context().store.getPoint(Number(req.params.id));
      if (!point || point.code !== row.code)
        return res.status(404).json({ ok: false, error: 'Point de sauvegarde introuvable.' });
      await context().store.deletePoint(point.id);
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
    // La page d'accueil n'est jamais gardée en mémoire : elle nomme les fichiers de la version en
    // ligne. Une heure de cache servait l'ancien jeu après une mise à jour. Les cartes non plus :
    // le navigateur et le serveur doivent jouer sur la même.
    app.use(
      expressLib.static(DIST_DIR, {
        index: 'index.html',
        maxAge: '1h',
        setHeaders: (res, file) => {
          if (/\.(html|tmj)$/.test(file)) res.setHeader('Cache-Control', 'no-cache');
        },
      }),
    );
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
