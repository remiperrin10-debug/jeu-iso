/**
 * Lot 5 : pions des personnages non joueurs (avec leur nom, et « ! » ou « ? » quand une quête
 * les concerne) et objets posés sur la carte (coffre, caisse, tas de butin).
 */
import Phaser from 'phaser';
import type { ContainerState, Facing, MapIndex, NpcState, Pos, Trap } from '@jeu-iso/shared';
import { DIRECTIONS, depthOf, gridToScreen, npcDef } from '@jeu-iso/shared';
import { addDecor, decorById, figureById } from './art.ts';
import { PAWN, TEX } from './textures.ts';
import { FONT_TEXT } from './skin.ts';

function feetOf(
  index: MapIndex,
  pos: { x: number; y: number; layer: 0 | 1 },
): { x: number; y: number; z: number } {
  const cell = index.cellAt(pos.x, pos.y, pos.layer);
  const z = cell?.z ?? 0;
  const s = gridToScreen(pos.x, pos.y, z);
  return { x: s.x, y: s.y, z };
}

export class NpcView {
  readonly id: string;
  readonly container: Phaser.GameObjects.Container;
  private readonly arrow: Phaser.GameObjects.Image;
  private readonly marker: Phaser.GameObjects.Image;
  readonly feet: { x: number; y: number };
  readonly depth: number;
  private readonly tall: number;
  private readonly body: Phaser.GameObjects.Image;
  /** Origine horizontale de la figurine, à l'endroit et en miroir (null : pion). */
  private readonly mirror: [number, number] | null;

  constructor(scene: Phaser.Scene, npc: NpcState, index: MapIndex) {
    this.id = npc.id;
    const def = npcDef(npc.id);
    const f = feetOf(index, npc.pos);
    this.feet = { x: f.x, y: f.y };
    this.depth = depthOf(npc.pos.x, npc.pos.y, f.z, true);
    const shadow = scene.add.image(0, 0, TEX.shadow);
    this.arrow = scene.add.image(0, 0, TEX.arrow).setTint(0xffffff).setAlpha(0.8);
    const fig = figureById(scene, npc.id);
    this.tall = fig?.height ?? 50;
    const body = fig
      ? scene.add.image(0, 0, fig.key).setOrigin(fig.originX, fig.originY).setScale(fig.scale)
      : scene.add
          .image(0, 0, TEX.pawn)
          .setOrigin(0.5, PAWN.feetY / PAWN.h)
          .setTint(def.color);
    this.arrow.setVisible(!fig);
    if (fig) shadow.setScale(1.25);
    this.body = body;
    this.mirror = fig ? [fig.originX, 1 - fig.originX] : null;
    const letter = scene.add
      .text(0, -20, fig ? '' : def.name.charAt(0), {
        fontFamily: FONT_TEXT,
        fontStyle: 'bold',
        fontSize: '15px',
        color: '#111111',
      })
      .setOrigin(0.5);
    const name = scene.add
      .text(0, -this.tall - 4, def.name, {
        fontFamily: FONT_TEXT,
        fontSize: '12px',
        color: '#ffe9a8',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);
    this.marker = scene.add
      .image(0, -this.tall - 20, TEX.marker)
      .setOrigin(0.5, 1)
      .setVisible(false);
    this.container = scene.add
      .container(f.x, f.y, [shadow, this.arrow, body, letter, name, this.marker])
      .setDepth(this.depth);
    this.setFacing(npc.facing);
  }

  setFacing(facing: Facing): void {
    const d = DIRECTIONS[facing];
    if (!d) return;
    const angle = Math.atan2((d.dx + d.dy) * 16, (d.dx - d.dy) * 32);
    const sx = d.dx - d.dy;
    if (this.mirror && sx !== 0)
      this.body.setFlipX(sx < 0).setOrigin(this.mirror[sx < 0 ? 1 : 0], this.body.originY);
    this.arrow.setRotation(angle).setPosition(Math.cos(angle) * 16, Math.sin(angle) * 10);
  }

  /** « ! » : une quête à proposer ; « ? » : une quête à rendre. */
  setMarker(kind: '!' | '?' | null): void {
    this.marker.setVisible(kind !== null);
    if (kind === '!') this.marker.setTexture(TEX.marker).setTint(0xffd23f);
    if (kind === '?') this.marker.setTexture(TEX.marker).setTint(0x7fe3ff);
  }

  hitTest(wx: number, wy: number): boolean {
    return (
      Math.abs(wx - this.feet.x) <= 16 && wy <= this.feet.y + 6 && wy >= this.feet.y - this.tall
    );
  }

  destroy(): void {
    this.container.destroy();
  }
}

const CONTAINER_TINT: Record<ContainerState['kind'], number> = {
  coffre: 0x9a6a3a,
  caisse: 0xb58a55,
  butin: 0xc9b27a,
};

export class ContainerView {
  readonly id: string;
  readonly image: Phaser.GameObjects.Image;
  readonly feet: { x: number; y: number };
  private readonly tall: number;

