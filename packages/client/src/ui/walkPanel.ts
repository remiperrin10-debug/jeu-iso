/**
 * Rogue Riders, lots 5 et D : à pied. Les endroits se cliquent sur la carte et se découvrent en
 * marchant ; la fenêtre raconte celui qui est tout près, et ce qui vient d'arriver.
 */
import type { GameState, World } from '@jeu-iso/shared';
import { PASSENGERS, gridToScreen, isFound, spotAt, spotsOf, whoIsNear } from '@jeu-iso/shared';
import type { PassengerId } from '@jeu-iso/shared';
import { h } from './dom.ts';
import { crans } from './journeyPanel.ts';
import type { WorldTag } from './worldTags.ts';

export interface WalkView {
  state: GameState;
  world: World;
  /** Endroit dont on lit le détail. */
  open: number | null;
  setOpen: (spot: number | null) => void;
  go: (spot: number) => void;
}

/** Ce qu'offre et ce que demande un passager. */
export const passengerCard = (id: PassengerId, ...extra: (HTMLElement | null)[]): HTMLElement => {
  const p = PASSENGERS[id];
  return h(
    'div',
    { class: 'rr-pilot' },
    h(
      'span',
      {},
      h('b', {}, p.name),
      h('i', {}, p.who),
      h('small', { class: 'plus' }, p.gain),
      h('small', { class: 'moins' }, `Condition. ${p.demand}`),
    ),
    ...extra,
  );
};

/** Les endroits repérés, posés sur la carte : on y clique pour y aller, ou pour regarder. */
export function walkTags(v: WalkView): WorldTag[] {
  const s = v.state;
  const walk = s.road?.walk;
  if (!walk || s.combat) return [];
  return spotsOf(walk.id).flatMap((p, i) => {
    const spot = spotAt(walk, i);
    if (!spot || !isFound(walk, i)) return [];
    const done = walk.done.includes(i);
    const here = !done && whoIsNear(s, i).length > 0;
    const at = gridToScreen(p.x, p.y, 1);
    return [
      {
        key: String(i),
        at: { x: at.x, y: at.y - 96 },
        keep: !done,
        apart: [150, 44] as const,
        el: done
          ? h('span', { class: 'rr-place done' }, h('b', {}, spot.name), h('small', {}, 'vu'))
          : h(
              'button',
              {
                type: 'button',
                class: `rr-place${here ? ' here' : ''}${v.open === i ? ' on' : ''}`,
                onclick: () => (here ? v.setOpen(i) : v.go(i)),
              },
              h('b', {}, spot.name),
              h(
                'small',
                {},
                [here ? 'Regarder' : 'Y aller', spot.crans ? `prend ${crans(spot.crans)}` : '']
                  .filter(Boolean)
                  .join(' · '),
              ),
            ),
      },
    ];
  });
}
