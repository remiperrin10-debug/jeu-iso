/**
 * Rogue Road, lot 5 : à pied. La liste des endroits à voir, ce que l'on peut tenter à celui qui est
 * tout près (avec ses chances et ses effets), et ce qui vient d'arriver.
 */
import type { FootOption, GameState, World } from '@jeu-iso/shared';
import { FOOT_MAPS, PASSENGERS, footProblem, whoIsNear } from '@jeu-iso/shared';
import type { PassengerId } from '@jeu-iso/shared';
import { button, h } from './dom.ts';
import { crans } from './journeyPanel.ts';
import { noteCard, optionCard } from './optionCard.ts';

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

export function walkPanel(v: WalkView): HTMLElement[] {
  const s = v.state;
  const walk = s.road?.walk;
  if (!walk) return [];
  const map = FOOT_MAPS[walk.id];
  const lead = s.road?.trip?.lead ?? 0;
  const note = walk.note;
  const detail = v.open;
  const spot = detail === null ? undefined : map.spots[detail];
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
      h('h3', {}, 'À voir'),
      h(
        'div',
        { class: 'rr-pilots' },
        ...map.spots.map((x, i) => {
          const done = walk.done.includes(i);
          const here = !done && whoIsNear(s, i).length > 0;
          return h(
            'div',
            { class: `rr-pilot${detail === i ? ' on' : ''}${done ? ' ko' : ''}` },
            h(
              'span',
              {},
              h('b', {}, `${i + 1}. ${x.name}`),
              h(
                'small',
                {},
                done ? 'Vu.' : x.crans ? `Prend ${crans(x.crans)}.` : 'Ne prend pas de temps.',
              ),
            ),
            done
              ? null
              : here
                ? button('Regarder', () => v.setOpen(i), { primary: detail !== i })
                : button('Y aller', () => v.go(i)),
          );
        }),
      ),
    ),
    h(
      'div',
      { class: 'gp-foot' },
      h('span', { class: 'gp-sub rr-lead' }, 'Les gardes et le pilote gardent le convoi.'),
      button('Remonter à bord', v.back, { primary: walk.done.length === map.spots.length }),
    ),
  ];
}
