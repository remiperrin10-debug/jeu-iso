/**
 * Rogue Riders : les paysages des aventures, peints (tools/assets/route.py et sources/route). Un fond
 * par paysage, un sujet posé devant ; chaque acte y met sa lumière (road.css).
 */
import type { LandId, PropId } from '@jeu-iso/shared';
import { h } from './dom.ts';
import { landImage, propImage, TALL } from './landIcons.ts';

/** Ceux qui éclairent autour d'eux. */
const BRIGHT = new Set<PropId>(['convoi', 'table', 'borne', 'tentes', 'feu', 'eclat']);

/** Le paysage, avec ou sans son sujet. */
export function landArt(land: LandId, act: 1 | 2 | 3, prop?: PropId): HTMLElement {
  const img = (src: string, cls: string): HTMLImageElement => {
    const i = document.createElement('img');
    i.src = src;
    i.alt = '';
    i.className = cls;
    i.draggable = false;
    return i;
  };
  const back = img(landImage(land), 'la-fond');
  // Le noir a sa propre lumière.
  const light = land === 'noir' ? 'nuit' : `acte-${act}`;
  const el = h('div', { class: `land-art ${light}`, 'aria-hidden': 'true' }, back);
  if (prop) {
    if (BRIGHT.has(prop)) el.append(h('i', { class: 'la-lueur' }));
    const front = img(propImage(prop), 'la-sujet');
    front.style.height = `${TALL[prop]}%`;
    el.append(h('i', { class: 'la-ombre' }), front);
  }
  return el;
}
