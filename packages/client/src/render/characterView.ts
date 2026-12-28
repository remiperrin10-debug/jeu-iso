import Phaser from 'phaser';
import type { Creature, Facing, MapIndex, Pos, StructureKind } from '@jeu-iso/shared';
import type { StateMark } from './states.ts';
import { stateMarks } from './states.ts';
import { DECK, DIRECTIONS, depthOf, gridToScreen, leverReady, mapViewMode } from '@jeu-iso/shared';
import { STEP_MS, characterColor, setCustomColor, summonColor } from '../config.ts';
import { decorById, figureById, figureOf, borrowedTint, tokenOf } from './art.ts';
import type { Figure } from './art.ts';
import { PAWN, TEX } from './textures.ts';
import { FONT_TEXT } from './skin.ts';

/** Profondeur des silhouettes : au-dessus de tout le décor. */
const SILHOUETTE_DEPTH = 1_500_000;
/** Au-dessus du mur de noir (render/roadView.ts). */
const LIT_LIFT = 1_880_000;
const ENEMY_COLOR = 0xb8403a;
const SHADE_TINT = 0x241f33;
/** Lot 7 : gardes du fortin (alliés menés par l'ordinateur). */
const GUARD_COLOR = 0x8fa3bf;
const BAR_W = 32;
/** Figurine à terre : angle (rad) autour des pieds, et léger décalage vers le bas (px). */
const LYING_ANGLE = 1.35;
const LYING_DROP = 5;
/** Teinte d'une créature signalée par un autre défenseur. */
const SPOTTED_TINT = 0x9cc4ff;

type Pt = [number, number];

/** Lot 7 : prisme isométrique sur la case (s : taille relative de la base, h : hauteur en px). */
function prism(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  s: number,
  h: number,
  color: number,
): void {
  const w = 32 * s;
  const d = 16 * s;
  const shade = (c: number, k: number): number => {
    const r = Math.round(((c >> 16) & 0xff) * k);
    const gg = Math.round(((c >> 8) & 0xff) * k);
    const b = Math.round((c & 0xff) * k);
    return (Math.min(255, r) << 16) | (Math.min(255, gg) << 8) | Math.min(255, b);
  };
  const poly = (pts: Pt[], c: number): void => {
    g.fillStyle(c, 1)
      .beginPath()
      .moveTo(pts[0]?.[0] ?? 0, pts[0]?.[1] ?? 0);
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
    g.closePath().fillPath();
  };
  poly(
    [
      [cx - w, cy],
      [cx, cy + d],
      [cx, cy + d - h],
      [cx - w, cy - h],
    ],
    shade(color, 0.75),
  );
  poly(
    [
      [cx, cy + d],
      [cx + w, cy],
      [cx + w, cy - h],
      [cx, cy + d - h],
    ],
    shade(color, 0.55),
  );
  poly(
    [
      [cx, cy - d - h],
      [cx + w, cy - h],
      [cx, cy + d - h],
      [cx - w, cy - h],
    ],
    shade(color, 1.1),
  );
}

