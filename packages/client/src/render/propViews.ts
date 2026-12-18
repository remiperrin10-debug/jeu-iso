/**
 * Lot 5 : pions des personnages non joueurs (avec leur nom, et « ! » ou « ? » quand une quête
 * les concerne) et objets posés sur la carte (coffre, caisse, tas de butin).
 */
import type Phaser from 'phaser';
import type { ContainerState, Facing, MapIndex, NpcState, Trap } from '@jeu-iso/shared';
import { DIRECTIONS, depthOf, gridToScreen, npcDef } from '@jeu-iso/shared';
import { PAWN, TEX } from './textures.ts';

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

  constructor(scene: Phaser.Scene, npc: NpcState, index: MapIndex) {
    this.id = npc.id;
    const def = npcDef(npc.id);
    const f = feetOf(index, npc.pos);
    this.feet = { x: f.x, y: f.y };
    this.depth = depthOf(npc.pos.x, npc.pos.y, f.z, true);
    const shadow = scene.add.image(0, 0, TEX.shadow);
    this.arrow = scene.add.image(0, 0, TEX.arrow).setTint(0xffffff).setAlpha(0.8);
    const body = scene.add
      .image(0, 0, TEX.pawn)
      .setOrigin(0.5, PAWN.feetY / PAWN.h)
      .setTint(def.color);
    const letter = scene.add
      .text(0, -20, def.name.charAt(0), {
        fontFamily: 'Arial, sans-serif',
        fontStyle: 'bold',
        fontSize: '14px',
        color: '#111111',
      })
      .setOrigin(0.5);
    const name = scene.add
      .text(0, -50, def.name, {
        fontFamily: 'Arial, sans-serif',
        fontSize: '11px',
        color: '#ffe9a8',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);
    this.marker = scene.add.image(0, -66, TEX.marker).setOrigin(0.5, 1).setVisible(false);
    this.container = scene.add
      .container(f.x, f.y, [shadow, this.arrow, body, letter, name, this.marker])
      .setDepth(this.depth);
    this.setFacing(npc.facing);
  }

  setFacing(facing: Facing): void {
    const d = DIRECTIONS[facing];
    if (!d) return;
    const angle = Math.atan2((d.dx + d.dy) * 16, (d.dx - d.dy) * 32);
    this.arrow.setRotation(angle).setPosition(Math.cos(angle) * 16, Math.sin(angle) * 10);
  }

  /** « ! » : une quête à proposer ; « ? » : une quête à rendre. */
  setMarker(kind: '!' | '?' | null): void {
    this.marker.setVisible(kind !== null);
    if (kind === '!') this.marker.setTexture(TEX.marker).setTint(0xffd23f);
    if (kind === '?') this.marker.setTexture(TEX.marker).setTint(0x7fe3ff);
  }

  hitTest(wx: number, wy: number): boolean {
    return Math.abs(wx - this.feet.x) <= 15 && wy <= this.feet.y + 4 && wy >= this.feet.y - 50;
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

  constructor(scene: Phaser.Scene, box: ContainerState, index: MapIndex) {
    this.id = box.id;
    const f = feetOf(index, box.pos);
    this.feet = { x: f.x, y: f.y };
    const tex = box.kind === 'coffre' ? TEX.chest : box.kind === 'caisse' ? TEX.crate : TEX.sack;
    this.image = scene.add
      .image(f.x, f.y + 2, tex)
      .setOrigin(0.5, 1)
      .setTint(CONTAINER_TINT[box.kind])
      .setDepth(depthOf(box.pos.x, box.pos.y, f.z, true) - 1);
    this.setEmpty(box.items.length === 0 && box.money === 0);
  }

  setEmpty(empty: boolean): void {
    this.image.setAlpha(empty ? 0.45 : 1);
  }

  hitTest(wx: number, wy: number): boolean {
    return Math.abs(wx - this.feet.x) <= 16 && wy <= this.feet.y + 6 && wy >= this.feet.y - 26;
  }

  destroy(): void {
    this.image.destroy();
  }
}

/** Lot 7 : chausse-trappes posées sur une case (petites pointes métalliques au sol). */
export class TrapView {
  readonly id: string;
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, trap: Trap, index: MapIndex) {
    this.id = trap.id;
    const f = feetOf(index, trap.pos);
    this.gfx = scene.add.graphics().setPosition(f.x, f.y);
    this.gfx.setDepth(depthOf(trap.pos.x, trap.pos.y, f.z, true) - 2);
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

  destroy(): void {
    this.gfx.destroy();
  }
}
