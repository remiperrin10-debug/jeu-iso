import Phaser from 'phaser';
import type { Cell, GameEvent, GameState, MapIndex } from '@jeu-iso/shared';
import { findPath, pickCell, samePos } from '@jeu-iso/shared';
import { FADE_MS, UI_BAR_HEIGHT } from '../config.ts';
import { CameraController } from '../input/cameraController.ts';
import { bindShortcuts } from '../input/shortcuts.ts';
import { CharacterView } from '../render/characterView.ts';
import { DebugOverlay } from '../render/debugOverlay.ts';
import { MapView } from '../render/mapView.ts';
import { isOccluded } from '../render/occlusion.ts';
import { PathPreview } from '../render/pathPreview.ts';
import type { Session } from '../session.ts';

/**
 * Scène du monde : affiche la carte et les pions à partir du GameState,
 * et transforme les clics en intentions envoyées à la session.
 */
export class WorldScene extends Phaser.Scene {
  private session!: Session;
  private mapView: MapView | undefined;
  private readonly views = new Map<string, CharacterView>();
  private preview!: PathPreview;
  private debug!: DebugOverlay;
  private cameraCtl!: CameraController;
  private anyMoving = false;
  private pendingTransition = false;
  private transitioning = false;
  private hoverKey = '';

  constructor() {
    super('World');
  }

  create(): void {
    this.session = this.registry.get('session') as Session;
    this.cameraCtl = new CameraController(this);
    this.preview = new PathPreview(this);
    this.debug = new DebugOverlay(this);
    this.buildMap();
    this.centerOnSelection(false);

    bindShortcuts(this, {
      selectIndex: (i, add) => this.selectIndex(i, add),
      selectAll: () => this.selectAll(),
      centerOnSelection: () => this.centerOnSelection(true),
      toggleGrid: () => this.debug.toggle(this.index),
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onPointerDown(p));

    const unsubscribe = this.session.subscribe((state, events) =>
      this.onStateChange(state, events),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
  }

  private get index(): MapIndex {
    if (!this.mapView) throw new Error('Carte non affichée.');
    return this.mapView.index;
  }

  /** (Re)construit l'affichage de la carte courante et place les pions sans animation. */
  private buildMap(): void {
    const state = this.session.state;
    const index = this.session.world.maps[state.mapId];
    if (!index) throw new Error(`Carte inconnue : ${state.mapId}`);
    this.mapView?.destroy();
    this.mapView = new MapView(this, index);
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    for (const c of state.characters) this.views.set(c.id, new CharacterView(this, c, index));
    this.syncSelection(state);
    this.debug.refresh(index);
    this.preview.showHover(undefined, true);
    this.preview.clear();
    this.hoverKey = '';
    this.game.events.emit('map-displayed', index.def.id);
  }

  private onStateChange(state: GameState, events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'moved') this.views.get(e.characterId)?.startPath(e.path);
      if (e.type === 'mapChanged') this.pendingTransition = true;
    }
    this.syncSelection(state);
    this.hoverKey = '';
  }

  private syncSelection(state: GameState): void {
    for (const [id, v] of this.views) v.setSelected(state.selectedIds.includes(id));
  }

  // -------------------------------------------------------------------------
  // Sélection (F6)

  private selectIndex(i: number, add: boolean): void {
    const c = this.session.state.characters[i];
    if (c) this.selectCharacter(c.id, add);
  }

  private selectCharacter(id: string, add: boolean): void {
    const current = this.session.state.selectedIds;
    if (!add) {
      this.session.select([id]);
    } else if (current.includes(id)) {
      this.session.select(current.filter((s) => s !== id));
    } else {
      this.session.select([...current, id]);
    }
  }

  private selectAll(): void {
    const { characters, selectedIds } = this.session.state;
    const leader = selectedIds[0] ?? characters[0]?.id;
    if (!leader) return;
    this.session.select([leader, ...characters.map((c) => c.id).filter((id) => id !== leader)]);
  }

