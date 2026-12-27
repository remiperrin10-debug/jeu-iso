/** Rogue Road : un combat gagné, trois récompenses, on en garde une. */
import type { GameState, RoadPrize, World } from '@jeu-iso/shared';
import { formatMoney, goldOwned, holderOf, itemById, roadCardById } from '@jeu-iso/shared';
import { h } from './dom.ts';
import { paint } from './goods.ts';
import {
  answersLine,
  cardKind,
  goodsIcon,
  onRoad,
  rarityName,
  roadCardIcon,
  servesLine,
} from './roadGoods.ts';

export interface PrizeView {
  state: GameState;
  world: World;
  pick: (index: number) => void;
}

function face(v: PrizeView, x: RoadPrize): { rar: number; parts: (HTMLElement | null)[] } {
  const { state: s, world } = v;
  const kind = (left: string, right = ''): HTMLElement =>
    h('span', { class: 'kind' }, h('i', {}, left), right ? h('em', {}, right) : null);
  if (x.kind === 'gold')
    return {
      rar: 1,
      parts: [
        kind('Bourse'),
        h('span', { class: 'pic' }, paint('or')),
        h('b', {}, `${x.po} po`),
        h(
          'span',
          { class: 'desc' },
          `Pour les recrues, les soins, les armes et les cartes. Vous en aurez ${goldOwned(s) + x.po}.`,
        ),
      ],
    };
  if (x.kind === 'card') {
    const c = roadCardById(x.card);
    if (!c) return { rar: 1, parts: [] };
    return {
      rar: c.rarity,
      parts: [
        kind(cardKind(c), rarityName(c)),
        h('span', { class: 'pic' }, roadCardIcon(c.id)),
        h('b', {}, c.name),
        h('span', { class: 'desc' }, c.effect),
        answersLine(s, c),
      ],
    };
  }
  const r = x.reward;
  const who = r.id === 'or' ? undefined : holderOf(s, world, r.id);
  return {
    rar: 1,
    parts: [
      kind(
        itemById(r.id).rune ? 'Rune' : 'Objet',
        r.worth ? `≈ ${formatMoney(Math.round(r.worth / 100) * 100)}` : '',
      ),
      h('span', { class: 'pic' }, goodsIcon(r.id)),
      h('b', {}, r.label),
      h('span', { class: 'desc' }, onRoad(r.description)),
      who
        ? h('small', { class: 'plus' }, `${servesLine(s, world, r.id)} Dans le sac de ${who.name}.`)
        : null,
    ],
  };
}

export function prizePanel(v: PrizeView): HTMLElement[] {
  const prize = v.state.road?.prize;
  if (!prize) return [];
  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, prize.why),
      h('span', { class: 'gp-sub' }, 'Une récompense, une seule'),
    ),
    h(
      'div',
      { class: 'gp-body' },
      h(
        'div',
        { class: 'rw-cards' },
        ...prize.options.map((x, i) => {
          const { rar, parts } = face(v, x);
          return h(
            'button',
            { type: 'button', class: `rw-card r${rar}`, onclick: () => v.pick(i) },
            ...parts,
          );
        }),
      ),
    ),
  ];
}
