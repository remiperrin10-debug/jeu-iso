/** Rogue Riders, lot 6 : les pages « Factions » et « Journal » de la halte. */
import type { FactionId, GameState } from '@jeu-iso/shared';
import {
  FACTIONS,
  FACTION_IDS,
  REP_MAX,
  RIDER_TALES,
  ROAD_EVENTS,
  TALES,
  aidFor,
  repOf,
} from '@jeu-iso/shared';
import { h } from './dom.ts';

/** Avant un combat : qui viendra vous aider. */
export function aidLine(s: GameState): HTMLElement[] {
  const f = aidFor(s);
  return f
    ? [
        h(
          'div',
          { class: 'rr-note ok' },
          h('small', {}, `${FACTIONS[f].name}, une fois par acte`),
          h('p', {}, 'Si vous vous battez, ils envoient des renforts à bord.'),
        ),
      ]
    : [];
}

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Les cinq factions : où l'on en est, ce que cela change, et ce qui viendrait ensuite. */
export function factionRows(s: GameState): HTMLElement[] {
  const row = (id: FactionId): HTMLElement => {
    const f = FACTIONS[id];
    const rep = repOf(s, id);
    const steps: [string, string, boolean, string][] = [
      [
        '+2',
        `${f.allied}${s.road?.aided?.includes(id) ? ' Ils sont déjà venus.' : ''}`,
        rep >= 2,
        'up',
      ],
      ['+1', f.liked, rep >= 1, 'up'],
      ['−1', f.disliked, rep === -1, 'down'],
      ['−2', f.hated, rep <= -2, 'down'],
    ];
    return h(
      'div',
      { class: 'rr-faction' },
      h(
        'div',
        { class: 'rr-wagon-head' },
        h('b', {}, f.name),
        h(
          'span',
          { class: 'rr-gauge', title: `De −${REP_MAX} à +${REP_MAX}` },
          ...Array.from({ length: 2 * REP_MAX + 1 }, (_, i) => {
            const n = i - REP_MAX;
            const lit = n === 0 || (rep > 0 ? n > 0 && n <= rep : n < 0 && n >= rep);
            return h('i', { class: `${lit ? 'on' : ''}${n < 0 ? ' bad' : n > 0 ? ' good' : ''}` });
          }),
        ),
        h('span', { class: `rr-move${rep > 0 ? ' plus' : rep < 0 ? ' moins' : ''}` }, signed(rep)),
      ),
      h('small', { class: 'creed' }, `« ${f.creed} »`),
      ...steps.map(([at, text, on, tone]) =>
        h('small', { class: `step${on ? ` on ${tone}` : ''}` }, h('b', {}, at), ` ${text}`),
      ),
    );
  };
  return [
    h(
      'p',
      { class: 'gp-hint' },
      'Allumé : ce qui vaut en ce moment. Éteint : ce qui viendrait. Une faction alliée ne vient jamais contre les siens.',
    ),
    ...FACTION_IDS.map(row),
  ];
}

/** Ce qui est arrivé en chemin, histoire par histoire. */
export function taleRows(s: GameState): HTMLElement[] {
  const past = s.road?.tales ?? [];
  const told = past.map((t) => ({ ...t, e: ROAD_EVENTS.find((x) => x.id === t.id) }));
  const entry = (t: (typeof told)[number]): HTMLElement =>
    h(
      'div',
      { class: 'rr-tale' },
      h('b', {}, t.e?.name ?? ''),
      h('small', {}, t.choice),
      h('p', { class: 'story' }, t.text),
    );
  const loose = told.filter((t) => t.e && !t.e.tale);
  const riders = Object.entries(RIDER_TALES).flatMap(([id, r]) => {
    const list = past.flatMap((t) => {
      const scene = Object.entries(r.scenes).find(([k]) => t.id === `${id}-${k}`)?.[1];
      return scene ? [{ name: scene.name, ...t }] : [];
    });
    return list.length
      ? [
          h('h3', {}, r.name),
          ...list.map((t) =>
            h(
              'div',
              { class: 'rr-tale' },
              h('b', {}, t.name),
              h('small', {}, t.choice),
              t.text ? h('p', { class: 'story' }, t.text) : null,
            ),
          ),
        ]
      : [];
  });
  return [
    ...Object.entries(TALES).flatMap(([id, name]) => {
      const list = told.filter((t) => t.e?.tale === id);
      return list.length ? [h('h3', {}, name), ...list.map(entry)] : [];
    }),
    ...riders,
    ...(loose.length ? [h('h3', {}, 'Rencontres'), ...loose.map(entry)] : []),
  ];
}
