/**
 * Appels au serveur (routes HTTP JSON) et jeton de session gardé dans le navigateur.
 * En développement (Vite sur le port 5173), le serveur tourne à part sur le port 2567 ;
 * en production, le serveur distribue lui-même le jeu : même adresse.
 */
const TOKEN_KEY = 'jeuIso.jeton';

export function serverBase(): string {
  if (import.meta.env.DEV) return `${window.location.protocol}//${window.location.hostname}:2567`;
  return window.location.origin;
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Navigation privée stricte : on reste connecté jusqu'à la fermeture de l'onglet seulement.
  }
}

export interface PublicUser {
  id: number;
  pseudo: string;
  admin: boolean;
}

export type ApiResult<T> =
  ({ ok: true } & T) | { ok: false; error: string; needAuth?: boolean; offline?: boolean };

/** Appel JSON ; ne lève jamais d'erreur : { ok: false, error } en cas de problème. */
export async function api<T extends object = object>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    timeoutMs?: number;
    /** La requête survit à la fermeture de l'onglet (corps de moins de 64 ko). */
    keepalive?: boolean;
  } = {},
): Promise<ApiResult<T>> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), options.timeoutMs ?? 20000);
  const token = getToken();
  try {
    const r = await fetch(serverBase() + path, {
      method: options.method ?? 'GET',
      headers: {
        ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: ctrl.signal,
      keepalive: options.keepalive,
    });
    const type = r.headers.get('content-type') ?? '';
    if (!type.includes('application/json'))
      return { ok: false, error: 'Pas de serveur de jeu à cette adresse.', offline: true };
    return (await r.json()) as ApiResult<T>;
  } catch {
    return { ok: false, error: 'Le serveur ne répond pas.', offline: true };
  } finally {
    window.clearTimeout(timer);
  }
}

/** Lien d'invitation d'une partie. */
export function inviteLink(code: string): string {
  const url = new URL(window.location.href);
  url.search = `?partie=${code}`;
  url.hash = '';
  return url.toString();
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt('Copie ce lien :', text);
    return false;
  }
}
