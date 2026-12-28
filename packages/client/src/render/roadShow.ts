/**
 * Rogue Riders, lot D : les grands moments, dessinés par le code. Une arche ou un pont étroit qui
 * passe, un char qui se disloque, un carreau de baliste, un pot à braise en cloche. Provisoire, en
 * attendant les images peintes.
 */
import type Phaser from 'phaser';
import { CONVOY_BOTTOM, CONVOY_TOP, DECK, gridToScreen } from '@jeu-iso/shared';
import type { RoadSide } from '@jeu-iso/shared';

type XY = { x: number; y: number };
type G = Phaser.GameObjects.Graphics;

const OVER = 2_300_000;
const UNDER = -5_996_500;
/** Cases que l'obstacle parcourt par seconde. */
const PASS = 15;
const STONE = { top: 0xb08a63, left: 0x7a5a40, right: 0x5a4030, line: 0x2a1a12 };

/** Un bloc de pierre, vu de trois quarts : dessus, face sud, face est. */
function block(
  g: G,
  [x0, x1]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  [z0, z1]: readonly [number, number],
): void {
  const p = (x: number, y: number, z: number): XY => gridToScreen(x, y, z);
  const face = (pts: XY[], color: number): void => {
    g.fillStyle(color, 1).fillPoints(pts, true);
    g.lineStyle(3, STONE.line, 0.8).strokePoints(pts, true, true);
  };
  face([p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0)], STONE.left);
  face([p(x1, y0, z1), p(x1, y1, z1), p(x1, y1, z0), p(x1, y0, z0)], STONE.right);
  face([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], STONE.top);
}

