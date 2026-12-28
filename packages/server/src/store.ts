/**
 * Stockage des comptes, des sessions et des parties.
 * - SqlStore : Postgres (Neon en production, PGlite dans les tests), schéma « jeu_iso ».
 * - MemoryStore : sans DATABASE_URL, tout reste en mémoire (perdu au redémarrage du serveur).
 * Les deux respectent le même contrat, vérifié par les mêmes tests.
 */
import { FIRST_UNLOCK_WAVE, compareRoad } from '@jeu-iso/shared';
import type { RoadScore } from '@jeu-iso/shared';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface UserRow {
  id: number;
  pseudo: string;
  passHash: string;
  isAdmin: boolean;
  createdAt: string;
  lastSeen: string;
}

/** Lot 7 : « survie » = run du mode survie, jouée dans le navigateur comme une partie solo. */
export type PartieMode = 'multi' | 'solo' | 'survie';

/** Parties jouées dans le navigateur et gardées sur le serveur (solo et survie). */
export function playedInBrowser(mode: PartieMode | undefined): boolean {
  return mode === 'solo' || mode === 'survie';
}

export interface PartieRow {
  code: string;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
  players: number[];
  /** Lot 6 : en ligne (salle Colyseus) ou solo (jouée dans le navigateur, sauvegardée ici). */
  mode: PartieMode;
  /** Données de la partie (voir game.ts), sérialisables en JSON. */
  data: unknown;
}

/** Lot 6 : point de sauvegarde d'une partie (sans ses données, pour les listes). */
export interface PointRow {
  id: number;
  code: string;
  name: string;
  createdBy: number | null;
  createdAt: string;
}

/** Points gardés par partie : au-delà, les plus anciens sont effacés. */
export const MAX_POINTS = 20;

export class DuplicateError extends Error {}

/** Lot 7, étape 4 : une run de survie terminée, pour le tableau des meilleurs scores. */
export interface NewScore {
  code: string;
  userId: number | null;
  pseudo: string;
  wave: number;
  won: boolean;
  reason: string | null;
  kills: number;
  xp: number;
  hero: unknown;
}

export interface ScoreRow extends NewScore {
  id: number;
  createdAt: string;
}

/**
 * Ordre du tableau : victoire, palier (Challenger), puis le score. Après une victoire, le score est
 * l'XP, que les malédictions multiplient ; avant, la vague atteinte puis l'XP. À égalité, la plus
 * ancienne run d'abord.
 */
export function compareScores(a: ScoreRow, b: ScoreRow): number {
  return (
    Number(b.won) - Number(a.won) ||
    tierOf(b) - tierOf(a) ||
    waveRank(b) - waveRank(a) ||
    b.xp - a.xp ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.id - b.id
  );
}

/** Rang d'un score : 1 + le nombre de scores strictement meilleurs (ex æquo au même rang). */
export function better(a: Pick<NewScore, 'won' | 'wave' | 'xp' | 'hero'>, b: typeof a): boolean {
  if (a.won !== b.won) return a.won;
  if (tierOf(a) !== tierOf(b)) return tierOf(a) > tierOf(b);
  return waveRank(a) !== waveRank(b) ? waveRank(a) > waveRank(b) : a.xp > b.xp;
}

/** La vague ne départage que les défaites : une victoire se juge à son XP. */
const waveRank = (x: Pick<NewScore, 'won' | 'wave'>): number => (x.won ? 0 : x.wave);

/** Palier Challenger d'un score : 1 pour les runs d'avant les paliers, 0 hors du mode. */
export function tierOf(x: Pick<NewScore, 'hero'>): number {
  if (!isChallengerScore(x)) return 0;
  const tier = (x.hero as { tier?: unknown }).tier;
  return typeof tier === 'number' ? tier : 1;
}

/** Le meilleur score de chaque joueur, dans l'ordre du tableau. */
export function bestPerPlayer(rows: readonly ScoreRow[]): ScoreRow[] {
  const seen = new Set<string>();
  return [...rows].sort(compareScores).filter((r) => {
    const who = `${r.userId ?? r.pseudo}`;
    if (seen.has(who)) return false;
    seen.add(who);
    return true;
  });
}

