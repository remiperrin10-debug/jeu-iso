/**
 * Rogue Riders, lot D : la Guêpe se conduit sur la route. On clique la place où elle va, ou le char
 * qu'elle percute ; la fenêtre du bas rappelle l'état et ce qui est impossible pour l'instant.
 */
import {
  GALLOP,
  steedReach,
  buggyOf,
  degreeChances,
  hasSteed,
  ramDc,
  slotName,
  steedOf,
  steerChoices,
  steerCost,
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
  const horse = hasSteed(v.driver);
  const own = horse ? steedOf(s) : buggyOf(s);
  switch (x.order) {
    case 'launch':
      return {
        title: `${horse ? 'En selle' : 'Lancer'} ${x.to.side === 'north' ? 'au nord' : 'au sud'}`,
        more: '',
      };
    case 'slide':
      return {
        title:
          `${horse ? 'Au galop ' : ''}${(x.to.slot ?? 0) < (own?.slot ?? 0) ? 'vers l’avant' : 'vers l’arrière'}`.replace(
            /^./,
            (c) => c.toUpperCase(),
          ),
        more: `à hauteur ${slotName(s, x.to.slot ?? 0)}${x.to.lane === 'far' ? ', entre les chars' : x.to.lane === 'near' ? ', contre le convoi' : ''}`,
      };
    case 'lane':
      return {
        title:
          own?.lane !== 'near'
            ? 'Se coller au convoi'
            : horse
              ? 'Entre les chars'
              : 'Prendre le large',
        more: '',
      };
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
      return { title: horse ? 'Remonter à bord' : 'La hisser à bord', more: '' };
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
        h(
          'small',
          {},
          [more, '◆'.repeat(steerCost(v.state, v.driver, x.order))].filter(Boolean).join(' · '),
        ),
      );
      el.addEventListener('mouseenter', () => v.hover(x));
      el.addEventListener('mouseleave', () => v.hover(null));
      return {
        key: `${x.order}${x.at.x},${x.at.y}`,
        at: cornerPoint(x.at, hasSteed(v.driver) ? 'cheval' : 'guepe'),
        keep: true,
        apart: [168, 46],
        el,
      };
    });
}

/** Tocsin : où il peut aller, et ce que son galop donne. */
function steedPanel(v: WaspView): HTMLElement[] {
  const s = v.state;
  const own = steedOf(s);
  const no = steerChoices(s, v.driver).filter((x) => x.why);
  const reasons = [...new Set(no.map((x) => `${nameOf(v, x).title} : ${x.why ?? ''}`))];
  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, own ? 'Où va Tocsin ?' : `${v.driver.name} saute en selle`),
      h(
        'span',
        { class: 'gp-sub' },
        `${own ? `${own.hp}/${own.hpMax} PV. ` : ''}Cliquez une place sur la route.`,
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
            ? `Au galop, jusqu’à ${steedReach(v.state)} places : le prochain coup de lance du tour a +${GALLOP.attack} et un dé de dégâts de plus. Entre les chars, la lance atteint ceux des deux bandes.`
            : 'Tocsin touche la route à hauteur de ce wagon. L’ennemi vise le cheval ou la cavalière. S’il tombe, elle saute à bord, ou la route la prend. Il revient à la halte.',
        ),
        reasons.length ? h('p', { class: 'gp-hint' }, `Impossible : ${reasons.join(' ')}`) : null,
      ),
      button('Fermer', v.close),
    ),
  ];
}

export function waspPanel(v: WaspView): HTMLElement[] {
  if (hasSteed(v.driver)) return steedPanel(v);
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