/** Joints de pierre, pour que la masse ne soit pas lisse. */
function courses(g: G, x: number, y0: number, y1: number, z0: number, z1: number): void {
  g.lineStyle(2, STONE.line, 0.35);
  for (let z = z0 + 1; z < z1; z++) {
    const a = gridToScreen(x, y0, z);
    const b = gridToScreen(x, y1, z);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
}

/** Fait passer un décor d'ouest en est ; `ms` jusqu'à la colonne `at`. */
function pass(
  scene: Phaser.Scene,
  parts: readonly G[],
  from: number,
  to: number,
  speed = PASS,
): void {
  const k = { x: from };
  const put = (): void => {
    const d = gridToScreen(k.x, 0, 0);
    for (const g of parts) g.setPosition(d.x, d.y);
  };
  put();
  scene.tweens.add({
    targets: k,
    x: to,
    duration: ((to - from) / speed) * 1000,
    onUpdate: put,
    onComplete: () => {
      for (const g of parts) g.destroy();
    },
  });
}

/** L'arche basse : deux piles, et une poutre qui rase les hauteurs. Renvoie le délai du choc. */
export function passArch(scene: Phaser.Scene, tower: number): number {
  const start = tower - 24;
  const north = scene.add.graphics().setDepth(UNDER + 1500);
  const over = scene.add.graphics().setDepth(OVER);
  block(north, [0, 2.4], [-5, -2.2], [0, DECK + 5]);
  block(over, [0.3, 2.1], [-2.4, 21.6], [DECK + 3.1, DECK + 5]);
  courses(over, 2.1, -2.4, 21.6, DECK + 3, DECK + 5);
  block(over, [0, 2.4], [21.4, 24.2], [0, DECK + 5]);
  // L'ombre portée sur la route.
  const shade = scene.add.graphics().setDepth(UNDER + 1000);
  shade
    .fillStyle(0x0c0705, 0.45)
    .fillPoints(
      [
        gridToScreen(-0.6, -2, 0),
        gridToScreen(3, -2, 0),
        gridToScreen(3, 21, 0),
        gridToScreen(-0.6, 21, 0),
      ],
      true,
    );
  pass(scene, [shade, north, over], start, tower + 44);
  return ((tower - start) / PASS) * 1000;
}

/** Le pont étroit : d'un côté, la route s'arrête au ras du convoi. Renvoie le délai du choc. */
export function passBridge(scene: Phaser.Scene, side: RoadSide, at: number): number {
  const long = 34;
  const start = at - 24;
  const up = side === 'north';
  const edge = up ? CONVOY_TOP - 0.7 : CONVOY_BOTTOM + 0.7;
  const far = up ? -30 : 60;
  const gap = scene.add.graphics().setDepth(UNDER + 900);
  // Le vide, de plus en plus noir en s'éloignant du bord.
  for (let i = 0; i < 9; i++) {
    const a = edge + ((far - edge) * i) / 9;
    const b = edge + ((far - edge) * (i + 1)) / 9;
    gap
      .fillStyle(i < 2 ? 0x1d130f : 0x0b0709, 1)
      .fillPoints(
        [
          gridToScreen(-long, a, 0),
          gridToScreen(0, a, 0),
          gridToScreen(0, b, 0),
          gridToScreen(-long, b, 0),
        ],
        true,
      );
  }
  // Le parapet, et la culée où l'on se fracasse.
  const wall = scene.add.graphics().setDepth(up ? UNDER + 1500 : OVER);
  const band: readonly [number, number] = up ? [edge - 0.5, edge] : [edge, edge + 0.5];
  block(wall, [-long, 0], band, [0, 1.3]);
  for (let x = -long + 2; x < 0; x += 4) block(wall, [x, x + 0.8], band, [0, 2.1]);
  const butt = scene.add.graphics().setDepth(up ? UNDER + 1600 : OVER + 1);
  block(butt, [-1.2, 0.8], up ? [edge - 9.5, edge] : [edge, edge + 9.5], [0, 3.4]);
  courses(butt, 0.8, up ? edge - 9.5 : edge, up ? edge : edge + 9.5, 0, 3.4);
  pass(scene, [gap, wall, butt], start, at + 78, PASS);
  return ((at - start) / PASS) * 1000;
}

/** Un véhicule se disloque : planches, roues, poussière et braises. */
export function wreckage(scene: Phaser.Scene, at: XY, wide: number): void {
  const bits = 34;
  for (let i = 0; i < bits; i++) {
    const g = scene.add.graphics().setDepth(OVER + 50 + i);
    const kind = i % 7;
    if (kind === 0) {
      const r = 14 + Math.random() * 8;
      g.lineStyle(6, 0x2a1a12, 1).strokeCircle(0, 0, r);
      g.lineStyle(3, 0x6b4a2a, 1).lineBetween(-r, 0, r, 0).lineBetween(0, -r, 0, r);
    } else if (kind < 5) {
      const w = 22 + Math.random() * 46;
      g.fillStyle(0x1d130f, 1).fillRect(-w / 2 - 2, -6, w + 4, 12);
      g.fillStyle(i % 2 ? 0x7a5434 : 0x5d3f28, 1).fillRect(-w / 2, -4, w, 8);
    } else g.fillStyle(0xffb04a, 0.95).fillCircle(0, 0, 3 + Math.random() * 4);
    const x = at.x + (Math.random() - 0.5) * wide * 0.7;
    const y = at.y + (Math.random() - 0.5) * wide * 0.3;
    const angle = Math.random() * Math.PI * 2;
    const reach = 80 + Math.random() * 190;
    const lift = 90 + Math.random() * 190;
    const spin = (Math.random() - 0.5) * 14;
    const k = { t: 0 };
    scene.tweens.add({
      targets: k,
      t: 1,
      duration: 900 + Math.random() * 700,
      ease: 'Sine.easeOut',
      onUpdate: () => {
        // Tout ce qui tombe part en arrière avec la route.
        const drag = k.t * k.t * 260;
        g.setPosition(
          x + Math.cos(angle) * reach * k.t + drag,
          y + Math.sin(angle) * reach * 0.5 * k.t - Math.sin(k.t * Math.PI) * lift + drag * 0.5,
        )
          .setRotation(spin * k.t)
          .setAlpha(Math.min(1, (1 - k.t) * 4));
      },
      onComplete: () => g.destroy(),
    });
  }
  for (let i = 0; i < 16; i++) {
    const d = scene.add
      .image(
        at.x + (Math.random() - 0.5) * wide,
        at.y + (Math.random() - 0.5) * wide * 0.4,
        'route-poussiere',
      )
      .setDepth(OVER + 20 + i)
      .setScale(0.8 + Math.random())
      .setAlpha(0.85);
    scene.tweens.add({
      targets: d,
      scale: 2.6 + Math.random() * 1.8,
      alpha: 0,
      x: d.x + 90 + Math.random() * 130,
      y: d.y + 20 - Math.random() * 60,
      duration: 1300 + Math.random() * 600,
      ease: 'Cubic.easeOut',
      onComplete: () => d.destroy(),
    });
  }
}

/** Le carreau de baliste, gros comme un pieu, avec sa traînée. `miss` : il passe au-dessus. */
export function bolt(
  scene: Phaser.Scene,
  a: XY,
  b: XY,
  ms: number,
  miss: boolean,
  done: () => void,
): void {
  const g = scene.add.graphics().setDepth(OVER + 200);
  const trail = scene.add.graphics().setDepth(OVER + 199);
  g.fillStyle(0x1d130f, 1).fillRect(-46, -5, 76, 10);
  g.fillStyle(0x9a6b3e, 1).fillRect(-44, -3, 72, 6);
  g.fillStyle(0xdfe3e8, 1).fillTriangle(26, -9, 26, 9, 50, 0);
  g.fillStyle(0xc4553a, 1)
    .fillTriangle(-50, -11, -50, 0, -26, 0)
    .fillTriangle(-50, 11, -50, 0, -26, 0);
  g.setScale(1.1 / scene.cameras.main.zoom);
  const past = miss ? 1.7 : 1;
  const lift = 70;
  const where = (t: number): XY => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t - Math.sin(Math.min(1, t) * Math.PI) * lift - (miss ? 46 * t : 0),
  });
  const k = { t: 0 };
  const put = (): void => {
    const p = where(k.t);
    const q = where(k.t + 0.03);
    g.setPosition(p.x, p.y).setRotation(Math.atan2(q.y - p.y, q.x - p.x));
    trail.clear();
    for (let i = 1; i <= 9; i++) {
      const u = where(Math.max(0, k.t - i * 0.022));
      const w = where(Math.max(0, k.t - (i - 1) * 0.022));
      trail.lineStyle(9 - i, 0xffe2a0, 0.4 - i * 0.04).lineBetween(u.x, u.y, w.x, w.y);
    }
  };
  put();
  let told = false;
  scene.tweens.add({
    targets: k,
    t: past,
    duration: ms * past,
    onUpdate: () => {
      put();
      if (told || k.t < 1) return;
      told = true;
      done();
    },
    onComplete: () => {
      g.destroy();
      trail.destroy();
      if (!told) done();
    },
  });
}