/** Run en mode Challenger : elle a son propre classement. */
export function isChallengerScore(x: Pick<NewScore, 'hero'>): boolean {
  return (x.hero as { challenger?: boolean } | null)?.challenger === true;
}

export interface Store {
  readonly kind: 'postgres' | 'memoire';
  init(): Promise<void>;
  /** Crée un compte ; le tout premier devient administrateur. DuplicateError si le pseudo existe. */
  createUser(pseudo: string, passHash: string): Promise<UserRow>;
  userByPseudo(pseudo: string): Promise<UserRow | null>;
  userById(id: number): Promise<UserRow | null>;
  touchUser(id: number): Promise<void>;
  setPassword(id: number, passHash: string): Promise<boolean>;
  setAdmin(id: number, admin: boolean): Promise<boolean>;
  listUsers(): Promise<UserRow[]>;
  createSession(tokenHash: string, userId: number, days: number): Promise<void>;
  /** Prolonge la session et renvoie son compte, ou null si elle a expiré ou n'existe pas. */
  resumeSession(tokenHash: string, days: number): Promise<number | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteSessionsOfUser(userId: number, exceptHash?: string): Promise<void>;
  createPartie(code: string, createdBy: number, data: unknown, mode?: PartieMode): Promise<boolean>;
  getPartie(code: string): Promise<PartieRow | null>;
  savePartie(code: string, data: unknown, players: number[]): Promise<void>;
  listPartiesOf(userId: number): Promise<PartieRow[]>;
  listAllParties(): Promise<PartieRow[]>;
  deletePartie(code: string): Promise<void>;
  deleteOldParties(days: number): Promise<number>;
  listPoints(code: string): Promise<PointRow[]>;
  getPoint(id: number): Promise<(PointRow & { data: unknown }) | null>;
  /** Crée un point et efface les plus anciens au-delà de MAX_POINTS ; renvoie son id. */
  createPoint(code: string, name: string, createdBy: number, data: unknown): Promise<number>;
  deletePoint(id: number): Promise<void>;
  /**
   * Lot 7, étape 4 : enregistre une run terminée ; false si elle l'est déjà. Une victoire poursuivie
   * en mode sans fin remplace son score quand il s'améliore.
   */
  addScore(score: NewScore): Promise<boolean>;
  /** Les meilleurs scores, dans l'ordre du tableau (celui du mode Challenger est à part). */
  listScores(limit: number, challenger?: boolean): Promise<ScoreRow[]>;
  /** Plus haut palier Challenger gagné par ce joueur (0 : aucun). */
  bestTier(userId: number): Promise<number>;
  /** Ce que ce joueur a déjà fait (ouverture des héros), et ses réponses « vesper:a ». */
  heroRecord(userId: number): Promise<StoredRecord>;
  addAnswer(userId: number, hero: string, variant: string): Promise<void>;
  /** Rogue Riders : une partie finie (une fois par graine et par joueur) ; faux si déjà connue. */
  addRoad(userId: number, pseudo: string, score: RoadScore): Promise<boolean>;
  /** Toutes les parties de Rogue Riders, ou celles d'un joueur. */
  listRoad(userId?: number): Promise<RoadRow[]>;
  /** Classement d'un défi du jour : le meilleur essai de chaque joueur. */
  listDaily(date: string, limit: number): Promise<ScoreRow[]>;
  /** Score d'une run, avec son rang et le nombre de runs classées (dans son tableau). */
  scoreOf(code: string): Promise<{ score: ScoreRow; rank: number; total: number } | null>;
}

export interface RoadRow extends RoadScore {
  userId: number;
  pseudo: string;
  createdAt: string;
}

/** Le classement de la Route : la meilleure partie de chaque joueur. */
export function roadTable(rows: readonly RoadRow[]): RoadRow[] {
  const seen = new Set<number>();
  return [...rows]
    .sort((a, b) => compareRoad(a, b) || a.createdAt.localeCompare(b.createdAt))
    .filter((r) => !seen.has(r.userId) && !!seen.add(r.userId));
}

