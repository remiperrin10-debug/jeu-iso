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

/** Les écrans qui ont leur fond. « cabine » : classement, compte, réglages, survie. */
export type Scene =
  | 'capitaine'
  | 'riders'
  | 'carte'
  | 'marchand'
  | 'recompenses'
  | 'victoire'
  | 'defaite'
  | 'cabine'
  // Les étals de la halte, peints le 02/01/2027.
  | 'halte'
  | 'soigneur'
  | 'mercenaires'
  | 'entraineur';

/** Met (ou retire) l'habillage plein écran sur un panneau ; « cote » : le cadre seul, à côté du jeu. */
export function paintPanel(panel: HTMLElement, scene: Scene | 'cote' | null): void {
  panel.classList.toggle('rm', scene !== null && scene !== 'cote');
  panel.classList.toggle('rm-side', scene === 'cote');
  if (scene) panel.dataset['scene'] = scene;
  else delete panel.dataset['scene'];
}

export function paintedHead(emblem: Emblem, title: string, sub = ''): HTMLElement {
  return h(
    'div',
    { class: 'gp-head rm-head' },
    h(
      'span',
      { class: 'rm-emblem' },
      h('img', { src: `/images/ui/menu/embleme-${emblem}.webp`, alt: '' }),
    ),
    h(
      'span',
      { class: `rm-title${title.length > 26 ? ' long' : ''}` },
      h('span', { class: 'gp-title' }, title),
      sub ? h('span', { class: 'rm-sub' }, sub) : null,
    ),
  );
}

/** Charge d'avance le cadre et les fonds de la Route : un écran ne s'ouvre pas sur du noir. */
export function preloadScenes(): void {
  for (const x of ['bandeau', 'anneau', 'cadre', 'fer', 'embleme-recompenses', 'embleme-halte'])
    new Image().src = `/images/ui/menu/${x}.webp`;
  const scenes: Scene[] = ['carte', 'marchand', 'recompenses', 'victoire', 'defaite'];
  window.setTimeout(() => {
    for (const x of scenes) new Image().src = `/images/ui/menu/fond-${x}.webp`;
  }, 3000);
}
