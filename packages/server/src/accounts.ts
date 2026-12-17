/**
 * Comptes joueurs — repris d'Epic Table : pseudo + mot de passe, sessions, administration.
 * Mots de passe : scrypt (intégré à Node) avec sel aléatoire ; jetons de session : seule leur
 * empreinte SHA-256 est gardée. Limites anti-essais en rafale en mémoire.
 * Le tout premier compte devient administrateur (il peut réinitialiser les mots de passe oubliés).
 */
import crypto from 'node:crypto';
import type { Store, UserRow } from './store.ts';
import { DuplicateError } from './store.ts';

export const SESSION_DAYS = 60;
const SCRYPT = { N: 16384, r: 8, p: 1, len: 64 };

export interface PublicUser {
  id: number;
  pseudo: string;
  admin: boolean;
}

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

// ------------------------------------------------------------------ mots de passe

function scrypt(pw: string, salt: Buffer, o = SCRYPT): Promise<Buffer> {
  return new Promise((res, rej) =>
    crypto.scrypt(pw, salt, o.len, { N: o.N, r: o.r, p: o.p, maxmem: 64 * 1024 * 1024 }, (e, k) =>
      e ? rej(e) : res(k),
    ),
  );
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const k = await scrypt(pw, salt);
  return [
    'scrypt',
    SCRYPT.N,
    SCRYPT.r,
    SCRYPT.p,
    salt.toString('base64'),
    k.toString('base64'),
  ].join('$');
}

export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, N, r, p, salt, hash] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64');
  const k = await scrypt(pw, Buffer.from(salt, 'base64'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
    len: want.length,
  });
  return k.length === want.length && crypto.timingSafeEqual(k, want);
}

export const sha = (t: string): string => crypto.createHash('sha256').update(t).digest('hex');

// ------------------------------------------------------------------ limites anti-essais en rafale

const hits = new Map<string, number[]>();
export function limited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  return arr.length > max;
}
export function resetLimits(): void {
  hits.clear();
}
setInterval(() => {
  const now = Date.now();
  for (const [k, a] of hits) if (!a.some((t) => now - t < 3600e3)) hits.delete(k);
}, 600e3).unref();

// ------------------------------------------------------------------ règles de pseudo et de mot de passe

