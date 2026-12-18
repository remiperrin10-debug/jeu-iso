/**
 * Lot 7, étape 2 : bandeau du mode survie (vague, cœur du fortin, ennemis vaincus), bouton
 * « Lancer la vague » entre deux vagues, et fenêtre de fin de run (défaite ou victoire).
 * La run s'enregistre toute seule (SoloSaver), sans point de sauvegarde ni retour en arrière.
 */
import type Phaser from 'phaser';
import type { GameState } from '@jeu-iso/shared';
import { WAVE_COUNT, templateOf, waveDef } from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { button, h } from './gamePanels.ts';

export interface SurvivalLinks {
  /** Nouvelle run (sur le compte) ; absent hors ligne. */
  newRun?: () => void;
  /** Retour à l'accueil. */
  home: () => void;
}

export class SurvivalPanel {
  private readonly session: Session;
  private readonly bar: HTMLElement;
  private readonly info: HTMLElement;
  private readonly next: HTMLElement;
  private readonly end: HTMLElement;
  private readonly links: SurvivalLinks;
  private busy = false;
  private shownEnd = '';

  constructor(session: Session, game: Phaser.Game, links: SurvivalLinks) {
    this.session = session;
    this.links = links;
    this.info = h('div', { class: 'sv-run-info' });
    this.next = h('div', { class: 'sv-run-next' });
    this.bar = h('div', { class: 'sv-run' }, this.info, this.next);
    this.end = h('div', { class: 'gp-panel sv-run-end hidden' });
    document.body.append(this.bar, this.end);
    session.subscribe(() => this.refresh());
    // Pendant les animations, on ne lance pas la vague suivante.
    game.events.on('combat-busy', (b: boolean) => {
      this.busy = b;
      this.refresh();
    });
    this.refresh();
  }

  private refresh(): void {
    const s = this.session.state;
    const run = s.survival;
    if (!run) {
      this.bar.classList.add('hidden');
      return;
    }
    this.bar.classList.remove('hidden');
    this.bar.classList.toggle('in-combat', !!s.combat);
    const heart = s.creatures.find((c) => c.id === run.heartId);
    const heartMax = heart ? templateOf(this.session.world, heart).hpMax : 0;
    const wave =
      run.phase === 'fight'
        ? `Vague ${run.wave}/${WAVE_COUNT} — ${waveDef(run.wave).name}`
        : run.phase === 'lost'
          ? `Run perdue à la vague ${run.wave}/${WAVE_COUNT}`
          : run.phase === 'won'
            ? `Les ${WAVE_COUNT} vagues sont repoussées !`
            : run.wave === 0
              ? `Survie — ${WAVE_COUNT} vagues à repousser`
              : `Vague ${run.wave}/${WAVE_COUNT} repoussée`;
    this.info.replaceChildren(
      h('b', {}, wave),
      ` · Cœur du fortin : ${heart && !heart.dead ? heart.hp : 0}/${heartMax} PV · Ennemis vaincus : ${run.kills} · XP : ${run.xp}`,
    );
    this.next.replaceChildren();
    if (run.phase === 'prep' && !s.combat) {
      const n = run.wave + 1;
      const def = waveDef(n);
      this.next.append(
        h(
          'span',
          { class: 'gp-sub' },
          `Prochaine : ${def.name}${n === WAVE_COUNT ? ' (le chef)' : ''}, par ${def.sides} côté${def.sides > 1 ? 's' : ''}. Préparez vos sorts (C : fiche) et placez-vous.`,
        ),
        button(`Lancer la vague ${n}`, () => this.launch(), {
          primary: true,
          disabled: this.busy ? 'Attendez la fin des animations.' : false,
        }),
      );
    }
    this.showEnd(s);
  }

  private launch(): void {
    const r = this.session.dispatch([{ type: 'nextWave' }]);
    if (r.rejected[0]) console.warn(r.rejected[0]);
  }

  /** Fenêtre de fin de run, une seule fois par issue. */
  private showEnd(s: GameState): void {
    const run = s.survival;
    if (!run || (run.phase !== 'lost' && run.phase !== 'won')) {
      this.end.classList.add('hidden');
      this.shownEnd = '';
      return;
    }
    const key = `${run.phase}-${run.wave}`;
    if (this.shownEnd === key) return;
    this.shownEnd = key;
    const won = run.phase === 'won';
    this.end.replaceChildren(
      h(
        'div',
        { class: 'gp-head' },
        h('span', { class: 'gp-title' }, won ? 'Le fortin a tenu !' : 'Le fortin est tombé'),
      ),
      h(
        'div',
        { class: 'gp-body' },
        h(
          'p',
          {},
          won
            ? `Les ${WAVE_COUNT} vagues sont repoussées et le chef de guerre est vaincu.`
            : `${run.lostReason ?? 'Défaite.'} Vague atteinte : ${run.wave}/${WAVE_COUNT}.`,
        ),
        h('p', {}, `Ennemis vaincus : ${run.kills} · XP gagnés : ${run.xp}.`),
        h(
          'p',
          { class: 'gp-hint' },
          'Pas de retour en arrière en mode survie : cette run est terminée. Le tableau des meilleurs scores arrivera à l’étape 4.',
        ),
        h(
          'div',
          { class: 'sv-run-buttons' },
          this.links.newRun
            ? button('Nouvelle run', () => this.links.newRun?.(), { primary: true })
            : null,
          button('Accueil', () => this.links.home()),
          button('Voir le fortin', () => this.end.classList.add('hidden')),
        ),
      ),
    );
    // Laisser le temps de voir le coup final.
    window.setTimeout(() => {
      if (this.shownEnd === key) this.end.classList.remove('hidden');
    }, 1500);
  }
}
