import type Phaser from 'phaser';

const FLOAT_DEPTH = 2_500_000;

/** Texte flottant (jets, dégâts, réactions) qui monte et s'efface. */
export function floatText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color: string,
  opts: { size?: number; duration?: number; rise?: number } = {},
): void {
  const zoom = scene.cameras.main.zoom;
  const t = scene.add
    .text(x, y, text, {
      fontFamily: 'Arial, sans-serif',
      fontSize: `${opts.size ?? 15}px`,
      fontStyle: 'bold',
      color,
      stroke: '#000000',
      strokeThickness: 4,
    })
    .setOrigin(0.5, 1)
    .setDepth(FLOAT_DEPTH)
    .setScale(1 / zoom);
  scene.tweens.add({
    targets: t,
    y: y - (opts.rise ?? 34) / zoom,
    alpha: { from: 1, to: 0 },
    duration: opts.duration ?? 1100,
    ease: 'Sine.easeOut',
    onComplete: () => t.destroy(),
  });
}

export const DEGREE_COLORS: Readonly<Record<string, string>> = {
  critSuccess: '#ffd23f',
  success: '#7CFC7C',
  failure: '#c8c8c8',
  critFailure: '#ff6060',
};
