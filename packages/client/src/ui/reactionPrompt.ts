/**
 * Réactions en direct : quand un héros peut réagir (Frappe réactive, Blocage au bouclier,
 * Esquive agile…), la partie s'arrête et son joueur répond Oui ou Non dans les 10 secondes.
 * Sans réponse, la case de la fiche du héros décide : en solo c'est ce navigateur qui répond,
 * en ligne c'est le serveur. Les autres joueurs voient seulement que le héros réfléchit.
 * Raccourcis : O (oui), N (non).
 */
import type Phaser from 'phaser';
import type { GameState, PendingReaction } from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { button, h } from './gamePanels.ts';

/** Temps laissé pour répondre (le serveur attend la même durée, plus une petite marge). */
export const REACTION_SECONDS = 10;

export class ReactionPrompt {
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private readonly el: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly left: HTMLElement;
  private key = '';
  private startedAt = 0;
  private answered = false;
  private timer = 0;

  constructor(session: Session, game: Phaser.Game) {
    this.session = session;
    this.game = game;
    this.bar = h('div', { class: 'rp-bar' });
    this.left = h('span', { class: 'rp-left' });
    this.el = h('div', { class: 'gp-panel rp hidden', role: 'alertdialog' });
    document.body.append(this.el);
    session.subscribe(() => this.refresh());
    session.onMembers(() => this.refresh());
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.refresh();
  }

  private get state(): GameState {
    return this.session.state;
  }

  private pending(): PendingReaction | null {
    return this.state.pendingReaction ?? null;
  }

  private refresh(): void {
    const p = this.pending();
    if (!p) {
      this.key = '';
      this.el.classList.add('hidden');
      window.clearInterval(this.timer);
      this.timer = 0;
      return;
    }
    // Une même action peut poser plusieurs questions à la suite (deux héros au contact).
    const key = `${p.before.rev}|${p.answers.length}|${p.question.creatureId}`;
    if (key !== this.key) {
      this.key = key;
      this.startedAt = performance.now();
      this.answered = false;
      window.clearInterval(this.timer);
      this.timer = window.setInterval(() => this.tick(), 100);
    }
    this.render(p);
    this.tick();
  }

  private render(p: PendingReaction): void {
    const q = p.question;
    const hero = this.state.creatures.find((c) => c.id === q.creatureId);
    const name = hero?.name ?? q.creatureId;
    const mine = this.session.answersReaction();
    const byDefault = q.defaultYes ? 'oui' : 'non';
    const children: (HTMLElement | null)[] = [
      h(
        'div',
        { class: 'gp-head' },
        h('span', { class: 'gp-title' }, `${q.title} ?`),
        h('span', { class: 'gp-sub' }, name),
        this.left,
      ),
      h('div', { class: 'rp-text' }, q.text),
      h('div', { class: 'rp-track' }, this.bar),
    ];
    if (mine) {
      const yes = button(
        q.defaultYes ? 'Oui (O) · par défaut' : 'Oui (O)',
        () => this.answer(true),
        {
          primary: q.defaultYes,
        },
      );
      const no = button(
        q.defaultYes ? 'Non (N)' : 'Non (N) · par défaut',
        () => this.answer(false),
        {
          primary: !q.defaultYes,
        },
      );
      if (this.answered) {
        yes.setAttribute('disabled', '');
        no.setAttribute('disabled', '');
      }
      children.push(
        h('div', { class: 'gp-foot' }, yes, no),
        h(
          'div',
          { class: 'rp-hint' },
          // Lot 9 : points d'héroïsme : la case de la fiche dit seulement s'il faut proposer.
          q.reaction === 'heroPoint'
            ? `Sans réponse : ${byDefault}. Ne plus proposer : case de la fiche de ${name} (C).`
            : `Sans réponse : ${byDefault} (case ${q.defaultYes ? 'cochée' : 'décochée'} sur la fiche de ${name}).`,
        ),
      );
    } else {
      const owner = this.session.controllerOf(q.creatureId);
      children.push(
        h(
          'div',
          { class: 'rp-hint' },
          `${owner ? `${owner.pseudo} décide pour ${name}` : `${name} réfléchit`}… sans réponse : ${byDefault}.`,
        ),
      );
    }
    this.el.replaceChildren(...children.filter((c): c is HTMLElement => !!c));
    this.el.classList.remove('hidden');
  }

  private tick(): void {
    const p = this.pending();
    if (!p) return;
    const elapsed = (performance.now() - this.startedAt) / 1000;
    const left = Math.max(0, REACTION_SECONDS - elapsed);
    this.bar.style.width = `${(left / REACTION_SECONDS) * 100}%`;
    this.left.textContent = left > 0 ? `${Math.ceil(left)} s` : '…';
    // En solo, personne d'autre ne répondra : la case de la fiche s'applique ici.
    if (left <= 0 && !this.session.online && !this.answered) this.answer(p.question.defaultYes);
  }

  private answer(use: boolean): void {
    const p = this.pending();
    if (!p || this.answered || !this.session.answersReaction()) return;
    this.answered = true;
    const err = this.session.act({ type: 'react', creatureId: p.question.creatureId, use });
    if (err) {
      this.answered = false;
      this.game.events.emit('toast', err, 'error');
    }
    if (this.pending()) this.render(p);
  }

  private onKey(e: KeyboardEvent): void {
    const p = this.pending();
    if (!p || this.answered || !this.session.answersReaction()) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    let use: boolean | null = null;
    if (e.code === 'KeyO') use = true;
    else if (e.code === 'KeyN') use = false;
    if (use === null) return;
    e.preventDefault();
    this.answer(use);
  }
}