  constructor(scene: Phaser.Scene, box: ContainerState, index: MapIndex) {
    this.id = box.id;
    const f = feetOf(index, box.pos);
    this.feet = { x: f.x, y: f.y };
    const tex = box.kind === 'coffre' ? TEX.chest : box.kind === 'caisse' ? TEX.crate : TEX.sack;
    const art = box.kind === 'coffre' ? 'coffre' : box.kind === 'caisse' ? 'caisses' : 'sac';
    this.tall = decorById(scene, art)?.top ?? 26;
    this.image = (
      addDecor(scene, art, f.x, f.y) ??
      scene.add
        .image(f.x, f.y + 2, tex)
        .setOrigin(0.5, 1)
        .setTint(CONTAINER_TINT[box.kind])
    ).setDepth(depthOf(box.pos.x, box.pos.y, f.z, true) - 1);
    this.setEmpty(box.items.length === 0 && box.money === 0);
  }

  setEmpty(empty: boolean): void {
    this.image.setAlpha(empty ? 0.5 : 1);
  }

  hitTest(wx: number, wy: number): boolean {
    return (
      Math.abs(wx - this.feet.x) <= 16 && wy <= this.feet.y + 8 && wy >= this.feet.y - this.tall
    );
  }

  destroy(): void {
    this.image.destroy();
  }
}

/** Lot 7 : chausse-trappes posées sur une case (petites pointes métalliques au sol). */
export class TrapView {
  readonly id: string;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly image: Phaser.GameObjects.Image | null;

  constructor(scene: Phaser.Scene, trap: Trap, index: MapIndex) {
    this.id = trap.id;
    const f = feetOf(index, trap.pos);
    this.gfx = scene.add.graphics().setPosition(f.x, f.y);
    this.gfx.setDepth(depthOf(trap.pos.x, trap.pos.y, f.z, true) - 2);
    if (trap.kind === 'net') {
      this.image = null;
      this.drawNet();
      return;
    }
    this.image = addDecor(scene, trap.kind === 'pit' ? 'fosse' : 'chausse-trappes', f.x, f.y);
    this.image?.setDepth(this.gfx.depth);
    if (this.image) return;
    const spikes: [number, number][] = [
      [-14, -2],
      [-4, -6],
      [7, -3],
      [15, 1],
      [-8, 4],
      [3, 5],
      [-1, 0],
    ];
    this.gfx.lineStyle(1.5, 0x1b1d21, 0.9);
    this.gfx.fillStyle(0xc4c9d0, 1);
    for (const [x, y] of spikes) {
      this.gfx.fillTriangle(x - 3, y + 2, x + 3, y + 2, x, y - 4);
      this.gfx.strokeTriangle(x - 3, y + 2, x + 3, y + 2, x, y - 4);
    }
  }

  /** Filet tendu entre quatre perches (dessin provisoire). */
  private drawNet(): void {
    const g = this.gfx;
    const posts = [
      [-24, 0],
      [0, 11],
      [24, 0],
      [0, -11],
    ] as const;
    const up = 30;
    g.lineStyle(1.2, 0xd8c79a, 0.85);
    const [w, s, e, n] = posts;
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const mix = (a: readonly [number, number], b: readonly [number, number]) =>
        [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - up] as const;
      const [a, b, c, d] = [mix(w, s), mix(n, e), mix(w, n), mix(s, e)];
      g.lineBetween(a[0], a[1], b[0], b[1]);
      g.lineBetween(c[0], c[1], d[0], d[1]);
    }
    g.lineStyle(3, 0x5a3d22, 1);
    for (const [x, y] of posts) g.lineBetween(x, y, x, y - up - 4);
  }

  /** Piège déjà déclenché : assombri jusqu'à la prochaine vague. */
  setSpent(spent: boolean): void {
    this.gfx.setAlpha(spent ? 0.35 : 1);
    this.image?.setTint(spent ? 0x6a6a6a : 0xffffff);
  }

  setVisible(v: boolean): void {
    this.gfx.setVisible(v);
    this.image?.setVisible(v);
  }

  destroy(): void {
    this.gfx.destroy();
    this.image?.destroy();
  }
}

/** Lot 8 : brasero (vasque et flammes) ou orbe du sort Lumière, avec un halo. */
export class LightView {
  readonly id: string;
  readonly pos: Pos;
  readonly kind: 'brazier' | 'orb' | 'torch' | 'lamp';
  private readonly baseY: number;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly image: Phaser.GameObjects.Image | null = null;

