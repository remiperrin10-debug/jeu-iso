import Phaser from 'phaser';
import { CAMERA_SPEED, EDGE_PX, EDGE_WAIT_MS } from '../config.ts';
import { settings } from '../settings.ts';

/** Ce que le centre de la vue ne quitte pas quand la souris pousse un bord. */
export interface ViewLimits {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Une fenêtre qui couvre tout l'écran a la main : la carte ne bouge pas derrière. */
function covered(x: number, y: number): boolean {
  for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) {
    if (el instanceof HTMLCanvasElement || el === document.body) return false;
    if (getComputedStyle(el).pointerEvents === 'none') continue;
    const r = el.getBoundingClientRect();
    if (r.width >= window.innerWidth * 0.95 && r.height >= window.innerHeight * 0.95) return true;
  }
  return false;
}

/**
 * Caméra (F4) : ZQSD et flèches pour défiler, glisser avec le clic droit, ou souris au bord de
 * l'écran (réglage `edge`). La vue est figée, comme dans Baldur's Gate 2 (`keepFraming` dans
 * WorldScene), sauf en poursuite où la molette l'approche (`wheelZoom`, réglage `zoom`).
 * Les lettres sont lues par leur code de touche : sur un clavier AZERTY, ZQSD tombe sous la main gauche.
 */
export class CameraController {
  private readonly scene: Phaser.Scene;
  private readonly keys: Record<
    'up' | 'down' | 'left' | 'right' | 'z' | 's' | 'q' | 'd',
    Phaser.Input.Keyboard.Key
  >;
  private dragging = false;
  /** La souris dans la page, interface comprise ; null hors de la fenêtre. */
  private mouse: { x: number; y: number } | null = null;
  private atEdge = 0;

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

    // Écouté sur la page : l'interface touche les bords et cache la souris au canevas.
    const moved = (e: PointerEvent): void => {
      this.mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
    };
    const gone = (): void => {
      this.mouse = null;
    };
    window.addEventListener('pointermove', moved);
    window.addEventListener('blur', gone);
    document.documentElement.addEventListener('pointerleave', gone);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pointermove', moved);
      window.removeEventListener('blur', gone);
      document.documentElement.removeEventListener('pointerleave', gone);
    });
  }

  get isDragging(): boolean {
    return this.dragging;
  }

  centerOn(x: number, y: number, animate: boolean): void {
    const cam = this.scene.cameras.main;
    if (animate) cam.pan(x, y, 250, 'Sine.easeInOut', true);
    else cam.centerOn(x, y);
  }

  /** Sens du bord touché, après un court temps d'arrêt : on le frôle souvent sans le vouloir. */
  private edge(deltaMs: number): { x: number; y: number } | null {
    const m = this.mouse;
    const x = !m ? 0 : m.x < EDGE_PX ? -1 : m.x >= window.innerWidth - EDGE_PX ? 1 : 0;
    const y = !m ? 0 : m.y < EDGE_PX ? -1 : m.y >= window.innerHeight - EDGE_PX ? 1 : 0;
    if (!m || (!x && !y) || this.dragging || !settings().edge || covered(m.x, m.y)) {
      this.atEdge = 0;
      return null;
    }
    this.atEdge += deltaMs;
    return this.atEdge < EDGE_WAIT_MS ? null : { x, y };
  }

  update(deltaMs: number, limits: ViewLimits): void {
    const cam = this.scene.cameras.main;
    const step = (CAMERA_SPEED * deltaMs) / 1000 / cam.zoom;
    const k = this.keys;
    if (k.left.isDown || k.q.isDown) cam.scrollX -= step;
    if (k.right.isDown || k.d.isDown) cam.scrollX += step;
    if (k.up.isDown || k.z.isDown) cam.scrollY -= step;
    if (k.down.isDown || k.s.isDown) cam.scrollY += step;

    const push = this.edge(deltaMs);
    // Le jeu déplace déjà la vue : on le laisse finir.
    if (!push || cam.panEffect.isRunning) return;
    const cx = cam.scrollX + cam.width / 2;
    const cy = cam.scrollY + cam.height / 2;
    if (push.x < 0 ? cx > limits.left : cx < limits.right) cam.scrollX += push.x * step;
    if (push.y < 0 ? cy > limits.top : cy < limits.bottom) cam.scrollY += push.y * step;
  }
}
