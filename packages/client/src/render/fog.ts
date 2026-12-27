/**
 * Lot 8 : brouillard de guerre. On ne voit que ce que voit son personnage :
 *  - en combat, le personnage dont c'est le tour s'il est à nous, sinon le dernier des nôtres à
 *    avoir joué ; hors combat, le personnage sélectionné ;
 *  - le terrain déjà vu reste dessiné en sombre, sans les créatures ; le reste est noir ;
 *  - la lumière faible assombrit (ce qui s'y trouve est masqué) ; vu dans le noir (vision dans le
 *    noir), tout est en gris.
 *  - en mode survie, toute la garnison partage ce qu'elle voit : héros et gardes se parlent. Cela
 *    ne change que l'affichage : chacun vise selon ce qu'il voit lui-même.
 * Nos alliés restent toujours affichés (on sait où sont ses compagnons).
 * La mémoire du terrain est gardée par carte dans le navigateur (localStorage, par partie).
 */
import type { Creature, GameState, MapIndex, World } from '@jeu-iso/shared';
import {
  ROAD_MAP,
  SEEN_CLEAR,
  SEEN_CONCEALED,
  SEEN_DARKVISION,
  SEEN_NONE,
  viewOf,
} from '@jeu-iso/shared';
import type { MapView } from './mapView.ts';
import { RIM_COLOR } from './mapView.ts';

/** Assombrit une couleur (facteur de 0 à 1). */
function scale(c: number, f: number): number {
  const r = Math.round(((c >> 16) & 255) * f);
  const g = Math.round(((c >> 8) & 255) * f);
  const b = Math.round((c & 255) * f);
  return (r << 16) | (g << 8) | b;
}

/** Gris bleuté (vision dans le noir : en noir et blanc), assombri. */
function grey(c: number, f: number): number {
  const l = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15;
  const v = Math.round(l * f);
  return (Math.round(v * 0.85) << 16) | (Math.round(v * 0.9) << 8) | Math.min(255, v);
}

const KNOWN = 1;

export class Fog {
  private memory = new Map<string, Uint8Array>();
  private view: Uint8Array | null = null;
  private applied: Uint8Array | null = null;
  private mapId = '';
  viewerId: string | null = null;
  private lastViewer: string | null = null;
  private readonly storageKey: string | null;

  constructor(storageKey: string | null) {
    this.storageKey = storageKey;
  }

  /** Personnage dont on montre la vue. */
  pickViewer(state: GameState, canControl: (id: string) => boolean): Creature | null {
    const mine = (c: Creature | undefined): c is Creature =>
      !!c &&
      c.side === 'party' &&
      !c.dead &&
      !c.summon &&
      !c.structure &&
      !c.npcAlly &&
      canControl(c.id);
    const byId = (id: string | null | undefined): Creature | undefined =>
      id ? state.creatures.find((c) => c.id === id && c.mapId === state.mapId) : undefined;
    let viewer: Creature | undefined;
    if (state.combat) {
      const active = byId(state.combat.activeId);
      if (mine(active)) viewer = active;
    } else {
      const sel = byId(state.selectedIds[0]);
      if (mine(sel)) viewer = sel;
    }
    if (!viewer) {
      const last = byId(this.lastViewer);
      if (mine(last)) viewer = last;
    }
    if (!viewer) viewer = state.creatures.find((c) => c.mapId === state.mapId && mine(c));
    if (viewer) this.lastViewer = viewer.id;
    this.viewerId = viewer?.id ?? null;
    return viewer ?? null;
  }

  private memoryOf(index: MapIndex): Uint8Array {
    const id = index.def.id;
    let m = this.memory.get(id);
    if (m && m.length === index.size) return m;
    m = new Uint8Array(index.size);
    const saved = this.storageKey ? this.read(id) : null;
    if (saved && saved.length === index.size) m.set(saved);
    this.memory.set(id, m);
    return m;
  }

  private read(mapId: string): Uint8Array | null {
    try {
      const raw = localStorage.getItem(`${this.storageKey}.${mapId}`);
      if (!raw) return null;
      const bin = atob(raw);
      const out = new Uint8Array(bin.length * 8);
      for (let i = 0; i < bin.length; i++)
        for (let b = 0; b < 8; b++) out[i * 8 + b] = (bin.charCodeAt(i) >> b) & 1;
      return out;
    } catch {
      return null;
    }
  }

