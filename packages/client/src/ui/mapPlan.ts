/**
 * Petit plan de la carte pendant les préparatifs (survie) : murs, portes, cœur, défenseurs,
 * ouvrages, arrivées et trajets annoncés. Même orientation que la vue ; un clic y mène la caméra.
 */
import type Phaser from 'phaser';
import type { Pos } from '@jeu-iso/shared';
import { arrivalSides, enemyRoutes, survivalMapOf, bearerOf, heartCell } from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { h } from './dom.ts';

/** Demi-largeur et demi-hauteur d'une case, en pixels du plan. */
const HW = 4.4;
const HH = 2.2;

const FLOOR = '#8d8672';
const OUTSIDE = '#56503f';
const DOOR_OPEN = '#79c46b';
const DOOR_SHUT = '#e0a03a';
const HEART = '#7fe3ff';

export class MapPlan {
  readonly el: HTMLElement;
  private readonly canvas = document.createElement('canvas');
  private readonly session: Session;
  private key = '';

  constructor(session: Session, game: Phaser.Game) {
    this.session = session;
    this.canvas.addEventListener('click', (e) => {
      const at = this.cellAt(e.offsetX, e.offsetY);
      if (at) game.events.emit('look-cell', at);
    });
    this.el = h(
      'div',
      { class: 'sv-plan hidden' },
      this.canvas,
      h(
        'div',
        { class: 'sv-plan-key' },
        h('i', { style: `background:${HEART}` }),
        'cœur',
        h('i', { style: 'background:#ffe066' }),
        'héros',
        h('i', { style: 'background:#8fb0dd' }),
        'gardes',
        h('i', { style: `background:${DOOR_OPEN}` }),
        'porte ouverte',
        h('i', { style: `background:${DOOR_SHUT}` }),
        'fermée',
        h('i', { style: 'background:#ff5a3c' }),
        'ennemis',
      ),
    );
  }

  private size(): { w: number; h: number } | null {
    const map = this.session.world.maps[this.session.state.mapId];
    return map ? { w: map.def.width, h: map.def.height } : null;
  }

  private at(p: { x: number; y: number }): { x: number; y: number } {
    const n = this.size()?.h ?? 0;
    return { x: (p.x - p.y + n) * HW, y: (p.x + p.y + 1) * HH };
  }

  private cellAt(px: number, py: number): Pos | null {
    const n = this.size();
    if (!n) return null;
    const a = px / HW - n.h;
    const b = py / HH - 1;
    const x = Math.round((a + b) / 2);
    const y = Math.round((b - a) / 2);
    return x >= 0 && y >= 0 && x < n.w && y < n.h ? { x, y, layer: 0 } : null;
  }

  refresh(shown: boolean): void {
    this.el.classList.toggle('hidden', !shown);
    if (!shown) return;
    const s = this.session.state;
    const world = this.session.world;
    const map = world.maps[s.mapId];
    const n = this.size();
    if (!map || !n || !s.survival) return;
    const routes = enemyRoutes(s, world);
    const key = `${s.rev}|${s.mapId}`;
    if (key === this.key) return;
    this.key = key;
    const ratio = window.devicePixelRatio || 1;
    const w = (n.w + n.h) * HW;
    const height = (n.w + n.h) * HH + 2;
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${height}px`;
    const g = this.canvas.getContext('2d');
    if (!g) return;
    g.scale(ratio, ratio);
    const site = survivalMapOf(s);
    const tile = (p: { x: number; y: number }, color: string, k = 1): void => {
      const { x, y } = this.at(p);
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x, y - HH * k);
      g.lineTo(x + HW * k, y);
      g.lineTo(x, y + HH * k);
      g.lineTo(x - HW * k, y);
      g.fill();
    };
    for (const c of map.def.cells)
      if (c.walkable) tile(c, c.layer === 1 ? '#a57f4d' : site.walls(c) ? FLOOR : OUTSIDE, 1.15);
    const dot = (p: { x: number; y: number }, color: string, r: number): void => {
      const { x, y } = this.at(p);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = color;
      g.strokeStyle = '#140d07';
      g.lineWidth = 1;
      g.fill();
      g.stroke();
    };
    for (const c of s.creatures)
      if (c.mapId === s.mapId && c.structure && !c.dead && c.structure !== 'heart') {
        const gate = c.structure === 'door' || c.structure === 'gate';
        tile(c.pos, gate ? (c.doorOpen ? DOOR_OPEN : DOOR_SHUT) : '#c98d4a', gate ? 2 : 1.1);
      }
    for (const r of routes) {
      g.beginPath();
      r.path.forEach((p, i) => {
        const { x, y } = this.at(p);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.strokeStyle = '#ff5a3c';
      g.lineWidth = 1 + 1.5 * r.share;
      g.globalAlpha = 0.5 + 0.5 * r.share;
      g.stroke();
      g.globalAlpha = 1;
    }
    for (const side of arrivalSides(s) ?? []) {
      const at = map.def.spawns[side];
      if (at) dot(at, '#ff5a3c', 4);
    }
    const [hx, hy] = heartCell(s, site.heart);
    dot({ x: hx, y: hy }, HEART, bearerOf(s) ? 5 : 4);
    for (const c of s.creatures)
      if (c.mapId === s.mapId && !c.dead && !c.structure && c.side === 'party')
        dot(c.pos, c.npcAlly ? '#8fb0dd' : '#ffe066', c.npcAlly ? 2.2 : 3);
  }
}
