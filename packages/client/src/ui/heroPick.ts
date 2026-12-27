/**
 * Choix du héros avant la run (26/12/2026) : une rangée de figures, dont celles qui restent à ouvrir,
 * et la fiche de celle qu'on regarde : son histoire, son pouvoir, son prix, ses cartes.
 */
import type { HeroSpec, KitDef, KitId, VariantId } from '@jeu-iso/shared';
import {
  HERO_ROADS,
  KITS,
  ROAD_KITS,
  RARITY_NAMES,
  buildHeroTemplate,
  kitById,
  kitSpec,
  unlockHint,
} from '@jeu-iso/shared';
import { PERK_ICONS } from './campIcons.ts';
import { h, portraitImg } from './dom.ts';
import { paint } from './goods.ts';
import { customIsOpen, kitOpen, record, variantOpen } from './unlocks.ts';
import { kitArt } from '../render/art.ts';

export interface HeroPickHandlers {
  /** Un héros ouvert, avec sa variante ; « custom » : le magicien personnalisé. */
  pick: (spec: HeroSpec | 'custom') => void;
}

/** La rangée : les héros dans l'ordre où ils s'ouvrent, puis le magicien personnalisé. */
export function heroRow(
  chosen: KitId | undefined,
  on: HeroPickHandlers,
  road = false,
): HTMLElement {
  const card = (
    title: string,
    sub: string,
    art: string,
    locked: string | null,
    selected: boolean,
    pick: () => void,
  ): HTMLElement =>
    h(
      'button',
      {
        type: 'button',
        class: `hp-card${selected ? ' on' : ''}${locked ? ' locked' : ''}`,
        disabled: !!locked,
        onclick: pick,
      },
      portraitImg(art),
      h('b', {}, locked ? '?' : title),
      h('span', {}, locked ?? sub),
    );
  return h(
    'div',
    { class: 'hp-row' },
    ...[...(road ? ROAD_KITS : []), ...KITS].map((k) =>
      card(
        k.name,
        k.title,
        kitArt(k.id),
        kitOpen(k.id) ? null : unlockHint(k.id, record()),
        chosen === k.id,
        () => on.pick(kitSpec(k.id)),
      ),
    ),
    card(
      'Votre magicien',
      'ascendance, école et dons au choix',
      'fenn',
      customIsOpen() ? null : unlockHint('custom', record()),
      chosen === undefined,
      () => on.pick('custom'),
    ),
  );
}

/** Une carte propre au héros, en petit. */
export function traitChip(t: KitDef['traits'][number]): HTMLElement {
  const chip = h(
    'span',
    { class: `hp-trait r${t.rarity}`, title: RARITY_NAMES[t.rarity] },
    paint(PERK_ICONS[`heros-${t.id}`] ?? 'niveau'),
    h('b', {}, t.name),
    h('small', {}, t.effect),
  );
  // La page de la Route a son adresse à elle.
  return new URLSearchParams(location.search).has('route') ? roadWords(chip) : chip;
}

/** Sur la Route, il n'y a pas de vagues : des combats, et des haltes. */
const FIGHT_WORDS: readonly (readonly [RegExp, string])[] = [
  [/entre deux vagues/gi, 'aux haltes'],
  [/la vague suivante/g, 'le combat suivant'],
  [/de la vague/g, 'du combat'],
  [/la vague/g, 'le combat'],
  [/vague/g, 'combat'],
];

export function roadWords<T extends Node>(root: T): T {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode;
    if (/vague/.test(n.nodeValue ?? ''))
      n.nodeValue = FIGHT_WORDS.reduce((t, [a, b]) => t.replace(a, b), n.nodeValue ?? '');
  }
  return root;
}

/** La fiche du héros choisi. */
export function heroSheet(
  spec: HeroSpec,
  stats: (t: ReturnType<typeof buildHeroTemplate>) => HTMLElement,
  on: HeroPickHandlers,
  road = false,
): HTMLElement {
  const k = kitById(spec.kit);
  if (!k) return h('div', {});
  const variant = (id: VariantId | undefined): HTMLElement => {
    const v = k.variants.find((x) => x.id === id);
    const open = !v || variantOpen(k.id, v.id);
    return h(
      'button',
      {
        type: 'button',
        class: `hb-pick${spec.variant === id ? ' on' : ''}`,
        disabled: !open,
        onclick: () => on.pick(kitSpec(k.id, id)),
      },
      h('b', {}, v ? (open ? v.name : 'Variante à découvrir') : 'Version d’origine'),
      h(
        'span',
        {},
        v
          ? open
            ? v.effect
            : 'Gagnez avec ce héros, puis répondez à la question qu’on vous posera.'
          : 'Le pouvoir et le prix, tels quels.',
      ),
    );
  };
  const line = (label: string, kind: string, text: string): HTMLElement =>
    h('p', { class: `hp-line ${kind}` }, h('b', {}, label), ' ', text);
  const sheet = h(
    'div',
    { class: 'hp-sheet' },
    h('div', { class: 'hp-face' }, portraitImg(kitArt(k.id))),
    h(
      'div',
      { class: 'hp-text' },
      h('h3', {}, `${k.name}, ${k.title}`),
      h('span', { class: 'hp-role' }, k.role),
      h('p', { class: 'story' }, road ? HERO_ROADS[k.id].story : k.story),
      line('Pouvoir.', 'power', k.power),
      line('Prix.', 'price', k.price),
      road && k.id === 'cendre'
        ? line(
            'Sur la Route.',
            'relic',
            'Le cœur, ici, est un éclat du dieu : 60 PV, soigné aux haltes comme les autres. Grand-Mère reste à part : si l’éclat se brise, la partie continue.',
          )
        : null,
      line(`${k.relic.name}.`, 'relic', k.relic.effect),
      ...(k.souls
        ? k.souls.map((x, soul) =>
            h(
              'div',
              { class: 'hp-soul' },
              h('b', {}, `${x.name}, ${x.summary.toLowerCase()}`),
              stats(buildHeroTemplate({ ...spec, soul: soul as 0 | 1 | 2 }, 3)),
            ),
          )
        : [stats(buildHeroTemplate(spec, 3))]),
    ),
    h(
      'div',
      { class: 'hp-side' },
      h('label', { class: 'hb-label' }, 'Version'),
      h('div', { class: 'hb-picks' }, variant(undefined), variant('a'), variant('b')),
    ),
    h(
      'details',
      { class: 'hp-traits' },
      h('summary', {}, `Ses ${k.traits.length} cartes, à gagner pendant la run`),
      h('div', {}, ...k.traits.map(traitChip)),
    ),
  );
  return road ? roadWords(sheet) : sheet;
}
