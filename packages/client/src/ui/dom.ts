/** Petites fonctions des panneaux HTML : créer un élément, un bouton, un portrait. */
import { characterColor, cssColor } from '../config.ts';
import { portraitUrl } from '../render/art.ts';
import { words } from './words.ts';

export type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | ((e: Event) => void) | undefined>;

export function h(tag: string, attrs: Attrs = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (v === true) el.setAttribute(k, '');
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, k === 'title' ? words(v) : v);
  }
  for (const c of children)
    if (c !== null && c !== undefined && c !== false)
      el.append(typeof c === 'string' ? words(c) : c);
  return el;
}

/**
 * Habillage : portrait peint d'un personnage (rien si l'image n'existe pas). `who` : cadre à la
 * couleur de ce personnage, car deux visages se ressemblent parfois.
 */
export function portraitImg(id: string, who?: string): HTMLElement | null {
  const src = portraitUrl(id);
  if (!src) return null;
  const style = who ? `border: 2px solid ${cssColor(characterColor(who))}` : undefined;
  return h('img', { class: 'gp-portrait', src, alt: '', style });
}

/**
 * Un choix qui ne donnera pas ce qu'il promet : `note` est l'avertissement à afficher tout de suite ;
 * `ask` arrête le premier clic (il insiste) et laisse passer le second.
 */
export function warned(warn: string | null | undefined): {
  note: HTMLElement | null;
  ask: (act: () => void) => () => void;
} {
  if (!warn) return { note: null, ask: (act) => act };
  const note = h('span', { class: 'sv-warn', role: 'alert' }, warn);
  let asked = false;
  return {
    note,
    ask: (act) => () => {
      if (asked) return act();
      asked = true;
      note.classList.add('ask');
      note.textContent = `${warn} Recliquez pour le prendre quand même.`;
    },
  };
}

/** « 3 pièces », « 1 pièce », « 0 pièce ». */
export const pieces = (n: number): string => `${n} pièce${n > 1 ? 's' : ''}`;

/** Un prix : « 3 pièces », « offert ». */
export const priceTag = (n: number): string =>
  n === 0 ? 'offert' : `${n} pièce${n > 1 ? 's' : ''}`;

export function button(
  label: string,
  onClick: () => void,
  opts: { primary?: boolean; disabled?: string | false; title?: string } = {},
): HTMLElement {
  return h(
    'button',
    {
      type: 'button',
      class: opts.primary ? 'gp-btn primary' : 'gp-btn',
      disabled: !!opts.disabled,
      title: opts.disabled || opts.title,
      onclick: onClick,
    },
    label,
  );
}
