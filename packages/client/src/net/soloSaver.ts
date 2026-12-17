/**
 * Lot 6 : sauvegarde automatique d'une partie solo sur le compte du joueur. Le jeu tourne dans
 * le navigateur ; après chaque changement (1,5 s de calme), l'état part au serveur. En quittant
 * l'onglet, un dernier envoi est tenté.
 */
import type { GameState } from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { api } from './api.ts';

const DEBOUNCE_MS = 1500;
const RETRY_MS = 10_000;
/** Taille maximale d'un envoi qui survit à la fermeture de l'onglet (limite des navigateurs). */
const KEEPALIVE_MAX = 60_000;

export type SaveStatus =
  { kind: 'saved'; at: Date } | { kind: 'saving' } | { kind: 'error'; message: string };

export class SoloSaver {
  readonly code: string;
  private readonly session: Session;
  private savedRev: number;
  private timer = 0;
  private saving = false;
  private again = false;
  private lastError = '';
  status: SaveStatus = { kind: 'saved', at: new Date() };
  private readonly listeners: (() => void)[] = [];

  constructor(session: Session, code: string) {
    this.session = session;
    this.code = code;
    this.savedRev = session.state.rev;
    session.subscribe((state) => {
      if (state.rev !== this.savedRev) this.schedule(DEBOUNCE_MS);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.flush(true);
    });
    window.addEventListener('pagehide', () => void this.flush(true));
    window.addEventListener('beforeunload', (e) => {
      if (!this.dirty) return;
      const big = JSON.stringify(this.payload()).length >= KEEPALIVE_MAX;
      void this.flush(true);
      // Trop gros pour partir après la fermeture : le navigateur demande de confirmer le départ,
      // ce qui laisse au dernier envoi le temps d'arriver.
      if (big) e.preventDefault();
    });
  }

  get dirty(): boolean {
    return this.session.state.rev !== this.savedRev;
  }

  onStatus(listener: () => void): void {
    this.listeners.push(listener);
  }

  private setStatus(s: SaveStatus): void {
    this.status = s;
    for (const l of [...this.listeners]) l();
  }

  /** L'état de ce numéro est déjà enregistré sur le serveur (point créé ou rechargé). */
  markSaved(rev: number): void {
    this.savedRev = rev;
    this.setStatus({ kind: 'saved', at: new Date() });
  }

  /** Ce qu'enregistre la sauvegarde (et un point de sauvegarde solo). */
  payload(): { state: GameState; beforeCombat: GameState | null } {
    return { state: this.session.state, beforeCombat: this.session.beforeCombatState };
  }

  private schedule(ms: number): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(false), ms);
  }

  async flush(leaving: boolean): Promise<void> {
    if (!this.dirty) return;
    if (this.saving) {
      this.again = true;
      return;
    }
    window.clearTimeout(this.timer);
    this.saving = true;
    this.setStatus({ kind: 'saving' });
    const body = this.payload();
    const rev = body.state.rev;
    const size = leaving ? JSON.stringify(body).length : Infinity;
    const r = await api(`/api/parties/${this.code}/solo`, {
      method: 'PUT',
      body,
      keepalive: size < KEEPALIVE_MAX,
      timeoutMs: 30000,
    });
    this.saving = false;
    if (r.ok) {
      this.savedRev = Math.max(this.savedRev, rev);
      this.lastError = '';
      this.setStatus({ kind: 'saved', at: new Date() });
      if (this.again || this.dirty) {
        this.again = false;
        this.schedule(DEBOUNCE_MS);
      }
      return;
    }
    const message = r.needAuth
      ? 'session expirée : reconnecte-toi pour sauvegarder'
      : `${r.error} Nouvel essai dans 10 s.`;
    this.setStatus({ kind: 'error', message });
    // Un seul message à l'écran par panne, pas un à chaque essai.
    if (message !== this.lastError) this.session.notice(`Sauvegarde impossible : ${message}`);
    this.lastError = message;
    this.again = false;
    if (!r.needAuth) this.schedule(RETRY_MS);
  }
}
