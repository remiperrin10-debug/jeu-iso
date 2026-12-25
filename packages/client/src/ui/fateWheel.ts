/**
 * La roue du destin : les vingt faces du dé, coloriées selon le dénouement qu'elles donnent à ce
 * héros, et une aiguille qui s'arrête sur le résultat déjà tiré par les règles. Un clic l'achève.
 */
import type { EventDegree, GameState } from '@jeu-iso/shared';
import { EVENT_DEGREE_NAMES } from '@jeu-iso/shared';
import { sound } from '../audio/engine.ts';
import { h } from './dom.ts';

type Roll = NonNullable<NonNullable<NonNullable<GameState['survival']>['eventNote']>['roll']>;

const NS = 'http://www.w3.org/2000/svg';
const SPIN_MS = 2100;
/** Cliquets de l'aiguille, de plus en plus espacés (ms). */
const TICKS = [40, 110, 190, 280, 385, 510, 660, 850, 1090, 1400, 1820];

function svg(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Point de la roue : 0° en haut, dans le sens des aiguilles. */
const at = (deg: number, r: number): string => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
};

const CLASS: Readonly<Record<EventDegree, string>> = {
  critSuccess: 'best',
  success: 'good',
  failure: 'bad',
  critFailure: 'worst',
};

export const rollDegree = (r: Roll): EventDegree => r.faces[r.natural - 1] ?? 'failure';

export const degreeClass = (d: EventDegree): string => CLASS[d];

/** Construit la roue ; `done` est appelé quand l'aiguille s'arrête (ou au premier clic). */
export function fateWheel(roll: Roll, who: string, done: () => void): HTMLElement {
  const root = svg('svg', { viewBox: '-104 -104 208 208', role: 'img' });
  const reached = rollDegree(roll);
  roll.faces.forEach((degree, i) => {
    const a = i * 18;
    root.append(
      svg('path', {
        class: `face ${CLASS[degree]}${i + 1 === roll.natural ? ' hit' : ''}`,
        d: `M ${at(a, 60)} L ${at(a, 96)} A 96 96 0 0 1 ${at(a + 18, 96)} L ${at(a + 18, 60)} A 60 60 0 0 0 ${at(a, 60)} Z`,
      }),
    );
    const [x, y] = at(a + 9, 78).split(' ');
    root.append(svg('text', { x: x ?? 0, y: y ?? 0, class: 'n' }, String(i + 1)));
  });
  const needle = svg('g', { class: 'needle' });
  needle.append(svg('path', { d: 'M -5 -30 L 0 -58 L 5 -30 Z' }), svg('circle', { r: 32 }));
  root.append(needle);
  const total = roll.natural + roll.bonus;
  const value = svg('text', { class: 'value', y: 2 }, String(roll.natural));
  root.append(value);
  const verdict = h(
    'p',
    { class: `verdict ${CLASS[reached]}` },
    h('b', {}, EVENT_DEGREE_NAMES[reached]),
    h(
      'span',
      {},
      `${who} : ${roll.natural} ${roll.bonus < 0 ? '−' : '+'} ${Math.abs(roll.bonus)} = ${total} contre DD ${roll.dc}`,
    ),
  );
  const el = h('div', { class: 'sv-wheel', title: 'Cliquer pour arrêter la roue' }, verdict);
  el.prepend(root);
  let over = false;
  const stop = (): void => {
    if (over) return;
    over = true;
    needle.style.transition = 'none';
    el.classList.add('done');
    el.title = '';
    done();
  };
  const angle = 360 * 4 + (roll.natural - 0.5) * 18;
  needle.style.transform = 'rotate(0deg)';
  el.addEventListener('click', stop);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    needle.style.transform = `rotate(${angle}deg)`;
    window.setTimeout(stop, 0);
    return el;
  }
  // Deux images : le départ doit être peint avant l'arrivée.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!over)
        needle.style.transition = `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.72, 0.16, 1)`;
      needle.style.transform = `rotate(${angle}deg)`;
    }),
  );
  for (const ms of TICKS)
    window.setTimeout(() => {
      if (!over) sound.play('ui-clic', { volume: 0.5 });
    }, ms);
  window.setTimeout(stop, SPIN_MS + 150);
  return el;
}
