import Phaser from 'phaser';
import type { Creature, Facing, MapIndex, Pos } from '@jeu-iso/shared';
import { DIRECTIONS, depthOf, gridToScreen } from '@jeu-iso/shared';
import { STEP_MS, characterColor, summonColor } from '../config.ts';
import { PAWN, TEX } from './textures.ts';

/** Profondeur des silhouettes : au-dessus de tout le décor. */
const SILHOUETTE_DEPTH = 1_500_000;
const ENEMY_COLOR = 0xb8403a;
const BAR_W = 32;

/** Texte court des états d'une créature, affiché au-dessus de sa barre de PV. */
export function statusText(c: Creature): string {
  const parts: string[] = [];
  if (c.dead) return 'Mort';
  if (c.dying > 0) parts.push(`Mourant ${c.dying}`);
  else if (c.unconscious) parts.push('Inconscient');
  if (c.wounded > 0) parts.push(`Blessé ${c.wounded}`);
  if (c.frightened > 0) parts.push(`Effrayé ${c.frightened}`);
  if (c.asleep) parts.push('Endormi');
  if (c.prone && !c.unconscious) parts.push('À terre');
  if (c.raging) parts.push('Rage');
  if (c.shieldRaised) parts.push('Bouclier');
  if (c.shieldSpell) parts.push('Bouclier (sort)');
  if (c.cover === 'taken') parts.push('À l’abri');
  if (c.bless) parts.push(`Bénédiction ${c.bless.radius} ft`);
  if (c.healersBlessingEnds > 0) parts.push('Soins +2');
  if (c.persistent.length > 0) parts.push('Acide');
  return parts.join(' · ');
}

/**
 * Pion d'une créature : ombre, anneau, flèche d'orientation, corps, initiale,
 * barre de PV et états (en combat). Les ennemis sont rouges, avec « G1 », « G2 »…
 */
export class CharacterView {
  readonly id: string;
  readonly side: Creature['side'];
  readonly container: Phaser.GameObjects.Container;
  private readonly silhouette: Phaser.GameObjects.Container;
  private readonly ring: Phaser.GameObjects.Image;
  private readonly arrow: Phaser.GameObjects.Image;
  private readonly body: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private index: MapIndex;

  /** Case logique actuellement affichée (case de départ du pas en cours pendant un trajet). */
  private pos: Pos;
  private facing: Facing;
  private path: Pos[] = [];
  private step = 0;
  private t = 0;
  private down = false;
  private gone = false;
  /** Position écran des pieds et profondeur, mises à jour à chaque image. */
  feet = { x: 0, y: 0 };
  depth = 0;

  constructor(scene: Phaser.Scene, creature: Creature, index: MapIndex, label: string) {
    this.id = creature.id;
    this.side = creature.side;
    this.index = index;
    this.pos = creature.pos;
    this.facing = creature.facing;
    const color =
      creature.side === 'enemy'
        ? ENEMY_COLOR
        : creature.summon
          ? summonColor(creature.summon.casterId)
          : characterColor(creature.id);
    const originY = PAWN.feetY / PAWN.h;
    const font = { fontFamily: 'Arial, sans-serif', fontStyle: 'bold' };

    const shadow = scene.add.image(0, 0, TEX.shadow);
    this.ring = scene.add.image(0, 0, TEX.ring).setTint(0xffe066).setVisible(false);
    this.arrow = scene.add.image(0, 0, TEX.arrow).setTint(0xffffff).setAlpha(0.9);
    this.body = scene.add.image(0, 0, TEX.pawn).setOrigin(0.5, originY).setTint(color);
    const letter = scene.add
      .text(0, -20, label, {
        ...font,
        fontSize: label.length > 1 ? '11px' : '14px',
        color: creature.side === 'enemy' ? '#ffffff' : '#111111',
      })
      .setOrigin(0.5);
    this.bar = scene.add.graphics().setVisible(false);
    this.status = scene.add
      .text(0, -60, '', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '10px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);
    this.container = scene.add.container(0, 0, [
      shadow,
      this.ring,
      this.arrow,
      this.body,
      letter,
      this.bar,
      this.status,
    ]);

    const outline = scene.add.image(0, 0, TEX.pawnOutline).setOrigin(0.5, originY).setTint(color);
    const ghostLetter = scene.add
      .text(0, -20, label, { ...font, fontSize: '12px', color: '#ffffff' })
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

  get gridPos(): Pos {
    return this.pos;
  }

  get isGone(): boolean {
    return this.gone;
  }

  setIndex(index: MapIndex): void {
    this.index = index;
  }

  /** Anneau : jaune pour la sélection en exploration, cyan pour le combattant actif. */
  setRing(mode: 'none' | 'selected' | 'active'): void {
    this.ring.setVisible(mode !== 'none').setTint(mode === 'active' ? 0x5fe3ff : 0xffe066);
  }

  setOccluded(occluded: boolean): void {
    this.silhouette.setVisible(occluded && !this.gone);
  }

  /** Met à jour PV, états et posture à partir de l'état ; `showBar` en combat. */
  sync(c: Creature, hpMax: number, showBar: boolean): void {
    this.bar.clear();
    const showHp = showBar && !c.dead;
    this.bar.setVisible(showHp);
    if (showHp) {
      const ratio = Math.max(0, Math.min(1, c.hp / Math.max(1, hpMax)));
      const y = -54;
      this.bar.fillStyle(0x000000, 0.7).fillRect(-BAR_W / 2 - 1, y - 1, BAR_W + 2, 6);
      this.bar
        .fillStyle(ratio > 0.5 ? 0x4fcf5a : ratio > 0.25 ? 0xe8c23a : 0xe0453a, 1)
        .fillRect(-BAR_W / 2, y, BAR_W * ratio, 4);
      if (c.tempHp > 0) {
        this.bar
          .fillStyle(0x6fb6ff, 1)
          .fillRect(-BAR_W / 2, y - 3, Math.min(BAR_W, (BAR_W * c.tempHp) / hpMax), 2);
      }
    }
    this.status.setText(showBar || c.dead || c.unconscious ? statusText(c) : '');
    this.setDown(c.unconscious || c.dead, c.dead && c.side === 'enemy', c.prone || c.asleep);
  }

  /** Inconscient : pion couché ; à terre ou endormi : pion tassé ; ennemi mort : pion effacé. */
  private setDown(down: boolean, gone: boolean, low = false): void {
    this.down = down;
    this.gone = gone;
    this.body.setScale(1, down ? 0.55 : low ? 0.75 : 1).setAlpha(down ? 0.7 : 1);
    this.container.setAlpha(gone ? 0 : 1);
    if (gone) this.silhouette.setVisible(false);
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
    if (this.gone) return false;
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

  /** Oriente la flèche (par exemple vers la cible d'une Frappe). */
  setFacing(facing: Facing): void {
    this.facing = facing;
    this.applyFacing();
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