export interface StoredRecord {
  /** Le boss de la vague 5 est tombé. */
  fifth: boolean;
  wins: number;
  answers: string[];
}

/** Run en mode Challenger, en SQL (faux pour les scores plus anciens). */
const CHALLENGER_SQL = `(coalesce(hero->>'challenger', 'false') = 'true')`;
/** La vague, qui ne départage que les défaites. */
const WAVE_SQL = `(CASE WHEN won THEN 0 ELSE wave END)`;
/** Palier d'un score, en SQL (0 hors du mode Challenger, 1 avant les paliers). */
const TIER_SQL = `(CASE WHEN ${CHALLENGER_SQL} THEN coalesce((hero->>'tier')::int, 1) ELSE 0 END)`;

const nowIso = (): string => new Date().toISOString();

// ---------------------------------------------------------------------------
// Mémoire

export class MemoryStore implements Store {
  readonly kind = 'memoire' as const;
  private users: UserRow[] = [];
  private sessions = new Map<string, { userId: number; expires: number }>();
  private parties = new Map<string, PartieRow>();
  private points: (PointRow & { data: unknown })[] = [];
  private nextPointId = 1;
  private nextId = 1;
  private scores: ScoreRow[] = [];

  async init(): Promise<void> {}

  async createUser(pseudo: string, passHash: string): Promise<UserRow> {
    if (this.users.some((u) => u.pseudo.toLowerCase() === pseudo.toLowerCase()))
      throw new DuplicateError(pseudo);
    const u: UserRow = {
      id: this.nextId++,
      pseudo,
      passHash,
      isAdmin: this.users.length === 0,
      createdAt: nowIso(),
      lastSeen: nowIso(),
    };
    this.users.push(u);
    return { ...u };
  }
  async userByPseudo(pseudo: string): Promise<UserRow | null> {
    const u = this.users.find((x) => x.pseudo.toLowerCase() === pseudo.toLowerCase());
    return u ? { ...u } : null;
  }
  async userById(id: number): Promise<UserRow | null> {
    const u = this.users.find((x) => x.id === id);
    return u ? { ...u } : null;
  }
  async touchUser(id: number): Promise<void> {
    const u = this.users.find((x) => x.id === id);
    if (u) u.lastSeen = nowIso();
  }
  async setPassword(id: number, passHash: string): Promise<boolean> {
    const u = this.users.find((x) => x.id === id);
    if (!u) return false;
    u.passHash = passHash;
    return true;
  }
  async setAdmin(id: number, admin: boolean): Promise<boolean> {
    const u = this.users.find((x) => x.id === id);
    if (!u) return false;
    u.isAdmin = admin;
    return true;
  }
  async listUsers(): Promise<UserRow[]> {
    return this.users.map((u) => ({ ...u })).sort((a, b) => a.pseudo.localeCompare(b.pseudo));
  }
  async createSession(tokenHash: string, userId: number, days: number): Promise<void> {
    this.sessions.set(tokenHash, { userId, expires: Date.now() + days * 86400e3 });
  }
  async resumeSession(tokenHash: string, days: number): Promise<number | null> {
    const s = this.sessions.get(tokenHash);
    if (!s || s.expires < Date.now()) return null;
    s.expires = Date.now() + days * 86400e3;
    return s.userId;
  }
  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }
  async deleteSessionsOfUser(userId: number, exceptHash?: string): Promise<void> {
    for (const [k, v] of this.sessions)
      if (v.userId === userId && k !== exceptHash) this.sessions.delete(k);
  }
  async createPartie(
    code: string,
    createdBy: number,
    data: unknown,
    mode: PartieMode = 'multi',
  ): Promise<boolean> {
    if (this.parties.has(code)) return false;
    const t = nowIso();
    this.parties.set(code, {
      code,
      createdBy,
      createdAt: t,
      updatedAt: t,
      players: [createdBy],
      mode,
      data,
    });
    return true;
  }
  async getPartie(code: string): Promise<PartieRow | null> {
    const p = this.parties.get(code);
    return p ? structuredClone(p) : null;
  }
  async savePartie(code: string, data: unknown, players: number[]): Promise<void> {
    const p = this.parties.get(code);
    if (!p) return;
    p.data = structuredClone(data);
    p.players = [...players];
    p.updatedAt = nowIso();
  }
  async listPartiesOf(userId: number): Promise<PartieRow[]> {
    return [...this.parties.values()]
      .filter((p) => p.players.includes(userId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => structuredClone(p));
  }
  async listAllParties(): Promise<PartieRow[]> {
    return [...this.parties.values()]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => structuredClone(p));
  }
  async deletePartie(code: string): Promise<void> {
    this.parties.delete(code);
    this.points = this.points.filter((p) => p.code !== code);
  }
  async deleteOldParties(days: number): Promise<number> {
    const limit = Date.now() - days * 86400e3;
    let n = 0;
    for (const [code, p] of this.parties)
      if (Date.parse(p.updatedAt) < limit) {
        await this.deletePartie(code);
        n += 1;
      }
    return n;
  }
  async listPoints(code: string): Promise<PointRow[]> {
    return this.points
      .filter((p) => p.code === code)
      .sort((a, b) => b.id - a.id)
      .map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        createdBy: p.createdBy,
        createdAt: p.createdAt,
      }));
  }
  async getPoint(id: number): Promise<(PointRow & { data: unknown }) | null> {
    const p = this.points.find((x) => x.id === id);
    return p ? structuredClone(p) : null;
  }
  async createPoint(code: string, name: string, createdBy: number, data: unknown): Promise<number> {
    const id = this.nextPointId++;
    this.points.push({
      id,
      code,
      name,
      createdBy,
      createdAt: nowIso(),
      data: structuredClone(data),
    });
    const mine = this.points.filter((p) => p.code === code).sort((a, b) => b.id - a.id);
    const drop = new Set(mine.slice(MAX_POINTS).map((p) => p.id));
    this.points = this.points.filter((p) => !drop.has(p.id));
    return id;
  }
  async deletePoint(id: number): Promise<void> {
    this.points = this.points.filter((p) => p.id !== id);
  }
  async addScore(score: NewScore): Promise<boolean> {
    const old = this.scores.find((x) => x.code === score.code);
    if (old) {
      if (!old.won || !score.won || !better(score, old)) return false;
      Object.assign(old, score);
      return true;
    }
    this.scores.push({ ...score, id: this.scores.length + 1, createdAt: nowIso() });
    return true;
  }
  async listDaily(date: string, limit: number): Promise<ScoreRow[]> {
    return bestPerPlayer(
      this.scores.filter((x) => (x.hero as { daily?: string } | null)?.daily === date),
    ).slice(0, limit);
  }
  async listScores(limit: number, challenger = false): Promise<ScoreRow[]> {
    return this.scores
      .filter((x) => isChallengerScore(x) === challenger)
      .sort(compareScores)
      .slice(0, limit);
  }
  async bestTier(userId: number): Promise<number> {
    return this.scores
      .filter((x) => x.userId === userId && x.won)
      .reduce((n, x) => Math.max(n, tierOf(x)), 0);
  }
  private answers = new Set<string>();
  async heroRecord(userId: number): Promise<StoredRecord> {
    const mine = this.scores.filter((x) => x.userId === userId);
    return {
      fifth: mine.some((x) => x.won || x.wave > FIRST_UNLOCK_WAVE),
      wins:
        mine.filter((x) => x.won).length +
        this.roads.filter((x) => x.userId === userId && x.won).length,
      answers: [...this.answers]
        .filter((x) => x.startsWith(`${userId}:`))
        .map((x) => x.slice(x.indexOf(':') + 1)),
    };
  }
  async addAnswer(userId: number, hero: string, variant: string): Promise<void> {
    this.answers.add(`${userId}:${hero}:${variant}`);
  }
  private roads: RoadRow[] = [];
  async addRoad(userId: number, pseudo: string, score: RoadScore): Promise<boolean> {
    if (this.roads.some((r) => r.userId === userId && r.seed === score.seed)) return false;
    this.roads.push({ ...score, userId, pseudo, createdAt: nowIso() });
    return true;
  }
  async listRoad(userId?: number): Promise<RoadRow[]> {
    return this.roads.filter((r) => userId === undefined || r.userId === userId);
  }
  async scoreOf(code: string): Promise<{ score: ScoreRow; rank: number; total: number } | null> {
    const score = this.scores.find((x) => x.code === code);
    if (!score) return null;
    const table = this.scores.filter((x) => isChallengerScore(x) === isChallengerScore(score));
    const rank = 1 + table.filter((x) => better(x, score)).length;
    return { score, rank, total: table.length };
  }
}