export function cleanPseudo(s: unknown): string {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pseudoError(p: string): string | null {
  if (p.length < 2 || p.length > 20) return 'Le pseudo fait de 2 à 20 caractères.';
  if (!/^[\p{L}\p{N} _'.-]+$/u.test(p))
    return "Pseudo : lettres, chiffres, espaces et - _ ' . seulement.";
  return null;
}

export function passwordError(pw: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < 6) return 'Le mot de passe fait au moins 6 caractères.';
  if (pw.length > 128) return 'Mot de passe trop long (128 caractères maximum).';
  return null;
}

const pub = (u: UserRow): PublicUser => ({ id: u.id, pseudo: u.pseudo, admin: u.isAdmin });

// ------------------------------------------------------------------ service

export class Accounts {
  private readonly store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  private async newSession(userId: number): Promise<string> {
    const token = crypto.randomBytes(32).toString('base64url');
    await this.store.createSession(sha(token), userId, SESSION_DAYS);
    return token;
  }

  async register(
    pseudoIn: unknown,
    password: unknown,
    ip: string,
  ): Promise<Result<{ user: PublicUser; token: string }>> {
    const pseudo = cleanPseudo(pseudoIn);
    const err = pseudoError(pseudo) ?? passwordError(password);
    if (err) return { ok: false, error: err };
    if (limited(`reg:${ip}`, 8, 3600e3))
      return {
        ok: false,
        error: 'Trop de comptes créés depuis cette connexion. Réessaie dans une heure.',
      };
    try {
      const u = await this.store.createUser(pseudo, await hashPassword(password as string));
      return { ok: true, user: pub(u), token: await this.newSession(u.id) };
    } catch (e) {
      if (e instanceof DuplicateError) return { ok: false, error: 'Ce pseudo est déjà pris.' };
      throw e;
    }
  }

  async login(
    pseudoIn: unknown,
    password: unknown,
    ip: string,
  ): Promise<Result<{ user: PublicUser; token: string }>> {
    const pseudo = cleanPseudo(pseudoIn);
    if (limited(`ip:${ip}`, 20, 900e3) || limited(`ps:${pseudo.toLowerCase()}`, 8, 900e3))
      return { ok: false, error: "Trop d'essais. Patiente 15 minutes avant de réessayer." };
    const u = await this.store.userByPseudo(pseudo);
    // Même temps de calcul si le pseudo n'existe pas (on ne révèle pas quels pseudos existent).
    const ok = u
      ? await checkPassword(String(password ?? ''), u.passHash)
      : (await hashPassword('x'), false);
    if (!u || !ok) return { ok: false, error: 'Pseudo ou mot de passe incorrect.' };
    await this.store.touchUser(u.id);
    return { ok: true, user: pub(u), token: await this.newSession(u.id) };
  }

  /** Compte d'un jeton de session (prolongé à chaque usage), ou null. */
  async resume(token: unknown): Promise<PublicUser | null> {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    const id = await this.store.resumeSession(sha(token), SESSION_DAYS);
    if (id === null) return null;
    await this.store.touchUser(id);
    const u = await this.store.userById(id);
    return u ? pub(u) : null;
  }

  async logout(token: unknown): Promise<void> {
    if (typeof token === 'string') await this.store.deleteSession(sha(token));
  }

  async changePassword(
    userId: number,
    oldPw: unknown,
    newPw: unknown,
    keepToken: string,
  ): Promise<Result<object>> {
    const err = passwordError(newPw);
    if (err) return { ok: false, error: err };
    if (limited(`pw:${userId}`, 8, 900e3))
      return { ok: false, error: "Trop d'essais. Patiente 15 minutes." };
    const u = await this.store.userById(userId);
    if (!u || !(await checkPassword(String(oldPw ?? ''), u.passHash)))
      return { ok: false, error: 'Mot de passe actuel incorrect.' };
    await this.store.setPassword(userId, await hashPassword(newPw as string));
    // Déconnecte les autres appareils.
    await this.store.deleteSessionsOfUser(userId, sha(keepToken));
    return { ok: true };
  }

  // ---------------------------------------------------------------- administration

  async isAdmin(userId: number): Promise<boolean> {
    return !!(await this.store.userById(userId))?.isAdmin;
  }

  async adminUsers(): Promise<
    { id: number; pseudo: string; admin: boolean; created: string; seen: string }[]
  > {
    return (await this.store.listUsers()).map((u) => ({
      id: u.id,
      pseudo: u.pseudo,
      admin: u.isAdmin,
      created: u.createdAt,
      seen: u.lastSeen,
    }));
  }

  async adminReset(userId: number, newPw: unknown): Promise<Result<{ pseudo: string }>> {
    const err = passwordError(newPw);
    if (err) return { ok: false, error: err };
    const u = await this.store.userById(userId);
    if (!u) return { ok: false, error: 'Compte introuvable.' };
    await this.store.setPassword(userId, await hashPassword(newPw as string));
    await this.store.deleteSessionsOfUser(userId);
    return { ok: true, pseudo: u.pseudo };
  }

  async adminRole(
    userId: number,
    admin: boolean,
    byId: number,
  ): Promise<Result<{ pseudo: string }>> {
    if (userId === byId && !admin)
      return { ok: false, error: "Tu ne peux pas te retirer toi-même le rôle d'administrateur." };
    const u = await this.store.userById(userId);
    if (!u) return { ok: false, error: 'Compte introuvable.' };
    await this.store.setAdmin(userId, admin);
    return { ok: true, pseudo: u.pseudo };
  }
}
