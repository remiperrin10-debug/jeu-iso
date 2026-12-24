/**
 * Zones de sort qui durent : murs de feu et d'épines, toile, brume, nuage toxique, blizzard, flamme
 * et esprits. Uniquement de l'affichage, avec les images d'effets (public/images/effets).
 */
import Phaser from 'phaser';
import type { MapIndex, Zone } from '@jeu-iso/shared';
import { depthOf, gridToScreen } from '@jeu-iso/shared';
import type { EffectName } from './art.ts';

interface Look {
  image: EffectName;
  /** Largeur en pixels (une case fait 64 px de large). */
  size: number;
  /** Remontée au-dessus du sol. */
  lift: number;
  alpha: number;
  tint?: number;
  glow?: boolean;
  /** Image droite, posée sur la case (flamme) ou couchée au sol. */
  flat?: boolean;
  /** Une case sur `every` seulement (grandes nappes). */
  every?: number;
  /** Battement : amplitude et durée. */
  beat: number;
  ms: number;
}

const LOOKS: Readonly<Partial<Record<Zone['kind'], Look>>> = {
  fire: { image: 'flamme', size: 58, lift: 24, alpha: 0.95, glow: true, beat: 0.16, ms: 420 },
  flame: { image: 'flamme', size: 84, lift: 34, alpha: 1, glow: true, beat: 0.2, ms: 380 },
  thorns: { image: 'lianes', size: 66, lift: 16, alpha: 0.95, beat: 0.03, ms: 1900 },
  web: {
    image: 'lianes',
    size: 74,
    lift: 2,
    alpha: 0.6,
    tint: 0xf4f4ff,
    flat: true,
    beat: 0.02,
    ms: 2200,
  },
  mist: {
    image: 'fumee',
    size: 150,
    lift: 22,
    alpha: 0.42,
    tint: 0xdfe8f0,
    every: 2,
    beat: 0.1,
    ms: 3200,
  },
  cloud: {
    image: 'fumee',
    size: 150,
    lift: 22,
    alpha: 0.5,
    tint: 0x9fd45a,
    every: 2,
    beat: 0.12,
    ms: 2400,
  },
  snow: {
    image: 'glace',
    size: 60,
    lift: 2,
    alpha: 0.4,
    glow: true,
    flat: true,
    every: 2,
    beat: 0.06,
    ms: 1800,
  },
  spirits: { image: 'ombres', size: 92, lift: 26, alpha: 0.6, every: 2, beat: 0.14, ms: 1300 },
};

export class ZoneArt {
  private readonly scene: Phaser.Scene;
  private readonly shown = new Map<string, { sig: string; images: Phaser.GameObjects.Image[] }>();
  private readonly calm: boolean;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  /** Zones dessinées ici (les autres gardent leur nappe de couleur). */
  static draws(kind: Zone['kind']): boolean {
    return !!LOOKS[kind];
  }

  sync(index: MapIndex, zones: readonly Zone[]): void {
    const wanted = new Set(zones.map((z) => z.id));
    for (const [id, old] of this.shown) {
      if (wanted.has(id)) continue;
      this.fade(old.images);
      this.shown.delete(id);
    }
    for (const z of zones) {
      const look = LOOKS[z.kind];
      if (!look) continue;
      const sig = z.cells.map((c) => `${c.x},${c.y}`).join(' ');
      const old = this.shown.get(z.id);
      if (old?.sig === sig) continue;
      if (old) this.fade(old.images);
      this.shown.set(z.id, { sig, images: this.draw(index, z, look) });
    }
  }

  private draw(index: MapIndex, z: Zone, look: Look): Phaser.GameObjects.Image[] {
    const key = `fx-${look.image}`;
    if (!this.scene.textures.exists(key)) return [];
    const out: Phaser.GameObjects.Image[] = [];
    z.cells.forEach((p, i) => {
      if (look.every && (p.x + p.y) % look.every !== 0) return;
      const cell = index.cellsAt(p.x, p.y)[0];
      if (!cell) return;
      const at = gridToScreen(p.x, p.y, cell.z);
      const img = this.scene.add
        .image(at.x, at.y - look.lift, key)
        .setDepth(depthOf(p.x, p.y, cell.z, !look.flat) + (look.flat ? 0.45 : 1))
        .setAlpha(0);
      if (look.glow) img.setBlendMode(Phaser.BlendModes.ADD);
      if (look.tint !== undefined) img.setTint(look.tint);
      const k = look.size / img.width;
      img.setScale(k * (i % 2 ? -1 : 1), look.flat ? k * 0.5 : k);
      this.scene.tweens.add({ targets: img, alpha: look.alpha, duration: 350 });
      if (!this.calm)
        this.scene.tweens.add({
          targets: img,
          scaleY: img.scaleY * (1 + look.beat),
          x: img.x + (look.every && !look.flat ? 7 : 0),
          duration: look.ms * (0.8 + ((i * 37) % 10) / 22),
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
          delay: (i * 83) % 400,
        });
      out.push(img);
    });
    return out;
  }

  private fade(images: Phaser.GameObjects.Image[]): void {
    for (const img of images) {
      this.scene.tweens.killTweensOf(img);
      this.scene.tweens.add({
        targets: img,
        alpha: 0,
        duration: 300,
        onComplete: () => img.destroy(),
      });
    }
  }
}