// ---------------------------------------------------------------------------
// Postgres

/** Ce dont SqlStore a besoin : pg.Pool en production, PGlite dans les tests. */
export interface Queryable {
  query(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null; affectedRows?: number }>;
  /** Plusieurs instructions SQL sans paramètres (migrations). */
  exec(sql: string): Promise<unknown>;
}

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

function iso(v: unknown): string {
  return v instanceof Date ? v.toISOString() : String(v);
}

function toUser(r: Record<string, unknown>): UserRow {
  return {
    id: Number(r.id),
    pseudo: String(r.pseudo),
    passHash: String(r.pass_hash),
    isAdmin: !!r.is_admin,
    createdAt: iso(r.created_at),
    lastSeen: iso(r.last_seen),
  };
}

function toPartie(r: Record<string, unknown>): PartieRow {
  const data = typeof r.data === 'string' ? (JSON.parse(r.data) as unknown) : r.data;
  return {
    code: String(r.code),
    createdBy: r.created_by === null || r.created_by === undefined ? null : Number(r.created_by),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    players: ((r.players as unknown[] | null) ?? []).map(Number),
    mode: r.mode === 'solo' || r.mode === 'survie' ? r.mode : 'multi',
    data,
  };
}

function toPoint(r: Record<string, unknown>): PointRow {
  return {
    id: Number(r.id),
    code: String(r.partie_code),
    name: String(r.name),
    createdBy: r.created_by === null || r.created_by === undefined ? null : Number(r.created_by),
    createdAt: iso(r.created_at),
  };
}

