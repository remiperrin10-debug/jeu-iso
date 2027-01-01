/** Rogue Riders : avant l'abordage, on place les siens sur le convoi ; un bouton, et le combat commence. */
import { button, h } from './dom.ts';

export const placePanel = (go: () => void): HTMLElement[] => [
  h(
    'div',
    { class: 'gp-head' },
    h('span', { class: 'gp-title' }, 'Chacun à sa place !'),
    h('span', { class: 'gp-sub' }, 'Un portrait, puis une case du convoi.'),
  ),
  h('div', { class: 'rr-salvo' }, h('div', {}), button('Prêts', go, { primary: true })),
];
