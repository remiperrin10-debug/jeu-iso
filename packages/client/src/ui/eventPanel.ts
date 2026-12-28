/** Rogue Riders, lots 6 et C : les aventures, pas à pas, et les pages « Factions » et « Journal » de la halte. */
import type {
  Adventure,
  EventNeeds,
  FactionId,
  GameState,
  RoadEvent,
  World,
} from '@jeu-iso/shared';
import {
  FACTIONS,
  FACTION_IDS,
  PASSENGERS,
  REP_MAX,
  ROAD_EVENTS,
  ROAD_LANDS,
  TALES,
  WAGONS,
  actOf,
  aidFor,
  goldOwned,
  eventProblem,
  isFinale,
  landHere,
  meets,
  momentDc,
  momentOf,
  repOf,
  roadEventById,
  speakersOf,
} from '@jeu-iso/shared';
import { button, h } from './dom.ts';
import { crans } from './journeyPanel.ts';
import { landArt } from './landArt.ts';
import { noteCard, optionCard } from './optionCard.ts';

export interface EventView {
  state: GameState;
  world: World;
  pick: (option: string, who?: string) => void;
  onward: () => void;
}

const thanksTo = (n: EventNeeds | undefined): string =>
  n?.passenger
    ? `grâce à ${PASSENGERS[n.passenger].name}`
    : n?.wagon
      ? `grâce au convoi : ${WAGONS[n.wagon].name}`
      : '';

const purse = (s: GameState): HTMLElement =>
  h(
    'span',
    { class: 'gp-sub rr-purse' },
    `${goldOwned(s)} po · ${s.survival?.works?.points ?? 0} pièces · ${s.road?.fuel ?? 0} braise · ${crans(s.road?.trip?.lead ?? 0)} d’avance`,
  );

/** Où l'on en est dans l'histoire : un point par clic, et un de plus si l'on pousse plus loin. */
function trail(s: GameState, e: RoadEvent): HTMLElement | null {
  const { walk } = e;
  const ev = s.road?.event;
  if (!walk || !ev) return null;
  const n = walk.beats.length;
  const now = !ev.at ? (ev.beat ?? 0) : ev.at === 'avant' ? n : ev.at === 'coeur' ? n + 1 : n + 2;
  const total = n + 2 + (ev.at === 'apres' || ev.next === 'apres' ? 1 : 0);
  return h(
    'span',
    { class: 'rr-trail', 'aria-hidden': 'true' },
    ...Array.from({ length: total }, (_, i) =>
      h('i', { class: i < now ? 'past' : i === now ? 'now' : '' }),
    ),
  );
}

/** Une aventure : l'image, une ligne à la fois, puis ce que l'on fait. */
function adventure(v: EventView, e: RoadEvent, walk: Adventure): HTMLElement[] {
  const s = v.state;
  const ev = s.road?.event;
  const trip = s.road?.trip;
  const now = momentOf(s);
  if (!ev || !now) return [];
  const land = (trip ? landHere(trip)?.land : undefined) ?? walk.at[0] ?? 'piste';
  const step = !ev.at ? (ev.beat ?? 0) : ev.at === 'avant' ? 2 : ev.at === 'coeur' ? 3 : 4;
  const { note } = ev;
  const team = speakersOf(s);
  const list = note ? [] : now.options.filter((o) => meets(s, o.needs));
  const go = button(note && !ev.next ? 'Faire halte' : 'Continuer', v.onward, {
    primary: true,
  });
  if (list.length === 0) queueMicrotask(() => go.focus({ preventScroll: true }));
  return [
    h(
      'div',
      { class: `rr-scene pas-${step}` },
      landArt(land, trip ? actOf(trip) : 1, walk.prop) as unknown as HTMLElement,
      h(
        'div',
        { class: 'rr-scene-head' },
        // Le nom de l'histoire ne vient qu'une fois sur place.
        h('span', { class: 'gp-title' }, ev.at ? e.name : ROAD_LANDS[land].name),
        ev.at && e.tale ? h('span', { class: 'gp-sub' }, TALES[e.tale] ?? '') : null,
        purse(s),
      ),
    ),
    h(
      'div',
      { class: 'gp-body rr-telling' },
      note
        ? h(
            'div',
            { class: 'rr-came' },
            ev.chose ? h('small', { class: 'chose' }, ev.chose) : null,
            noteCard(note),
          )
        : h('p', { class: 'story' }, now.text),
      list.length
        ? h(
            'div',
            { class: 'sv-choices' },
            ...list.map((o) =>
              optionCard(o, {
                state: s,
                world: v.world,
                why: eventProblem(s, o),
                team,
                thanks:
                  thanksTo(o.needs) || (o.needs?.mark ? 'grâce à ce que vous avez remarqué' : ''),
                hint: true,
                dc: momentDc(s, o),
                pick: (who) => v.pick(o.id, who),
              }),
            ),
          )
        : null,
    ),
    h(
      'div',
      { class: 'gp-foot' },
      trail(s, e),
      ev.ease && !note && list.some((o) => o.check)
        ? h(
            'span',
            { class: 'gp-sub' },
            ev.ease > 0
              ? `Ce que vous avez appris compte déjà dans les chances (DD −${ev.ease}).`
              : `Vous êtes mal partis, et cela compte dans les chances (DD +${-ev.ease}).`,
          )
        : null,
      list.length ? null : go,
    ),
  ];
}

export function eventPanel(v: EventView): HTMLElement[] {
  const s = v.state;
  const e = roadEventById(s.road?.event?.id);
  if (!e) return [];
  if (e.walk) return adventure(v, e, e.walk);
  const note = s.road?.event?.note;
  const team = speakersOf(s);
  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, e.name),
      e.tale ? h('span', { class: 'gp-sub' }, TALES[e.tale] ?? '') : null,
      purse(s),
    ),
    h(
      'div',
      { class: 'gp-body' },
      h('p', { class: 'story' }, e.text),
      note
        ? noteCard(note)
        : h(
            'div',
            { class: 'sv-choices' },
            ...e.options
              .filter((o) => meets(s, o.needs))
              .map((o) =>
                optionCard(o, {
                  state: s,
                  world: v.world,
                  why: eventProblem(s, o),
                  team,
                  thanks: thanksTo(o.needs),
                  ...(isFinale(e.id) ? { blank: 'le voyage finit ainsi' } : {}),
                  pick: (who) => v.pick(o.id, who),
                }),
              ),
          ),
    ),
    ...(note
      ? [
          h(
            'div',
            { class: 'gp-foot' },
            h(
              'span',
              { class: 'gp-sub rr-lead' },
              isFinale(e.id) ? '' : 'La nuit, elle, ne s’est pas arrêtée.',
            ),
            button(isFinale(e.id) ? 'La fin' : 'Reprendre la route', v.onward, { primary: true }),
          ),
        ]
      : []),
  ];
}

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
  const loose = told.filter((t) => !t.e?.tale);
  return [
    ...Object.entries(TALES).flatMap(([id, name]) => {
      const list = told.filter((t) => t.e?.tale === id);
      return list.length ? [h('h3', {}, name), ...list.map(entry)] : [];
    }),
    ...(loose.length ? [h('h3', {}, 'Rencontres'), ...loose.map(entry)] : []),
  ];
}
