/**
 * Rogue Riders : avant l'abordage, on place les siens, puis c'est la salve. On clique ce que l'on vise sur le char
 * lui-même ; la fenêtre du bas ne dit que l'essentiel. Le trait part, puis l'ennemi répond.
 */
import {
  aimWords,
  carsOf,
  chariotsOf,
  driverOf,
  gunReady,
  isCar,
  potDc,
  potDice,
  ridersOf,
  salvoOdds,
  salvoProblem,
} from '@jeu-iso/shared';
import type { GameState, RoadVehicle, SalvoAim, World } from '@jeu-iso/shared';
import { aimPoint } from '../render/roadPoints.ts';
import { button, h } from './dom.ts';
import type { WorldTag } from './worldTags.ts';

export interface SalvoView {
  state: GameState;
  world: World;
  shoot: (shot: { gun: string; vehicleId: string; aim: SalvoAim }) => void;
  go: () => void;
}

const AIMS: readonly SalvoAim[] = ['driver', 'crew', 'hull', 'gun'];
const ICONS: Readonly<Record<SalvoAim, string>> = {
  driver: 'proie',
  crew: 'pacte-avant-garde',
  hull: 'route-toles',
  gun: 'atelier-arbaletes',
};

const targets = (s: GameState): RoadVehicle[] =>
  carsOf(s).length > 0 ? [...carsOf(s), ...chariotsOf(s).filter((x) => !isCar(x))] : chariotsOf(s);

/** Ce que l'on lit d'un coup d'œil sur ce que l'on vise. */
function about(s: GameState, x: RoadVehicle, aim: SalvoAim): string {
  const driver = driverOf(s, x);
  const crew = ridersOf(s, x).filter((c) => c.id !== x.driverId).length;
  const now =
    aim === 'driver'
      ? `${driver?.hp ?? 0} PV`
      : aim === 'crew'
        ? `${crew} à bord`
        : aim === 'hull'
          ? `${x.hp}/${x.hpMax} PV`
          : 'prêt à tirer';
  const { name, text } = aimWords(x, aim);
  return `${x.name}, ${name.toLowerCase()} (${now}). ${text}`;
}

/** Les cibles, posées sur les chars. */
export function salvoTags(v: SalvoView): WorldTag[] {
  const { state: s, world } = v;
  const gun = s.road?.salvo?.left[0];
  if (!gun) return [];
  return targets(s).flatMap((x) => {
    const list = AIMS.filter((aim) => !salvoProblem(s, x, aim));
    return list.map((aim): WorldTag => {
      const { pct, bonus, dc } = salvoOdds(s, world, x, aim);
      return {
        key: `${x.id}-${aim}`,
        at: aimPoint(s, x, aim),
        keep: true,
        apart: [66, 68],
        el: h(
          'button',
          {
            type: 'button',
            class: `rr-aim ${aim}`,
            title: `${about(s, x, aim)}\nBaliste +${bonus} contre DD ${dc}`,
            'aria-label': `${x.name}, ${aimWords(x, aim).name.toLowerCase()}, ${pct} %`,
            onclick: () => v.shoot({ gun, vehicleId: x.id, aim }),
          },
          h('img', { src: `images/icones/${ICONS[aim]}.webp`, alt: '' }),
          h('b', {}, `${pct} %`),
          h('small', {}, aimWords(x, aim).name.replace(/^(Le |La |L’)/, '')),
        ),
      };
    });
  });
}

export function salvoPanel(v: SalvoView): HTMLElement[] {
  const { state: s } = v;
  const salvo = s.road?.salvo;
  if (!salvo) return [];
  const loud = targets(s).filter((x) => gunReady(s, x));
  const n = salvo.left.length;
  const note = salvo.notes.at(-1);
  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, 'Chacun à sa place !'),
      h('span', { class: 'gp-sub' }, 'Un portrait, puis une case du convoi.'),
    ),
    h(
      'div',
      { class: 'rr-salvo' },
      h(
        'div',
        {},
        note
          ? h(
              'div',
              { class: `rr-note ${note.ok ? 'ok' : 'ko'}` },
              h('small', {}, note.roll),
              h('p', {}, note.text),
            )
          : null,
        n > 0
          ? h(
              'p',
              { class: 'gp-hint' },
              `${n} tir${n > 1 ? 's' : ''} de baliste : cliquez ce que vous visez, sur un char.`,
            )
          : null,
        h(
          'p',
          { class: 'gp-hint' },
          loud.length > 0
            ? `Ensuite, ${loud.map((x) => x.name).join(' et ')} ${loud.length > 1 ? 'répondront' : 'répondra'} : ${potDice(s)}d6 de feu dans la zone rouge (Réflexes DD ${potDc(s)}), et autant au wagon.`
            : 'En face, personne n’a de quoi répondre.',
        ),
      ),
      button(n > 0 ? 'Prêts, sans tirer' : 'Prêts', v.go, { primary: n === 0 }),
    ),
  ];
}
