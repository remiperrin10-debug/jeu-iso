/**
 * Rogue Riders, lot D : des étiquettes HTML accrochées à un point de la carte. Elles suivent la
 * caméra ; on clique ainsi un char, une place sur la route, un wagon ou un endroit à pied.
 */
import { h } from './dom.ts';

export interface WorldTag {
  key: string;
  /** Point du monde (pixels de la carte) où l'accrocher. */
  at: { x: number; y: number };
  el: HTMLElement;
  /** Ramenée au bord si elle sort de l'écran. */
  keep?: boolean;
  /** Place qu'il lui faut (largeur, hauteur) : les voisines s'écartent. */
  apart?: readonly [number, number];
}

interface Eye {
  worldView: { x: number; y: number };
  zoom: number;
}

export class WorldTags {
  readonly el = h('div', { class: 'rr-tags' });
  private list: readonly WorldTag[] = [];
  private seen = '';

  set(list: readonly WorldTag[]): void {
    this.list = list;
    this.seen = '';
    this.el.replaceChildren(...list.map((t) => t.el));
    if (this.eye) this.follow(this.eye);
  }

  private eye: Eye | null = null;

  /** À chaque image : la caméra a pu bouger. */
  follow(eye: Eye): void {
    this.eye = eye;
    if (this.list.length === 0) return;
    const { x, y } = eye.worldView;
    const now = `${x.toFixed(1)}|${y.toFixed(1)}|${eye.zoom.toFixed(3)}|${innerWidth}|${innerHeight}`;
    if (now === this.seen) return;
    this.seen = now;
    const spots = this.list.map((t) => {
      let px = (t.at.x - x) * eye.zoom;
      let py = (t.at.y - y) * eye.zoom;
      if (t.keep) {
        px = Math.min(innerWidth - 60, Math.max(60, px));
        py = Math.min(innerHeight - 120, Math.max(90, py));
      }
      return { t, px, py };
    });
    // Deux étiquettes ne se recouvrent pas : elles s'écartent, au plus court.
    for (let n = 0; n < 12; n++)
      for (const a of spots)
        for (const b of spots) {
          if (a === b || !a.t.apart || !b.t.apart) continue;
          const dx = b.px - a.px;
          const dy = b.py - a.py;
          const ox = a.t.apart[0] - Math.abs(dx);
          const oy = a.t.apart[1] - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          if (ox < oy) {
            const k = ((dx < 0 ? -1 : 1) * ox) / 4;
            a.px -= k;
            b.px += k;
          } else {
            const k = ((dy < 0 ? -1 : 1) * oy) / 4;
            a.py -= k;
            b.py += k;
          }
        }
    for (const { t, px, py } of spots)
      t.el.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px) translate(-50%, -50%)`;
  }
}