  constructor(
    scene: Phaser.Scene,
    id: string,
    pos: Pos,
    index: MapIndex,
    kind: 'brazier' | 'orb' | 'torch' | 'lamp',
  ) {
    this.id = id;
    this.pos = { ...pos };
    this.kind = kind;
    const f = feetOf(index, pos);
    this.baseY = f.y;
    const depth = depthOf(pos.x, pos.y, f.z, true);
    this.glow = scene.add
      .graphics()
      .setPosition(f.x, f.y)
      .setDepth(depth - 3);
    this.glow.setBlendMode(Phaser.BlendModes.ADD);
    const warm = kind === 'orb' ? 0xfff2b0 : 0xff9a3c;
    // Torche : en haut de la palissade (15 ft) ; brasero : sur sa vasque ; orbe : à hauteur d'homme.
    const glowY = kind === 'brazier' ? -38 : kind === 'lamp' ? -10 : kind === 'torch' ? -64 : -30;
    if (kind === 'torch') this.glow.setDepth(depth + 3);
    for (const [r, a] of [
      [34, 0.08],
      [22, 0.12],
      [12, 0.18],
    ] as const) {
      this.glow.fillStyle(warm, a);
      this.glow.fillEllipse(0, glowY, r * 2, r * 1.4);
    }
    this.gfx = scene.add
      .graphics()
      .setPosition(f.x, f.y)
      .setDepth(depth + (kind === 'torch' ? 4 : 0));
    const art = kind === 'lamp' ? 'lanterne' : kind === 'torch' ? 'torche' : '';
    const painted = art ? addDecor(scene, art, f.x, f.y - (kind === 'torch' ? 26 : 0)) : null;
    if (painted) {
      this.image = painted.setDepth(this.gfx.depth);
    } else if (kind === 'lamp') {
      // Lanterne posée : cage sombre, verre chaud.
      this.gfx.fillStyle(0x2b2724, 1);
      this.gfx.fillRect(-4, -12, 8, 2);
      this.gfx.fillRect(-4, -2, 8, 2);
      this.gfx.fillStyle(0xffc65c, 1);
      this.gfx.fillRect(-3, -10, 6, 8);
      this.gfx.fillStyle(0xfff0b0, 1);
      this.gfx.fillRect(-1, -8, 2, 4);
    } else if (kind === 'torch') {
      this.gfx.fillStyle(0x3a2a1a, 1);
      this.gfx.fillRect(-1.5, -50, 3, 10);
      this.gfx.fillStyle(0xff9a3c, 1);
      this.gfx.fillTriangle(-4, -50, 0, -62, 4, -50);
      this.gfx.fillStyle(0xffd35c, 1);
      this.gfx.fillTriangle(-2, -50, 0, -57, 2, -50);
    } else if (kind === 'brazier' && figureById(scene, 'brasero')) {
      const fig = figureById(scene, 'brasero');
      if (fig)
        this.image = scene.add
          .image(f.x, f.y + 5, fig.key)
          .setOrigin(fig.originX, fig.originY)
          .setScale(fig.scale)
          .setDepth(depth);
    } else if (kind === 'brazier') {
      // Pied, vasque, braises et flammes.
      this.gfx.fillStyle(0x2b2724, 1);
      this.gfx.fillRect(-2, -10, 4, 10);
      this.gfx.fillEllipse(0, 0, 14, 5);
      this.gfx.fillStyle(0x3a332d, 1);
      this.gfx.fillEllipse(0, -11, 18, 7);
      this.gfx.fillStyle(0xd2461e, 1);
      this.gfx.fillEllipse(0, -13, 14, 4);
      this.gfx.fillStyle(0xff9a3c, 1);
      this.gfx.fillTriangle(-6, -13, 0, -28, 4, -13);
      this.gfx.fillStyle(0xffd35c, 1);
      this.gfx.fillTriangle(-2, -13, 2, -23, 5, -13);
    } else {
      this.gfx.fillStyle(0xfff6c8, 0.95);
      this.gfx.fillCircle(0, -30, 5);
      this.gfx.fillStyle(0xffffff, 1);
      this.gfx.fillCircle(-1, -31, 2);
    }
  }

  /** Torche dont la palissade est tombée : plantée dans les débris. */
  setFallen(fallen: boolean): void {
    if (this.kind !== 'torch') return;
    const y = this.baseY + (fallen ? 26 : 0);
    this.glow.setY(y);
    this.image?.setY(y - 26);
  }

  setVisible(v: boolean): void {
    this.gfx.setVisible(v);
    this.glow.setVisible(v);
    this.image?.setVisible(v);
  }

  destroy(): void {
    this.gfx.destroy();
    this.glow.destroy();
    this.image?.destroy();
  }
}