/** Un pot à braise, en cloche. */
export function pot(scene: Phaser.Scene, a: XY, b: XY, ms: number, done: () => void): void {
  const g = scene.add.graphics().setDepth(OVER + 200);
  g.fillStyle(0xff8a3c, 0.3).fillCircle(0, 0, 34);
  g.fillStyle(0x1d130f, 1).fillCircle(0, 0, 17);
  g.fillStyle(0xffb04a, 1).fillCircle(0, -4, 11);
  g.fillStyle(0xfff2c8, 1).fillCircle(0, -6, 5);
  g.setScale(1 / scene.cameras.main.zoom);
  const k = { t: 0 };
  let puff = 0;
  scene.tweens.add({
    targets: k,
    t: 1,
    duration: ms,
    ease: 'Sine.easeIn',
    onUpdate: () => {
      const x = a.x + (b.x - a.x) * k.t;
      const y = a.y + (b.y - a.y) * k.t - Math.sin(k.t * Math.PI) * 260;
      g.setPosition(x, y).setRotation(k.t * 9);
      if (++puff % 2) return;
      const s = scene.add.circle(x, y, 9, 0xff9a4a, 0.6).setDepth(OVER + 190);
      scene.tweens.add({
        targets: s,
        scale: 0.2,
        alpha: 0,
        duration: 520,
        onComplete: () => s.destroy(),
      });
    },
    onComplete: () => {
      g.destroy();
      done();
    },
  });
}
