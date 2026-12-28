/**
 * Un choix, partout le même : ce qu'il coûte, ce qu'il rapporte, ce qu'il risque, et les chances de
 * chacun. Sert à pied (lot 5) et en chemin (lot 6).
 */
import type { Creature, FootFx, FootOption, GameState, World } from '@jeu-iso/shared';
import { CHECK_NAMES, degreeChances, eventBonus, fxLines, hintsOf } from '@jeu-iso/shared';
import { artId, heroLook } from '../render/art.ts';
import { button, h, portraitImg } from './dom.ts';

export interface OptionView {
  state: GameState;
  world: World;
  /** Pourquoi c'est impossible, ou null. */
  why: string | null;
  /** Ceux qui peuvent tenter le jet. */
  team: readonly Creature[];
  /** Pourquoi ce choix s'offre à vous : un passager, un wagon, une réputation. */
  thanks?: string;
  /** À la place de « sans suite ». */
  blank?: string;
  extra?: HTMLElement | null;
  /** Lot C : les chances et le prix sont exacts, le reste se devine. */
  hint?: boolean;
  /** Le DD, si ce que l'on a appris l'a changé. */
  dc?: number;
  pick: (who?: string) => void;
}

const line = (fx: FootFx, hint?: boolean): HTMLElement[] =>
  (hint ? hintsOf(fx) : fxLines(fx)).map(([t, good]) => h('i', { class: good ? 'up' : 'down' }, t));

export function optionCard(o: FootOption, v: OptionView): HTMLElement {
  const { check } = o;
  const { why, hint } = v;
  const dc = v.dc ?? check?.dc ?? 0;
  const cost = [
    o.cost?.gold ? `−${o.cost.gold} po` : '',
    o.cost?.works ? `−${o.cost.works} pièce${o.cost.works > 1 ? 's' : ''}` : '',
    o.cost?.fuel ? `−${o.cost.fuel} braise` : '',
    o.cost?.lead ? `−${o.cost.lead} cran${o.cost.lead > 1 ? 's' : ''} d’avance` : '',
  ].filter(Boolean);
  return h(
    'div',
    { class: `sv-choice${why ? ' off' : ''}` },
    h(
      'div',
      { class: 'head' },
      h('b', {}, o.name),
      v.thanks ? h('small', { class: 'rr-thanks' }, v.thanks) : null,
    ),
    h(
      'span',
      { class: 'fx' },
      ...cost.map((t) => h('i', { class: 'down' }, t)),
      ...(check ? [h('i', {}, 'Réussi :')] : []),
      ...line(o.ok, hint),
      ...(o.ok.fight || !fxLines(o.ok).length
        ? [h('i', {}, o.ok.fight ? '' : (v.blank ?? (hint ? 'rien de sûr' : 'sans suite')))]
        : []),
    ),
    o.crit && !hint
      ? h('span', { class: 'fx' }, h('i', {}, 'Réussite critique :'), ...line(o.crit))
      : null,
    check && o.ko
      ? h(
          'span',
          { class: 'fx' },
          h('i', {}, 'Raté :'),
          ...(fxLines(o.ko).length ? line(o.ko, hint) : [h('i', {}, 'rien')]),
        )
      : null,
    v.extra ?? null,
    h(
      'div',
      { class: 'who' },
      ...(check && !why
        ? v.team
            .map((c) => {
              const bonus = eventBonus(v.world, c, check.skill);
              const odds = degreeChances(bonus, dc);
              return { c, bonus, pct: Math.round((odds.success + odds.critSuccess) * 100) };
            })
            .sort((a, b) => b.pct - a.pct)
            .map(({ c, bonus, pct }) =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'sv-try',
                  title: `${CHECK_NAMES[check.skill]} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${dc}`,
                  onclick: () => v.pick(c.id),
                },
                portraitImg(artId(c, heroLook(v.state)), c.id),
                h('span', {}, `${c.name}, ${CHECK_NAMES[check.skill]}`),
                h('b', {}, `${pct} %`),
              ),
            )
        : [
            button(o.ok.find ? 'Prendre' : 'Le faire', () => v.pick(), {
              disabled: why ?? false,
              ...(why ? { title: why } : {}),
            }),
          ]),
      why ? h('small', { class: 'moins' }, why) : null,
    ),
  );
}

/** Ce qui en est sorti. */
export const noteCard = (note: {
  ok: boolean;
  text: string;
  roll?: string;
  lines: [string, boolean][];
}): HTMLElement =>
  h(
    'div',
    { class: `rr-note ${note.ok ? 'ok' : 'ko'}` },
    note.roll ? h('small', {}, note.roll) : null,
    h('p', {}, note.text),
    h(
      'span',
      { class: 'fx' },
      ...note.lines.map(([t, good]) => h('i', { class: good ? 'up' : 'down' }, t)),
    ),
  );