  private write(mapId: string, m: Uint8Array): void {
    if (!this.storageKey) return;
    try {
      let bin = '';
      for (let i = 0; i < m.length; i += 8) {
        let byte = 0;
        for (let b = 0; b < 8; b++) if (m[i + b]) byte |= 1 << b;
        bin += String.fromCharCode(byte);
      }
      localStorage.setItem(`${this.storageKey}.${mapId}`, btoa(bin));
    } catch {
      /* stockage plein ou indisponible : la mémoire reste pour la séance */
    }
  }

  /** Recalcule la vue et redessine les cases qui ont changé. */
  refresh(
    state: GameState,
    world: World,
    mapView: MapView,
    canControl: (id: string) => boolean,
    /** Ceux qui partagent leur vue avec le personnage (la garnison, en survie). */
    allies: readonly Creature[] = [],
  ): void {
    const index = mapView.index;
    if (this.mapId !== index.def.id) {
      this.mapId = index.def.id;
      this.applied = null;
    }
    const viewer = this.pickViewer(state, canControl);
    const view = viewer
      ? Uint8Array.from(viewOf(state, world, viewer))
      : new Uint8Array(index.size);
    for (const a of allies) {
      if (a.id === viewer?.id) continue;
      const v = viewOf(state, world, a);
      for (let k = 0; k < view.length; k++) view[k] = Math.max(view[k] ?? 0, v[k] ?? 0);
    }
    this.view = view;
    const mem = this.memoryOf(index);
    let learned = false;
    for (let k = 0; k < view.length; k++) {
      if ((view[k] ?? 0) > SEEN_NONE && mem[k] !== KNOWN) {
        mem[k] = KNOWN;
        learned = true;
      }
    }
    if (learned) this.write(index.def.id, mem);
    const prev = this.applied;
    for (const r of mapView.records) {
      const k = index.keyOf(r.cell);
      const v = view[k] ?? 0;
      const code = v > SEEN_NONE ? 4 + v : mem[k] === KNOWN ? 1 : 0;
      if (prev && prev[k] === code) continue;
      const base = r.tint;
      if (code === 0) {
        r.image.setVisible(false);
        r.prop?.setVisible(false);
        for (const x of r.rims) x.setVisible(false);
      } else {
        const shade = (c: number): number =>
          code === 1
            ? r.room
              ? scale(c, index.def.id === ROAD_MAP ? 0.72 : 0.42)
              : grey(c, 0.32)
            : v === SEEN_DARKVISION
              ? grey(c, 0.62)
              : v === SEEN_CONCEALED
                ? scale(c, 0.62)
                : c;
        r.image.setVisible(true).setTint(shade(base));
        r.prop?.setVisible(true).setTint(shade(0xffffff));
        for (const x of r.rims) x.setVisible(true).setTint(shade(RIM_COLOR));
      }
    }
    const applied = new Uint8Array(index.size);
    for (const r of mapView.records) {
      const k = index.keyOf(r.cell);
      const v = view[k] ?? 0;
      applied[k] = v > SEEN_NONE ? 4 + v : mem[k] === KNOWN ? 1 : 0;
    }
    this.applied = applied;
  }

  /** Comment la case est vue maintenant (SEEN_*). */
  seen(index: MapIndex, pos: { x: number; y: number; layer: 0 | 1 }): number {
    if (!this.view) return SEEN_CLEAR;
    return this.view[index.keyOf(pos)] ?? SEEN_NONE;
  }

  /** La case a-t-elle déjà été vue ? */
  known(index: MapIndex, pos: { x: number; y: number; layer: 0 | 1 }): boolean {
    return this.memoryOf(index)[index.keyOf(pos)] === KNOWN;
  }

  /** Terrain connu d'avance (la garnison connaît les alentours) : sombre, mais dessiné. */
  learnAll(index: MapIndex): void {
    const m = this.memoryOf(index);
    if (m.every((x) => x === KNOWN)) return;
    m.fill(KNOWN);
    this.applied = null;
    this.write(index.def.id, m);
  }

  /** La carte a été redessinée : tout reteinter, sans rien oublier. */
  repaint(): void {
    this.applied = null;
  }

  /** Oublie la mémoire (nouvelle partie). */
  forget(): void {
    this.memory.clear();
    this.applied = null;
  }
}