/** Lot 7 : dessin d'un ouvrage du fortin (intact, abîmé ou détruit). */
function drawStructure(
  g: Phaser.GameObjects.Graphics,
  kind: StructureKind,
  ratio: number,
  destroyed: boolean,
  /** Lot 12 : porte ouverte. */
  open = false,
): void {
  g.clear();
  // Le brasero est dessiné par sa lumière ; un pont coupé, c'est l'absence de planches.
  if (kind === 'gap' || (kind === 'brazier' && !destroyed)) return;
  if (kind === 'door') {
    // Lot 12 : porte du donjon : battant de chêne ferré ; ouverte, rabattue contre le mur.
    if (open) {
      prism(g, -14, -6, 0.18, 34, 0x6b4423);
      g.lineStyle(2, 0x2f2f33, 1).lineBetween(-18, -28, -10, -24).lineBetween(-18, -12, -10, -8);
      return;
    }
    prism(g, 0, 0, 0.62, 38, 0x6b4423);
    g.lineStyle(2, 0x2f2f33, 1);
    for (const k of [0.25, 0.7]) {
      const y = -38 * k;
      g.lineBetween(-19, y, 0, y + 10).lineBetween(0, y + 10, 19, y);
    }
    g.fillStyle(0xd9b44a, 1).fillCircle(8, -16, 2);
    return;
  }
  if (destroyed) {
    // Débris.
    prism(g, -8, 2, 0.28, 4, 0x6e6259);
    prism(g, 9, -1, 0.22, 3, 0x7a5a36);
    prism(g, 2, 7, 0.2, 3, 0x5c4a3a);
    return;
  }
  const worn = ratio <= 0.5;
  if (kind === 'palisade' || kind === 'gate') {
    const wood = kind === 'gate' ? (worn ? 0x33241a : 0x4a3324) : worn ? 0x3f3022 : 0x5a4330;
    const h = 30;
    prism(g, 0, 0, 0.8, h, wood);
    // Pieux pointus (palissade) ou ferrures (porte).
    if (kind === 'palisade') {
      g.fillStyle(worn ? 0x33261a : 0x4b3727, 1);
      for (let i = 0; i < 4; i++) {
        const x = -22 + i * 15;
        const y = -h - 2 + Math.abs(x) * 0.25;
        g.fillTriangle(x - 5, y + 4, x + 5, y + 4, x, y - 6);
      }
    } else {
      g.lineStyle(2, 0x2f2f33, 1);
      for (const k of [0.3, 0.7]) {
        const y = -h * k;
        g.lineBetween(-25, y, 0, y + 13).lineBetween(0, y + 13, 25, y);
      }
    }
    if (worn) {
      g.lineStyle(1.5, 0x1f1408, 0.9);
      g.lineBetween(-12, -22, -6, -12).lineBetween(-6, -12, -10, -4);
      g.lineBetween(10, -20, 6, -9);
    }
    return;
  }
  if (kind === 'flamer') {
    // Provisoire : une cuve de cuivre sur son pied, une lance et sa veilleuse.
    prism(g, 0, 0, 0.5, 8, 0x4a3a28);
    g.fillStyle(0x15100c, 1).fillEllipse(-5, -26, 32, 40);
    g.fillStyle(worn ? 0x7a4a2c : 0xb0683a, 1).fillEllipse(-5, -26, 26, 34);
    g.fillStyle(0xe8b078, 0.7).fillEllipse(-11, -32, 7, 16);
    g.lineStyle(3, 0x2a1a10, 1).lineBetween(-17, -20, 7, -20).lineBetween(-17, -32, 7, -32);
    g.lineStyle(8, 0x15100c, 1).lineBetween(2, -34, 30, -22);
    g.lineStyle(4, 0x9a9488, 1).lineBetween(2, -34, 30, -22);
    g.fillStyle(0xff8a3c, 0.95).fillCircle(32, -23, 5);
    g.fillStyle(0xffe9ae, 1).fillCircle(32, -24, 2.4);
    return;
  }
  if (kind === 'mangonel') {
    // Provisoire : un châssis, deux montants, un bras et sa cuillère.
    prism(g, 0, 0, 0.75, 9, 0x4a3a28);
    const beam = (x1: number, y1: number, x2: number, y2: number, w: number, c: number): void => {
      g.lineStyle(w + 4, 0x15100c, 1).lineBetween(x1, y1, x2, y2);
      g.lineStyle(w, c, 1).lineBetween(x1, y1, x2, y2);
    };
    beam(-14, -8, 0, -44, 6, 0x6a5038);
    beam(14, -2, 0, -44, 6, 0x7d6044);
    beam(26, -12, -24, -56, 7, 0x9a7650);
    g.fillStyle(0x15100c, 1).fillEllipse(-28, -60, 26, 18);
    g.fillStyle(0x8a8f99, 1).fillEllipse(-28, -60, 20, 12);
    g.fillStyle(0xff8a3c, 1).fillCircle(-28, -65, 7);
    g.fillStyle(0xffe9ae, 0.9).fillCircle(-29, -67, 3);
    g.fillStyle(0x2a2320, 1).fillRect(17, -20, 16, 14);
    return;
  }
  if (kind === 'shelf') {
    // Provisoire : deux montants, trois planches, et de quoi se servir.
    g.fillStyle(0x15100c, 1).fillRect(-25, -58, 50, 62);
    g.fillStyle(worn ? 0x3a2c1e : 0x4d3a27, 1).fillRect(-21, -54, 42, 54);
    g.fillStyle(0x231a12, 1);
    for (const y of [-51, -33, -15]) g.fillRect(-18, y, 36, 13);
    g.lineStyle(3, 0xd8cdb8, 1);
    for (const x of [-12, -4, 4, 12]) g.lineBetween(x, -39, x + 3, -51);
    g.lineStyle(3, 0xb98d45, 1).strokeEllipse(-8, -27, 14, 7).lineBetween(2, -27, 16, -27);
    for (const x of [-11, 0, 11]) {
      g.fillStyle(0x5f8a4a, 1).fillCircle(x, -7, 5);
      g.fillStyle(0xffb04a, 1).fillCircle(x, -13, 2);
    }
    return;
  }
  if (kind === 'barricade' || kind === 'ballista' || kind === 'cauldron' || kind === 'lever') {
    const c = worn ? 0x4a3a28 : 0x66503a;
    prism(g, -4, 3, 0.55, 14, c);
    prism(g, 8, -2, 0.35, 22, c);
    g.lineStyle(1, 0x3d2a14, 0.8).lineBetween(-20, -6, 10, 8);
    return;
  }
  // Cœur du fortin : socle de pierre et cristal (rougit quand il faiblit).
  prism(g, 0, 0, 0.45, 8, 0x8a8f99);
  const crystal = ratio > 0.5 ? 0x6fd3ff : ratio > 0.25 ? 0xe8c23a : 0xe0453a;
  g.fillStyle(crystal, 0.25).fillCircle(0, -30, 16);
  g.fillStyle(crystal, 1);
  g.fillTriangle(0, -52, 11, -30, -11, -30);
  g.fillStyle(crystal, 0.75);
  g.fillTriangle(-11, -30, 11, -30, 0, -12);
  g.lineStyle(1, 0xffffff, 0.8).lineBetween(0, -52, 0, -12);
}

/** Habillage : image d'un ouvrage selon son état. */
function structureImage(
  kind: StructureKind,
  templateId: string,
  worn: boolean,
  dead: boolean,
  open: boolean,
  /** Mécanisme déjà déclenché. */
  used: boolean,
): string {
  if (kind === 'door') return dead ? 'porte-brisee' : open ? 'porte-ouverte' : 'porte-fermee';
  if (dead) return 'debris';
  if (kind === 'ballista') return 'baliste';
  if (kind === 'flamer') return 'lance-flammes';
  if (kind === 'mangonel') return 'catapulte';
  if (kind === 'shelf') return 'etagere';
  if (kind === 'cauldron') return 'chaudron';
  if (kind === 'barrel') return 'baril';
  if (kind === 'standard') return 'etendard';
  if (kind === 'stoneWall') return worn ? 'mur-abime' : 'mur';
  if (templateId === 'herse') return 'herse';
  if (kind === 'gate') return 'porte';
  if (kind === 'seal') return 'mur-abime';
  if (kind === 'lever')
    return templateId === 'boule-pierre'
      ? used
        ? 'boule-partie'
        : 'boule'
      : used
        ? 'treuil-lache'
        : 'treuil';
  if (kind === 'barricade') return worn ? 'barricade-abimee' : 'barricade';
  return worn ? 'palissade-abimee' : 'palissade';
}

