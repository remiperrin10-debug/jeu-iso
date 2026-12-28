/**
 * Rogue Riders : chevaux au galop et motos à sidecar, dessinés ici en attendant leur peinture. Tout
 * roule vers l'ouest, donc vers le haut à gauche de l'écran.
 */
import type Phaser from 'phaser';
import { gridToScreen } from '@jeu-iso/shared';

/** Contre le flanc sud du convoi, on passe devant les roues des wagons, pas devant les chars du large. */
export const rideLift = (y: number): number => (y >= 12 && y <= 14 ? 350 : y > 14 ? 60 : 0);

type G = Phaser.GameObjects.Graphics;
type XY = { x: number; y: number };
const INK = 0x140d09;

/** Un trait épais, cerné de noir. */
function limb(g: G, points: readonly XY[], width: number, color: number): void {
  const line = [...points];
  g.lineStyle(width + 4, INK, 1).strokePoints(line, false);
  for (const p of line) g.fillStyle(INK, 1).fillCircle(p.x, p.y, (width + 4) / 2);
  g.lineStyle(width, color, 1).strokePoints(line, false);
  for (const p of line) g.fillStyle(color, 1).fillCircle(p.x, p.y, width / 2);
}

/** `own` : la monture de votre championne, claire et drapée de bleu. */
export function drawHorse(g: G, x: number, y: number, phase: number, own: boolean): void {
  const coat = own ? 0xcbbfae : 0x5d3d29;
  const dark = own ? 0x8f8375 : 0x3a2519;
  const mane = own ? 0xf1ead9 : 0x1d130d;
  const cloth = own ? 0x2f6fa8 : 0xa5372a;
  const beat = phase * 1.5;
  const bob = Math.sin(beat * 2) * 0.12;
  const at = (dx: number, z: number, dy = 0): XY => gridToScreen(x + dx, y + dy, z);
  const shade = [at(-0.7, 0, 0.3), at(1.7, 0, 0.3), at(1.9, 0, 0.75), at(-0.5, 0, 0.75)];
  g.fillStyle(0x0e0807, 0.35).fillPoints(shade, true);
  // Quatre jambes, deux temps : les plus lointaines d'abord, plus sombres.
  for (const far of [true, false]) {
    const side = far ? -0.18 : 0.2;
    for (const [hip, shift] of [
      [0.15, 0],
      [1.35, Math.PI * 0.75],
    ] as const) {
      const a = Math.sin(beat + shift + (far ? 0.7 : 0));
      const lift = Math.max(0, Math.cos(beat + shift + (far ? 0.7 : 0)));
      limb(
        g,
        [
          at(hip, 2.3 + bob, side),
          at(hip - a * 0.35 + (hip > 1 ? 0.12 : -0.12), 1.2 + lift * 0.35, side),
          at(hip - a * 0.75, 0.05 + lift * 0.75, side),
        ],
        6,
        far ? dark : coat,
      );
    }
  }
  // Queue, corps, encolure, tête.
  const flow = Math.sin(beat * 1.3) * 0.12;
  limb(g, [at(1.6, 2.9 + bob), at(2.05, 2.8 + flow), at(2.45, 2.35 + flow)], 6, mane);
  limb(g, [at(1.4, 2.75 + bob), at(0.75, 2.65 + bob), at(0.1, 2.75 + bob)], 25, coat);
  const poll = at(-0.62, 4.3 + bob * 1.6);
  limb(g, [at(0.02, 3.05 + bob), poll], 14, coat);
  limb(g, [poll, at(-1.12, 3.75 + bob * 1.6)], 9, coat);
  limb(g, [at(-0.6, 4.75 + bob * 1.6), poll], 3, coat);
  // Crinière au vent.
  const crest = [at(-0.55, 4.6 + bob * 1.6), at(-0.2, 3.95 + bob), at(0.2, 3.35 + bob)];
  crest.forEach((p, i) => {
    const q = { x: p.x + 13 + i * 2, y: p.y + 2 + Math.sin(beat + i) * 3 };
    g.lineStyle(7, mane, 1).lineBetween(p.x, p.y, q.x, q.y);
  });
  const eye = at(-0.74, 4.18 + bob * 1.6);
  g.fillStyle(own ? 0x1a120c : 0xff9a4a, 1).fillCircle(eye.x, eye.y, 2);
  // Caparaçon et selle.
  const drape = [
    at(0.3, 3.5 + bob, 0),
    at(1.5, 3.5 + bob, 0),
    at(1.55, 2.0 + bob, 0.35),
    at(0.95, 1.7 + bob, 0.35),
    at(0.3, 2.0 + bob, 0.35),
  ];
  g.fillStyle(cloth, 0.96).fillPoints(drape, true);
  g.lineStyle(2.5, 0xd9b36a, 1).strokePoints(drape, true, true);
}

