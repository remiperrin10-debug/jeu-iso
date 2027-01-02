/**
 * Rogue Riders : le sol de la Route et le décor qui le borde (demande de Rémi, 01/01/2027 : des cartes
 * plus belles, des textures peintes et variées, de vrais décors qui défilent).
 *
 * De bas en haut : la couleur de l'acte, du jour à la nuit ; la terre peinte hors de la piste et la
 * piste dans sa bande, posées en multiplication (tools/assets/sol_route.py), chacune déjà mêlée de
 * grandes nuances pour que l'œil ne voie pas la répétition ; des plaques (herbe sèche, vieux pavés,
 * sel) ; l'ombre des nuages ; enfin le décor, par groupes : amas de rochers, bosquets morts,
 * ossuaires, champs de cristaux. Tout ce qui touche le sol défile à la même vitesse que lui.
 *
 * Une seule passe plein écran : la terre ne se dessine pas sous la piste.
 *
 * Le même sol entoure les cartes à pied (`still`) : sans piste, sans défilement, et rien n'y pousse
 * sur la carte elle-même. Les nuages y passent et le vent y souffle quand même.
 */
import type Phaser from 'phaser';
import { gridToScreen } from '@jeu-iso/shared';
import { roadArt } from './roadArt.ts';
import type { RoadArtId } from './roadArt.ts';

export const GROUND = -6_000_000;
/** Bornes du décor, en cases. */
export const X0 = -50;
export const X1 = 84;
export const Y0 = -36;
export const Y1 = 74;
/** La piste, en travers. */
const TRACK_TOP = -1.6;
const TRACK_BOTTOM = 21;
/** Phaser.BlendModes.MULTIPLY. */
const MULTIPLY = 2;

