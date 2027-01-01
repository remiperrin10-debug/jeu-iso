/** Réglages communs au menu de la partie et à l'accueil : ils se redessinent après chaque choix. */
import { changeSettings, settings } from '../settings.ts';
import { button, h } from './gamePanels.ts';
import { SPEEDS } from './speedBar.ts';

type Choice = readonly [label: string, on: boolean, pick: () => void];

function row(label: string, choices: readonly Choice[]): HTMLElement {
  return h(
    'div',
    { class: 'gm-set' },
    h('span', {}, label),
    h(
      'span',
      { class: 'gm-choices' },
      ...choices.map(([text, on, pick]) => {
        const b = button(text, pick);
        b.classList.toggle('on', on);
        return b;
      }),
    ),
  );
}

export function speedRow(): HTMLElement {
  return row(
    'Vitesse des tours des autres',
    SPEEDS.map((n) => [`×${n}`, settings().speed === n, () => changeSettings({ speed: n })]),
  );
}

export function viewRows(): HTMLElement[] {
  const s = settings();
  return [
    row('Dé des jets de l’équipe', [
      ['Il roule', s.dice === 'normal', () => changeSettings({ dice: 'normal' })],
      ['Rapide', s.dice === 'fast', () => changeSettings({ dice: 'fast' })],
      ['Sans animation', s.dice === 'off', () => changeSettings({ dice: 'off' })],
    ]),
    row('Vue de la carte', [
      ['En relief', !s.tactical, () => changeSettings({ tactical: false })],
      ['Tactique (T)', s.tactical, () => changeSettings({ tactical: true })],
    ]),
    row('Souris au bord de l’écran', [
      ['Déplace la vue', s.edge, () => changeSettings({ edge: true })],
      ['Rien', !s.edge, () => changeSettings({ edge: false })],
    ]),
    row('Zoom en poursuite', [
      ['À la molette', s.zoom, () => changeSettings({ zoom: true })],
      ['Vue d’ensemble, toujours', !s.zoom, () => changeSettings({ zoom: false })],
    ]),
    row('Raccourcis en haut de l’écran', [
      ['Montrer', s.help === true, () => changeSettings({ help: true })],
      ['Cacher', s.help !== true, () => changeSettings({ help: false })],
    ]),
  ];
}
