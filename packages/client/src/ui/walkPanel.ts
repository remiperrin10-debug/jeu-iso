/**
 * Rogue Riders, lots 5 et D : à pied. Les endroits se cliquent sur la carte et se découvrent en
 * marchant ; la fenêtre raconte celui qui est tout près, et ce qui vient d'arriver.
 */
import type { FootOption, GameState, World } from '@jeu-iso/shared';
import {
  FOOT_MAPS,
  PASSENGERS,
  footProblem,
  gridToScreen,
  isFound,
  spotAt,
  spotsOf,
  whoIsNear,
} from '@jeu-iso/shared';
import type { PassengerId } from '@jeu-iso/shared';
import { button, h } from './dom.ts';
import { crans } from './journeyPanel.ts';
import { noteCard, optionCard } from './optionCard.ts';
import type { WorldTag } from './worldTags.ts';

export interface WalkView {
  state: GameState;
  world: World;
  /** Endroit dont on lit le détail. */
  open: number | null;
  setOpen: (spot: number | null) => void;
  go: (spot: number) => void;
  attempt: (spot: number, option: string, who?: string) => void;
  back: () => void;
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

export function walkPanel(v: WalkView): HTMLElement[] {
  const s = v.state;
  const walk = s.road?.walk;
  if (!walk) return [];
  const map = FOOT_MAPS[walk.id];
  const lead = s.road?.trip?.lead ?? 0;
  const note = walk.note;
  const detail = v.open;
  const spot = detail === null ? undefined : spotAt(walk, detail);
  const all = spotsOf(walk.id).map((_, i) => i);
  const hidden = all.filter((i) => !isFound(walk, i)).length;
  const left = all.length - walk.done.length;
  const near = detail === null ? [] : whoIsNear(s, detail);

  const option = (o: FootOption): HTMLElement => {
    const i = detail ?? 0;
    const rider = o.ok.passenger ?? o.ko?.spoils?.passenger;
    return optionCard(o, {
      state: s,
      world: v.world,
      why: footProblem(s, i, o),
      team: near,
      hint: true,
      extra: rider ? passengerCard(rider) : null,
      pick: (who) => v.attempt(i, o.id, who),
    });
  };

  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, map.name),
      h('span', { class: 'gp-sub rr-purse' }, `${crans(lead)} d’avance`),
    ),
    h(
      'div',
      { class: 'gp-body' },
      note ? noteCard(note) : h('p', { class: 'story' }, map.intro),
      ...(spot && detail !== null
        ? [
            h('h3', {}, spot.name),
            h('p', { class: 'story' }, spot.text),
            spot.crans
              ? h('p', { class: 'jr-cost' }, `Cela prend du temps : ${crans(spot.crans)}.`)
              : null,
            h('div', { class: 'sv-choices' }, ...spot.options.map(option)),
            h('p', { class: 'gp-hint' }, 'Un endroit ne se tente qu’une fois.'),
          ].filter((x) => x !== null)
        : []),
      spot
        ? null
        : h(
            'p',
            { class: 'gp-hint' },
            hidden > 0
              ? 'Cliquez un endroit sur la carte pour y aller. Il y a autre chose à voir : marchez, on le découvre en s’approchant.'
              : left > 0
                ? 'Cliquez un endroit sur la carte pour y aller.'
                : 'Il n’y a plus rien à voir ici.',
          ),
    ),
    h(
      'div',
      { class: 'gp-foot' },
      h('span', { class: 'gp-sub rr-lead' }, 'Les gardes et le pilote gardent le convoi.'),
      button('Remonter à bord', v.back, { primary: left === 0 }),
    ),
  ];
}