function toScore(r: Record<string, unknown>): ScoreRow {
  const hero = typeof r.hero === 'string' ? (JSON.parse(r.hero) as unknown) : (r.hero ?? null);
  return {
    id: Number(r.id),
    code: String(r.partie_code),
    userId: r.user_id === null || r.user_id === undefined ? null : Number(r.user_id),
    pseudo: String(r.pseudo),
    wave: Number(r.wave),
    won: !!r.won,
    reason: r.reason === null || r.reason === undefined ? null : String(r.reason),
    kills: Number(r.kills),
    xp: Number(r.xp),
    hero,
    createdAt: iso(r.created_at),
  };
}

function count(r: { rowCount?: number | null; affectedRows?: number }): number {
  return r.rowCount ?? r.affectedRows ?? 0;
}

export class SqlStore implements Store {
  readonly kind = 'postgres' as const;
  private readonly db: Queryable;

  constructor(db: Queryable) {
    this.db = db;
  }

  /** Migrations : un fichier SQL par étape dans migrations/, appliquées une seule fois, dans l'ordre. */
  async init(): Promise<void> {
    await this.db.exec(
      'CREATE SCHEMA IF NOT EXISTS jeu_iso; CREATE TABLE IF NOT EXISTS jeu_iso.schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());',
    );
    const done = new Set(
      (await this.db.query('SELECT name FROM jeu_iso.schema_migrations')).rows.map((r) =>
        String(r.name),
      ),
    );
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => /^\d+.*\.sql$/.test(f))
      .sort();
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8');
      await this.db.exec(
        `BEGIN; ${sql}; INSERT INTO jeu_iso.schema_migrations (name) VALUES ('${f.replace(/'/g, "''")}'); COMMIT;`,
      );
      console.log('[base] migration appliquée :', f);
    }
  }

  async createUser(pseudo: string, passHash: string): Promise<UserRow> {
    try {
      const r = await this.db.query(
        `INSERT INTO jeu_iso.users (pseudo, pass_hash, is_admin)
         VALUES ($1, $2, NOT EXISTS (SELECT 1 FROM jeu_iso.users)) RETURNING *`,
        [pseudo, passHash],
      );
      return toUser(r.rows[0] as Record<string, unknown>);
    } catch (e) {
      if ((e as { code?: string }).code === '23505') throw new DuplicateError(pseudo);
      throw e;
    }
  }
  async userByPseudo(pseudo: string): Promise<UserRow | null> {
    const r = await this.db.query('SELECT * FROM jeu_iso.users WHERE lower(pseudo) = lower($1)', [
      pseudo,
    ]);
    return r.rows[0] ? toUser(r.rows[0]) : null;
  }
  async userById(id: number): Promise<UserRow | null> {
    const r = await this.db.query('SELECT * FROM jeu_iso.users WHERE id = $1', [id]);
    return r.rows[0] ? toUser(r.rows[0]) : null;
  }
  async touchUser(id: number): Promise<void> {
    await this.db.query('UPDATE jeu_iso.users SET last_seen = now() WHERE id = $1', [id]);
  }
  async setPassword(id: number, passHash: string): Promise<boolean> {
    return (
      count(
        await this.db.query('UPDATE jeu_iso.users SET pass_hash = $2 WHERE id = $1', [
          id,
          passHash,
        ]),
      ) > 0
    );
  }
  async setAdmin(id: number, admin: boolean): Promise<boolean> {
    return (
      count(
        await this.db.query('UPDATE jeu_iso.users SET is_admin = $2 WHERE id = $1', [id, admin]),
      ) > 0
    );
  }
  async listUsers(): Promise<UserRow[]> {
    return (await this.db.query('SELECT * FROM jeu_iso.users ORDER BY lower(pseudo)')).rows.map(
      toUser,
    );
  }
  async createSession(tokenHash: string, userId: number, days: number): Promise<void> {
    await this.db.query(
      `INSERT INTO jeu_iso.sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
      [tokenHash, userId, days],
    );
  }
  async resumeSession(tokenHash: string, days: number): Promise<number | null> {
    const r = await this.db.query(
      `UPDATE jeu_iso.sessions SET expires_at = now() + make_interval(days => $2)
       WHERE token_hash = $1 AND expires_at > now() RETURNING user_id`,
      [tokenHash, days],
    );
    return r.rows[0] ? Number(r.rows[0].user_id) : null;
  }
  async deleteSession(tokenHash: string): Promise<void> {
    await this.db.query('DELETE FROM jeu_iso.sessions WHERE token_hash = $1', [tokenHash]);
  }
  async deleteSessionsOfUser(userId: number, exceptHash = ''): Promise<void> {
    await this.db.query('DELETE FROM jeu_iso.sessions WHERE user_id = $1 AND token_hash <> $2', [
      userId,
      exceptHash,
    ]);
  }
  async createPartie(
    code: string,
    createdBy: number,
    data: unknown,
    mode: PartieMode = 'multi',
  ): Promise<boolean> {
    const r = await this.db.query(
      `INSERT INTO jeu_iso.parties (code, created_by, players, data, mode) VALUES ($1, $2, ARRAY[$2]::bigint[], $3, $4)
       ON CONFLICT (code) DO NOTHING`,
      [code, createdBy, JSON.stringify(data), mode],
    );
    return count(r) > 0;
  }
  async getPartie(code: string): Promise<PartieRow | null> {
    const r = await this.db.query('SELECT * FROM jeu_iso.parties WHERE code = $1', [code]);
    return r.rows[0] ? toPartie(r.rows[0]) : null;
  }
  async savePartie(code: string, data: unknown, players: number[]): Promise<void> {
    await this.db.query(
      'UPDATE jeu_iso.parties SET data = $2, players = $3::bigint[], updated_at = now() WHERE code = $1',
      [code, JSON.stringify(data), players],
    );
  }
  async listPartiesOf(userId: number): Promise<PartieRow[]> {
    const r = await this.db.query(
      'SELECT * FROM jeu_iso.parties WHERE $1 = ANY(players) ORDER BY updated_at DESC LIMIT 50',
      [userId],
    );
    return r.rows.map(toPartie);
  }
  async listAllParties(): Promise<PartieRow[]> {
    return (
      await this.db.query('SELECT * FROM jeu_iso.parties ORDER BY updated_at DESC LIMIT 200')
    ).rows.map(toPartie);
  }
  async deletePartie(code: string): Promise<void> {
    await this.db.query('DELETE FROM jeu_iso.parties WHERE code = $1', [code]);
  }
  async deleteOldParties(days: number): Promise<number> {
    return count(
      await this.db.query(
        `DELETE FROM jeu_iso.parties WHERE updated_at < now() - make_interval(days => $1)`,
        [days],
      ),
    );
  }
  async listPoints(code: string): Promise<PointRow[]> {
    const r = await this.db.query(
      'SELECT id, partie_code, name, created_by, created_at FROM jeu_iso.points WHERE partie_code = $1 ORDER BY id DESC',
      [code],
    );
    return r.rows.map(toPoint);
  }
  async getPoint(id: number): Promise<(PointRow & { data: unknown }) | null> {
    const r = await this.db.query('SELECT * FROM jeu_iso.points WHERE id = $1', [id]);
    const row = r.rows[0];
    if (!row) return null;
    const data = typeof row.data === 'string' ? (JSON.parse(row.data) as unknown) : row.data;
    return { ...toPoint(row), data };
  }
  async createPoint(code: string, name: string, createdBy: number, data: unknown): Promise<number> {
    const r = await this.db.query(
      'INSERT INTO jeu_iso.points (partie_code, name, created_by, data) VALUES ($1, $2, $3, $4) RETURNING id',
      [code, name, createdBy, JSON.stringify(data)],
    );
    await this.db.query(
      `DELETE FROM jeu_iso.points WHERE partie_code = $1 AND id NOT IN
         (SELECT id FROM jeu_iso.points WHERE partie_code = $1 ORDER BY id DESC LIMIT $2)`,
      [code, MAX_POINTS],
    );
    return Number(r.rows[0]?.id);
  }
  async deletePoint(id: number): Promise<void> {
    await this.db.query('DELETE FROM jeu_iso.points WHERE id = $1', [id]);
  }
  async addScore(score: NewScore): Promise<boolean> {
    const r = await this.db.query(
      `INSERT INTO jeu_iso.scores (partie_code, user_id, pseudo, wave, won, reason, kills, xp, hero)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (partie_code) DO UPDATE
         SET wave = excluded.wave, reason = excluded.reason, kills = excluded.kills,
             xp = excluded.xp, hero = excluded.hero
         WHERE jeu_iso.scores.won AND excluded.won
           AND (excluded.wave, excluded.xp) > (jeu_iso.scores.wave, jeu_iso.scores.xp)
       RETURNING id`,
      [
        score.code,
        score.userId,
        score.pseudo,
        score.wave,
        score.won,
        score.reason,
        score.kills,
        score.xp,
        score.hero === undefined || score.hero === null ? null : JSON.stringify(score.hero),
      ],
    );
    return r.rows.length > 0;
  }
  async listDaily(date: string, limit: number): Promise<ScoreRow[]> {
    const r = await this.db.query(
      `SELECT DISTINCT ON (user_id, pseudo) * FROM jeu_iso.scores WHERE hero->>'daily' = $1
       ORDER BY user_id, pseudo, won DESC, ${WAVE_SQL} DESC, xp DESC, created_at ASC`,
      [date],
    );
    return bestPerPlayer(r.rows.map(toScore)).slice(0, limit);
  }
  async listScores(limit: number, challenger = false): Promise<ScoreRow[]> {
    const r = await this.db.query(
      `SELECT * FROM jeu_iso.scores WHERE ${CHALLENGER_SQL} = $2
       ORDER BY won DESC, ${TIER_SQL} DESC, ${WAVE_SQL} DESC, xp DESC, created_at ASC, id ASC LIMIT $1`,
      [limit, challenger],
    );
    return r.rows.map(toScore);
  }
  async bestTier(userId: number): Promise<number> {
    const r = await this.db.query(
      `SELECT max(${TIER_SQL}) AS tier FROM jeu_iso.scores WHERE user_id = $1 AND won`,
      [userId],
    );
    return Number(r.rows[0]?.tier ?? 0);
  }
  async heroRecord(userId: number): Promise<StoredRecord> {
    const r = await this.db.query(
      `SELECT count(*) FILTER (WHERE won) + (SELECT count(*) FROM jeu_iso.road_scores
                WHERE user_id = $1 AND won) AS wins, count(*) FILTER (WHERE won OR wave > $2) AS fifth
         FROM jeu_iso.scores WHERE user_id = $1`,
      [userId, FIRST_UNLOCK_WAVE],
    );
    const a = await this.db.query(
      'SELECT hero, variant FROM jeu_iso.hero_answers WHERE user_id = $1 ORDER BY hero, variant',
      [userId],
    );
    return {
      fifth: Number(r.rows[0]?.fifth ?? 0) > 0,
      wins: Number(r.rows[0]?.wins ?? 0),
      answers: a.rows.map((x) => `${String(x.hero)}:${String(x.variant)}`),
    };
  }
  async addAnswer(userId: number, hero: string, variant: string): Promise<void> {
    await this.db.query(
      'INSERT INTO jeu_iso.hero_answers (user_id, hero, variant) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [userId, hero, variant],
    );
  }
  async addRoad(userId: number, pseudo: string, score: RoadScore): Promise<boolean> {
    const { seed, won, ...rest } = score;
    const r = await this.db.query(
      `INSERT INTO jeu_iso.road_scores (user_id, seed, pseudo, won, data)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING user_id`,
      [userId, seed, pseudo, won, JSON.stringify(rest)],
    );
    return r.rows.length > 0;
  }
  async listRoad(userId?: number): Promise<RoadRow[]> {
    const r = await this.db.query(
      `SELECT * FROM jeu_iso.road_scores WHERE $1::bigint IS NULL OR user_id = $1
       ORDER BY created_at DESC LIMIT 5000`,
      [userId ?? null],
    );
    return r.rows.map((x) => ({
      ...(x.data as Omit<RoadScore, 'seed' | 'won'>),
      seed: Number(x.seed),
      won: x.won === true,
      userId: Number(x.user_id),
      pseudo: String(x.pseudo),
      createdAt: new Date(x.created_at as string).toISOString(),
    }));
  }
  async scoreOf(code: string): Promise<{ score: ScoreRow; rank: number; total: number } | null> {
    const r = await this.db.query('SELECT * FROM jeu_iso.scores WHERE partie_code = $1', [code]);
    const row = r.rows[0];
    if (!row) return null;
    const score = toScore(row);
    const n = await this.db.query(
      `SELECT
         (SELECT count(*) FROM jeu_iso.scores WHERE ${CHALLENGER_SQL} = $4) AS total,
         (SELECT count(*) FROM jeu_iso.scores
           WHERE ${CHALLENGER_SQL} = $4
             AND (won::int, ${TIER_SQL}, ${WAVE_SQL}, xp) > ($1::int, $5::int, $2::int, $3::int)) AS better`,
      [
        score.won ? 1 : 0,
        score.won ? 0 : score.wave,
        score.xp,
        isChallengerScore(score),
        tierOf(score),
      ],
    );
    return {
      score,
      rank: 1 + Number(n.rows[0]?.better ?? 0),
      total: Number(n.rows[0]?.total ?? 0),
    };
  }
}
