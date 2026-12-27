/**
 * Pendant les tours de l'ordinateur : vitesse (×1, ×2, ×4, touche V) et « Passer » (touche F), qui
 * joue tout d'un coup jusqu'au prochain héros. En ligne, c'est le serveur qui donne le rythme.
 */
import { awaitsOrder } from '@jeu-iso/shared';
import type Phaser from 'phaser';
import type { Session } from '../session.ts';
import type { Settings } from '../settings.ts';
import { changeSettings, onSettings, settings } from '../settings.ts';
import { button, h } from './gamePanels.ts';

export const SPEEDS: readonly Settings['speed'][] = [1, 2, 4];

export class SpeedBar {
  private readonly session: Session;
  private readonly el = h('div', { class: 'sb hidden' });

  constructor(session: Session, game: Phaser.Game) {
    this.session = session;
    const skip = (): void => {
      if (this.active()) game.events.emit('skip-turns');
    };
    const choices = SPEEDS.map((n) => {
      const b = button(`×${n}`, () => changeSettings({ speed: n }), {
        title: `Tours des autres ${n === 1 ? 'à vitesse normale' : `${n} fois plus vite`} (V : changer)`,
      });
      return { n, b };
    });
    this.el.append(
      ...choices.map((c) => c.b),
      button('Passer ▸▸ (F)', skip, { title: 'Jouer d’un coup jusqu’au tour de votre héros' }),
    );
    const mark = (): void => {
      for (const c of choices) c.b.classList.toggle('on', settings().speed === c.n);
    };
    mark();
    onSettings(mark);
    document.body.append(this.el);
    session.subscribe(() => this.refresh());
    window.addEventListener('keydown', (e) => {
      if (e.repeat || (e.target instanceof HTMLElement && e.target.closest('input, select')))
        return;
      if (e.code === 'KeyF') skip();
      else if (e.code === 'KeyV' && session.drivesAi) {
        const next = SPEEDS[(SPEEDS.indexOf(settings().speed) + 1) % SPEEDS.length] ?? 1;
        changeSettings({ speed: next });
        game.events.emit('toast', `Tours des autres : vitesse ×${next}`, 'info');
      }
    });
    this.refresh();
  }

  /** Un ennemi ou un garde joue, et c'est ce navigateur qui le mène. */
  private active(): boolean {
    const s = this.session.state;
    if (!this.session.drivesAi || !s.combat || s.combat.outcome) return false;
    if (awaitsOrder(s)) return false;
    const c = s.creatures.find((x) => x.id === s.combat?.activeId);
    return !!c && (c.side === 'enemy' || !!c.npcAlly);
  }

  private refresh(): void {
    this.el.classList.toggle('hidden', !this.active());
  }
}
