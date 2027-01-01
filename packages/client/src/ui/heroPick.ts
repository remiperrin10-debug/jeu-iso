/**
 * Choix du héros avant la run (26/12/2026) : une rangée de figures, dont celles qui restent à ouvrir,
 * et la fiche de celle qu'on regarde : son histoire, son pouvoir, son prix, ses cartes.
 */
import { HOW_TO_PLAY } from './playTips.ts';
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
import { captainOpen, customIsOpen, kitOpen, record, variantOpen } from './unlocks.ts';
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
  const custom = (locked: string | null): HTMLElement =>
    card(
      'Votre magicien',
      'ascendance, école et dons au choix',
      'fenn',
      locked,
      chosen === undefined,
      () => on.pick('custom'),
    );
  const kit = (k: KitDef, locked: string | null): HTMLElement =>
    card(k.name, k.title, kitArt(k.id), locked, chosen === k.id, () => on.pick(kitSpec(k.id)));
  // La Route ne montre que ceux qui sont ouverts ; les autres se voient dans le profil.
  if (road)
    return h(
      'div',
      { class: 'hp-row' },
      ...[...ROAD_KITS, ...KITS].filter((k) => captainOpen(k.id)).map((k) => kit(k, null)),
      captainOpen('custom') ? custom(null) : null,
    );
  return h(
    'div',
    { class: 'hp-row' },
    ...KITS.map((k) => kit(k, kitOpen(k.id) ? null : unlockHint(k.id, record()))),
    custom(customIsOpen() ? null : unlockHint('custom', record())),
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
  return chip;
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
            : `Gagnez avec ce ${road ? 'Capitaine' : 'héros'}, puis répondez à la question qu’on vous posera.`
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
      road && HOW_TO_PLAY[k.id] ? line('Comment le jouer.', 'play', HOW_TO_PLAY[k.id] ?? '') : null,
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
    // Sur la Route, une variante encore fermée ne se voit que dans le profil.
    road && !k.variants.some((v) => variantOpen(k.id, v.id))
      ? null
      : h(
          'div',
          { class: 'hp-side' },
          h('label', { class: 'hb-label' }, 'Version'),
          h(
            'div',
            { class: 'hb-picks' },
            variant(undefined),
            ...k.variants.filter((v) => !road || variantOpen(k.id, v.id)).map((v) => variant(v.id)),
          ),
        ),
    h(
      'details',
      { class: 'hp-traits' },
      h(
        'summary',
        {},
        `Ses ${k.traits.length} cartes, à gagner ${road ? 'en chemin' : 'pendant la run'}`,
      ),
      h('div', {}, ...k.traits.map(traitChip)),
    ),
  );
  return sheet;
}
