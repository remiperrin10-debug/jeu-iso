/**
 * Rogue Riders : images peintes de la Route (tools/assets/route.py). Un petit fonds d'images qu'on
 * redemande à chaque image du jeu : celles qui ne servent plus se cachent.
 */
import type Phaser from 'phaser';
import route from './route.json' with { type: 'json' };
import { GROUND_ART } from './roadGround.ts';

type XY = { x: number; y: number };
type P = readonly [number, number];
interface RoadArt {
  /** Pixels à l'écran, au zoom 1, par pixel d'image. */
  scale: number;
  /** Point posé au sol, en part de l'image. */
  x: number;
  y: number;
  /** Bêtes et motos : là où l'on s'assoit. */
  seat?: P;
}
const ROUTE = route as unknown as Readonly<Record<string, RoadArt>>;
export type RoadArtId = keyof typeof route;

export function preloadRoad(scene: Phaser.Scene): void {
  for (const id of [...Object.keys(ROUTE), ...GROUND_ART])
    scene.load.image(`rte-${id}`, `images/route/${id}.webp`);
}

export const roadArt = (id: RoadArtId): RoadArt => ROUTE[id] ?? { scale: 1, x: 0.5, y: 0.5 };

/** Où tombe l'assise d'une image posée en `at`. */
export function seatOf(scene: Phaser.Scene, id: RoadArtId, at: XY): XY {
  const a = roadArt(id);
  const { width, height } = scene.textures.get(`rte-${id}`).getSourceImage();
  const [sx, sy] = a.seat ?? [a.x, a.y];
  return { x: at.x + (sx - a.x) * width * a.scale, y: at.y + (sy - a.y) * height * a.scale };
}

/** De combien un cavalier est levé au-dessus de sa case, pour tomber sur la selle. */
export const SADDLE_UP = 8;
/** Et au-dessus du sol, quand le cheval est sur la même case que sa cavalière. */
export const SADDLE_HIGH = 71;

/** Contre le flanc sud du convoi, on passe devant les roues des wagons, pas devant les chars du large. */
export const rideLift = (y: number): number => (y >= 12 && y <= 14 ? 350 : y > 14 ? 60 : 0);

/**
 * Une roue peinte de face, posée dans le plan du flanc : une case fait (32, 16) pixels vers l'est, et
 * l'on dresse la roue un peu plus que le relief pour qu'elle reste ronde. Une rotation, un étirement,
 * une rotation : c'est ce que donne ce plan.
 */
const WHEEL_UP = 22;
const WHEEL_TILT = Math.atan2(0.6053, 0.796);
const WHEEL_STRETCH = { x: 37.594, y: 18.726 };
const WHEEL_TURN = -Math.atan2(0.3542, 0.9352);

export type FlankStyle = 'planches' | 'boucliers' | 'pierre' | 'plaques' | 'bande' | 'pillards';

export class RoadSprites {
  private readonly images = new Map<string, Phaser.GameObjects.Image>();
  private readonly wheels = new Map<
    string,
    { box: Phaser.GameObjects.Container; image: Phaser.GameObjects.Image }
  >();
  private readonly used = new Set<string>();

  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  begin(): void {
    this.used.clear();
  }

  /** Pose une image (créée au premier appel) ; ce qu'on veut y changer se règle sur le résultat. */
  put(key: string, id: RoadArtId, at: XY, depth: number): Phaser.GameObjects.Image {
    this.used.add(key);
    let image = this.images.get(key);
    if (!image) {
      image = this.scene.add.image(0, 0, `rte-${id}`);
      this.images.set(key, image);
    }
    const a = roadArt(id);
    if (image.texture.key !== `rte-${id}`) image.setTexture(`rte-${id}`);
    return image
      .setOrigin(a.x, a.y)
      .setScale(a.scale)
      .setPosition(at.x, at.y)
      .setDepth(depth)
      .setAngle(0)
      .setVisible(true);
  }

  /** Un décor de carte (images/decor) posé sur un véhicule. */
  decor(key: string, id: string, at: XY, depth: number, scale: number, originY: number): void {
    this.used.add(key);
    let image = this.images.get(key);
    if (!image) {
      image = this.scene.add.image(0, 0, `dec-${id}`);
      this.images.set(key, image);
    }
    image
      .setOrigin(0.5, originY)
      .setScale(scale)
      .setPosition(at.x, at.y)
      .setDepth(depth)
      .setVisible(true);
  }

  /**
   * Le flanc peint d'un véhicule, case par case : chaque tranche a la profondeur de sa case, donc un char
   * voisin passe bien devant ou derrière. `at` : le coin gauche de la première case, au plancher.
   */
  flank(
    key: string,
    side: 'flanc' | 'bout',
    style: FlankStyle,
    cells: number,
    at: XY,
    depth: (i: number) => number,
    tint: number,
  ): void {
    const id = `${side}-${style}-${cells}` as RoadArtId;
    if (!(id in ROUTE)) return;
    const { width, height } = this.scene.textures.get(`rte-${id}`).getSourceImage();
    const slice = width / cells;
    for (let i = 0; i < cells; i++)
      this.put(`${key}-${side}-${i}`, id, at, depth(i))
        .setCrop(i * slice, 0, slice, height)
        .setTint(tint);
  }

  /** `foot` : le point du sol sous le moyeu ; `r` : rayon, en cases. */
  wheel(key: string, foot: XY, r: number, turn: number, depth: number): void {
    this.used.add(key);
    let w = this.wheels.get(key);
    if (!w) {
      const image = this.scene.add.image(0, 0, 'rte-roue');
      const box = this.scene.add
        .container(0, 0, [image])
        .setRotation(WHEEL_TILT)
        .setScale(WHEEL_STRETCH.x, WHEEL_STRETCH.y);
      w = { box, image };
      this.wheels.set(key, w);
    }
    w.box
      .setPosition(foot.x, foot.y - r * WHEEL_UP)
      .setDepth(depth)
      .setVisible(true);
    w.image.setScale((2 * r) / w.image.width).setRotation(WHEEL_TURN - turn);
  }

  end(): void {
    for (const [key, i] of this.images) if (!this.used.has(key)) i.setVisible(false);
    for (const [key, w] of this.wheels) if (!this.used.has(key)) w.box.setVisible(false);
  }

  destroy(): void {
    for (const i of this.images.values()) i.destroy();
    for (const w of this.wheels.values()) w.box.destroy();
  }
}
