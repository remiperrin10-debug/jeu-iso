/**
 * Habillage : figurines peintes et textures de terrain (images de public/images, générées avec
 * Gemini puis découpées par tools/assets/decoupe.py). Une créature sans figurine garde le pion.
 */
import { BORROWED } from './borrowed.ts';
import type Phaser from 'phaser';
import type { Cell, Creature, GameState } from '@jeu-iso/shared';
import { kitById } from '@jeu-iso/shared';
import figures from './figurines.json';
import portraits from './portraits.json';
import decor from './decor.json';

/** Figurine : image carrée, pieds en (footX, footY), taille du sujet en pixels. */
interface FigureDef {
  /** Côté de l'image (256 par défaut ; 448 pour les boss, affichés plus grands). */
  size?: number;
  /** Hauteur affichée au zoom 1, en pixels. */
  height: number;
  /** Hauteur du sujet dans l'image. */
  contentH: number;
  footX: number;
  footY: number;
}

export interface Figure extends FigureDef {
  key: string;
  scale: number;
  /** Pieds, en parts de l'image. */
  originX: number;
  originY: number;
}

/** Objet de décor : ancré au centre de sa case, `top` = hauteur affichée au-dessus de ce point. */
interface DecorDef {
  scale: number;
  originX: number;
  originY: number;
  top: number;
}

export interface Decor extends DecorDef {
  key: string;
}

const DECOR = decor as Readonly<Record<string, DecorDef>>;
const FIGURES = figures as Readonly<Record<string, FigureDef>>;
export const TERRAIN_NAMES = [
  'herbe',
  'boue',
  'dalles',
  'planches',
  'pierre',
  'rondins',
  'eau',
  'ronces',
] as const;
export type TerrainName = (typeof TERRAIN_NAMES)[number];

/** Éclats de magie (images/effets) : voir render/spellFx.ts. */
export const EFFECT_NAMES = [
  'feu',
  'flamme',
  'glace',
  'foudre',
  'lumiere',
  'arcane',
  'acide',
  'onde',
  'cercle-arcane',
  'cercle-mort',
  'cercle-sacre',
  'fumee',
  'lianes',
  'ombres',
  'griffes',
  'roches',
] as const;
export type EffectName = (typeof EFFECT_NAMES)[number];

const PORTRAITS = new Set<string>(portraits as string[]);

export function preloadArt(scene: Phaser.Scene): void {
  for (const id of Object.keys(FIGURES))
    scene.load.image(`fig-${id}`, `images/figurines/${id}.webp`);
  for (const id of Object.keys(DECOR)) scene.load.image(`dec-${id}`, `images/decor/${id}.webp`);
  for (const id of PORTRAITS) scene.load.image(`por-${id}`, `images/portraits/${id}.webp`);
  for (const id of EFFECT_NAMES) scene.load.image(`fx-${id}`, `images/effets/${id}.webp`);
  for (const id of TERRAIN_NAMES) scene.load.image(`sol-${id}`, `images/terrain/${id}.webp`);
}

export function figureById(scene: Phaser.Scene, id: string): Figure | null {
  const def = FIGURES[id];
  const key = `fig-${id}`;
  if (!def || !scene.textures.exists(key)) return null;
  const size = def.size ?? 256;
  return {
    ...def,
    key,
    scale: def.height / def.contentH,
    originX: def.footX / size,
    originY: def.footY / size,
  };
}

export function decorById(scene: Phaser.Scene, id: string): Decor | null {
  const def = DECOR[id];
  const key = `dec-${id}`;
  return def && scene.textures.exists(key) ? { ...def, key } : null;
}

/** Pose un objet de décor au point donné (centre de la case), ou null si l'image manque. */
export function addDecor(
  scene: Phaser.Scene,
  id: string,
  x: number,
  y: number,
): Phaser.GameObjects.Image | null {
  const d = decorById(scene, id);
  if (!d) return null;
  return scene.add.image(x, y, d.key).setOrigin(d.originX, d.originY).setScale(d.scale);
}