/** Icônes d'états : côté, pas et nombre par pion. */
const MARK_SIZE = 16;
const MARK_STEP = 20;
const MARKS_MAX = 5;
const MARK_FONT = {
  fontFamily: FONT_TEXT,
  fontSize: '11px',
  fontStyle: 'bold',
  color: '#ffffff',
  stroke: '#000000',
  strokeThickness: 3,
};

/**
 * Pion d'une créature : ombre, anneau, flèche d'orientation, corps, initiale,
 * barre de PV et états (en combat). Les ennemis sont rouges, avec « G1 », « G2 »…
 */
/** Rayon d'un jeton : deux jetons voisins se touchent sans se recouvrir. */
const TOKEN_R = 15;
const TOKEN_RING = 'jeton-anneau';

/** Anneau rond du combattant actif, autour de son jeton. */
function tokenRing(scene: Phaser.Scene): string {
  if (!scene.textures.exists(TOKEN_RING)) {
    const tex = scene.textures.createCanvas(TOKEN_RING, 176, 176);
    const g = tex?.getContext();
    if (tex && g) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 14;
      g.beginPath();
      g.arc(88, 88, 78, 0, Math.PI * 2);
      g.stroke();
      tex.refresh();
    }
  }
  return TOKEN_RING;
}

/** L'échine de Grand-Mère, à l'écran, de la croupe à la tête. */
const BEAST_RUMP = gridToScreen(4.7, 9.5, DECK + 0.9);
const BEAST_HEAD = gridToScreen(-0.4, 9.6, DECK + 0.4);
type Spot = { x: number; y: number };
function nearLine(px: number, py: number, a: Spot, b: Spot): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - a.x - t * dx, py - a.y - t * dy);
}

export class CharacterView {
  private beast = false;
  readonly id: string;
  readonly side: Creature['side'];
  readonly container: Phaser.GameObjects.Container;
  private readonly silhouette: Phaser.GameObjects.Container;
  private readonly ring: Phaser.GameObjects.Image;
  private readonly arrow: Phaser.GameObjects.Image;
  private readonly body: Phaser.GameObjects.Image;
  private readonly outline: Phaser.GameObjects.Image;
  private readonly letter: Phaser.GameObjects.Text;
  private tint: number;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  /** Icônes des états. */
  private readonly marks: Phaser.GameObjects.Container;
  private index: MapIndex;
  /** Lot 7 : ouvrage du fortin (dessiné à part, sans pion). */
  private readonly structure: StructureKind | undefined;
  private readonly structureGfx: Phaser.GameObjects.Graphics | null = null;
  private structureLook = '';
  private heart: Phaser.GameObjects.Image | null = null;
  /** Habillage : ouvrage peint, et hauteur de ce qu'il cache au-dessus de sa case. */
  private readonly work: Phaser.GameObjects.Image | null = null;
  private workTop = 0;
  /** Habillage : figurine peinte (null : pion provisoire) et son animation. */
  private readonly figure: Figure | null;
  private readonly engine: boolean;
  /** Hauteur du pion à l'écran, en pixels. */
  private readonly tall: number;
  /** Vue tactique : le jeton à portrait, et la couleur de son bord. */
  private readonly token: { image: Phaser.GameObjects.Image; color: number } | null = null;
  private readonly base: Phaser.GameObjects.Image;
  private mirrored = false;
  private clock = Math.random() * 4000;
  private posture: 'up' | 'low' | 'down' = 'up';
  /** Bascule du corps : 0 debout, 1 couché (glisse vers la posture). */
  private lean = 0;
  private lunge: { t: number; dx: number; dy: number } | null = null;
  private hurt = 0;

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

  /** Image affichée (pour refaire le pion si l'apparence du héros change). */
  get art(): string {
    return this.figure?.key ?? '';
  }

