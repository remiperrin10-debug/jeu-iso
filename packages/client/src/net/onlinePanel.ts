/**
 * En jeu, partie en ligne : petit cadre en haut à droite (code, lien d'invitation, « Quitter »,
 * joueurs connectés) et bandeau d'alerte quand la connexion est coupée.
 */
import type { Room } from '@colyseus/sdk';
import '../lobby/lobby.css';
import type { Session } from '../session.ts';
import { copyText, inviteLink } from './api.ts';

export class OnlinePanel {
  private readonly session: Session;
  private readonly panel: HTMLElement;
  private readonly who: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly bannerText: HTMLElement;
  private readonly bannerButton: HTMLButtonElement;
  private quitting = false;

  constructor(session: Session, room: Room, code: string) {
    this.session = session;
    this.panel = document.createElement('div');
    this.panel.className = 'net-panel';
    const top = document.createElement('div');
    top.className = 'row';
    const label = document.createElement('span');
    const b = document.createElement('b');
    b.textContent = code;
    label.append('Partie ', b);
    const invite = this.button('Inviter', 'Copier le lien d’invitation', () => {
      void copyText(inviteLink(code)).then((ok) => {
        if (ok) this.session.notice('Lien d’invitation copié : envoie-le à tes amis.', 'info');
      });
    });
    const quit = this.button('Quitter', 'Revenir à l’accueil (la partie reste sauvegardée)', () => {
      void this.quit(room);
    });
    top.append(label, invite, quit);
    this.who = document.createElement('div');
    this.who.className = 'who';
    this.panel.append(top, this.who);

    this.banner = document.createElement('div');
    this.banner.className = 'net-banner hidden';
    this.bannerText = document.createElement('span');
    this.bannerButton = document.createElement('button');
    this.bannerButton.type = 'button';
    this.bannerButton.textContent = 'Reprendre la partie';
    this.bannerButton.addEventListener('click', () => window.location.reload());
    this.banner.append(this.bannerText, this.bannerButton);
    document.body.append(this.panel, this.banner);

    session.onMembers(() => this.refresh());
    this.refresh();

    room.onDrop(() => this.alert('Connexion perdue… reconnexion en cours', false));
    room.onReconnect(() => this.banner.classList.add('hidden'));
    room.onLeave(() => {
      if (!this.quitting) this.alert('Connexion au serveur perdue.', true);
    });
    room.onMessage('ferme', (m: { message: string }) => {
      this.quitting = true;
      this.alert(m.message, false);
      window.setTimeout(() => void this.quit(null), 2500);
    });
  }

  private button(text: string, title: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  private alert(text: string, withButton: boolean): void {
    this.bannerText.textContent = text;
    this.bannerButton.classList.toggle('hidden', !withButton);
    this.banner.classList.remove('hidden');
  }

  private refresh(): void {
    this.who.replaceChildren();
    for (const m of this.session.onlineMembers) {
      const item = document.createElement('span');
      const dot = document.createElement('span');
      dot.className = 'dot';
      item.append(dot, m.userId === this.session.me ? `${m.pseudo} (toi)` : m.pseudo);
      this.who.append(item);
    }
  }

  /** Départ voulu : on prévient le serveur (les autres le voient partir tout de suite). */
  private async quit(room: Room | null): Promise<void> {
    this.quitting = true;
    if (room) {
      const timeout = new Promise((r) => window.setTimeout(r, 1500));
      await Promise.race([room.leave(true), timeout]).catch(() => undefined);
    }
    const url = new URL(window.location.href);
    url.search = '';
    window.location.href = url.toString();
  }
}