/** Une moto à braise et sa caisse : `wheel` dessine une roue. */
export function drawBike(
  g: G,
  x: number,
  y: number,
  phase: number,
  wheel: (x: number, y: number, r: number, turn: number) => void,
): void {
  const at = (dx: number, z: number, dy = 0): XY => gridToScreen(x + dx, y + dy, z);
  const buzz = Math.sin(phase * 7) * 0.03;
  g.fillStyle(0x0e0807, 0.35).fillPoints(
    [at(-0.6, 0, 0.1), at(1.7, 0, 0.1), at(1.9, 0, 1.7), at(-0.3, 0, 1.7)],
    true,
  );
  wheel(x + 1.35, y, 0.62, phase / 0.62);
  wheel(x - 0.35, y, 0.62, phase / 0.62);
  // Fourche, réservoir, foyer.
  limb(g, [at(-0.35, 0.65), at(0.0, 2.3 + buzz), at(0.05, 2.9 + buzz)], 5, 0x9a9488);
  limb(g, [at(0.1, 1.5 + buzz), at(1.15, 1.35 + buzz)], 16, 0x4a4642);
  limb(g, [at(0.15, 2.05 + buzz), at(0.75, 1.95 + buzz)], 13, 0xa5372a);
  const fire = at(1.75, 1.15);
  g.fillStyle(0xff7a2c, 0.75).fillEllipse(fire.x, fire.y, 22 + Math.sin(phase * 9) * 6, 11);
  g.fillStyle(0xffe2a0, 0.95).fillEllipse(fire.x - 4, fire.y - 2, 10, 6);
  const lamp = at(-0.3, 2.35);
  g.fillStyle(INK, 1).fillCircle(lamp.x, lamp.y, 7);
  g.fillStyle(0xffe9ae, 1).fillCircle(lamp.x, lamp.y, 4.5);
  // La caisse, au sud : un nez pointu, un flanc riveté.
  const lo = 0.55 + buzz;
  const hi = 1.9 + buzz;
  const face = (points: XY[], color: number): void => {
    g.fillStyle(color, 1).fillPoints(points, true);
    g.lineStyle(3, INK, 1).strokePoints(points, true, true);
  };
  face(
    [
      at(-0.15, hi, 0.6),
      at(1.5, hi, 0.6),
      at(1.5, hi, 1.45),
      at(-0.15, hi, 1.45),
      at(-0.75, hi, 1.0),
    ],
    0x2b211a,
  );
  face([at(-0.15, hi, 1.45), at(1.5, hi, 1.45), at(1.5, lo, 1.45), at(-0.15, lo, 1.45)], 0x7a4a2c);
  face(
    [at(-0.75, hi, 1.0), at(-0.15, hi, 1.45), at(-0.15, lo, 1.45), at(-0.75, lo, 1.0)],
    0x9a5e36,
  );
  for (const dx of [0.1, 0.55, 1.0]) {
    const p = at(dx, hi - 0.3, 1.45);
    g.fillStyle(0xd9b36a, 1).fillCircle(p.x, p.y, 2.2);
  }
  wheel(x + 0.8, y + 1.55, 0.5, phase / 0.5);
}
