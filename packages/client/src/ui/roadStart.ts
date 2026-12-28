/** Rogue Riders : avant de partir, les trois premiers wagons et le degré. */
import {
  COMMON_WAGONS,
  DEGREES,
  FIRST_WAGONS,
  MAX_DEGREE,
  START_FUEL,
  START_GOLD,
  START_WORKS,
  UNLOCKS,
  WAGONS,
  degreeDef,
  firstConvoy,
} from '@jeu-iso/shared';
import type { WagonKind } from '@jeu-iso/shared';
import { h } from './dom.ts';
import { degreeOpen, unlockOpen } from './unlocks.ts';

export interface RoadStart {
  /** Dans l'ordre où l'on les attelle ; trois au plus, trois pour partir. */
  wagons: WagonKind[];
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
  const degree = Number(x?.degree) || 0;
  return {
    wagons: [...firstConvoy(Array.isArray(x?.wagons) ? x.wagons : undefined)],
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

/** Ce qui manque pour partir, ou null. */
export const startProblem = (x: RoadStart): string | null =>
  x.wagons.length === FIRST_WAGONS ? null : `Choisissez ${FIRST_WAGONS} wagons.`;

/** Les deux choix ; `set` redessine la fiche. */
export function roadStartPicker(now: RoadStart, set: (x: RoadStart) => void): HTMLElement {
  const def = degreeDef(now.degree);
  const rules = Object.entries(DEGREES).filter(([n]) => Number(n) <= now.degree);
  return h(
    'div',
    { class: 'rs' },
    h('label', { class: 'hb-label' }, `Vos premiers wagons (${now.wagons.length}/${FIRST_WAGONS})`),
    h(
      'div',
      { class: 'rs-starts' },
      ...COMMON_WAGONS.map((kind) => {
        const w = WAGONS[kind];
        const rank = now.wagons.indexOf(kind);
        const full = rank < 0 && now.wagons.length >= FIRST_WAGONS;
        return h(
          'button',
          {
            type: 'button',
            class: `hb-pick${rank >= 0 ? ' on' : ''}`,
            title: full ? 'Prend la place du dernier choisi.' : '',
            onclick: () =>
              set({
                ...now,
                wagons:
                  rank >= 0
                    ? now.wagons.filter((k) => k !== kind)
                    : [...(full ? now.wagons.slice(0, -1) : now.wagons), kind],
              }),
          },
          h('b', {}, `${rank >= 0 ? `${rank + 1}. ` : ''}${w.name}`),
          h('span', {}, `${w.hp} PV. ${w.text}`),
          h('span', { class: 'moins' }, w.weak),
        );
      }),
    ),
    h(
      'p',
      { class: 'gp-hint' },
      `Vous partez avec ${START_GOLD} po, ${START_WORKS} pièces et ${START_FUEL} braise, à dépenser à l’écran suivant : améliorations, armes de wagon, barbelés, étagère à projectiles. Les wagons peu communs et rares se trouvent en route.`,
    ),
    ...UNLOCKS.filter((u) => !unlockOpen(u.id)).map((u) =>
      h('p', { class: 'gp-hint rs-locked' }, `Fermé : ${u.name}. ${u.opens} ${u.text}`),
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
