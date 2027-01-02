/** Images des articles, des récompenses et des cartes de vague. */
import type { Reward } from '@jeu-iso/shared';
import {
  GUARD_SPECS,
  companionOfEntry,
  relicById,
  specOfReward,
  trainingOfEntry,
} from '@jeu-iso/shared';
import { itemIcon } from './bagPanel.ts';
import { PERK_ICONS } from './campIcons.ts';
import { h, portraitImg } from './dom.ts';

/** Icône peinte de l'interface (public/images/icones). */
export function paint(name: string): HTMLElement {
  return h(
    'span',
    { class: 'it-icon paint' },
    h('img', { src: `images/icones/${name}.webp`, alt: '' }),
  );
}

/** Image d'un article ou d'une récompense : objet, garde, renfort, relique ou or. */
export function goodsIcon(id: string): HTMLElement | null {
  const expert = specOfReward(id);
  const face =
    id === 'garde'
      ? 'garde-fortin'
      : expert
        ? GUARD_SPECS[expert].templateId
        : (companionOfEntry(id) ?? trainingOfEntry(id));
  if (face) return h('span', { class: 'it-icon face' }, portraitImg(face));
  if (relicById(id)) return paint(`relique-${id}`);
  if (id === 'or' || id === 'pieces') return paint(id);
  if (id === 'decoction') return paint('infirmerie');
  if (id === 'chausse-trappes') return paint('ouvrage-chausse-trappes');
  return itemIcon(id);
}

/** Image d'une carte de vague. */
export function cardIcon(r: Reward): HTMLElement | null {
  const perk = PERK_ICONS[r.id];
  if (perk) return paint(perk);
  if (r.family === 'sort') return paint(r.id.replace('sort-', ''));
  if (r.family === 'don') return paint('niveau');
  return goodsIcon(r.id);
}
