/**
 * La vie des cartes à l'arrêt (demande de Rémi, 01/01/2027 : « légèrement animées : vent dans les
 * plantes, oiseaux ») : des rapaces qui tournent haut au-dessus de la carte et leur ombre au sol, un
 * vol qui traverse de temps en temps, des voiles de poussière que le vent pousse.
 *
 * Rien ici ne touche aux règles ni aux clics : ce sont des images, dessinées à la volée.
 */
import type Phaser from 'phaser';
import { gridToScreen } from '@jeu-iso/shared';
import type { Plot } from './roadGround.ts';

/** Au-dessus des pions, sous la nuit et les étiquettes. */
const SKY = 1_800_000;
/** Hauteur de vol, en pixels au-dessus du sol. */
const HIGH = 210;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

interface Bird {
  image: Phaser.GameObjects.Image;
  shade: Phaser.GameObjects.Image;
  /** Il tourne autour d'un point (cases), ou il file droit. */
  cx: number;
  cy: number;
  radius: number;
  angle: number;
  /** Radians par seconde en cercle ; cases par seconde en ligne. */
  speed: number;
  line?: { dx: number; dy: number; left: number };
  beat: number;
  size: number;
}

interface Wisp {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  life: number;
  span: number;
  size: number;
}

export class Ambience {
  private readonly scene: Phaser.Scene;
  private readonly plot: Plot;
  private readonly birds: Bird[] = [];
  private readonly wisps: Wisp[] = [];
  private time = 0;
  private nextFlight = rnd(8, 20);

  /** `plot` : l'emprise de ce qu'on regarde (la carte à pied, ou le convoi à l'arrêt). */
  constructor(scene: Phaser.Scene, plot: Plot) {
    this.scene = scene;
    this.plot = plot;
    textures(scene);
    const mx = (plot.x0 + plot.x1) / 2;
    const my = (plot.y0 + plot.y1) / 2;
    const reach = Math.max(plot.x1 - plot.x0, plot.y1 - plot.y0) / 2;
    // Deux ou trois rapaces, chacun sur son cercle.
    for (let i = 0; i < 3; i++)
      this.birds.push(
        this.bird({
          cx: mx + rnd(-reach, reach) * 0.6,
          cy: my + rnd(-reach, reach) * 0.6,
          radius: rnd(5, 10) + i * 2,
          angle: rnd(0, 6.28),
          speed: (i % 2 ? -1 : 1) * rnd(0.16, 0.26),
          size: rnd(0.8, 1.15),
        }),
      );
    for (let i = 0; i < 9; i++)
      this.wisps.push({
        image: scene.add
          .image(0, 0, 'vie-voile')
          .setDepth(SKY - 10)
          .setVisible(false),
        x: 0,
        y: 0,
        life: -rnd(0, 9),
        span: 1,
        size: 1,
      });
  }

  private bird(b: Omit<Bird, 'image' | 'shade' | 'beat'>): Bird {
    return {
      ...b,
      beat: rnd(0, 6.28),
      image: this.scene.add.image(0, 0, 'vie-oiseau').setDepth(SKY),
      shade: this.scene.add
        .image(0, 0, 'vie-ombre')
        .setDepth(SKY - 20)
        .setAlpha(0.2),
    };
  }

