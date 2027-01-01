/**
 * Rogue Riders, lot 4 : devant une rencontre à l'arrêt, ce que l'on prépare. L'histoire et les réponses
 * sont dans la fenêtre de dialogue (ui/talkScenes.ts) ; ici, les ouvrages que l'on pose sur les wagons.
 */
import type { GameState } from '@jeu-iso/shared';
import { sceneOf } from '@jeu-iso/shared';
import { h } from './dom.ts';
import { aidLine } from './eventPanel.ts';

export interface ApproachView {
  state: GameState;
  works: () => HTMLElement;
}

export function approachPanel(v: ApproachView): HTMLElement[] {
  const scene = sceneOf(v.state);
  if (!scene) return [];
  return [
    h(
      'div',
      { class: 'gp-body' },
      h('h3', {}, 'Si l’on se bat'),
      h(
        'p',
        { class: 'gp-hint' },
        `${scene.aim} Vos ouvrages se posent sur les wagons, et chacun se place où il veut : un portrait, puis une case.`,
      ),
      ...aidLine(v.state),
      v.works(),
    ),
  ];
}
