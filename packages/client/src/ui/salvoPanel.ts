/**
 * Rogue Road, lot 8 : avant l'abordage. Vos balistes tirent de loin, une fois chacune ; ce que leurs
 * mangonneaux visent est montré sur la route avant que vous décidiez.
 */
import {
  SALVO_AIMS,
  carsOf,
  chariotsOf,
  driverOf,
  gunReady,
  isCar,
  manoeuvreText,
  potDc,
  potDice,
  ridersOf,
  salvoOdds,
  salvoProblem,
} from '@jeu-iso/shared';
import type { GameState, SalvoAim, World } from '@jeu-iso/shared';
import { button, h } from './dom.ts';

export interface SalvoView {
  state: GameState;
  world: World;
  shoot: (shot: { gun: string; vehicleId: string; aim: SalvoAim }) => void;
  go: () => void;
}

const AIMS: readonly SalvoAim[] = ['driver', 'crew', 'hull', 'gun'];

export function salvoPanel(v: SalvoView): HTMLElement[] {
  const { state: s, world } = v;
  const salvo = s.road?.salvo;
  if (!salvo) return [];
  const gun = salvo.left[0];
  const list =
    carsOf(s).length > 0
      ? [...carsOf(s), ...chariotsOf(s).filter((x) => !isCar(x))]
      : chariotsOf(s);
  const loud = list.filter((x) => gunReady(s, x));
  const n = salvo.left.length;
  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, 'La salve'),
      h('span', { class: 'gp-sub' }, 'avant l’abordage'),
      h(
        'span',
        { class: 'gp-sub rr-purse' },
        n > 0 ? `${n} tir${n > 1 ? 's' : ''} de baliste` : 'plus rien à tirer',
      ),
    ),
    h(
      'div',
      { class: 'gp-body' },
      h(
        'p',
        { class: 'gp-hint' },
        `Chaque baliste tire une fois. ${
          loud.length > 0
            ? `En face, ${loud.map((x) => x.name).join(' et ')} ${loud.length > 1 ? 'répondront' : 'répondra'} : ${potDice(s)}d6 de feu dans la zone rouge (Réflexes DD ${potDc(s)}), et autant au wagon.`
            : 'En face, personne n’a de quoi répondre.'
        }`,
      ),
      ...salvo.notes.map((t) =>
        h(
          'div',
          { class: `rr-note ${t.ok ? 'ok' : 'ko'}` },
          h('small', {}, t.roll),
          h('p', {}, t.text),
        ),
      ),
      ...list.map((x) => {
        const crew = ridersOf(s, x);
        const driver = driverOf(s, x);
        return h(
          'div',
          { class: 'rr-wagon' },
          h(
            'div',
            { class: 'rr-wagon-head' },
            h('b', {}, x.name),
            h('span', {}, `${x.hp}/${x.hpMax} PV`),
            h(
              'span',
              { class: 'rr-move gp-sub' },
              isCar(x) ? '' : driver ? `conducteur ${driver.hp} PV` : 'sans conducteur',
            ),
          ),
          h(
            'small',
            {},
            `${x.side === 'north' ? 'Au nord' : 'Au sud'}, ${crew.length} à bord. ${isCar(x) || !x.plan ? '' : manoeuvreText(s, x)}`,
          ),
          gun
            ? h(
                'div',
                { class: 'rr-works' },
                ...AIMS.flatMap((aim) => {
                  if (aim === 'gun' && !x.gun) return [];
                  if (aim === 'driver' && isCar(x)) return [];
                  const why = salvoProblem(s, x, aim);
                  const { pct, bonus, dc } = salvoOdds(s, world, x, aim);
                  return [
                    button(
                      `${SALVO_AIMS[aim].name} · ${pct} %`,
                      () => v.shoot({ gun, vehicleId: x.id, aim }),
                      {
                        disabled: why ?? false,
                        title: why ?? `${SALVO_AIMS[aim].text} (+${bonus} contre DD ${dc})`,
                      },
                    ),
                  ];
                }),
              )
            : null,
        );
      }),
      gun
        ? h(
            'ul',
            { class: 'rr-aims' },
            ...AIMS.filter((a) => a !== 'gun' || loud.length > 0).map((a) =>
              h('li', {}, h('b', {}, SALVO_AIMS[a].name), ` : ${SALVO_AIMS[a].text}`),
            ),
          )
        : null,
    ),
    h(
      'div',
      { class: 'gp-foot' },
      h('span', { class: 'gp-sub rr-lead' }, loud.length > 0 ? 'Puis ils répondent.' : ''),
      button(n > 0 ? 'À l’abordage, sans tirer' : 'À l’abordage', v.go, { primary: n === 0 }),
    ),
  ];
}
