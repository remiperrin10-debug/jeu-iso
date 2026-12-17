import Phaser from 'phaser';
import type { Character, Facing, MapIndex, Pos } from '@jeu-iso/shared';
import { DIRECTIONS, depthOf, gridToScreen } from '@jeu-iso/shared';
import { STEP_MS, characterColor } from '../config.ts';
import { PAWN, TEX } from './textures.ts';

/** Profondeur des silhouettes : au-dessus de tout le décor. */
const SILHOUETTE_DEPTH = 1_500_000;

/** Pion d'un personnage : ombre, anneau de sélection, flèche d'orientation, corps et initiale. */
export class CharacterView {
  readonly id: string;
  readonly container: Phaser.GameObjects.Container;
  private readonly silhouette: Phaser.GameObjects.Container;
  private readonly ring: Phaser.GameObjects.Image;
  private readonly arrow: Phaser.GameObjects.Image;
  private index: MapIndex;

  /** Case logique actuellement affichée (case de départ du pas en cours pendant un trajet). */
  private pos: Pos;
  private facing: Facing;
  private path: Pos[] = [];
  private step = 0;
  private t = 0;
  /** Position écran des pieds et profondeur, mises à jour à chaque image. */
  feet = { x: 0, y: 0 };
  depth = 0;

  constructor(scene: Phaser.Scene, character: Character, index: MapIndex) {
    this.id = character.id;
    this.index = index;
    this.pos = character.pos;
    this.facing = character.facing;
    const color = characterColor(character.id);
    const initial = character.name.charAt(0).toUpperCase();
    const originY = PAWN.feetY / PAWN.h;

    const shadow = scene.add.image(0, 0, TEX.shadow);
    this.ring = scene.add.image(0, 0, TEX.ring).setTint(0xffe066).setVisible(false);
    this.arrow = scene.add.image(0, 0, TEX.arrow).setTint(0xffffff).setAlpha(0.9);
    const body = scene.add.image(0, 0, TEX.pawn).setOrigin(0.5, originY).setTint(color);
    const letter = scene.add
      .text(0, -20, initial, {
        fontFamily: 'Arial, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#111111',
      })
      .setOrigin(0.5);
    this.container = scene.add.container(0, 0, [shadow, this.ring, this.arrow, body, letter]);

    const outline = scene.add.image(0, 0, TEX.pawnOutline).setOrigin(0.5, originY).setTint(color);
    const ghostLetter = scene.add
      .text(0, -20, initial, {
        fontFamily: 'Arial, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.silhouette = scene.add
      .container(0, 0, [outline, ghostLetter])
      .setAlpha(0.6)
      .setDepth(SILHOUETTE_DEPTH)
      .setVisible(false);

    this.applyFacing();
    this.place(this.pos, this.pos, 0);
  }

  get moving(): boolean {
    return this.step < this.path.length - 1;
  }

  /** Case de grille la plus proche de la position affichée. */
  get gridPos(): Pos {
    return this.pos;
  }

  setIndex(index: MapIndex): void {
    this.index = index;
  }

  setSelected(selected: boolean): void {
    this.ring.setVisible(selected);
  }

  setOccluded(occluded: boolean): void {
    this.silhouette.setVisible(occluded);
  }

  /** Place le pion sans animation. */
  snapTo(pos: Pos, facing: Facing): void {
    this.path = [];
    this.step = 0;
    this.pos = pos;
    this.facing = facing;
    this.applyFacing();
    this.place(pos, pos, 0);
  }

  /** Anime le pion case par case le long du chemin (la première case est sa position actuelle). */
  startPath(path: Pos[]): void {
    if (path.length < 2) return;
    this.path = path;
    this.step = 0;
    this.t = 0;
    this.beginStep();
  }

  /** Avance l'animation ; renvoie true tant que le pion se déplace. */
  update(deltaMs: number): boolean {
    if (!this.moving) return false;
    this.t += deltaMs / STEP_MS;
    while (this.t >= 1 && this.moving) {
      this.t -= 1;
      this.step++;
      const reached = this.path[this.step];
      if (reached) this.pos = reached;
      if (this.moving) this.beginStep();
    }
    const from = this.path[this.step];
    const to = this.path[this.step + 1];
    if (from && to && this.moving) {
      this.place(from, to, this.t);
    } else {
      this.t = 0;
      this.place(this.pos, this.pos, 0);
    }
    return this.moving;
  }

  hitTest(wx: number, wy: number): boolean {
    return (
      Math.abs(wx - this.feet.x) <= PAWN.w / 2 &&
      wy <= this.feet.y + 4 &&
      wy >= this.feet.y - PAWN.feetY
    );
  }

  destroy(): void {
    this.container.destroy();
    this.silhouette.destroy();
  }

  private beginStep(): void {
    const from = this.path[this.step];
    const to = this.path[this.step + 1];
    if (!from || !to) return;
    const d = DIRECTIONS.find((dir) => dir.dx === to.x - from.x && dir.dy === to.y - from.y);
    if (d) {
      this.facing = d.facing;
      this.applyFacing();
    }
  }

  private zOf(p: Pos): number {
    return this.index.cellAtPos(p)?.z ?? 0;
  }

  /** Position interpolée entre deux cases ; la hauteur suit une courbe douce (montée et descente lissées). */
  private place(from: Pos, to: Pos, t: number): void {
    const za = this.zOf(from);
    const zb = this.zOf(to);
    const eased = Phaser.Math.Easing.Sine.InOut(t);
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const z = za + (zb - za) * eased;
    this.feet = gridToScreen(x, y, z);
    this.depth = Math.max(depthOf(from.x, from.y, za, true), depthOf(to.x, to.y, zb, true));
    this.container.setPosition(this.feet.x, this.feet.y).setDepth(this.depth);
    this.silhouette.setPosition(this.feet.x, this.feet.y);
  }

  private applyFacing(): void {
    const d = DIRECTIONS[this.facing];
    if (!d) return;
    const sx = (d.dx - d.dy) * 32;
    const sy = (d.dx + d.dy) * 16;
    const angle = Math.atan2(sy, sx);
    this.arrow.setRotation(angle).setPosition(Math.cos(angle) * 16, Math.sin(angle) * 10);
  }
}
