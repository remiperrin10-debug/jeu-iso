import Phaser from 'phaser';
import { CAMERA_SPEED, ZOOM_MAX, ZOOM_MIN } from '../config.ts';

/**
 * Caméra (F4) : ZQSD et flèches pour défiler, glisser avec le clic droit,
 * molette pour zoomer de 0,5 à 2 (vers le curseur).
 * Les lettres sont lues par leur code de touche : sur un clavier AZERTY, ZQSD tombe sous la main gauche.
 */
export class CameraController {
  private readonly scene: Phaser.Scene;
  private readonly keys: Record<
    'up' | 'down' | 'left' | 'right' | 'z' | 's' | 'q' | 'd',
    Phaser.Input.Keyboard.Key
  >;
  private dragging = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const kb = scene.input.keyboard;
    if (!kb) throw new Error('Clavier indisponible.');
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      up: kb.addKey(K.UP),
      down: kb.addKey(K.DOWN),
      left: kb.addKey(K.LEFT),
      right: kb.addKey(K.RIGHT),
      z: kb.addKey(K.Z),
      s: kb.addKey(K.S),
      q: kb.addKey(K.Q),
      d: kb.addKey(K.D),
    };

    scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.rightButtonDown()) {
        this.dragging = false;
        return;
      }
      const cam = scene.cameras.main;
      if (this.dragging) {
        cam.scrollX -= (pointer.x - pointer.prevPosition.x) / cam.zoom;
        cam.scrollY -= (pointer.y - pointer.prevPosition.y) / cam.zoom;
      }
      this.dragging = true;
    });
    scene.input.on('pointerup', () => {
      this.dragging = false;
    });

    scene.input.on(
      'wheel',
      (pointer: Phaser.Input.Pointer, _objects: unknown[], _dx: number, dy: number) => {
        const cam = scene.cameras.main;
        const next = Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1 / 0.9), ZOOM_MIN, ZOOM_MAX);
        this.zoomAt(next, pointer.x, pointer.y);
      },
    );
  }

  get isDragging(): boolean {
    return this.dragging;
  }

  /** Change le zoom en gardant fixe le point du monde situé sous (sx, sy). */
  zoomAt(zoom: number, sx: number, sy: number): void {
    const cam = this.scene.cameras.main;
    const halfW = cam.width / 2;
    const halfH = cam.height / 2;
    const worldX = cam.scrollX + halfW + (sx - halfW) / cam.zoom;
    const worldY = cam.scrollY + halfH + (sy - halfH) / cam.zoom;
    cam.setZoom(zoom);
    cam.scrollX = worldX - halfW - (sx - halfW) / zoom;
    cam.scrollY = worldY - halfH - (sy - halfH) / zoom;
  }

  centerOn(x: number, y: number, animate: boolean): void {
    const cam = this.scene.cameras.main;
    if (animate) cam.pan(x, y, 250, 'Sine.easeInOut', true);
    else cam.centerOn(x, y);
  }

  update(deltaMs: number): void {
    const cam = this.scene.cameras.main;
    const step = (CAMERA_SPEED * deltaMs) / 1000 / cam.zoom;
    const k = this.keys;
    if (k.left.isDown || k.q.isDown) cam.scrollX -= step;
    if (k.right.isDown || k.d.isDown) cam.scrollX += step;
    if (k.up.isDown || k.z.isDown) cam.scrollY -= step;
    if (k.down.isDown || k.s.isDown) cam.scrollY += step;
  }
}
