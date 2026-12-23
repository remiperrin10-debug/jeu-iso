/**
 * Lot 6 : panneau « Sauvegardes ». En solo, la partie se sauvegarde toute seule sur le compte ;
 * en ligne, sur le serveur. Les points de sauvegarde sont des instantanés nommés : n'importe
 * quel joueur de la partie en crée un, et le recharger ramène toute la partie à ce moment
 * (pour tous les joueurs en ligne), après confirmation.
 */
import type Phaser from 'phaser';
import type { GameState } from '@jeu-iso/shared';
import { api } from '../net/api.ts';
import type { SoloSaver } from '../net/soloSaver.ts';
import type { Session } from '../session.ts';
import { button, h } from './gamePanels.ts';
import { ESCAPE, onEscape } from './escape.ts';

interface PointSummary {
  id: number;
  name: string;
  at: string;
  by: string;
}

const time = (d: Date): string =>
  d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

function when(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `${day} à ${time(d)}`;
}

export class SavesPanel {
  readonly button: HTMLElement;
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private readonly code: string;
  private readonly saver: SoloSaver | null;
  private readonly el: HTMLElement;
  private readonly status: HTMLElement;
  private readonly list: HTMLElement;
  private readonly name: HTMLInputElement;
  private readonly create: HTMLElement;
  private busy = false;

  constructor(session: Session, game: Phaser.Game, code: string, saver: SoloSaver | null) {
    this.session = session;
    this.game = game;
    this.code = code;
    this.saver = saver;
    this.button = button('Sauvegardes', () => this.toggle(), {
      title: 'Points de sauvegarde de la partie',
    });
    this.status = h('span', { class: 'gp-sub' });
    this.list = h('div', { class: 'sv-list' });
    this.name = h('input', {
      class: 'sv-name',
      maxlength: '40',
      placeholder: 'Nom du point',
    }) as HTMLInputElement;
    this.name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this.createPoint();
      e.stopPropagation();
    });
    this.create = button('Créer un point', () => void this.createPoint(), { primary: true });
    this.el = h(
      'div',
      { class: 'gp-panel gp-saves hidden' },
      h(
        'div',
        { class: 'gp-head' },
        h('span', { class: 'gp-title' }, 'Sauvegardes'),
        this.status,
        button('Fermer', () => this.toggle(false)),
      ),
      h(
        'div',
        { class: 'gp-body' },
        h(
          'p',
          { class: 'gp-hint' },
          saver
            ? 'La partie se sauvegarde toute seule sur ton compte. Un point de sauvegarde garde le moment présent : tu pourras y revenir.'
            : 'La partie se sauvegarde toute seule sur le serveur. Un point de sauvegarde garde le moment présent ; le recharger ramène toute la partie à ce moment, pour tous les joueurs.',
        ),
        h('div', { class: 'sv-new' }, this.name, this.create),
        this.list,
      ),
    );
    document.body.append(this.el);
    onEscape(ESCAPE.saves, () => {
      const open = !this.el.classList.contains('hidden');
      if (open) this.toggle(false);
      return open;
    });
    saver?.onStatus(() => this.renderStatus());
    session.subscribe(() => this.renderStatus());
    this.renderStatus();
  }

  private toast(message: string, kind: 'error' | 'info' = 'error'): void {
    this.game.events.emit('toast', message, kind);
  }

  toggle(open = this.el.classList.contains('hidden')): void {
    this.el.classList.toggle('hidden', !open);
    this.button.classList.toggle('on', open);
    if (open) {
      this.name.value = '';
      this.name.placeholder = `Point du ${when(new Date().toISOString())}`;
      void this.refresh();
    }
  }

  private renderStatus(): void {
    const waiting = !!this.session.state.pendingReaction;
    this.create.toggleAttribute('disabled', waiting || this.busy);
    this.create.title = waiting ? 'Attends la fin de la réaction en cours.' : '';
    const s = this.saver?.status;
    this.status.classList.toggle('sv-error', s?.kind === 'error');
    if (!s) this.status.textContent = 'Partie en ligne';
    else if (s.kind === 'saving') this.status.textContent = 'Sauvegarde…';
    else if (s.kind === 'saved') this.status.textContent = `Sauvegardée à ${time(s.at)}`;
    else this.status.textContent = `Non sauvegardée : ${s.message}`;
  }

  private async refresh(): Promise<void> {
    const r = await api<{ points: PointSummary[] }>(`/api/parties/${this.code}/points`);
    if (!r.ok) {
      this.list.replaceChildren(h('p', { class: 'gp-hint' }, r.error));
      return;
    }
    if (r.points.length === 0) {
      this.list.replaceChildren(h('p', { class: 'gp-hint' }, 'Aucun point de sauvegarde.'));
      return;
    }
    this.list.replaceChildren(
      ...r.points.map((p) =>
        h(
          'div',
          { class: 'sv-point' },
          h(
            'div',
            { class: 'sv-info' },
            h('b', {}, p.name),
            h('span', {}, `${when(p.at)}${this.saver ? '' : ` · par ${p.by}`}`),
          ),
          button('Recharger', () => void this.load(p)),
          button('Supprimer', () => void this.remove(p)),
        ),
      ),
    );
  }

  private async createPoint(): Promise<void> {
    if (this.busy) return;
    const name = this.name.value.trim() || this.name.placeholder;
    this.busy = true;
    this.renderStatus();
    const body = this.saver ? { name, ...this.saver.payload() } : { name };
    const rev = this.session.state.rev;
    const r = await api<{ id: number }>(`/api/parties/${this.code}/points`, {
      method: 'POST',
      body,
      timeoutMs: 30000,
    });
    this.busy = false;
    this.renderStatus();
    if (!r.ok) return this.toast(r.error);
    // En solo, le point devient aussi la sauvegarde courante.
    this.saver?.markSaved(rev);
    this.name.value = '';
    this.toast(`Point « ${name} » créé.`, 'info');
    void this.refresh();
  }

  private async load(p: PointSummary): Promise<void> {
    const text = this.saver
      ? `Recharger « ${p.name} » ? La partie revient à ce moment ; ce qui s’est passé depuis est perdu (crée un point avant si tu veux le garder).`
      : `Recharger « ${p.name} » ? Toute la partie revient à ce moment, pour tous les joueurs ; ce qui s’est passé depuis est perdu.`;
    if (!window.confirm(text)) return;
    const r = await api<{ state?: GameState; beforeCombat?: GameState | null }>(
      `/api/parties/${this.code}/points/${p.id}/charger`,
      { method: 'POST', timeoutMs: 30000 },
    );
    if (!r.ok) return this.toast(r.error);
    if (this.saver && r.state) {
      this.session.loadSaved(r.state, r.beforeCombat ?? null);
      this.saver.markSaved(r.state.rev);
      this.toast(`Point « ${p.name} » rechargé.`, 'info');
    }
    this.toggle(false);
  }

  private async remove(p: PointSummary): Promise<void> {
    if (!window.confirm(`Supprimer le point « ${p.name} » ? C’est définitif.`)) return;
    const r = await api(`/api/parties/${this.code}/points/${p.id}`, { method: 'DELETE' });
    if (!r.ok) return this.toast(r.error);
    void this.refresh();
  }
}
