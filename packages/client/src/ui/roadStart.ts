/** Rogue Road, lot 8 : avant de partir, le convoi de départ et le degré. */
import {
  DEGREES,
  MAX_DEGREE,
  START_GOLD,
  STARTS,
  WAGONS,
  degreeDef,
  startById,
} from '@jeu-iso/shared';
import type { StartId } from '@jeu-iso/shared';
import { h } from './dom.ts';
import { degreeOpen, startOpen } from './unlocks.ts';

export interface RoadStart {
  start: StartId;
  degree: number;
}

const KEY = 'jeuIso.routeDepart';

export function lastRoadStart(): RoadStart {
  let x: Partial<RoadStart> | null = null;
  try {
    x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<RoadStart> | null;
  } catch {
    /* stockage indisponible */
  }
  const start = startById(x?.start).id;
  const degree = Number(x?.degree) || 0;
  return {
    start: startOpen(start) ? start : 'postale',
    degree: degreeOpen(degree) ? degree : 0,
  };
}

export function rememberRoadStart(x: RoadStart): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(x));
  } catch {
    /* stockage indisponible */
  }
}

/** Les deux choix ; `set` redessine la fiche. */
export function roadStartPicker(now: RoadStart, set: (x: RoadStart) => void): HTMLElement {
  const def = degreeDef(now.degree);
  const rules = Object.entries(DEGREES).filter(([n]) => Number(n) <= now.degree);
  return h(
    'div',
    { class: 'rs' },
    h('label', { class: 'hb-label' }, 'Le convoi de départ'),
    h(
      'div',
      { class: 'rs-starts' },
      ...STARTS.map((x) => {
        const open = startOpen(x.id);
        return h(
          'button',
          {
            type: 'button',
            class: `hb-pick${now.start === x.id ? ' on' : ''}`,
            disabled: !open,
            onclick: () => set({ ...now, start: x.id }),
          },
          h('b', {}, x.name),
          h(
            'span',
            {},
            open
              ? `${x.wagons.map((k) => WAGONS[k].name.replace(/^(Le|La) /, '')).join(', ')}${x.buggy ? ', et la Guêpe' : ''}. ${x.text} ${START_GOLD} po, ${x.works} pièces, ${x.fuel} braise.`
              : x.opens,
          ),
        );
      }),
    ),
    h('label', { class: 'hb-label' }, 'Le degré'),
    h(
      'div',
      { class: 'rs-degrees' },
      ...Array.from({ length: MAX_DEGREE + 1 }, (_, n) =>
        h(
          'button',
          {
            type: 'button',
            class: `hb-pick${now.degree === n ? ' on' : ''}`,
            disabled: !degreeOpen(n),
            title: degreeOpen(n) ? '' : `Menez une Route à son terme au degré ${n - 1}.`,
            onclick: () => set({ ...now, degree: n }),
          },
          h('b', {}, n === 0 ? 'La Route' : `Degré ${n}`),
          h(
            'span',
            {},
            n === 0 ? 'La première fois' : degreeOpen(n) ? (degreeDef(n)?.name ?? '') : 'Fermé',
          ),
        ),
      ),
    ),
    def
      ? h(
          'div',
          { class: 'rs-chapter' },
          h('p', { class: 'story' }, def.chapter),
          h('ul', {}, ...rules.map(([, d]) => h('li', {}, d.rule))),
        )
      : h(
          'p',
          { class: 'gp-hint' },
          degreeOpen(1)
            ? 'Chaque degré ajoute une règle aux précédents, et un chapitre avec Monseigneur Midi.'
            : 'Mener une Route à son terme ouvre le premier degré : Monseigneur Midi s’en souviendra.',
        ),
  );
}