export type Act = 1 | 2 | 3;
type XY = { x: number; y: number };
/** Un rectangle de cases. */
export interface Plot {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
/** L'emprise d'une carte. */
export function plotOf(cells: readonly { x: number; y: number }[]): Plot {
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
/** De jour, sur une carte à l'arrêt : un peu avant le crépuscule. */
const STILL_LIGHT = 0.3;

export const mix = (a: number, b: number, t: number): number => {
  const c = (s: number): number =>
    Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
};

type Hues = { day: number; dusk: number; night: number };
/** Les Salines au crépuscule, le Miroir en plein jour, les Côtes dans la nuit. */
const SAND: Readonly<Record<Act, Hues>> = {
  1: { day: 0xb97a42, dusk: 0x6a4136, night: 0x2a2233 },
  2: { day: 0xe6c892, dusk: 0xcf9f66, night: 0xa06f4c },
  3: { day: 0x3f3a52, dusk: 0x282640, night: 0x14131f },
};
const TRACK: Readonly<Record<Act, Hues>> = {
  1: { day: 0x9a6338, dusk: 0x55352d, night: 0x211b2a },
  2: { day: 0xc4e0da, dusk: 0x9dbdb8, night: 0x76827e },
  3: { day: 0x34304a, dusk: 0x211f35, night: 0x100f19 },
};
/** La lumière sur le décor, du jour à la nuit qui vient. */
const LIGHT: Readonly<Record<Act, Hues>> = {
  1: { day: 0xffffff, dusk: 0xb89a90, night: 0x5f5870 },
  2: { day: 0xffffff, dusk: 0xf4e4d0, night: 0xc8b09c },
  3: { day: 0x9896bc, dusk: 0x65648a, night: 0x3a3a58 },
};
const hue = (p: Hues, t: number): number =>
  t < 0.5 ? mix(p.day, p.dusk, t * 2) : mix(p.dusk, p.night, (t - 0.5) * 2);
/**
 * Les textures du sol assombrissent d'un quart : on éclaire la couleur d'autant. Le sel du Miroir est
 * déjà presque blanc : à peine.
 */
const lit = (c: number, k = 1.3): number => {
  const ch = (s: number): number => Math.min(255, Math.round(((c >> s) & 255) * k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Les images du sol, à charger avec celles de la Route. */
export const GROUND_ART = [
  'sol-terre',
  'sol-piste',
  'sol-sel',
  'sol-cendre',
  'sol-nuances',
  'plaque-herbe-1',
  'plaque-herbe-2',
  'plaque-dalles-1',
  'plaque-dalles-2',
  'plaque-pierre',
  'plaque-terre-sombre',
  'plaque-sel',
  'plaque-sable',
  'plaque-argile',
  'plaque-galets',
  'plaque-cendre',
] as const;
type Patch = Extract<(typeof GROUND_ART)[number], `plaque-${string}`>;

/** Ce qui tache le sol, selon l'acte : les plus fréquents d'abord. */
const PATCHES: Readonly<Record<Act, readonly Patch[]>> = {
  1: [
    'plaque-sable',
    'plaque-herbe-1',
    'plaque-galets',
    'plaque-herbe-2',
    'plaque-argile',
    'plaque-dalles-1',
    'plaque-herbe-1',
    'plaque-pierre',
    'plaque-terre-sombre',
    'plaque-dalles-2',
    'plaque-sel',
  ],
  2: ['plaque-sel', 'plaque-sable', 'plaque-sel', 'plaque-dalles-2', 'plaque-pierre'],
  3: [
    'plaque-cendre',
    'plaque-terre-sombre',
    'plaque-galets',
    'plaque-pierre',
    'plaque-dalles-1',
    'plaque-herbe-2',
    'plaque-dalles-2',
  ],
};

type Piece = readonly [id: RoadArtId, dx: number, dy: number, scale: number];
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;
const around = (id: RoadArtId, reach: number, a: number, b: number): Piece => [
  id,
  rnd(-reach, reach),
  rnd(-reach, reach),
  rnd(a, b),
];

/** Un groupe de décor : ce qui le compose, autour de son centre. */
const FORMATIONS = {
  amas: (): Piece[] => [
    [pick(['rocher', 'rochers'] as const), 0, 0, rnd(1.5, 2.5)],
    around('rocher', 2.4, 0.9, 1.6),
    around('rochers', 2.8, 0.8, 1.4),
    around('rochers', 3.2, 0.6, 1),
    around('buisson', 3, 0.8, 1.2),
  ],
  bosquet: (): Piece[] => [
    ['arbre', 0, 0, rnd(1.2, 1.8)],
    around('arbre', 2.6, 0.9, 1.4),
    around('buisson', 2.2, 0.9, 1.4),
    around('buisson', 3.2, 0.8, 1.2),
    around('rochers', 3, 0.6, 1),
  ],
  ossuaire: (): Piece[] => [
    ['cotes', 0, 0, rnd(1.4, 2.3)],
    around('crane', 2.4, 0.9, 1.5),
    around('crane', 3.2, 0.7, 1.1),
    around('cotes', 3.4, 0.7, 1.1),
    around('buisson', 2.6, 0.8, 1.1),
  ],
  cristaux: (): Piece[] => [
    ['sel', 0, 0, rnd(1.3, 2.1)],
    around('sel', 1.8, 0.8, 1.3),
    around('sel', 2.6, 0.6, 1.1),
    around('sel', 3.2, 0.5, 0.9),
    around('rochers', 3, 0.6, 0.9),
  ],
  epave: (): Piece[] => [
    ['roue-cassee', 0, 0, rnd(1.1, 1.6)],
    around('rochers', 2, 0.7, 1.1),
    around('buisson', 2.4, 0.8, 1.2),
    around('crane', 2.6, 0.8, 1.1),
  ],
  seul: (): Piece[] => [
    [
      pick(['rocher', 'buisson', 'arbre', 'rochers', 'crane', 'buisson'] as const),
      0,
      0,
      rnd(0.8, 1.6),
    ],
  ],
} as const;
type Formation = keyof typeof FORMATIONS;

/** Ce que l'on croise, selon l'acte : un nom répété revient plus souvent. */
const SCENERY: Readonly<Record<Act, readonly Formation[]>> = {
  1: [
    'amas',
    'bosquet',
    'seul',
    'amas',
    'cristaux',
    'seul',
    'bosquet',
    'ossuaire',
    'epave',
    'seul',
  ],
  2: ['cristaux', 'seul', 'cristaux', 'ossuaire', 'amas', 'cristaux', 'epave', 'seul'],
  3: ['ossuaire', 'amas', 'ossuaire', 'bosquet', 'seul', 'ossuaire', 'amas', 'seul'],
};
/**
 * Les grands repères de l'acte (peints le 02/01/2027) : un à la fois, loin des autres. `tall` : de
 * combien de cases il dépasse vers le haut de l'écran ; au sud de la piste, on l'éloigne d'autant.
 */
const LANDMARKS: Readonly<Record<Act, readonly (readonly [RoadArtId, tall: number])[]>> = {
  1: [
    ['butte', 9],
    ['chariot-ensable', 5],
    ['arche', 9],
    ['tour-guet', 7],
    ['char-brule', 4],
    ['butte', 9],
    ['puits-balancier', 6],
  ],
  2: [
    ['piliers-sel', 8],
    ['barque', 5],
    ['mare', 3],
    ['statue-sel', 7],
    ['carcasse', 7],
    ['mats', 6],
    ['mare', 3],
  ],
  3: [
    ['cotes-dieu', 8],
    ['lanternes', 5],
    ['crane-dieu', 8],
    ['arbre-noir', 7],
    ['vertebres', 7],
    ['steles', 5],
    ['lanternes', 5],
  ],
};
/** Ce qui plie au vent. */
const SWAYS: Partial<Record<RoadArtId, number>> = {
  arbre: 0.012,
  buisson: 0.03,
  'arbre-noir': 0.006,
  mats: 0.008,
};

interface Drift {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  /** 1 : posé au sol. Moins : plus haut que le sol (l'ombre d'un nuage). */
  k: number;
  /** Ne prend pas la lumière du décor (traits de vitesse, ombres). */
  plain?: boolean;
  /** Il plie au vent : amplitude, et décalage dans le temps. */
  sway?: number;
  beat?: number;
  alpha?: number;
  /** Il se dresse : ce qui est plus bas à l'écran passe devant. */
  tall?: boolean;
}

export class RoadGround {
  private readonly scene: Phaser.Scene;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly earth: Phaser.GameObjects.TileSprite;
  private readonly track: Phaser.GameObjects.TileSprite;
  private readonly band: Phaser.GameObjects.Graphics;
  /** Traits de vitesse et cailloux de la piste, ombres des nuages : les mêmes d'un acte à l'autre. */
  private readonly marks: Drift[] = [];
  /** Plaques et décor : refaits à chaque acte. */
  private scenery: Drift[] = [];
  private act: Act = 1;
  private time = 0;
  /** L'ordre du décor est à refaire. */
  private stale = true;
  /** Une carte à pied : là où rien ne pousse. */
  private readonly still: Plot | null;

  constructor(scene: Phaser.Scene, still: Plot | null = null) {
    this.scene = scene;
    this.still = still;
    cloud(scene);
    this.ground = scene.add.graphics().setDepth(GROUND);
    const [w, h] = [((X1 - X0 + Y1 - Y0) * 64) / 2, ((X1 - X0 + Y1 - Y0) * 32) / 2];
    const mid = gridToScreen((X0 + X1) / 2, (Y0 + Y1) / 2, 0);
    const layer = (key: string, depth: number): Phaser.GameObjects.TileSprite =>
      scene.add
        .tileSprite(mid.x, mid.y, w, h, key)
        .setDepth(GROUND + depth)
        .setBlendMode(MULTIPLY);
    this.earth = layer(shaded(scene, 'sol-terre'), 1);
    this.track = layer(shaded(scene, 'sol-piste'), 2);
    // La piste ne se voit que dans sa bande.
    this.band = scene.make.graphics({}, false);
    this.band
      .fillStyle(0xffffff, 1)
      .fillPoints(
        [
          gridToScreen(X0, TRACK_TOP, 0),
          gridToScreen(X1, TRACK_TOP, 0),
          gridToScreen(X1, TRACK_BOTTOM, 0),
          gridToScreen(X0, TRACK_BOTTOM, 0),
        ],
        true,
      );
    this.track.setMask(this.band.createGeometryMask());
    this.track.setVisible(!still);
    if (!still) {
      const outside = this.band.createGeometryMask();
      outside.setInvertAlpha(true);
      this.earth.setMask(outside);
    }
    if (!still) for (let i = 0; i < 127; i++) this.marks.push(this.mark(i));
    for (let i = 0; i < 5; i++) this.marks.push(this.shadow());
    this.paint();
    this.plant();
  }

  /** Où en est la lumière, de 0 (jour) à 1 (nuit), à cette abscisse. */
  private lightAt(x: number): number {
    return this.still ? STILL_LIGHT : Math.max(0, Math.min(1, (x - X0) / (X1 - X0)));
  }

  /** Un point hors de la piste (ou hors de la carte à pied), entre `near` et `far` cases du bord. */
  private spot(i: number, near: number, far: number): XY {
    const plot = this.still;
    if (!plot)
      return {
        x: rnd(X0, X1),
        y:
          i % 2
            ? rnd(TRACK_TOP - far, TRACK_TOP - near)
            : rnd(TRACK_BOTTOM + near, TRACK_BOTTOM + far),
      };
    for (let n = 0; n < 30; n++) {
      const x = rnd(Math.max(X0 + 8, plot.x0 - far), Math.min(X1 - 8, plot.x1 + far));
      const y = rnd(Math.max(Y0 + 4, plot.y0 - far), Math.min(Y1 - 4, plot.y1 + far));
      const out = Math.max(plot.x0 - x, x - plot.x1, plot.y0 - y, y - plot.y1);
      if (out >= near) return { x, y };
    }
    return { x: plot.x0 - far, y: plot.y0 - far };
  }

  /** Rien de haut ne mord sur la piste, ni sur la carte. */
  private clear(x: number, y: number): boolean {
    const plot = this.still;
    if (!plot) return y <= TRACK_TOP - 1 || y >= TRACK_BOTTOM + 1;
    return x < plot.x0 - 2 || x > plot.x1 + 2 || y < plot.y0 - 2 || y > plot.y1 + 2;
  }

  /** L'acte change : d'autres couleurs, un autre sol, un autre décor. */
  setAct(act: Act): void {
    if (act === this.act) return;
    this.act = act;
    this.paint();
    this.plant();
  }

  private paint(): void {
    const g = this.ground.clear();
    const strip = (x0: number, x1: number, y0: number, y1: number, color: number): void => {
      const p = [
        gridToScreen(x0, y0, 0),
        gridToScreen(x1, y0, 0),
        gridToScreen(x1, y1, 0),
        gridToScreen(x0, y1, 0),
      ];
      g.fillStyle(color, 1).fillPoints(p, true);
    };
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = X0 + ((X1 - X0) * i) / n;
      const b = X0 + ((X1 - X0) * (i + 1)) / n + 0.15;
      const t = this.still ? STILL_LIGHT : i / n;
      const k = this.act === 2 ? 1.06 : 1.3;
      strip(a, b, Y0, Y1, lit(hue(SAND[this.act], t), k));
      if (!this.still) strip(a, b, TRACK_TOP, TRACK_BOTTOM, lit(hue(TRACK[this.act], t), k));
    }
    // Les bords de la piste : un talus clair, et son ombre.
    for (const [y, out] of this.still
      ? []
      : ([
          [TRACK_TOP, -1],
          [TRACK_BOTTOM, 1],
        ] as const)) {
      const line = (dy: number, width: number, color: number, alpha: number): void => {
        const a = gridToScreen(X0, y + dy, 0);
        const b = gridToScreen(X1, y + dy, 0);
        g.lineStyle(width, color, alpha).lineBetween(a.x, a.y, b.x, b.y);
      };
      line(out * 0.35, 12, 0x1c110d, 0.14);
      line(0, 3, 0xe9b877, 0.2);
    }
    const salt = this.act === 2;
    const wild = { 1: 'sol-terre', 2: 'sol-sel', 3: 'sol-cendre' } as const;
    this.earth.setTexture(shaded(this.scene, wild[this.act]));
    this.track.setTexture(shaded(this.scene, salt ? 'sol-sel' : 'sol-piste'));
    // Le Miroir : une pellicule d'eau sur le sel, où les plaques se devinent à peine.
    this.track.setAlpha(salt ? 0.6 : 1);
  }

  /** Un trait de vitesse ou un caillou, sur la piste. */
  private mark(i: number): Drift {
    const y = -1 + Math.random() * 21.5;
    const kind = i % 3 === 2 ? 'route-caillou' : 'route-trait';
    const image = this.scene.add
      .image(0, 0, kind)
      .setDepth(GROUND + 10 + Math.round((y - Y0) * 10))
      .setScale(0.6 + Math.random() * 0.6);
    const alpha = kind === 'route-trait' ? 0.12 + Math.random() * 0.2 : 1;
    if (kind === 'route-trait') image.setAngle(26.565);
    return { image, x: rnd(X0, X1), y, k: 1, plain: kind === 'route-trait', alpha };
  }

  /** L'ombre d'un nuage : elle passe moins vite que le sol, et dérive même à l'arrêt. */
  private shadow(): Drift {
    const image = this.scene.add
      .image(0, 0, 'route-nuage')
      .setDepth(GROUND + 6)
      .setScale(rnd(2.2, 4.4), rnd(1.8, 3))
      .setBlendMode(MULTIPLY);
    return { image, x: rnd(X0, X1), y: rnd(Y0 + 12, Y1 - 12), k: 0.55, plain: true, alpha: 1 };
  }

  /** Les plaques et le décor de cet acte. */
  private plant(): void {
    for (const d of this.scenery) d.image.destroy();
    this.scenery = [];
    this.stale = true;
    const patches = PATCHES[this.act];
    for (let i = 0; i < 40; i++) {
      // Une plaque sur cinq est sur la piste : terre sombre ou vieux pavés seulement.
      const onTrack = !this.still && i % 5 === 4;
      const id = onTrack
        ? pick(['plaque-terre-sombre', 'plaque-dalles-2'] as const)
        : (patches[i % patches.length] ?? 'plaque-pierre');
      const at = onTrack
        ? { x: rnd(X0, X1), y: rnd(TRACK_TOP + 2, TRACK_BOTTOM - 2) }
        : this.spot(i, this.still ? 4 : 2.5, 30);
      const image = this.scene.add
        .image(0, 0, `rte-${id}`)
        .setDepth(GROUND + 4)
        .setScale(rnd(0.9, 1.7))
        .setFlipX(Math.random() < 0.5);
      this.scenery.push({ image, x: at.x, y: at.y, k: 1, alpha: onTrack ? 0.5 : 0.92 });
    }
    const big = this.landmarks();
    const kinds = SCENERY[this.act];
    for (let i = 0; i < 76; i++) {
      // Près de la piste, du petit ; au loin, de grands ensembles.
      const far = i % 3 === 0;
      const kind = far ? (kinds[i % kinds.length] ?? 'seul') : i % 3 === 1 ? 'seul' : pick(kinds);
      const near = this.still ? 3 : 1.5;
      const { x: cx, y: cy } = this.spot(i, far ? 9 : near, far ? 34 : 12);
      // Pas d'amas au pied d'un grand repère.
      if (big.some((b) => Math.hypot(b.x - cx, b.y - cy) < b.r)) continue;
      const grow = far ? rnd(1.1, 1.5) : rnd(0.7, 1);
      for (const [id, dx, dy, scale] of FORMATIONS[kind]()) {
        const a = roadArt(id);
        const y = cy + dy;
        if (!this.clear(cx + dx, y)) continue;
        const image = this.scene.add
          .image(0, 0, `rte-${id}`)
          .setOrigin(a.x, a.y)
          .setScale(a.scale * scale * grow)
          .setFlipX(Math.random() < 0.5);
        const sway = SWAYS[id];
        this.scenery.push({
          image,
          x: cx + dx,
          y,
          k: 1,
          tall: true,
          ...(sway ? { sway, beat: Math.random() * 6.28 } : {}),
        });
      }
    }
  }

  /** Un repère toutes les huit cases, au nord et au sud tour à tour. */
  private landmarks(): (XY & { r: number })[] {
    const list = LANDMARKS[this.act];
    const n = this.still ? 5 : 16;
    const step = (X1 - X0) / n;
    const first = Math.floor(Math.random() * list.length);
    const out: (XY & { r: number })[] = [];
    for (let i = 0; i < n; i++) {
      const [id, tall] = list[(first + i) % list.length] ?? (['rocher', 3] as const);
      const at = this.still
        ? this.beyond(tall)
        : {
            x: X0 + (i + rnd(0.2, 0.8)) * step,
            y: i % 2 ? rnd(TRACK_TOP - 16, TRACK_TOP - 4) : TRACK_BOTTOM + tall + rnd(1, 9),
          };
      if (!at || out.some((b) => Math.hypot(b.x - at.x, b.y - at.y) < 12)) continue;
      const a = roadArt(id);
      const image = this.scene.add
        .image(0, 0, `rte-${id}`)
        .setOrigin(a.x, a.y)
        .setScale(a.scale * rnd(0.9, 1.25))
        .setFlipX(Math.random() < 0.5);
      const sway = SWAYS[id];
      this.scenery.push({
        image,
        ...at,
        k: 1,
        tall: true,
        ...(sway ? { sway, beat: rnd(0, 6) } : {}),
      });
      out.push({ ...at, r: 6 });
    }
    return out;
  }

  /** Autour d'une carte à pied : derrière elle, ou assez loin devant pour ne pas mordre dessus. */
  private beyond(tall: number): XY | null {
    const plot = this.still;
    if (!plot) return null;
    for (let n = 0; n < 12; n++) {
      const p = this.spot(0, 7, 26);
      if (p.y < plot.y0 - 4 || p.x < plot.x0 - 4 || p.y > plot.y1 + tall || p.x > plot.x1 + tall)
        return p;
    }
    return null;
  }

  /** `move` : de combien de cases le sol a reculé depuis la dernière image. */
  update(move: number, deltaMs: number): void {
    this.time += deltaMs / 1000;
    for (const t of [this.earth, this.track]) {
      t.tilePositionX -= move * 32;
      t.tilePositionY -= move * 16;
    }
    // Le vent : une risée qui traverse la carte, et qui ne tombe jamais tout à fait.
    const gust = 0.55 + 0.45 * Math.sin(this.time * 0.37);
    const drift = (deltaMs / 1000) * 0.5;
    for (const d of this.marks) this.place(d, move, d.k < 1 ? drift : 0, gust);
    for (const d of this.scenery) this.place(d, move, 0, gust);
    if (this.stale) this.layer();
  }

  /** Qui passe devant : tout avance ensemble, donc cela ne change que si l'un repart du bord. */
  private layer(): void {
    this.stale = false;
    for (const d of this.scenery)
      if (d.tall) d.image.setDepth(GROUND + 10 + Math.round((d.x + d.y - X0 - Y0) * 5));
  }

  private place(d: Drift, move: number, drift: number, gust: number): void {
    d.x += move * d.k + drift;
    if (d.x > X1) {
      d.x -= X1 - X0;
      this.stale = true;
    }
    const p: XY = gridToScreen(d.x, d.y, 0);
    d.image.setPosition(p.x, p.y);
    // Les bords du décor s'effacent au lieu d'apparaître d'un coup.
    const edge = Math.min(1, (d.x - X0) / 6, (X1 - d.x) / 6);
    d.image.setVisible(edge > 0.05);
    if (d.k < 1) d.image.setAlpha(Math.max(0, Math.min(1, edge)) * (d.alpha ?? 1));
    else if (d.alpha !== undefined) d.image.setAlpha(d.alpha);
    if (!d.plain) d.image.setTint(hue(LIGHT[this.act], this.lightAt(d.x)));
    if (d.sway)
      d.image.setRotation(
        d.sway * gust * Math.sin(this.time * 1.7 + (d.beat ?? 0) + d.x * 0.35) +
          d.sway * 0.5 * gust,
      );
  }

  destroy(): void {
    for (const o of [this.ground, this.earth, this.track, this.band]) o.destroy();
    for (const d of [...this.marks, ...this.scenery]) d.image.destroy();
  }
}

/**
 * Un sol et ses grandes nuances, mêlés une fois pour toutes : quatre copies du sol (16 cases de
 * période) sous les nuances (32 cases). Une seule image à poser, au lieu de deux passes plein écran.
 */
function shaded(
  scene: Phaser.Scene,
  name: 'sol-terre' | 'sol-piste' | 'sol-sel' | 'sol-cendre',
): string {
  const key = `rte-${name}-nuances`;
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 2048, 1024);
  if (!t) return `rte-${name}`;
  const c = t.getContext();
  const soil = scene.textures.get(`rte-${name}`).getSourceImage() as CanvasImageSource;
  for (const x of [0, 1024]) for (const y of [0, 512]) c.drawImage(soil, x, y);
  c.globalCompositeOperation = 'multiply';
  c.drawImage(scene.textures.get('rte-sol-nuances').getSourceImage() as CanvasImageSource, 0, 0);
  t.refresh();
  return key;
}

/** L'ombre d'un nuage : une tache douce, à multiplier sur le sol. */
function cloud(scene: Phaser.Scene): void {
  if (scene.textures.exists('route-nuage')) return;
  const t = scene.textures.createCanvas('route-nuage', 256, 128);
  if (!t) return;
  const c = t.getContext();
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, 256, 128);
  c.save();
  c.scale(1, 0.5);
  const g = c.createRadialGradient(128, 128, 10, 128, 128, 126);
  g.addColorStop(0, 'rgba(96,88,110,0.62)');
  g.addColorStop(0.6, 'rgba(96,88,110,0.3)');
  g.addColorStop(1, 'rgba(96,88,110,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  c.restore();
  t.refresh();
}