  private centerOnSelection(animate: boolean): void {
    const { selectedIds } = this.session.state;
    const views = [...this.views.values()].filter(
      (v) => selectedIds.length === 0 || selectedIds.includes(v.id),
    );
    if (views.length === 0) return;
    const x = views.reduce((s, v) => s + v.feet.x, 0) / views.length;
    const y = views.reduce((s, v) => s + v.feet.y, 0) / views.length;
    this.cameraCtl.centerOn(x, y - 20, animate);
  }

  // -------------------------------------------------------------------------
  // Souris

  private isOverUi(pointer: Phaser.Input.Pointer): boolean {
    return pointer.y > this.scale.height - UI_BAR_HEIGHT;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.button !== 0 || this.isOverUi(pointer)) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const shift = pointer.event instanceof MouseEvent && pointer.event.shiftKey;

    // Clic sur un pion : sélection. Le pion le plus en avant l'emporte.
    const hit = [...this.views.values()]
      .filter((v) => v.hitTest(world.x, world.y))
      .sort((a, b) => b.depth - a.depth)[0];
    if (hit) {
      this.selectCharacter(hit.id, shift);
      return;
    }

    if (this.anyMoving || this.transitioning || this.pendingTransition) return;
    if (this.session.state.selectedIds.length === 0) return;
    const cell = pickCell(this.index, world.x, world.y);
    if (!cell) return;
    if (!this.session.moveSelection(cell)) this.game.events.emit('toast', 'Case inaccessible');
  }

  /** Survol (F5) et prévisualisation du chemin du premier personnage sélectionné (F7). */
  private updateHover(): void {
    const pointer = this.input.activePointer;
    const cam = this.cameras.main;
    const busy = this.anyMoving || this.transitioning || this.pendingTransition;
    let cell: Cell | undefined;
    if (!this.isOverUi(pointer) && !this.cameraCtl.isDragging) {
      const world = cam.getWorldPoint(pointer.x, pointer.y);
      cell = pickCell(this.index, world.x, world.y);
    }
    const state = this.session.state;
    const key = `${cell ? this.index.keyOf(cell) : -1}|${state.rev}|${busy}|${cam.zoom.toFixed(3)}`;
    if (key === this.hoverKey) return;
    this.hoverKey = key;

    const leader = state.characters.find((c) => c.id === state.selectedIds[0]);
    if (!cell || busy || !leader) {
      this.preview.showHover(cell, true);
      this.preview.clear();
      return;
    }
    const isOccupied = (c: Cell): boolean =>
      state.characters.some((ch) => ch.id !== leader.id && samePos(ch.pos, c));
    if (isOccupied(cell)) {
      this.preview.showHover(cell, false);
      this.preview.showInaccessible(cell, cam.zoom, 'Case occupée');
      return;
    }
    const result = findPath(this.index, leader.pos, cell, {
      isOccupied,
      speedFeet: leader.speedFeet,
    });
    if (!result) {
      this.preview.showHover(cell, false);
      this.preview.showInaccessible(cell, cam.zoom);
    } else {
      this.preview.showHover(cell, true);
      if (result.path.length < 2) this.preview.clear();
      else
        this.preview.showPath(this.index, result.path, result.costFeet, result.strides, cam.zoom);
    }
  }

  // -------------------------------------------------------------------------
  // Transition (F10)

  private startTransition(): void {
    this.transitioning = true;
    this.pendingTransition = false;
    this.preview.showHover(undefined, true);
    this.preview.clear();
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.buildMap();
      this.centerOnSelection(false);
      cam.fadeIn(FADE_MS, 0, 0, 0);
      this.transitioning = false;
    });
    cam.fadeOut(FADE_MS, 0, 0, 0);
  }

  // -------------------------------------------------------------------------

  override update(_time: number, delta: number): void {
    if (!this.mapView) return;
    this.cameraCtl.update(delta);

    let moving = false;
    for (const v of this.views.values()) {
      if (v.update(delta)) moving = true;
    }
    this.anyMoving = moving;

    // Silhouettes (F3) : un pion recouvert par un bloc dessiné après lui reste visible en contour.
    for (const v of this.views.values()) {
      v.setOccluded(isOccluded(this.mapView, v.feet, v.depth, v.gridPos.x, v.gridPos.y));
    }

    if (!moving && this.pendingTransition && !this.transitioning) this.startTransition();
    this.updateHover();
  }
}
