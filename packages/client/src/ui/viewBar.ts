/**
 * Vue tactique (touche T) : la carte à plat, sans mur, rempart ni toit qui cache une case. Sur les
 * cartes à étage, un second bouton (Maj+T) montre l'étage ou le sol. La vision ne change pas.
 */
import type Phaser from 'phaser';
import type { Session } from '../session.ts';
import { changeSettings, onSettings, settings } from '../settings.ts';
import { button, h } from './dom.ts';

export class ViewBar {
  private readonly session: Session;
  private readonly toggle: HTMLElement;
  private readonly floor: HTMLElement;

  constructor(session: Session, game: Phaser.Game) {
    this.session = session;
    this.toggle = button('Vue tactique (T)', () => this.flip(), {
      title: 'La carte à plat : plus aucun mur ne cache une case. Votre vision ne change pas.',
    });
    this.floor = button('', () => this.climb(), {
      title: 'Cette carte a des étages : en montrer le sol ou le haut (Maj+T).',
    });
    document.body.append(h('div', { class: 'vb' }, this.toggle, this.floor));
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.code !== 'KeyT' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return;
      if (e.shiftKey) this.climb();
      else this.flip();
    });
    onSettings(() => this.refresh());
    game.events.on('map-displayed', () => this.refresh());
    this.refresh();
  }

  private flip(): void {
    changeSettings({ tactical: !settings().tactical });
  }

  private climb(): void {
    if (settings().tactical && this.storeys()) changeSettings({ upper: !settings().upper });
  }

  /** Des étages au-dessus d'un sol où l'on marche. */
  private storeys(): boolean {
    const map = this.session.world.maps[this.session.state.mapId];
    return !!map?.def.cells.some((c) => c.layer === 1 && map.cellAt(c.x, c.y, 0)?.walkable);
  }

  private refresh(): void {
    const { tactical, upper } = settings();
    this.toggle.classList.toggle('on', tactical);
    this.floor.classList.toggle('hidden', !tactical || !this.storeys());
    this.floor.textContent = upper ? 'Étage' : 'Sol';
  }
}
