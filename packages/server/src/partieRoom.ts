/**
 * Salle Colyseus « partie » : une par code de partie (le code sert d'identifiant de salle).
 * Le serveur est autoritaire : il reçoit des intentions, les valide avec applyIntent (via
 * PartieGame), puis diffuse le nouvel état et les événements à tous les joueurs connectés.
 * L'IA ennemie est jouée ici, avec un délai qui laisse aux navigateurs le temps d'animer.
 * Messages (client → serveur) : intents, prendre, rendre, recommencer.
 * Messages (serveur → client) : init, etat, membres, refus.
 */
import type { Client } from '@colyseus/core';
import { Room, ServerError } from '@colyseus/core';
import type { EtatMessage, GameEvent, InitMessage, MembresMessage } from '@jeu-iso/shared';
import type { PublicUser } from './accounts.ts';
import { context } from './context.ts';
import type { Outcome, PartieData } from './game.ts';
import { PartieGame, animationDelay } from './game.ts';

export const MAX_PLAYERS = 6;

export interface Member {
  sessionId: string;
  userId: number;
  pseudo: string;
}

export class PartieRoom extends Room {
  override maxClients = 24;
  override autoDispose = true;
  private game!: PartieGame;
  private code = '';
  private players: number[] = [];
  private readonly members = new Map<string, Member>();
  private saveTimer: { clear(): void } | null = null;
  private aiTimer: { clear(): void } | null = null;
  private deleted = false;

  /** Le jeton de session arrive avec la demande de connexion (client.auth.token). */
  static override async onAuth(token: string): Promise<PublicUser> {
    const user = await context().accounts.resume(token);
    if (!user) throw new ServerError(401, 'Connecte-toi pour jouer.');
    return user;
  }

  override async onCreate(options: { code?: string }): Promise<void> {
    const code = String(options.code ?? '').toUpperCase();
    const row = await context().store.getPartie(code);
    if (!row) throw new ServerError(404, 'Partie introuvable.');
    this.roomId = code;
    this.code = code;
    this.players = [...row.players];
    this.game = new PartieGame(context().world, row.data as PartieData);

    this.onMessage('intents', (client: Client, message: unknown) => {
      const m = this.members.get(client.sessionId);
      if (!m) return;
      const out = this.game.apply(
        m.userId,
        (message as { intents?: unknown } | null)?.intents,
        this.onlineUsers(),
      );
      this.after(out, m.pseudo, client);
    });
    this.onMessage('prendre', (client: Client, message: unknown) => {
      const m = this.members.get(client.sessionId);
      if (!m) return;
      const id = String((message as { id?: unknown } | null)?.id ?? '');
      this.after(this.game.claim(m.userId, id, this.onlineUsers()), null, client);
    });
    this.onMessage('rendre', (client: Client, message: unknown) => {
      const m = this.members.get(client.sessionId);
      if (!m) return;
      const id = String((message as { id?: unknown } | null)?.id ?? '');
      this.after(this.game.release(m.userId, id), null, client);
    });
    this.onMessage('recommencer', (client: Client) => {
      const m = this.members.get(client.sessionId);
      if (!m) return;
      this.after(this.game.restart(), m.pseudo, client);
    });
    this.scheduleAi(800);
  }

  override async onJoin(client: Client, _options: unknown, auth: PublicUser): Promise<void> {
    const newcomer = !this.players.includes(auth.id);
    if (newcomer) {
      if (this.players.length >= MAX_PLAYERS)
        throw new ServerError(403, 'Partie complète (6 joueurs).');
      this.players.push(auth.id);
    }
    this.game.data.names[String(auth.id)] = auth.pseudo;
    // Un nouveau joueur voit tout de suite la partie dans « Mes parties ».
    if (newcomer) await this.save();
    this.members.set(client.sessionId, {
      sessionId: client.sessionId,
      userId: auth.id,
      pseudo: auth.pseudo,
    });
    this.sendInit(client, auth.id);
    this.broadcast('membres', this.membres(), { except: client });
    this.scheduleSave();
  }

  private sendInit(client: Client, userId: number): void {
    const init: InitMessage = {
      ...this.etat([], null, false),
      ...this.membres(),
      code: this.code,
      me: userId,
    };
    client.send('init', init);
  }

  /** Connexion coupée sans le vouloir (wifi, mise en veille) : on garde la place une minute. */
  override onDrop(client: Client): void {
    this.allowReconnection(client, 60).catch(() => undefined);
  }

  /** De retour : il a pu manquer des messages, on renvoie tout l'état. */
  override onReconnect(client: Client): void {
    const m = this.members.get(client.sessionId);
    if (m) this.sendInit(client, m.userId);
  }

  override onLeave(client: Client): void {
    this.members.delete(client.sessionId);
    this.broadcast('membres', this.membres());
  }

  override async onDispose(): Promise<void> {
    this.saveTimer?.clear();
    this.aiTimer?.clear();
    await this.save();
  }

  private onlineUsers(): Set<number> {
    return new Set([...this.members.values()].map((m) => m.userId));
  }

  private membres(): MembresMessage {
    const seen = new Set<number>();
    const online: MembresMessage['online'] = [];
    for (const m of this.members.values()) {
      if (seen.has(m.userId)) continue;
      seen.add(m.userId);
      online.push({ userId: m.userId, pseudo: m.pseudo });
    }
    return { online };
  }

  private etat(events: GameEvent[], by: string | null, reset: boolean): EtatMessage {
    const d = this.game.data;
    return {
      state: d.state,
      events,
      by,
      reset,
      controllers: d.controllers,
      names: d.names,
      canRestart: d.beforeCombat !== null,
      talker: this.game.talker,
    };
  }

  /** Après une action : refus pour son auteur, sinon diffusion, sauvegarde et IA. */
  private after(out: Outcome, by: string | null, client?: Client): void {
    if (!out.ok && out.error && client) client.send('refus', { message: out.error });
    if (out.changed) {
      this.broadcast('etat', this.etat(out.events, by, !!out.reset));
      this.scheduleSave();
      this.scheduleAi(animationDelay(out.events));
    }
  }

  private scheduleAi(delay: number): void {
    this.aiTimer?.clear();
    if (!this.game.aiPending()) return;
    this.aiTimer = this.clock.setTimeout(() => {
      this.aiTimer = null;
      const out = this.game.aiStep();
      this.after(out, null);
    }, delay);
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = this.clock.setTimeout(() => {
      this.saveTimer = null;
      void this.save();
    }, 1500);
  }

  private async save(): Promise<void> {
    if (this.deleted) return;
    try {
      await context().store.savePartie(this.code, this.game.data, this.players);
    } catch (e) {
      console.error('[partie] sauvegarde impossible', this.code, (e as Error).message);
    }
  }

  /** Joueurs de la partie (comptes qui l'ont déjà rejointe). */
  playerIds(): number[] {
    return [...this.players];
  }

  /** Données à jour (plus récentes que la dernière sauvegarde). */
  liveData(): PartieData {
    return this.game.data;
  }

  /** Ferme la salle (partie supprimée) : prévient les joueurs, ne sauvegarde plus. */
  async close(message: string): Promise<void> {
    this.deleted = true;
    this.broadcast('ferme', { message });
    await this.disconnect();
  }

  /** Pour l'accueil : joueurs connectés en ce moment. */
  onlinePseudos(): string[] {
    return this.membres().online.map((m) => m.pseudo);
  }
}
