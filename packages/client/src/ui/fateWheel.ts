/**
 * La roue du destin : vingt numéros dans le désordre d'un vrai dé, cerclés de fer et de chevilles d'os.
 * La roue tourne pour de bon et ralentit sous une languette fixe ; on ne lit le résultat (déjà tiré par
 * les règles) que lorsqu'elle s'arrête. Un clic la presse.
 */
import type { EventDegree, EventRoll } from '@jeu-iso/shared';
import { EVENT_DEGREE_NAMES } from '@jeu-iso/shared';
import { sound } from '../audio/engine.ts';
import { h } from './dom.ts';
import { WHEEL_ORDER } from './wheelOrder.ts';

const NS = 'http://www.w3.org/2000/svg';
const SPIN_MS = 5200;
const TURNS = 5;
const STEP = 18;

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

export const rollDegree = (r: EventRoll): EventDegree => r.faces[r.natural - 1] ?? 'failure';

export const degreeClass = (d: EventDegree): string => CLASS[d];

/** Part du tour accomplie : elle file, puis n'en finit plus de s'arrêter. */
const ease = (t: number): number => 1 - (1 - t) ** 3.4;

/** Où s'arrêter dans la case : souvent près d'une cheville, jamais dessus. */
const nudge = (r: EventRoll): number =>
  (((r.natural * 7 + r.dc * 3 + r.bonus * 5) % 11) / 10 - 0.5) * 13;

/** Construit la roue ; `done` est appelé quand elle s'arrête. */
export function fateWheel(roll: EventRoll, who: string, done: () => void): HTMLElement {
  const root = svg('svg', { viewBox: '-106 -118 212 226', role: 'img' });
  const wheel = svg('g', { class: 'wheel' });
  wheel.append(svg('circle', { r: 62, class: 'back' }));
  const reached = rollDegree(roll);
  WHEEL_ORDER.forEach((n, i) => {
    const a = i * STEP;
    const degree = roll.faces[n - 1] ?? 'failure';
    wheel.append(
      svg('path', {
        class: `face ${CLASS[degree]}${n === roll.natural ? ' hit' : ''}`,
        d: `M ${at(a, 27)} L ${at(a, 61)} A 61 61 0 0 1 ${at(a + STEP, 61)} L ${at(a + STEP, 27)} A 27 27 0 0 0 ${at(a, 27)} Z`,
      }),
    );
    const mid = a + STEP / 2;
    const [x, y] = at(mid, 50).split(' ');
    wheel.append(
      svg(
        'text',
        { class: 'n', x: x ?? 0, y: y ?? 0, transform: `rotate(${mid} ${x} ${y})` },
        String(n),
      ),
    );
  });
  wheel.append(
    svg('image', { href: 'images/ui/talk/roue.webp', x: -100, y: -100, width: 200, height: 200 }),
  );
  const pointer = svg('g', { class: 'pointer' });
  pointer.append(
    svg('path', { d: 'M -7 -116 L 7 -116 L 4.5 -100 L 0 -83 L -4.5 -100 Z' }),
    svg('circle', { cy: -110, r: 2.6 }),
  );
  root.append(
    wheel,
    svg('circle', { r: 26, class: 'hub' }),
    svg('text', { class: 'value', y: 1 }, String(roll.natural)),
    pointer,
  );
  const total = roll.natural + roll.bonus;
  const verdict = h(
    'p',
    { class: `verdict ${CLASS[reached]}` },
    h('b', {}, EVENT_DEGREE_NAMES[reached]),
    h(
      'span',
      {},
      `${roll.first ? `Relance (premier jet : ${roll.first}). ` : ''}${who} : ${roll.natural} ${roll.bonus < 0 ? '−' : '+'} ${Math.abs(roll.bonus)} = ${total} contre DD ${roll.dc}`,
    ),
  );
  const el = h('div', { class: 'sv-wheel', title: 'Cliquer pour presser la roue' }, verdict);
  el.prepend(root);

  const index = WHEEL_ORDER.indexOf(roll.natural);
  const start = ((roll.dc * 41 + roll.bonus * 17) % 20) * STEP + 5;
  // La case du résultat vient sous la languette, tout en haut.
  const goal = 360 * (TURNS + 1) - (index * STEP + STEP / 2) + nudge(roll);
  const turn = (deg: number): void => wheel.setAttribute('transform', `rotate(${deg.toFixed(2)})`);
  let over = false;
  const stop = (): void => {
    if (over) return;
    over = true;
    turn(goal);
    pointer.removeAttribute('transform');
    el.classList.add('done');
    el.title = '';
    done();
  };
  turn(start);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.setTimeout(stop, 0);
    return el;
  }
  let rate = 1;
  let t = 0;
  let last = 0;
  let peg = Math.floor(start / STEP);
  let bend = 0;
  el.addEventListener('click', () => (rate = 7));
  const frame = (now: number): void => {
    if (over) return;
    const dt = last ? Math.min(160, now - last) : 0;
    last = now;
    t = Math.min(1, t + (dt * rate) / SPIN_MS);
    const deg = start + (goal - start) * ease(t);
    turn(deg);
    const now20 = Math.floor(deg / STEP);
    if (now20 !== peg) {
      peg = now20;
      bend = 1;
      sound.play('roue-cran', { volume: 0.35 + 0.5 * t });
    }
    // La languette plie sous chaque cheville, et davantage quand la roue traîne.
    bend *= 0.86 ** (dt / 16);
    const push = Math.max(0, ((deg % STEP) / STEP - 0.72) / 0.28);
    const lean = Math.max(bend * 10, push * 13);
    pointer.setAttribute('transform', `rotate(${lean.toFixed(1)} 0 -112)`);
    if (t >= 1) return stop();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return el;
}
