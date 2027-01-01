/**
 * Une icône pour chaque notion du jeu (demande de Rémi, 01/01/2027) : avance, or, braise, pièces,
 * blessure… La même partout : bourse, carte de la Route, choix, butins.
 */
import { ICONS } from './conceptIcons.ts';
import type { Concept } from './conceptIcons.ts';
import { h } from './dom.ts';

export type { Concept };

export const conceptUrl = (c: Concept): string => `images/icones/${ICONS[c][0]}.webp`;
export const conceptName = (c: Concept): string => ICONS[c][1];

/** L'icône, et ce qu'elle compte s'il y a lieu. */
export function concept(c: Concept, text = '', tone = ''): HTMLElement {
  return h(
    'span',
    { class: `cpt${tone ? ` ${tone}` : ''}`, title: conceptName(c) },
    h('img', { src: conceptUrl(c), alt: conceptName(c), draggable: 'false' }),
    text ? h('b', {}, text) : null,
  );
}

/** La notion dont parle une ligne d'effet (« +20 po », « Des blessures », « Carte « … »). */
const WORDS: readonly (readonly [RegExp, Concept])[] = [
  [/XP/, 'xp'],
  [/la suite|plus facile/i, 'quete'],
  [/^Carte|carte/, 'carte'],
  [/\bpo\b|\bor\b|bourse/i, 'or'],
  [/braise/i, 'braise'],
  [/pièces?|métal/i, 'pieces'],
  [/cran|avance|temps|nuit/i, 'avance'],
  [/Grand-Mère/i, 'bete'],
  [/wagon/i, 'convoi'],
  [/battre|combat|ennemi|char\b/i, 'combat'],
  [/héroïsme|courage/i, 'courage'],
  [/garde/i, 'garde'],
  [/blessure|plumes|dégâts|perd/i, 'blessure'],
  [/PV|souffler|soin/i, 'soin'],
  [/ennuis|difficile/i, 'danger'],
  [/en mal|−\d$/i, 'dispute'],
  [/en bien|\+\d$/i, 'allie'],
  [/à bord|quelqu’un|passager/i, 'gens'],
  [/suites|piste|avantage/i, 'quete'],
  [/garder|butin|sac|rune/i, 'butin'],
];
export const conceptOf = (text: string): Concept =>
  WORDS.find(([re]) => re.test(text))?.[1] ?? 'butin';
