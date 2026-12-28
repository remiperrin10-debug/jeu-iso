/**
 * Rogue Road, lot D : la Guêpe se conduit sur la route. On clique la place où elle va, ou le char
 * qu'elle percute ; la fenêtre du bas rappelle l'état et ce qui est impossible pour l'instant.
 */
import {
  STEER_COST,
  buggyOf,
  degreeChances,
  ramDc,
  slotName,
  steerChoices,
  steerSkill,
} from '@jeu-iso/shared';
import type { Creature, GameState, SteerChoice, SteerOrder, SteerTo, World } from '@jeu-iso/shared';
import { cornerPoint } from '../render/roadPoints.ts';
import { button, h } from './dom.ts';
import type { WorldTag } from './worldTags.ts';

export interface WaspView {
  state: GameState;
  world: World;
  driver: Creature;
  pick: (order: SteerOrder, to: SteerTo) => void;
  hover: (x: SteerChoice | null) => void;
  close: () => void;
}

function nameOf(v: WaspView, x: SteerChoice): { title: string; more: string } {
  const s = v.state;
  const own = buggyOf(s);
  switch (x.order) {
    case 'launch':
      return { title: `Lancer ${x.to.side === 'north' ? 'au nord' : 'au sud'}`, more: '' };
    case 'slide':
      return {
        title: (x.to.slot ?? 0) < (own?.slot ?? 0) ? 'Vers l’avant' : 'Vers l’arrière',
        more: `à hauteur ${slotName(s, x.to.slot ?? 0)}`,
      };
    case 'lane':
      return { title: own?.lane === 'near' ? 'Prendre le large' : 'Se coller au convoi', more: '' };
    case 'cross':
      return { title: 'De l’autre côté', more: 'par derrière le convoi' };
    case 'ram': {
      const odds = degreeChances(steerSkill(v.world, v.driver).bonus, ramDc(s));
      return {
        title: `Percuter · ${Math.round((odds.success + odds.critSuccess) * 100)} %`,
        more: s.road?.vehicles.find((c) => c.id === x.to.vehicleId)?.name ?? '',
      };
    }
    case 'dock':
      return { title: 'La hisser à bord', more: '' };
  }
}

export function waspTags(v: WaspView): WorldTag[] {
  return steerChoices(v.state, v.driver)
    .filter((x) => !x.why)
    .map((x) => {
      const { title, more } = nameOf(v, x);
      const el = h(
        'button',
        {
          type: 'button',
          class: `rr-spot ${x.order}`,
          onclick: () => v.pick(x.order, x.to),
        },
        h('b', {}, title),
        h('small', {}, [more, '◆'.repeat(STEER_COST[x.order])].filter(Boolean).join(' · ')),
      );
      el.addEventListener('mouseenter', () => v.hover(x));
      el.addEventListener('mouseleave', () => v.hover(null));
      return {
        key: `${x.order}${x.at.x},${x.at.y}`,
        at: cornerPoint(x.at),
        keep: true,
        apart: [168, 46],
        el,
      };
    });
}

export function waspPanel(v: WaspView): HTMLElement[] {
  const s = v.state;
  const own = buggyOf(s);
  const hull = own ?? s.road?.buggy;
  const { label, bonus } = steerSkill(v.world, v.driver);
  const all = steerChoices(s, v.driver);
  const no = all.filter((x) => x.why);
  const reasons = [
    ...new Set(no.map((x) => `${nameOf(v, x).title.replace(/ ·.*/, '')} : ${x.why ?? ''}`)),
  ];
  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, own ? 'Où va la Guêpe ?' : 'Lancer la Guêpe'),
      h(
        'span',
        { class: 'gp-sub' },
        `${hull?.hp ?? 0}/${hull?.hpMax ?? 0} PV. Cliquez une place sur la route${own ? ', ou un char à percuter' : ''}.`,
      ),
    ),
    h(
      'div',
      { class: 'rr-salvo' },
      h(
        'div',
        {},
        h(
          'p',
          { class: 'gp-hint' },
          own
            ? `Percuter : ${label} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${ramDc(s)}. Réussi, 4d8 au char (6d8 en critique), sa manœuvre est perdue et chacun à bord risque la chute. Dans tous les cas, 2d8 à la Guêpe.`
            : 'Elle touche la route à hauteur de ce wagon, et vous tenez ses rênes. Deux autres peuvent sauter dessus.',
        ),
        reasons.length ? h('p', { class: 'gp-hint' }, `Impossible : ${reasons.join(' ')}`) : null,
      ),
      button('Fermer', v.close),
    ),
  ];
}
