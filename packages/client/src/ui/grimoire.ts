/**
 * Le grimoire : deux pages. À gauche, les sorts connus, rang par rang ; à droite, les emplacements.
 * On glisse un sort sur un emplacement, ou on clique le sort puis l'emplacement. Les emplacements
 * où il irait s'allument ; ceux du programme de l'école ne prennent que ses sorts.
 */
import type { SpellcastingProfile } from '@jeu-iso/shared';
import {
  HEALS,
  HEAL_BARRED,
  preparableSpells,
  slotLayout,
  spellById,
  spellSummaryAt,
} from '@jeu-iso/shared';
import icones from '../render/icones.json';
import { h } from './dom.ts';

const PAINTED = new Set<string>(icones as string[]);

/** Image d'un sort, ou son initiale. */
export function spellImage(id: string): HTMLElement {
  return PAINTED.has(id)
    ? h('img', { src: `images/icones/${id}.webp`, alt: '', draggable: 'false' })
    : h('span', { class: 'letter' }, spellById(id).name.charAt(0));
}

export function grimoire(
  sc: SpellcastingProfile,
  prepared: readonly string[],
  /** Null : lecture seule (pendant une vague). */
  onChange: ((list: string[]) => void) | null,
  used: readonly boolean[] = [],
): HTMLElement {
  const layout = slotLayout(sc);
  const choices = layout.map((slot) => preparableSpells(sc, slot));
  const value = layout.map((_, i) => {
    const want = prepared[i] ?? '';
    return choices[i]?.includes(want) ? want : (choices[i]?.[0] ?? '');
  });
  const known = [...new Set(choices.flat())];
  const school = new Set(sc.curriculum?.spells ?? []);
  const ranks = [...new Set(known.map((id) => spellById(id).rank))].sort((a, b) => a - b);
  let picked: string | null = null;

  const about = h('div', { class: 'grim-about' }, 'Glissez un sort sur un emplacement.');
  const tell = (id: string, rank: number): void => {
    const sp = spellById(id);
    about.replaceChildren(
      h('b', {}, `${sp.name}${rank > sp.rank ? ` (au rang ${rank})` : ''}`),
      ` ${spellSummaryAt(sp, rank)}`,
      HEALS.has(id) ? h('em', { class: 'grim-warn' }, ` ${HEAL_BARRED}`) : '',
    );
  };

  const slots = layout.map((slot, i) => {
    const id = value[i] ?? '';
    const sp = id ? spellById(id) : null;
    const el = h(
      'div',
      {
        class: `grim-slot${slot.kind === 'curriculum' ? ' school' : ''}${used[i] ? ' used' : ''}`,
        onmouseenter: () => (id ? tell(id, slot.rank) : undefined),
        onclick: () => (picked ? place(i, picked) : undefined),
        ondragover: (e: Event) => {
          if (picked && choices[i]?.includes(picked)) e.preventDefault();
        },
        ondrop: (e: Event) => {
          e.preventDefault();
          if (picked) place(i, picked);
        },
      },
      sp ? spellImage(id) : null,
      h(
        'span',
        {},
        sp?.name ?? 'Vide',
        sp && sp.rank < slot.rank ? h('small', {}, `rang ${sp.rank}, intensifié`) : null,
        slot.kind === 'curriculum' ? h('small', {}, 'programme de l’école') : null,
        used[i] ? h('small', {}, 'dépensé') : null,
      ),
    );
    return el;
  });

  function place(i: number, id: string): void {
    if (!onChange || !choices[i]?.includes(id)) return;
    choose(null);
    if (value[i] !== id) onChange(value.map((x, j) => (j === i ? id : x)));
  }

  const spells = new Map<string, HTMLElement>();
  function choose(id: string | null): void {
    picked = id;
    for (const [k, el] of spells) el.classList.toggle('on', k === id);
    slots.forEach((el, i) => el.classList.toggle('fits', !!id && !!choices[i]?.includes(id)));
  }

  const card = (id: string): HTMLElement => {
    const n = value.filter((x) => x === id).length;
    const sp = spellById(id);
    const el = h(
      'button',
      {
        type: 'button',
        class: `grim-spell${n ? ' ready' : ''}`,
        draggable: onChange ? 'true' : 'false',
        onmouseenter: () => tell(id, sp.rank),
        onfocus: () => tell(id, sp.rank),
        onclick: () => (onChange ? choose(picked === id ? null : id) : undefined),
        ondragstart: (e: Event) => {
          (e as DragEvent).dataTransfer?.setData('text/plain', id);
          choose(id);
        },
        ondragend: () => choose(null),
      },
      spellImage(id),
      h('span', {}, sp.name),
      school.has(id) ? h('i', { title: 'Programme de l’école' }, '★') : null,
      n ? h('b', {}, `×${n}`) : null,
    );
    spells.set(id, el);
    return el;
  };

  const slotRanks = [...new Set(layout.map((x) => x.rank))];
  return h(
    'div',
    { class: 'grim' },
    h(
      'div',
      { class: 'grim-book' },
      h(
        'div',
        { class: 'grim-page' },
        h('h4', {}, 'Sorts connus'),
        ...ranks.flatMap((r) => [
          h('h5', {}, `Rang ${r}`),
          h(
            'div',
            { class: 'grim-spells' },
            ...known
              .filter((id) => spellById(id).rank === r)
              .sort((a, b) => spellById(a).name.localeCompare(spellById(b).name))
              .map(card),
          ),
        ]),
      ),
      h(
        'div',
        { class: 'grim-page' },
        h(
          'div',
          { class: 'grim-stick' },
          h('h4', {}, 'Emplacements'),
          ...slotRanks.flatMap((r) => [
            h('h5', {}, `Rang ${r}`),
            h('div', { class: 'grim-slots' }, ...slots.filter((_, i) => layout[i]?.rank === r)),
          ]),
          about,
        ),
      ),
    ),
  );
}