/**
 * Nom de l'image d'une créature : « renfort-kael-4 », « fenn-3 », « orc-veteran-elite » ont celle
 * du profil de base ; le magicien de la survie (profil fabriqué), celle de son ascendance.
 */
export function artId(c: Creature, ancestry?: string): string {
  if (c.templateId === 'magicien-survie' && kitById(ancestry)) return kitArt(ancestry ?? '');
  if (c.templateId === 'magicien-survie')
    return ancestry && ancestry !== 'elf' ? `magicien-${ancestry}` : 'fenn';
  const base = c.templateId.replace(/^renfort-/, '').replace(/-(\d+|elite|weak)$/, '');
  return FIGURES[base] ? base : (BORROWED[base] ?? base);
}

/** Teintes de ceux qui portent encore l'image d'un autre, pour les distinguer. */
const BORROWED_TINTS: readonly [RegExp, number][] = [
  [/^zenith-archer$/, 0xffe0b0],
  [/-archer$/, 0x9fd0ff],
  [/^garde-bouclier$/, 0xffd27a],
  [/^garde-hallebarde$/, 0xffa08c],
  [/^renfort-aldis/, 0xffdc9a],
  [/^renfort-aubin/, 0xffb68a],
  [/^renfort-orme/, 0xaee6a4],
  [/^renfort-zelie/, 0xffc878],
  [/^renfort-valere/, 0xff9aa8],
  [/^renfort-garance/, 0xb8d4ff],
  // Rogue Riders : peaux tannées, tissus au soleil.
  [/^zenith-(cavalier|lancier)$/, 0xffc89a],
  [/^zenith-monte$/, 0xffe0c0],
  [/^bete-/, 0xf0c890],
  [/^cocher/, 0xe8c890],
  [/^zenith-conducteur$/, 0xffb08a],
  [/^zenith-crieur$/, 0xffd9a0],
  [/^zenith-cracheur$/, 0xff9a7a],
  [/^zenith-midi$/, 0xffe28a],
  [/^eteint/, 0x8fa0c8],
  [/^puits-arbaletrier$/, 0x9cc4ff],
  [/^puits-/, 0x7fa8f0],
  [/^ferraille-/, 0xd9a066],
  [/^detele-/, 0xb9d08a],
  [/^rescape$/, 0xe8d8b0],
];

export function borrowedTint(c: Creature): number | null {
  // Le convoi d'avant : vos propres recrues, de l'autre côté.
  if (c.side === 'enemy' && c.templateId.startsWith('renfort-')) return 0x8fa0c8;
  const base = c.templateId.replace(/-(elite|weak)$/, '');
  return FIGURES[base] ? null : (BORROWED_TINTS.find(([re]) => re.test(base))?.[1] ?? null);
}

/** Image d'un héros prétiré : la sienne si elle est peinte, sinon celle qu'il emprunte. */
export const kitArt = (id: string): string =>
  FIGURES[id] && PORTRAITS.has(id) ? id : (kitById(id)?.art ?? 'fenn');

/** Ce qui décide de l'image du héros de la run : son nom de héros, sinon son ascendance. */
export const heroLook = (s: GameState): string | undefined =>
  s.survival?.hero?.kit ?? s.survival?.hero?.ancestry;

/** Figurine d'une créature, ou null (le pion dessiné la remplace). */
export function figureOf(scene: Phaser.Scene, c: Creature, ancestry?: string): Figure | null {
  return c.structure ? null : figureById(scene, artId(c, ancestry));
}

/** Clé de texture du portrait d'une créature, ou null. */
export function portraitOf(scene: Phaser.Scene, c: Creature, ancestry?: string): string | null {
  const key = `por-${artId(c, ancestry)}`;
  return scene.textures.exists(key) ? key : null;
}

