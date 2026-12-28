/**
 * Habillage peint des menus de Rogue Riders : un fond par écran, le même cadre partout, un bandeau
 * de titre avec son emblème (images : tools/assets/menus.py). Le panneau garde ses trois parties,
 * `gp-head`, `gp-body` et `gp-foot` ; tout le reste est dans menu.css.
 */
import './menu.css';
import { h } from './dom.ts';

export type Emblem =
  | 'capitaine'
  | 'riders'
  | 'convoi'
  | 'carte'
  | 'halte'
  | 'marchand'
  | 'recompenses'
  | 'victoire'
  | 'defaite'
  | 'classement'
  | 'reglages'
  | 'compte';

/** Les écrans qui ont leur fond. */
export type Scene = 'capitaine' | 'riders';

/** Met (ou retire) l'habillage plein écran sur un panneau. */
export function paintPanel(panel: HTMLElement, scene: Scene | null): void {
  panel.classList.toggle('rm', scene !== null);
  if (scene) panel.dataset['scene'] = scene;
  else delete panel.dataset['scene'];
}

export function paintedHead(emblem: Emblem, title: string): HTMLElement {
  return h(
    'div',
    { class: 'gp-head rm-head' },
    h(
      'span',
      { class: 'rm-emblem' },
      h('img', { src: `/images/ui/menu/embleme-${emblem}.webp`, alt: '' }),
    ),
    h('span', { class: 'gp-title' }, title),
  );
}
