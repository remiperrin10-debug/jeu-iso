/**
 * Rogue Road, lot 5 : à pied. La liste des endroits à voir, ce que l'on peut tenter à celui qui est
 * tout près (avec ses chances et ses effets), et ce qui vient d'arriver.
 */
import type { FootFx, FootOption, GameState, World } from '@jeu-iso/shared';
import {
  CHECK_NAMES,
  FOOT_MAPS,
  PASSENGERS,
  degreeChances,
  eventBonus,
  footProblem,
  fxLines,
  whoIsNear,
} from '@jeu-iso/shared';
import type { PassengerId } from '@jeu-iso/shared';
import { artId, heroLook } from '../render/art.ts';
import { button, h, portraitImg } from './dom.ts';
import { crans } from './journeyPanel.ts';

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

const line = (fx: FootFx): HTMLElement[] =>
  fxLines(fx).map(([t, good]) => h('i', { class: good ? 'up' : 'down' }, t));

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
    const why = footProblem(s, i, o);
    const cost = [
      o.cost?.works ? `−${o.cost.works} pièces` : '',
      o.cost?.fuel ? `−${o.cost.fuel} braise` : '',
    ].filter(Boolean);
    const rider = o.ok.passenger ?? o.ko?.spoils?.passenger;
    const { check } = o;
    return h(
      'div',
      { class: `sv-choice${why ? ' off' : ''}` },
      h('div', { class: 'head' }, h('b', {}, o.name)),
      h(
        'span',
        { class: 'fx' },
        ...cost.map((t) => h('i', { class: 'down' }, t)),
        ...(check ? [h('i', {}, 'Réussi :')] : []),
        ...line(o.ok),
        ...(o.ok.fight || !fxLines(o.ok).length
          ? [h('i', {}, o.ok.fight ? '' : 'sans suite')]
          : []),
      ),
      o.crit
        ? h('span', { class: 'fx' }, h('i', {}, 'Réussite critique :'), ...line(o.crit))
        : null,
      check && o.ko
        ? h(
            'span',
            { class: 'fx' },
            h('i', {}, 'Raté :'),
            ...(fxLines(o.ko).length ? line(o.ko) : [h('i', {}, 'rien')]),
          )
        : null,
      rider ? passengerCard(rider) : null,
      h(
        'div',
        { class: 'who' },
        ...(check && !why
          ? near
              .map((c) => {
                const bonus = eventBonus(v.world, c, check.skill);
                const odds = degreeChances(bonus, check.dc);
                return { c, bonus, pct: Math.round((odds.success + odds.critSuccess) * 100) };
              })
              .sort((a, b) => b.pct - a.pct)
              .map(({ c, bonus, pct }) =>
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'sv-try',
                    title: `${CHECK_NAMES[check.skill]} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${check.dc}`,
                    onclick: () => v.attempt(i, o.id, c.id),
                  },
                  portraitImg(artId(c, heroLook(s))),
                  h('span', {}, `${c.name}, ${CHECK_NAMES[check.skill]}`),
                  h('b', {}, `${pct} %`),
                ),
              )
          : [
              button('Le faire', () => v.attempt(i, o.id), {
                disabled: why ?? false,
                ...(why ? { title: why } : {}),
              }),
            ]),
        why ? h('small', { class: 'moins' }, why) : null,
      ),
    );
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
      note
        ? h(
            'div',
            { class: `rr-note ${note.ok ? 'ok' : 'ko'}` },
            note.roll ? h('small', {}, note.roll) : null,
            h('p', {}, note.text),
            h(
              'span',
              { class: 'fx' },
              ...note.lines.map(([t, good]) => h('i', { class: good ? 'up' : 'down' }, t)),
            ),
          )
        : h('p', { class: 'story' }, map.intro),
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
