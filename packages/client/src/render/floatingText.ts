import type Phaser from 'phaser';
import { FONT_TEXT } from './skin.ts';

const FLOAT_DEPTH = 2_500_000;

/**
 * Texte flottant (jets, dégâts, réactions) qui monte et s'efface. Refonte du HUD : le journal est
 * masqué en combat, les jets flottent donc plus lentement (lisibles environ 2 s) avant de s'effacer.
 */
export function floatText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color: string,
  opts: { size?: number; duration?: number; rise?: number } = {},
): void {
  const zoom = scene.cameras.main.zoom;
  const duration = opts.duration ?? 2400;
  const t = scene.add
    .text(x, y, text, {
      fontFamily: FONT_TEXT,
      fontSize: `${(opts.size ?? 15) + 2}px`,
      fontStyle: 'bold',
      color,
      stroke: '#000000',
      strokeThickness: 4,
      align: 'center',
    })
    .setOrigin(0.5, 1)
    .setDepth(FLOAT_DEPTH)
    .setScale(1 / zoom);
  // Montée lente et régulière ; le texte reste net les deux premiers tiers, puis s'efface.
  scene.tweens.add({
    targets: t,
    y: y - (opts.rise ?? 28) / zoom,
    duration,
    ease: 'Linear',
    onComplete: () => t.destroy(),
  });
  scene.tweens.add({
    targets: t,
    alpha: { from: 1, to: 0 },
    delay: duration * 0.65,
    duration: duration * 0.35,
    ease: 'Sine.easeIn',
  });
}

export const DEGREE_COLORS: Readonly<Record<string, string>> = {
  critSuccess: '#ffd23f',
  success: '#7CFC7C',
  failure: '#c8c8c8',
  critFailure: '#ff6060',
};