  constructor(
    scene: Phaser.Scene,
    creature: Creature,
    index: MapIndex,
    label: string,
    ancestry?: string,
  ) {
    this.id = creature.id;
    this.side = creature.side;
    this.index = index;
    this.pos = creature.pos;
    this.facing = creature.facing;
    this.structure = creature.structure;
    const color =
      creature.side === 'enemy'
        ? ENEMY_COLOR
        : creature.summon
          ? summonColor(creature.summon.casterId)
          : creature.npcAlly
            ? GUARD_COLOR
            : characterColor(creature.id);
    const originY = PAWN.feetY / PAWN.h;
    this.figure = figureOf(scene, creature, ancestry);
    this.engine = creature.templateId === 'belier' || creature.templateId === 'catapulte';
    this.tall = this.figure?.height ?? PAWN.feetY;
    const font = { fontFamily: FONT_TEXT, fontStyle: 'bold' };

    // Vue tactique : un jeton rond à portrait, qui tient dans sa case, au lieu de la figurine.
    const token =
      mapViewMode() !== 'relief' && !creature.structure ? tokenOf(scene, creature, ancestry) : null;
    if (token) this.tall = TOKEN_R;

    const shadow = scene.add.image(0, 0, TEX.shadow);
    this.ring = scene.add
      .image(0, 0, token ? tokenRing(scene) : TEX.ring)
      .setTint(0xffe066)
      .setVisible(false);
    if (token) this.ring.setDisplaySize((TOKEN_R + 7) * 2, (TOKEN_R + 7) * 2);
    this.arrow = scene.add.image(0, 0, TEX.arrow).setTint(0xffffff).setAlpha(0.9);
    if (creature.color) setCustomColor(creature.id, creature.color);
    this.tint = color;
    const fig = this.figure;
    this.body = fig
      ? scene.add.image(0, 0, fig.key).setOrigin(fig.originX, fig.originY)
      : scene.add.image(0, 0, TEX.pawn).setOrigin(0.5, originY).setTint(color);
    // L'ombre de Grisk : sa figurine, sans lumière.
    this.shade = !!creature.shade;
    if (this.shade && fig) this.body.setTint(SHADE_TINT).setAlpha(0.82);
    this.borrowed = borrowedTint(creature);
    if (this.borrowed && fig) this.body.setTint(this.borrowed);
    const letter = scene.add
      .text(0, fig ? 3 : -20, fig && creature.side === 'party' && !creature.npcAlly ? '' : label, {
        ...font,
        fontSize: fig ? '10px' : label.length > 1 ? '11px' : '14px',
        color: creature.side === 'enemy' || fig ? '#ffffff' : '#111111',
        ...(fig ? { stroke: '#000000', strokeThickness: 3 } : {}),
      })
      .setOrigin(0.5);
    this.bar = scene.add.graphics().setVisible(false);
    const top = -this.tall - 9;
    this.marks = scene.add.container(0, token ? -TOKEN_R - 3 : top - 16).setScale(token ? 0.62 : 1);
    this.status = scene.add
      .text(0, creature.structure ? top - 6 : top - 27, '', {
        fontFamily: FONT_TEXT,
        fontSize: '11px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);
    // Habillage : le camp se lit au socle coloré sous la figurine.
    const base = scene.add
      .image(0, 0, TEX.ring)
      .setTint(color)
      .setAlpha(0.75)
      .setScale(0.86)
      .setVisible(!!fig);
    if (token) {
      this.token = {
        image: scene.add.image(0, 0, token).setDisplaySize(TOKEN_R * 2, TOKEN_R * 2),
        color,
      };
      this.token.image.setData('scale', this.token.image.scaleX);
      base.setVisible(false);
      letter
        .setPosition(TOKEN_R - 3, TOKEN_R - 4)
        .setFontSize(10)
        .setBackgroundColor('rgba(16,11,7,0.82)')
        .setPadding(2, 0, 2, 0)
        .setStroke('#000000', 0);
      if (!letter.text) letter.setVisible(false);
    }
    // Le numéro prend la place de la flèche ; la figurine montre elle-même où elle regarde.
    if (fig) {
      shadow.setScale(1.25);
      this.arrow.setVisible(false);
    }
    this.container = scene.add.container(0, 0, [
      shadow,
      base,
      this.ring,
      this.arrow,
      this.body,
      this.bar,
      ...(this.token ? [this.token.image] : []),
      letter,
      this.marks,
      this.status,
    ]);
    if (this.token) {
      this.body.setVisible(false);
      shadow.setVisible(false);
      this.arrow.setVisible(false);
    }
    if (this.structure) {
      // Lot 7 : pas de pion pour un ouvrage : un dessin à la place, sous la barre de PV.
      for (const o of [shadow, this.arrow, this.body, letter]) o.setVisible(false);
      this.structureGfx = scene.add.graphics();
      this.container.addAt(this.structureGfx, 1);
      // Grand-Mère est dessinée par la route : ici, sa barre de PV et l'endroit où cliquer.
      this.beast = creature.templateId === 'grand-mere';
      const heart = this.structure === 'heart' && !this.beast ? figureById(scene, 'coeur') : null;
      if (heart) {
        this.heart = scene.add
          .image(0, 6, heart.key)
          .setOrigin(heart.originX, heart.originY)
          .setScale(heart.scale);
        this.container.addAt(this.heart, 2);
      }
      if (decorById(scene, 'debris')) {
        this.work = scene.add.image(0, 0, TEX.shadow).setVisible(false);
        this.container.addAt(this.work, 2);
      }
      this.status.setY(-44);
    }

    this.base = base;
    const outline = fig
      ? scene.add
          .image(0, 0, fig.key)
          .setOrigin(fig.originX, fig.originY)
          .setTintFill(color)
          .setAlpha(0.32)
      : scene.add.image(0, 0, TEX.pawnOutline).setOrigin(0.5, originY).setTint(color);
    this.outline = outline;
    this.letter = letter;
    const ghostLetter = scene.add
      .text(0, -20, fig ? '' : label, { ...font, fontSize: '13px', color: '#ffffff' })
      .setOrigin(0.5);
    this.silhouette = scene.add
      .container(0, 0, [outline, ghostLetter])
      .setAlpha(0.6)
      .setDepth(SILHOUETTE_DEPTH)
      .setVisible(false);

    // Un cheval est dessiné par la route : ici, son numéro, sa barre de PV et où le cliquer.
    this.horse = !!creature.mount && mapViewMode() === 'relief';
    if (this.horse) {
      for (const o of [shadow, base, this.arrow, this.body, outline]) o.setVisible(false);
      this.tall = 52;
    }

    this.applyFacing();
    this.place(this.pos, this.pos, 0);
  }
  private readonly horse: boolean;

  /** En selle ou dans une caisse : la figurine s'arrête aux genoux, et passe devant les roues. */
  setRiding(how: { cut: number; lift: number } | null): void {
    const key = how ? `${how.cut}:${how.lift}` : '';
    if (this.riding === key) return;
    this.riding = key;
    this.lift = how?.lift ?? 0;
    if (this.figure && !this.token && !this.horse) {
      const { originY, contentH } = this.figure;
      const { width, height } = this.container.scene.textures.get(this.figure.key).getSourceImage();
      this.base.setVisible(!how);
      this.seat = how ? originY - how.cut * (contentH / height) : null;
      if (this.seat !== null) this.body.setCrop(0, 0, width, height * this.seat);
      else this.body.setCrop();
    }
    this.reseat();
  }
  private riding = '';
  private lift = 0;
  /** Hauteur des genoux dans l'image, quand il est en selle. */
  private seat: number | null = null;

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

  /** Le sol a changé sous lui : il reprend sa hauteur et son rang devant ou derrière le décor. */
  reseat(): void {
    if (!this.moving && !this.gone) this.place(this.pos, this.pos, 0);
  }

  /** Anneau : jaune pour la sélection en exploration, cyan pour le combattant actif. */
  setRing(mode: 'none' | 'selected' | 'active'): void {
    this.ring.setVisible(mode !== 'none').setTint(mode === 'active' ? 0x5fe3ff : 0xffe066);
  }

  /** Rogue Riders, la nuit : le noir couvre le décor, pas les pions ni leur socle. */
  setLit(on: boolean): void {
    if (this.lit === on) return;
    this.lit = on;
    this.base.setAlpha(on ? 1 : 0.75).setScale(on ? 1.02 : 0.86);
    this.fade();
    this.container.setDepth(this.depth + (on ? LIT_LIFT : 0));
  }
  private lit = false;

  /** Masqué ou vu de loin : à demi effacé, mais jamais perdu dans le noir. */
  private fade(): void {
    const a = this.spotted ? 0.6 : this.concealed ? 0.45 : 1;
    this.body.setAlpha(this.lit ? Math.max(0.85, a) : a);
  }

  /** Lot 8 : créature masquée (lumière faible) : à demi effacée. */
  setConcealed(concealed: boolean): void {
    if (this.concealed === concealed) return;
    this.concealed = concealed;
    this.fade();
  }
  private concealed = false;

  /** Vu par un autre défenseur, pas par le personnage qui joue : silhouette bleutée. */
  setSpotted(spotted: boolean): void {
    if (this.spotted === spotted) return;
    this.spotted = spotted;
    this.fade();
    if (this.figure) {
      if (spotted) this.body.setTint(SPOTTED_TINT);
      else if (this.shade) this.body.setTint(SHADE_TINT);
      else if (this.borrowed) this.body.setTint(this.borrowed);
      else this.body.clearTint();
    }
  }
  private spotted = false;
  private readonly shade: boolean;
  private readonly borrowed: number | null;

  setOccluded(occluded: boolean): void {
    this.silhouette.setVisible(
      occluded && !this.token && !this.gone && !this.structure && !this.fogHidden,
    );
  }

  /** Pion devant le héros actif ou la cible : à demi effacé pour laisser voir derrière lui. */
  setVeiled(on: boolean): void {
    if (this.veiled === on) return;
    this.veiled = on;
    this.applyAlpha();
  }
  private veiled = false;

  private applyAlpha(): void {
    this.container.setAlpha(this.gone ? 0 : this.veiled ? 0.3 : 1);
  }

  /** Lot 8 : pion hors de vue du personnage du joueur (ni pion, ni silhouette). */
  setFogVisible(visible: boolean): void {
    this.fogHidden = !visible;
    this.container.setVisible(visible);
    if (!visible) this.silhouette.setVisible(false);
  }
  private fogHidden = false;

  /** Met à jour PV, états et posture à partir de l'état ; `showBar` en combat. */
  sync(c: Creature, hpMax: number, showBar: boolean): void {
    if (this.structure && this.structureGfx) {
      this.syncStructure(c, hpMax, showBar);
      return;
    }
    // Lot 7, étape 3 : le magicien créé par le joueur : sa couleur et son initiale.
    if (c.color) {
      setCustomColor(c.id, c.color);
      const tint = characterColor(c.id);
      if (tint !== this.tint) {
        this.tint = tint;
        if (this.figure) this.outline.setTintFill(tint);
        else {
          this.body.setTint(tint);
          this.outline.setTint(tint);
        }
      }
      const initial = c.name.charAt(0).toUpperCase();
      if (!this.figure && this.letter.text !== initial) this.letter.setText(initial);
    }
    this.bar.clear();
    // Un corps (mort, ou ennemi hors de combat) : ni barre, ni anneau, ni étiquette, sauf au survol.
    this.corpse = c.dead || (c.side === 'enemy' && c.hp <= 0);
    const showHp = showBar && !this.corpse;
    this.bar.setVisible(showHp || !!this.token);
    if (this.token) this.drawTokenRim(showHp ? c.hp / Math.max(1, hpMax) : null, c.tempHp > 0);
    else if (showHp) {
      const ratio = Math.max(0, Math.min(1, c.hp / Math.max(1, hpMax)));
      const y = -this.tall - 9;
      this.bar.fillStyle(0x000000, 0.7).fillRect(-BAR_W / 2 - 1, y - 1, BAR_W + 2, 6);
      this.bar
        .fillStyle(ratio > 0.5 ? 0x4fcf5a : ratio > 0.25 ? 0xe8c23a : 0xe0453a, 1)
        .fillRect(-BAR_W / 2, y, BAR_W * ratio, 4);
      if (c.tempHp > 0) {
        this.bar
          .fillStyle(0x000000, 0.7)
          .fillRect(-BAR_W / 2 - 1, y - 6, BAR_W + 2, 5)
          .fillStyle(0x6fb6ff, 1)
          .fillRect(-BAR_W / 2, y - 5, Math.max(4, Math.min(BAR_W, (BAR_W * c.tempHp) / hpMax)), 4);
      }
    }
    this.drawMarks(!this.corpse && (showBar || c.unconscious) ? stateMarks(c) : []);
    this.showTag();
    this.setDown(
      c.unconscious || c.dead,
      c.dead && (c.side === 'enemy' || !!c.fallen),
      c.prone || c.asleep,
    );
  }

  /** Jeton : bord à la couleur du camp, et les PV en arc de cercle autour. */
  private drawTokenRim(ratio: number | null, temp: boolean): void {
    const t = this.token;
    if (!t) return;
    const g = this.bar;
    g.fillStyle(0x0d0906, 0.9).fillCircle(0, 0, TOKEN_R + 3.5);
    if (ratio === null) {
      g.lineStyle(2.5, this.corpse ? 0x5a5048 : t.color, 1).strokeCircle(0, 0, TOKEN_R + 1.5);
      return;
    }
    const x = Math.max(0, Math.min(1, ratio));
    const from = -Math.PI / 2;
    g.lineStyle(3, 0x3a3128, 1).strokeCircle(0, 0, TOKEN_R + 1.8);
    // L'arc dit les PV par sa longueur, et le camp par sa couleur : rouge pour l'ennemi.
    const hue =
      this.side === 'enemy'
        ? 0xf0483a
        : temp
          ? 0x6fb6ff
          : t.color === GUARD_COLOR
            ? 0x9fc4ee
            : 0x55d463;
    g.lineStyle(3.4, hue, 1);
    g.beginPath();
    g.arc(0, 0, TOKEN_R + 1.8, from, from + Math.PI * 2 * x, false);
    g.strokePath();
  }

  /** Étiquette et socle : cachés pour un corps, sauf quand la souris passe dessus. */
  private showTag(): void {
    if (this.structure) return;
    const on = !this.corpse || this.hovered;
    if (this.letter.text) this.letter.setVisible(on);
    if (this.figure && !this.token) this.base.setVisible(on);
  }
  private corpse = false;

  /** États : une rangée de petites icônes au-dessus des PV ; leur nom au survol. */
  private drawMarks(marks: readonly StateMark[]): void {
    const key = marks.map((m) => `${m.icon}${m.label}`).join('|');
    if (key === this.marksKey) return;
    this.marksKey = key;
    this.marks.removeAll(true);
    const scene = this.marks.scene;
    const shown = marks.length > MARKS_MAX ? marks.slice(0, MARKS_MAX - 1) : marks;
    const slots = Math.min(marks.length, MARKS_MAX);
    const x0 = -((slots - 1) * MARK_STEP) / 2;
    shown.forEach((m, i) => {
      const x = x0 + i * MARK_STEP;
      const rim = scene.add
        .rectangle(x, 0, MARK_SIZE + 2, MARK_SIZE + 2, 0x15100c, 1)
        .setStrokeStyle(1.5, m.role ? 0xc9a24d : m.bad ? 0xe0574a : 0x6fc26f);
      const tex = `ico-${m.icon}`;
      this.marks.add(
        scene.textures.exists(tex)
          ? [rim, scene.add.image(x, 0, tex).setDisplaySize(MARK_SIZE, MARK_SIZE)]
          : [rim],
      );
      if (m.n !== undefined && m.n > 1)
        this.marks.add(
          scene.add
            .text(x + MARK_SIZE / 2 + 1, MARK_SIZE / 2 + 2, `${m.n}`, MARK_FONT)
            .setOrigin(1, 1),
        );
    });
    if (marks.length > shown.length)
      this.marks.add(
        scene.add
          .text(x0 + shown.length * MARK_STEP, 0, `+${marks.length - shown.length}`, MARK_FONT)
          .setOrigin(0.5),
      );
    this.marksText = marks.map((m) => m.label).join(' · ');
    this.showMarks();
  }

  /** Survol du pion ou de son portrait : le nom de chaque état apparaît. */
  setHovered(on: boolean): void {
    if (this.hovered === on || this.structure) return;
    this.hovered = on;
    this.showMarks();
    this.showTag();
  }

  private showMarks(): void {
    this.status.setText(this.hovered ? this.marksText : '');
  }
  private marksKey = '';
  private marksText = '';
  private hovered = false;

  /** Petit mot au-dessus d'un ouvrage (porte doublée d'une herse) ; avant `sync`. */
  setNote(note: string): void {
    this.note = note;
  }
  private note = '';

  /**
   * Lot 7 : ouvrage : dessin selon son état ; barre de PV s'il est abîmé (et toujours pour le cœur
   * pendant une vague).
   */
  private syncStructure(c: Creature, hpMax: number, inCombat: boolean): void {
    const ratio = Math.max(0, Math.min(1, c.hp / Math.max(1, hpMax)));
    const used = this.structure === 'lever' && !leverReady(c);
    const look = `${c.templateId}${c.dead ? 'x' : ratio <= 0.5 ? 'w' : 'ok'}${this.structure === 'heart' ? Math.ceil(ratio * 4) : ''}${c.doorOpen ? 'o' : ''}${used ? 'u' : ''}`;
    if (look !== this.structureLook && this.structureGfx && this.structure) {
      this.structureLook = look;
      if (this.beast) this.structureGfx.clear();
      else {
        drawStructure(this.structureGfx, this.structure, ratio, c.dead, !!c.doorOpen);
        this.paintWork(c.templateId, ratio <= 0.5, c.dead, !!c.doorOpen, used);
      }
      if (this.heart) {
        // La pierre de garde rougit quand elle faiblit ; détruite, il reste les débris.
        this.heart
          .setVisible(!c.dead)
          .setTint(ratio > 0.5 ? 0xffffff : ratio > 0.25 ? 0xffd88a : 0xff8a78);
        this.structureGfx.setVisible(c.dead && !this.work);
      }
    }
    this.bar.clear();
    const show = !c.dead && (ratio < 1 || (this.structure === 'heart' && inCombat));
    this.bar.setVisible(show);
    if (show) {
      const y = this.beast
        ? -96
        : this.structure === 'heart'
          ? -68
          : this.work
            ? -this.workTop - 8
            : -40;
      const w = this.beast ? 84 : BAR_W;
      const thick = this.beast ? 7 : 4;
      this.bar.fillStyle(0x000000, 0.7).fillRect(-w / 2 - 1, y - 1, w + 2, thick + 2);
      this.bar
        .fillStyle(ratio > 0.5 ? 0x4fcf5a : ratio > 0.25 ? 0xe8c23a : 0xe0453a, 1)
        .fillRect(-w / 2, y, w * ratio, thick);
    }
    this.status.setText(
      c.dead
        ? this.work
          ? ''
          : 'Détruit'
        : inCombat && c.unloaded?.length
          ? c.structure === 'lever'
            ? 'Déjà servi'
            : c.structure === 'cauldron'
              ? 'Vide'
              : 'À recharger'
          : this.note,
    );
    this.gone = false;
    this.container.setAlpha(1);
  }

  /** Image peinte de l'ouvrage (le dessin simple reste en secours si l'image manque). */
  private paintWork(
    templateId: string,
    worn: boolean,
    dead: boolean,
    open: boolean,
    used: boolean,
  ): void {
    if (!this.work || !this.structure) return;
    if (this.structure === 'gap' || (this.structure === 'brazier' && !dead)) {
      this.work.setVisible(false);
      this.workTop = 0;
      return;
    }
    const d =
      this.structure === 'heart' && !dead
        ? null
        : decorById(
            this.work.scene,
            structureImage(this.structure, templateId, worn, dead, open, used),
          );
    this.work.setVisible(!!d);
    this.workTop = d && !dead && !open ? d.top : 0;
    if (!d) return;
    this.work.setTexture(d.key).setOrigin(d.originX, d.originY).setScale(d.scale);
    this.work.setAlpha(mapViewMode() !== 'relief' && this.workTop > 0 ? 0.5 : 1);
    this.structureGfx?.setVisible(false);
  }

  /** Ouvrage debout, assez haut pour cacher un pion. */
  get tallWork(): boolean {
    return this.workTop > 0;
  }

  /** L'ouvrage cache-t-il ce point de l'écran ? */
  covers(px: number, py: number): boolean {
    if (this.workTop <= 0 || this.fogHidden) return false;
    const dx = Math.abs(px - this.feet.x);
    // Vue tactique : un ouvrage ne prend que sa case.
    if (mapViewMode() !== 'relief') return dx / 32 + Math.abs(py - this.feet.y) / 16 <= 1;
    return dx < 32 && py > this.feet.y - this.workTop + 6 + dx * 0.4 && py < this.feet.y + 16;
  }

  /** Inconscient : pion couché ; à terre ou endormi : pion tassé ; ennemi mort : pion effacé. */
  private setDown(down: boolean, gone: boolean, low = false): void {
    this.down = down;
    this.gone = gone;
    this.posture = down ? 'down' : low ? 'low' : 'up';
    if (this.figure) this.body.setAlpha(this.concealed ? 0.45 : 1);
    else this.body.setScale(1, down ? 0.55 : low ? 0.75 : 1).setAlpha(down ? 0.7 : 1);
    if (this.token) this.token.image.setAlpha(down ? 0.45 : this.concealed ? 0.6 : 1);
    this.applyAlpha();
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

  /** Chute dans le vide : le pion plonge, tourne et disparaît ; il revient en `back`, ou jamais. */
  fall(back: Pos | null): void {
    const c = this.container;
    c.scene.tweens.add({
      targets: c,
      y: c.y + 190,
      scale: 0.45,
      alpha: 0,
      angle: this.mirrored ? 70 : -70,
      duration: 820,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (!back) this.gone = true;
        c.setScale(1)
          .setAngle(0)
          .setAlpha(this.gone ? 0 : 1);
        this.snapTo(back ?? this.pos, this.facing);
      },
    });
  }

  /** Anime le pion case par case le long du chemin (la première case est sa position actuelle). */
  startPath(path: Pos[]): void {
    if (path.length < 2) return;
    this.path = path;
    this.step = 0;
    this.t = 0;
    this.beginStep();
  }

  /** Appelé à chaque case atteinte (bruit de pas). */
  onStep: ((at: Pos) => void) | null = null;

  /** Avance l'animation ; renvoie true tant que le pion se déplace. */
  update(deltaMs: number): boolean {
    this.animate(deltaMs);
    if (!this.moving) return false;
    this.t += deltaMs / STEP_MS;
    while (this.t >= 1 && this.moving) {
      this.t -= 1;
      this.step++;
      const reached = this.path[this.step];
      if (reached) {
        this.pos = reached;
        this.onStep?.(reached);
      }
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

  /** Élan vers une cible (Frappe, sort). */
  strikeAt(target: { x: number; y: number }): void {
    const dx = target.x - this.feet.x;
    const dy = target.y - this.feet.y;
    const n = Math.hypot(dx, dy) || 1;
    if (Math.abs(dx) > 1) this.mirrored = dx < 0;
    this.lunge = { t: 0, dx: dx / n, dy: dy / n };
  }

  /** Convocation : le pion apparaît en fondu après `delay` ms. */
  appear(delay: number): void {
    this.body.setAlpha(0);
    this.body.scene.tweens.add({
      targets: this.body,
      alpha: this.concealed ? 0.45 : 1,
      delay,
      duration: 450,
    });
  }

  /** Recul et éclat rouge quand la créature est touchée. */
  recoil(): void {
    this.hurt = 1;
  }

  /** Vie de la figurine : respiration, pas, élan, recul, chute. */
  private animate(deltaMs: number): void {
    if (this.token) return this.animateToken(this.token.image, deltaMs);
    const fig = this.figure;
    if (!fig) return;
    this.clock += deltaMs;
    const goal = this.posture === 'down' ? 1 : this.posture === 'low' ? 0.8 : 0;
    this.lean += Phaser.Math.Clamp(goal - this.lean, -deltaMs / 260, deltaMs / 260);
    const upright = 1 - this.lean;
    const walk = this.moving ? Math.sin((this.t + this.step) * Math.PI) : 0;
    // Un engin de siège ne respire pas.
    const breath = this.engine ? 0 : Math.sin(this.clock / 620) * 0.012 * upright;
    let x = 0;
    let y = -Math.abs(walk) * 4;
    let tilt = this.moving ? Math.sin((this.t + this.step) * Math.PI) * 0.035 : 0;
    const side = this.mirrored ? -1 : 1;
    if (this.lunge) {
      this.lunge.t += deltaMs / 380;
      if (this.lunge.t >= 1) this.lunge = null;
      else {
        // Prise d'élan en arrière, puis coup vers l'avant, puis retour.
        const t = this.lunge.t;
        const k =
          t < 0.25 ? -0.3 * (t / 0.25) : t < 0.5 ? -0.3 + 1.3 * ((t - 0.25) / 0.25) : 2 - 2 * t;
        x += this.lunge.dx * 15 * k;
        y += this.lunge.dy * 15 * k;
        tilt += 0.16 * k * side;
      }
    }
    if (this.hurt > 0) {
      this.hurt = Math.max(0, this.hurt - deltaMs / 320);
      x -= side * 6 * Math.sin(this.hurt * Math.PI);
      if (this.hurt > 0.45) this.body.setTintFill(0xffd0c0);
      else if (this.hurt > 0) this.body.setTint(0xff8878);
      else if (this.spotted) this.body.setTint(SPOTTED_TINT);
      else if (this.borrowed) this.body.setTint(this.borrowed);
      else this.body.clearTint();
    }
    const rotation = tilt - side * this.lean * LYING_ANGLE;
    for (const o of [this.body, this.outline])
      o.setFlipX(this.mirrored)
        .setOrigin(this.mirrored ? 1 - fig.originX : fig.originX, this.seat ?? fig.originY)
        .setScale(fig.scale * (1 - breath * 0.4), fig.scale * (1 + breath))
        .setRotation(rotation)
        .setPosition(x, y + this.lean * LYING_DROP);
  }

  /** Jeton : élan et recul ; à terre, le portrait se couche. */
  private animateToken(img: Phaser.GameObjects.Image, deltaMs: number): void {
    const goal = this.posture === 'up' ? 0 : 1;
    this.lean += Phaser.Math.Clamp(goal - this.lean, -deltaMs / 220, deltaMs / 220);
    let x = 0;
    let y = 0;
    if (this.lunge) {
      this.lunge.t += deltaMs / 380;
      if (this.lunge.t >= 1) this.lunge = null;
      else {
        const k = Math.sin(this.lunge.t * Math.PI);
        x = this.lunge.dx * 14 * k;
        y = this.lunge.dy * 14 * k;
      }
    }
    if (this.hurt > 0) {
      this.hurt = Math.max(0, this.hurt - deltaMs / 320);
      x -= (this.mirrored ? -1 : 1) * 5 * Math.sin(this.hurt * Math.PI);
    }
    if (this.hurt > 0.45) img.setTintFill(0xffd0c0);
    else if (this.hurt > 0) img.setTint(0xff8878);
    else if (this.spotted) img.setTint(SPOTTED_TINT);
    else if (this.corpse) img.setTint(0x777777);
    else img.clearTint();
    img.setPosition(x, y).setRotation(this.lean * (Math.PI / 2));
  }

  hitTest(wx: number, wy: number): boolean {
    if (this.gone) return false;
    if (this.beast) return nearLine(wx, wy, BEAST_RUMP, BEAST_HEAD) <= 38;
    if (this.horse) {
      const p = (dx: number, z: number): { x: number; y: number } =>
        gridToScreen(this.pos.x + dx, this.pos.y, z);
      return (
        Math.min(nearLine(wx, wy, p(1.4, 2.4), p(0, 2.6)), nearLine(wx, wy, p(0, 3), p(-0.9, 4))) <=
        16
      );
    }
    if (this.token) return Math.hypot(wx - this.feet.x, wy - this.feet.y) <= TOKEN_R + 3;
    if (this.structure && mapViewMode() !== 'relief')
      return Math.abs(wx - this.feet.x) / 32 + Math.abs(wy - this.feet.y) / 16 <= 1;
    if (this.structure)
      return Math.abs(wx - this.feet.x) <= 28 && wy <= this.feet.y + 14 && wy >= this.feet.y - 46;
    let x = wx - this.feet.x;
    let y = wy - this.feet.y;
    // À terre, le corps pivote autour des pieds : la zone de clic pivote avec lui.
    if (this.figure && this.lean > 0.05) {
      const a = (this.mirrored ? -1 : 1) * this.lean * LYING_ANGLE;
      y -= this.lean * LYING_DROP;
      [x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    }
    return (
      Math.abs(x) <= (this.figure ? 18 : PAWN.w / 2) &&
      y <= (this.figure ? 8 : 4) &&
      y >= -this.tall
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
    this.feet = this.beast ? gridToScreen(2.8, 9.5, DECK) : gridToScreen(x, y, z);
    this.depth = Math.max(depthOf(from.x, from.y, za, true), depthOf(to.x, to.y, zb, true));
    if (this.beast) this.depth = depthOf(5, 11, DECK, true) + 6;
    this.depth += this.lift;
    // Vue tactique : rien ne passe devant un jeton, pas même la case voisine.
    if (this.token) this.depth += 1_000_000;
    this.container
      .setPosition(this.feet.x, this.feet.y)
      .setDepth(this.depth + (this.lit ? LIT_LIFT : 0));
    this.silhouette.setPosition(this.feet.x, this.feet.y);
  }

  private applyFacing(): void {
    const d = DIRECTIONS[this.facing];
    if (!d) return;
    const sx = (d.dx - d.dy) * 32;
    const sy = (d.dx + d.dy) * 16;
    const angle = Math.atan2(sy, sx);
    // Les figurines regardent vers la droite : miroir pour l'autre côté.
    if (sx !== 0) this.mirrored = sx < 0;
    this.arrow.setRotation(angle).setPosition(Math.cos(angle) * 16, Math.sin(angle) * 10);
  }
}