/** Adresse du portrait pour les panneaux HTML, ou null. */
export function portraitUrl(id: string): string | null {
  const own = PORTRAITS.has(id) ? id : (BORROWED[id] ?? id);
  return PORTRAITS.has(own) ? `images/portraits/${own}.webp` : null;
}

/** Adresse de la figurine peinte pour les panneaux HTML, ou null. */
export function figureUrl(id: string): string | null {
  return FIGURES[id] ? `images/figurines/${id}.webp` : null;
}

/** Côté des jetons peints (affichés bien plus petits : nets jusqu'au zoom maximal). */
const TOKEN_PX = 132;

/** Jeton rond à portrait (vue tactique) : le visage dans un cercle ; null si le portrait manque. */
export function tokenOf(scene: Phaser.Scene, c: Creature, ancestry?: string): string | null {
  const por = portraitOf(scene, c, ancestry);
  if (!por) return null;
  const key = `jeton-${por}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, TOKEN_PX, TOKEN_PX);
  if (!tex) return null;
  const src = scene.textures.get(por).getSourceImage() as HTMLImageElement;
  const side = Math.min(src.width, src.height) * 0.86;
  const g = tex.getContext();
  const r = TOKEN_PX / 2;
  g.save();
  g.beginPath();
  g.arc(r, r, r - 1, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = '#1b140e';
  g.fillRect(0, 0, TOKEN_PX, TOKEN_PX);
  g.drawImage(
    src,
    (src.width - side) / 2,
    Math.min(src.height - side, src.height * 0.04),
    side,
    side,
    0,
    0,
    TOKEN_PX,
    TOKEN_PX,
  );
  g.restore();
  tex.refresh();
  return key;
}

/** Portrait cadré sur le visage, qui remplit le rectangle (x, y, w, h). */
export function addPortrait(
  scene: Phaser.Scene,
  key: string,
  x: number,
  y: number,
  w: number,
  h: number,
): Phaser.GameObjects.Image {
  const src = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const k = Math.max(w / src.width, h / src.height);
  const cw = w / k;
  const ch = h / k;
  // Le visage est dans le haut du portrait.
  const cx = (src.width - cw) / 2;
  const cy = Math.min(src.height - ch, src.height * 0.06);
  return scene.add
    .image(x - cx * k, y - cy * k, key)
    .setOrigin(0, 0)
    .setScale(k)
    .setCrop(cx, cy, cw, ch);
}

// ---------------------------------------------------------------------------
// Terrain : chaque case est peinte une fois avec la texture de sa matière, en continuité avec ses
// voisines, dans de grandes planches (peu de changements de texture pour la carte graphique).

/** Résolution des cases peintes : 2 pixels d'image par pixel au zoom 1. */
const RES = 2;
/** Une texture couvre 3 cases de côté. */
const SPAN = 3;
const PAGE = 2048;
const HALF_W = 33;
const HALF_H = 17;

export interface Material {
  top: TerrainName;
  side: TerrainName;
  /** Teinte (blanc : couleurs d'origine). */
  tint: number;
}

/** Matière d'une case ; `indoor` : sol de planches et meubles de bois au lieu d'herbe et de ronces. */
export function materialOf(cell: Cell, indoor = false): Material {
  const light = Math.min(255, 205 + cell.z * 9);
  const white = (light << 16) | (light << 8) | light;
  if (cell.layer === 1) return { top: 'planches', side: 'rondins', tint: 0xffffff };
  if (cell.transitionId !== undefined) return { top: 'dalles', side: 'pierre', tint: 0xffd36b };
  if (cell.opening === 'slit') return { top: 'pierre', side: 'pierre', tint: 0xc4c8d2 };
  if (cell.opening === 'window') return { top: 'pierre', side: 'pierre', tint: 0xdadde6 };
  // Roche : pleine, sombre. Fond du ravin : bleu nuit, sous la brume (render/mist.ts), pour ne le
  // confondre ni avec l'inconnu ni avec l'ombre.
  if (cell.decor === 'chasm') return { top: 'pierre', side: 'pierre', tint: 0x1b2c3b };
  if (cell.decor === 'rock') return { top: 'pierre', side: 'pierre', tint: 0x4c4852 };
  if (cell.decor === 'water') return { top: 'eau', side: 'boue', tint: 0xffffff };
  if (cell.decor === 'foliage')
    return { top: 'ronces', side: 'ronces', tint: cell.walkable ? 0xffffff : 0xb9c4b0 };
  if (cell.decor === 'wood')
    return cell.walkable
      ? { top: 'planches', side: 'rondins', tint: white }
      : { top: 'rondins', side: 'rondins', tint: 0xe6dccf };
  if (cell.decor === 'stone')
    return cell.walkable
      ? { top: 'dalles', side: 'pierre', tint: white }
      : { top: 'dalles', side: 'pierre', tint: 0xdadde6 };
  if (cell.decor === 'ruin') return { top: 'dalles', side: 'pierre', tint: 0xd8c8ac };
  if (indoor && cell.z < 3 && !cell.stairs)
    return { top: 'planches', side: 'rondins', tint: cell.z > 0 ? 0xffe9cf : white };
  if (!cell.walkable && cell.npcId === undefined)
    return cell.z >= 3
      ? { top: 'dalles', side: 'pierre', tint: 0xd0d0d8 }
      : { top: 'ronces', side: 'boue', tint: 0xffffff };
  if (cell.stairs) return { top: 'dalles', side: 'pierre', tint: 0xf0e2c8 };
  if (cell.terrain === 'difficult') return { top: 'boue', side: 'boue', tint: 0xffffff };
  if (cell.terrain === 'greaterDifficult') return { top: 'boue', side: 'boue', tint: 0xa89888 };
  return { top: 'herbe', side: 'boue', tint: white };
}

export function hasTerrain(scene: Phaser.Scene): boolean {
  return TERRAIN_NAMES.every((n) => scene.textures.exists(`sol-${n}`));
}

export interface PaintedTile {
  key: string;
  frame: string;
}

/** Planches de cases peintes d'une carte. */
export class TilePainter {
  private readonly scene: Phaser.Scene;
  private readonly name: string;
  private readonly pages: Phaser.Textures.CanvasTexture[] = [];
  private readonly known = new Map<string, PaintedTile>();
  private readonly patterns = new Map<TerrainName, CanvasPattern>();
  private x = 0;
  private y = 0;
  private rowH = 0;

  constructor(scene: Phaser.Scene, mapId: string) {
    this.scene = scene;
    this.name = `cases-${mapId}`;
    for (let i = 0; scene.textures.exists(`${this.name}-${i}`); i++)
      scene.textures.remove(`${this.name}-${i}`);
  }

  private page(): Phaser.Textures.CanvasTexture {
    const last = this.pages[this.pages.length - 1];
    if (last) return last;
    return this.newPage();
  }

  private newPage(): Phaser.Textures.CanvasTexture {
    const t = this.scene.textures.createCanvas(`${this.name}-${this.pages.length}`, PAGE, PAGE);
    if (!t) throw new Error('Planche de terrain impossible à créer.');
    this.pages.push(t);
    this.x = 0;
    this.y = 0;
    this.rowH = 0;
    return t;
  }

  private pattern(ctx: CanvasRenderingContext2D, name: TerrainName): CanvasPattern {
    let p = this.patterns.get(name);
    if (!p) {
      const img = this.scene.textures.get(`sol-${name}`).getSourceImage() as HTMLImageElement;
      p = ctx.createPattern(img, 'repeat') ?? undefined;
      if (!p) throw new Error(`Texture ${name} illisible.`);
      this.patterns.set(name, p);
    }
    return p;
  }

  tile(cell: Cell, facePx: number, m: Material): PaintedTile {
    const u = ((cell.x % SPAN) + SPAN) % SPAN;
    const v = ((cell.y % SPAN) + SPAN) % SPAN;
    // Les pentes de la berge restent de l'eau, sans marches.
    const stairs = !!cell.stairs && m.top !== 'eau';
    const id = `${m.top}.${m.side}.${facePx}.${u}.${v}.${stairs ? 1 : 0}.${cell.opening ?? ''}`;
    const hit = this.known.get(id);
    if (hit) return hit;
    const w = HALF_W * 2 * RES;
    const h = (HALF_H * 2 + facePx) * RES;
    let page = this.page();
    if (this.x + w + 2 > PAGE) {
      this.x = 0;
      this.y += this.rowH + 2;
      this.rowH = 0;
    }
    if (this.y + h + 2 > PAGE) page = this.newPage();
    this.rowH = Math.max(this.rowH, h);
    this.paint(page.getContext(), this.x, this.y, m, u, v, facePx, stairs, cell.opening);
    page.add(id, 0, this.x, this.y, w, h);
    const out = { key: page.key, frame: id };
    this.x += w + 2;
    this.known.set(id, out);
    return out;
  }

  /** À appeler une fois toutes les cases peintes. */
  finish(): void {
    for (const p of this.pages) p.refresh();
  }

  destroy(): void {
    for (const p of this.pages) this.scene.textures.remove(p.key);
  }

  private paint(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    m: Material,
    u: number,
    v: number,
    facePx: number,
    stairs: boolean,
    opening: Cell['opening'],
  ): void {
    const size = (this.scene.textures.get(`sol-${m.top}`).getSourceImage() as HTMLImageElement)
      .width;
    /** Pixels de texture par case. */
    const k = size / SPAN;
    const at = (x: number, y: number): [number, number] => [ox + x * RES, oy + y * RES];
    const shape = (pts: [number, number][]): void => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const [px, py] = at(x, y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
    };
    /** Remplit la forme : texture (tx, ty) vers écran par la matrice affine donnée. */
    const fill = (
      name: TerrainName,
      a: number,
      b: number,
      c: number,
      d: number,
      e: number,
      f: number,
    ): void => {
      ctx.save();
      ctx.clip();
      const [px, py] = at(e, f);
      ctx.setTransform((a * RES) / k, (b * RES) / k, (c * RES) / k, (d * RES) / k, px, py);
      ctx.fillStyle = this.pattern(ctx, name);
      ctx.fillRect(-SPAN * k * 4, -SPAN * k * 4, SPAN * k * 9, SPAN * k * 9);
      ctx.restore();
    };
    const top: [number, number][] = [
      [HALF_W, 0],
      [HALF_W * 2, HALF_H],
      [HALF_W, HALF_H * 2],
      [0, HALF_H],
    ];
    if (facePx > 0) {
      // Une case de large = 1,5 m = 36 px de haut environ (8 px par niveau de 5 ft).
      const tall = 38;
      const left: [number, number][] = [
        [0, HALF_H],
        [HALF_W, HALF_H * 2],
        [HALF_W, HALF_H * 2 + facePx],
        [0, HALF_H + facePx],
      ];
      const right: [number, number][] = [
        [HALF_W, HALF_H * 2],
        [HALF_W * 2, HALF_H],
        [HALF_W * 2, HALF_H + facePx],
        [HALF_W, HALF_H * 2 + facePx],
      ];
      shape(left);
      fill(m.side, HALF_W, HALF_H, 0, tall, -u * HALF_W, HALF_H - u * HALF_H);
      shape(right);
      fill(
        m.side,
        HALF_W,
        -HALF_H,
        0,
        tall,
        HALF_W - (2 - v) * HALF_W,
        HALF_H * 2 + (2 - v) * HALF_H,
      );
      const shade = (pts: [number, number][], from: number, to: number): void => {
        shape(pts);
        const g = ctx.createLinearGradient(0, at(0, HALF_H)[1], 0, at(0, HALF_H * 2 + facePx)[1]);
        g.addColorStop(0, `rgba(8,8,14,${from})`);
        g.addColorStop(1, `rgba(8,8,14,${to})`);
        ctx.fillStyle = g;
        ctx.fill();
      };
      shade(left, 0.12, 0.42);
      shade(right, 0.42, 0.68);
      if (opening && facePx >= 24) {
        // Meurtrière (fente sombre) ou fenêtre (lueur chaude et barreaux), sur les deux faces.
        const wide = opening === 'slit' ? 0.1 : 0.4;
        const y0 = opening === 'slit' ? 7 : 9;
        const y1 = opening === 'slit' ? 27 : 25;
        for (const side of [0, 1] as const) {
          const p = (t: number, y: number): [number, number] => [
            side * HALF_W + t * HALF_W,
            HALF_H + (side === 0 ? t : 1 - t) * HALF_H + y,
          ];
          const hole = (g: number): [number, number][] => [
            p(0.5 - wide / 2 - g, y0 - g * 32),
            p(0.5 + wide / 2 + g, y0 - g * 32),
            p(0.5 + wide / 2 + g, y1 + g * 32),
            p(0.5 - wide / 2 - g, y1 + g * 32),
          ];
          shape(hole(0.07));
          ctx.fillStyle = side === 0 ? 'rgba(150,148,142,.55)' : 'rgba(96,95,94,.55)';
          ctx.fill();
          shape(hole(0));
          ctx.fillStyle = opening === 'slit' ? '#07070a' : side === 0 ? '#5a3a16' : '#40290f';
          ctx.fill();
          if (opening === 'window') {
            ctx.strokeStyle = '#15110d';
            ctx.lineWidth = 1.3 * RES;
            const bar = (a: [number, number], b: [number, number]): void => {
              ctx.beginPath();
              ctx.moveTo(...at(...a));
              ctx.lineTo(...at(...b));
              ctx.stroke();
            };
            for (const t of [0.4, 0.5, 0.6]) bar(p(t, y0), p(t, y1));
            bar(p(0.5 - wide / 2, (y0 + y1) / 2), p(0.5 + wide / 2, (y0 + y1) / 2));
          }
        }
      }
    }
    shape(top);
    fill(m.top, HALF_W, HALF_H, -HALF_W, HALF_H, HALF_W - (u - v) * HALF_W, -(u + v) * HALF_H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const line = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      color: string,
      w: number,
    ): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w * RES;
      ctx.beginPath();
      ctx.moveTo(...at(x1, y1));
      ctx.lineTo(...at(x2, y2));
      ctx.stroke();
    };
    if (stairs)
      for (let i = 1; i <= 3; i++) {
        const t = i / 4;
        line(
          HALF_W * t,
          HALF_H + HALF_H * t,
          HALF_W + HALF_W * t,
          HALF_H * t,
          'rgba(0,0,0,.5)',
          1.6,
        );
        line(
          HALF_W * t,
          HALF_H + HALF_H * t + 1.4,
          HALF_W + HALF_W * t,
          HALF_H * t + 1.4,
          'rgba(255,245,220,.22)',
          1,
        );
      }
    // Quadrillage discret (le combat se lit case par case) et arête éclairée en haut des murs.
    line(HALF_W, 0, HALF_W * 2, HALF_H, 'rgba(0,0,0,.22)', 0.7);
    line(HALF_W, 0, 0, HALF_H, 'rgba(0,0,0,.22)', 0.7);
    if (facePx > 0) {
      line(0, HALF_H, HALF_W, HALF_H * 2, 'rgba(255,240,210,.30)', 0.9);
      line(HALF_W, HALF_H * 2, HALF_W * 2, HALF_H, 'rgba(255,240,210,.16)', 0.9);
    }
  }
}