  /** Un vol de trois à cinq oiseaux, en pointe, qui traverse la carte. */
  private flight(): void {
    const { plot } = this;
    const fromWest = Math.random() < 0.5;
    const dx = fromWest ? 1 : -1;
    const dy = rnd(-0.35, 0.35);
    const x = fromWest ? plot.x0 - 26 : plot.x1 + 26;
    const y = rnd(plot.y0 - 6, plot.y1 + 6);
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const rank = Math.ceil(i / 2);
      const wing = i % 2 ? 1 : -1;
      this.birds.push(
        this.bird({
          cx: x - dx * rank * 1.6,
          cy: y + wing * rank * 1.3,
          radius: 0,
          angle: 0,
          speed: rnd(6.5, 7),
          line: { dx, dy, left: 90 },
          size: rnd(0.55, 0.7),
        }),
      );
    }
  }

  /** `rolling` : le convoi roule, le sol défile ; on ne montre alors ni oiseaux ni poussière du vent. */
  update(deltaMs: number, rolling = false): void {
    const dt = deltaMs / 1000;
    this.time += dt;
    if (this.time > this.nextFlight) {
      this.nextFlight = this.time + rnd(24, 50);
      this.flight();
    }
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const b = this.birds[i];
      if (!b) continue;
      let x: number;
      let y: number;
      let hx: number;
      let hy: number;
      if (b.line) {
        b.cx += b.line.dx * b.speed * dt;
        b.cy += b.line.dy * b.speed * dt;
        b.line.left -= b.speed * dt;
        [x, y, hx, hy] = [b.cx, b.cy, b.line.dx, b.line.dy];
        if (b.line.left <= 0) {
          b.image.destroy();
          b.shade.destroy();
          this.birds.splice(i, 1);
          continue;
        }
      } else {
        b.angle += b.speed * dt;
        x = b.cx + Math.cos(b.angle) * b.radius;
        y = b.cy + Math.sin(b.angle) * b.radius;
        hx = -Math.sin(b.angle) * Math.sign(b.speed);
        hy = Math.cos(b.angle) * Math.sign(b.speed);
      }
      const ground = gridToScreen(x, y, 0);
      // Le cap, à l'écran : une case vers l'est fait (32, 16), une case vers le sud (-32, 16).
      const heading = Math.atan2((hx + hy) * 16, (hx - hy) * 32);
      // Un rapace plane, et donne un coup d'aile de loin en loin ; un vol bat des ailes sans cesse.
      const flap = b.line
        ? Math.sin(this.time * 9 + b.beat)
        : Math.max(0, Math.sin(this.time * 0.9 + b.beat) - 0.8) * 5 * Math.sin(this.time * 7);
      b.image
        .setPosition(ground.x, ground.y - HIGH)
        .setRotation(heading)
        .setScale(b.size, b.size * (0.62 + 0.3 * flap));
      b.shade
        .setPosition(ground.x, ground.y)
        .setRotation(heading)
        .setScale(b.size * 0.9, b.size * 0.5);
    }
    // En poursuite, rien au-dessus du combat : ni rapaces, ni voiles de poussière.
    for (const b of this.birds) {
      b.image.setVisible(!rolling);
      b.shade.setVisible(!rolling);
    }
    if (rolling) for (const w of this.wisps) w.image.setVisible(false);
    else this.blow(dt);
  }

  /** Des voiles de poussière, poussés d'est en ouest comme sur la Route. */
  private blow(dt: number): void {
    const { plot } = this;
    for (const w of this.wisps) {
      w.life += dt;
      if (w.life < 0) continue;
      if (w.life >= w.span || !w.image.visible) {
        if (w.life >= w.span) w.life = -rnd(1, 7);
        if (w.life < 0) {
          w.image.setVisible(false);
          continue;
        }
        w.x = rnd(plot.x0 - 8, plot.x1 + 8);
        w.y = rnd(plot.y0 - 8, plot.y1 + 8);
        w.span = rnd(6, 10);
        w.size = rnd(1.6, 3.4);
        w.life = 0;
        w.image.setVisible(true);
      }
      w.x += dt * 1.4;
      w.y -= dt * 0.25;
      const p = gridToScreen(w.x, w.y, 0.4);
      const t = w.life / w.span;
      w.image
        .setPosition(p.x, p.y)
        .setScale(w.size * (1 + t * 0.6), w.size * 0.45)
        .setAlpha(Math.sin(Math.PI * t) * 0.16);
    }
  }

  destroy(): void {
    for (const b of this.birds) {
      b.image.destroy();
      b.shade.destroy();
    }
    for (const w of this.wisps) w.image.destroy();
  }
}

function textures(scene: Phaser.Scene): void {
  const make = (
    key: string,
    w: number,
    h: number,
    draw: (c: CanvasRenderingContext2D) => void,
  ): void => {
    if (scene.textures.exists(key)) return;
    const t = scene.textures.createCanvas(key, w, h);
    if (!t) return;
    draw(t.getContext());
    t.refresh();
  };
  // Un rapace vu de dessus, le bec vers la droite : deux longues ailes, un corps mince, une queue.
  const fowl = (c: CanvasRenderingContext2D, fill: string): void => {
    c.fillStyle = fill;
    for (const side of [1, -1]) {
      const y = (d: number): number => 24 - side * d;
      c.beginPath();
      c.moveTo(31, y(1));
      c.quadraticCurveTo(29, y(12), 22, y(23));
      c.lineTo(19, y(22));
      c.lineTo(18.5, y(19));
      c.quadraticCurveTo(20, y(10), 20, y(1));
      c.closePath();
      c.fill();
    }
    c.beginPath();
    c.ellipse(25, 24, 11, 2.8, 0, 0, 7);
    c.fill();
    c.beginPath();
    c.arc(37, 24, 2.4, 0, 7);
    c.fill();
    c.beginPath();
    c.moveTo(16, 24);
    c.lineTo(6, 19.5);
    c.lineTo(7.5, 24);
    c.lineTo(6, 28.5);
    c.closePath();
    c.fill();
  };
  make('vie-oiseau', 48, 48, (c) => fowl(c, '#1d1512'));
  make('vie-ombre', 48, 48, (c) => {
    c.filter = 'blur(2px)';
    fowl(c, '#000000');
  });
  make('vie-voile', 128, 64, (c) => {
    const g = c.createRadialGradient(64, 32, 2, 64, 32, 62);
    g.addColorStop(0, 'rgba(240,214,170,0.9)');
    g.addColorStop(0.5, 'rgba(240,214,170,0.35)');
    g.addColorStop(1, 'rgba(240,214,170,0)');
    c.fillStyle = g;
    c.save();
    c.translate(0, 16);
    c.scale(1, 0.5);
    c.fillRect(0, -32, 128, 128);
    c.restore();
  });
}
