/**
 * Rogue Riders : la route qui défile sous le convoi (fixe à l'écran), la poussière, les roues,
 * Grand-Mère, et ce que chaque char s'apprête à faire.
 *
 * Montures, engins, roues et décor sont peints (roadArt.ts) ; le reste est tracé ici.
 */
import type Phaser from 'phaser';
import type { BeastId, ChariotKind, GameState, OrderForecast, RoadVehicle } from '@jeu-iso/shared';
import { borrowedTint, figureOf } from './art.ts';
import {
  isRiding,
  mapViewMode,
  pursuitOf,
  CONVOY_BOTTOM,
  CONVOY_TOP,
  DECK,
  slotX,
  MODULES,
  actOf,
  helps,
  isCar,
  convoyEnd,
  potTargets,
  railRows,
  depthOf,
  gridToScreen,
  groundNow,
  isWagon,
  laneY,
  manoeuvreText,
  nightAdvance,
  sceneOf,
  vehicleSize,
} from '@jeu-iso/shared';
import { FONT_TEXT, FONT_TITLE } from './skin.ts';
import { waspCell } from './roadPoints.ts';
import { RoadSprites, SADDLE_UP, rideLift, roadArt, seatOf } from './roadArt.ts';
import type { FlankStyle, RoadArtId } from './roadArt.ts';

const GROUND = -6_000_000;
const MARKS = 1_900_000;
const LABELS = 2_050_000;
/** La nuit passe sur les pions, sous les étiquettes. */
const NIGHT = 1_850_000;
/** Bornes du décor, en cases. */
const X0 = -50;
const X1 = 84;
const Y0 = -36;
const Y1 = 74;

type XY = { x: number; y: number };

const mix = (a: number, b: number, t: number): number => {
  const c = (s: number): number =>
    Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
};

/** De l'ouest en plein jour à l'est où la nuit gagne. */
type Hues = { day: number; dusk: number; night: number };
/** Les Salines au crépuscule, le Miroir en plein jour, les Côtes dans la nuit. */
const SAND: Readonly<Record<1 | 2 | 3, Hues>> = {
  1: { day: 0xb97a42, dusk: 0x6a4136, night: 0x2a2233 },
  2: { day: 0xe6c892, dusk: 0xcf9f66, night: 0xa06f4c },
  3: { day: 0x3f3a52, dusk: 0x282640, night: 0x14131f },
};
const ROAD: Readonly<Record<1 | 2 | 3, Hues>> = {
  1: { day: 0x9a6338, dusk: 0x55352d, night: 0x211b2a },
  2: { day: 0xc4e0da, dusk: 0x9dbdb8, night: 0x76827e },
  3: { day: 0x34304a, dusk: 0x211f35, night: 0x100f19 },
};
const hue = (p: Hues, t: number): number =>
  t < 0.5 ? mix(p.day, p.dusk, t * 2) : mix(p.dusk, p.night, (t - 0.5) * 2);

interface Drift {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  /** Vitesse relative : ce qui est loin de la route défile un peu moins vite. */
  k: number;
}

interface Dust {
  image: Phaser.GameObjects.Image;
  life: number;
  x: number;
  y: number;
}

/** Ce qui borde la route ; les rochers reviennent plus souvent. */
const SCENERY: readonly RoadArtId[] = [
  'rocher',
  'buisson',
  'rochers',
  'cotes',
  'buisson',
  'sel',
  'rochers',
  'arbre',
  'crane',
  'rocher',
  'buisson',
  'roue-cassee',
];
/** La lumière sur le décor, du jour à la nuit qui vient. */
const LIGHT: Readonly<Record<1 | 2 | 3, Hues>> = {
  1: { day: 0xffffff, dusk: 0xb89a90, night: 0x5f5870 },
  2: { day: 0xffffff, dusk: 0xf4e4d0, night: 0xc8b09c },
  3: { day: 0x9896bc, dusk: 0x65648a, night: 0x3a3a58 },
};

/** Aperçu d'un ordre du pilote : ce que ses chars feraient. */
const ORDER_COLOR = 0x8fe36b;

export class RoadView {
  private readonly scene: Phaser.Scene;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly drifts: Drift[] = [];
  private readonly dust: Dust[] = [];
  private readonly wheels = new Map<string, Phaser.GameObjects.Graphics>();
  private readonly beast: Phaser.GameObjects.Graphics;
  private readonly art: RoadSprites;
  private readonly sand: Phaser.GameObjects.TileSprite;
  private readonly ghosts: Phaser.GameObjects.Graphics;
  private readonly labels = new Map<string, Phaser.GameObjects.Text>();
  /** Décalage d'un véhicule en plein mouvement, en cases. */
  readonly offsets = new Map<string, XY>();
  private vehicles: readonly RoadVehicle[] = [];
  /** Première colonne dans le noir, telle qu'affichée (elle glisse), et le voile sur le reste. */
  private readonly under: Phaser.GameObjects.Graphics;
  private readonly night: Phaser.GameObjects.Graphics;
  private readonly veil: Phaser.GameObjects.Graphics;
  private shownDark: number | null = null;
  private phase = 0;
  private speed = 0;
  private puff = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    textures(scene);
    this.ground = scene.add.graphics().setDepth(GROUND);
    this.paintGround();
    this.art = new RoadSprites(scene);
    // Le grain du sable, qui défile avec la route.
    const [w, h] = [((X1 - X0 + Y1 - Y0) * 64) / 2, ((X1 - X0 + Y1 - Y0) * 32) / 2];
    const mid = gridToScreen((X0 + X1) / 2, (Y0 + Y1) / 2, 0);
    this.sand = scene.add.tileSprite(mid.x, mid.y, w, h, 'rte-sable').setDepth(GROUND + 1);
    for (let i = 0; i < 190; i++) this.drifts.push(this.newDrift(i));
    for (let i = 0; i < 46; i++)
      this.dust.push({
        image: scene.add.image(0, 0, 'route-poussiere').setVisible(false),
        life: 0,
        x: 0,
        y: 0,
      });
    this.beast = scene.add.graphics().setDepth(depthOf(2, CONVOY_BOTTOM, DECK, false) - 3);
    this.ghosts = scene.add.graphics().setDepth(MARKS);
    this.parked = scene.add.graphics().setDepth(depthOf(9, CONVOY_BOTTOM + 2, DECK, false) + 4);
    this.under = scene.add.graphics().setDepth(GROUND + 4000);
    this.night = scene.add.graphics().setDepth(NIGHT);
    this.veil = scene.add.graphics().setDepth(GROUND + 5000);
  }

  /** À l'arrêt : l'ombre sous le convoi, et la rivière qui continue hors de la carte. */
  private site = '';
  private paintSite(state: GameState): void {
    const id = state.road?.scene?.id;
    const end = convoyEnd(state);
    const key = id ? `${id}${end}` : '';
    if (key === this.site) return;
    this.site = key;
    const g = this.under.clear();
    this.lightVigil(id === 'veillee' ? end : null);
    if (!id) return;
    const slab = (x0: number, x1: number, y0: number, y1: number, color: number): void =>
      void g
        .fillStyle(color, 1)
        .fillPoints(
          [
            gridToScreen(x0, y0, 0),
            gridToScreen(x1, y0, 0),
            gridToScreen(x1, y1, 0),
            gridToScreen(x0, y1, 0),
          ],
          true,
        );
    if (id === 'gue') {
      slab(X0, X1, -0.5, 19.5, 0x5a4030);
      slab(X0, X1, 2.5, 16.5, 0x2c4d57);
    }
    slab(1.5, end - 0.5, CONVOY_TOP - 0.5, CONVOY_BOTTOM + 0.6, 0x1c1411);
  }

  private readonly candles: Phaser.GameObjects.Image[] = [];

  /** La Veillée : deux cercles de bougies de chaque côté du convoi. */
  private lightVigil(end: number | null): void {
    for (const c of this.candles.splice(0)) c.destroy();
    if (end === null) return;
    const mx = Math.round((6 + end) / 2);
    for (const [cy, out] of [
      [4, -1],
      [15, 1],
    ] as const)
      for (const r of [2.6, 4.2, 5.2])
        for (let a = 0; a < Math.PI * 2; a += 0.9 / r) {
          const x = mx + Math.cos(a) * r + Math.sin(a * 7) * 0.2;
          const y = cy + ((Math.sin(a) * r) / 1.6) * out;
          if (y > CONVOY_TOP - 0.6 && y < CONVOY_BOTTOM + 0.6) continue;
          const p = gridToScreen(x, y, 0);
          this.candles.push(
            this.scene.add
              .image(p.x, p.y, 'route-bougie')
              .setOrigin(0.5, 0.86)
              .setDepth(depthOf(Math.round(x), Math.round(y), 0, false) + 1),
          );
        }
  }

  private act: 1 | 2 | 3 = 1;

  private paintGround(): void {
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
      strip(a, b, Y0, Y1, hue(SAND[this.act], i / n));
      strip(a, b, -1.6, 21, hue(ROAD[this.act], i / n));
    }
    // Ornières, dans le sens de la marche.
    for (const y of [1, 2.4, 5, 6.2, 8.6, 11, 13.6, 14.8, 17.4, 18.6]) {
      const a = gridToScreen(X0, y, 0);
      const b = gridToScreen(X1, y, 0);
      g.lineStyle(5, 0x1c110d, 0.16).lineBetween(a.x, a.y, b.x, b.y);
    }
    for (const y of [-1.6, 21]) {
      const a = gridToScreen(X0, y, 0);
      const b = gridToScreen(X1, y, 0);
      g.lineStyle(3, 0xe9b877, 0.18).lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  private newDrift(i: number): Drift {
    const onRoad = i % 3 !== 0;
    const y = onRoad
      ? -1 + Math.random() * 21.5
      : Math.random() < 0.5
        ? -20 + Math.random() * 17
        : 22 + Math.random() * 18;
    const kind = onRoad ? ['route-trait', 'route-trait', 'route-caillou'][i % 3] : null;
    const prop = SCENERY[Math.floor(i / 3) % SCENERY.length] ?? 'rocher';
    const image = this.scene.add
      .image(0, 0, kind ?? `rte-${prop}`)
      .setDepth(GROUND + 10 + Math.round((y - Y0) * 10));
    if (kind) image.setScale(0.6 + Math.random() * 0.6);
    else {
      const a = roadArt(prop);
      image
        .setOrigin(a.x, a.y)
        .setScale(a.scale * (0.75 + Math.random() * 0.8))
        .setFlipX(Math.random() < 0.5);
    }
    if (kind === 'route-trait') image.setAngle(26.565).setAlpha(0.2 + Math.random() * 0.25);
    return { image, x: X0 + Math.random() * (X1 - X0), y, k: onRoad ? 1 : 0.92 };
  }

  /** Véhicules à montrer (roues, poussière, étiquettes). */
  setVehicles(list: readonly RoadVehicle[]): void {
    this.vehicles = list;
    const ids = new Set(list.map((v) => v.id));
    for (const [id, g] of this.wheels)
      if (!ids.has(id)) {
        g.destroy();
        this.wheels.delete(id);
      }
    for (const [id, t] of this.labels)
      if (!ids.has(id) && !id.startsWith('meche-')) {
        t.destroy();
        this.labels.delete(id);
      }
  }

  private place(v: RoadVehicle): XY {
    const o = this.offsets.get(v.id);
    return { x: v.x + (o?.x ?? 0), y: v.y + (o?.y ?? 0) };
  }

  update(deltaMs: number, state: GameState): void {
    const road = state.road;
    const act = actOf(road?.trip);
    if (act !== this.act) {
      this.act = act;
      this.paintGround();
    }
    const want =
      road?.step === 'chase' && !road.scene
        ? road.pace === 'bolt'
          ? 17
          : road.pace === 'rough'
            ? 14
            : 10
        : road?.step === 'offer'
          ? 5
          : 0;
    this.speed += (want - this.speed) * Math.min(1, deltaMs / 700);
    const move = (this.speed * deltaMs) / 1000;
    this.phase += move;
    this.sand.tilePositionX -= move * 32;
    this.sand.tilePositionY -= move * 16;
    for (const d of this.drifts) {
      d.x += move * d.k;
      if (d.x > X1) d.x -= X1 - X0;
      const p = gridToScreen(d.x, d.y, 0);
      d.image.setPosition(p.x, p.y);
      // Les bords du décor s'effacent au lieu d'apparaître d'un coup.
      const edge = Math.min(1, (d.x - X0) / 6, (X1 - d.x) / 6);
      d.image.setVisible(edge > 0.05);
      if (d.image.texture.key !== 'route-trait')
        d.image.setTint(hue(LIGHT[this.act], Math.max(0, Math.min(1, (d.x - X0) / (X1 - X0)))));
    }
    for (const t of this.labels.values()) t.setScale(1 / this.scene.cameras.main.zoom);
    this.drawNight(deltaMs, state);
    this.paintSite(state);
    this.blow(deltaMs);
    this.mourning = !!road && ['corbillards', 'mortemain'].includes(pursuitOf(state).id);
    this.art.begin();
    this.roll();
    this.drawBeast();
    this.drawParked(state);
    this.art.end();
  }

  /** La nuit : un mur de noir qui remonte la route, et la ligne où il sera au prochain round. */
  private drawNight(deltaMs: number, state: GameState): void {
    const dark = state.road?.step === 'chase' ? state.road.dark : undefined;
    if (dark === undefined) {
      if (this.shownDark !== null) {
        this.night.clear();
        this.veil.clear();
      }
      this.shownDark = null;
      return;
    }
    const from = this.shownDark ?? dark + 14;
    const x = from + (dark - from) * Math.min(1, deltaMs / 500);
    this.shownDark = Math.abs(dark - x) < 0.02 ? dark : x;
    const g = this.night.clear();
    const sheet = (a: number, b: number, color: number, alpha: number, z = DECK): void => {
      g.fillStyle(color, alpha).fillPoints(
        [
          gridToScreen(a - 0.5, Y0, z),
          gridToScreen(b - 0.5, Y0, z),
          gridToScreen(b - 0.5, Y1, z),
          gridToScreen(a - 0.5, Y1, z),
        ],
        true,
      );
    };
    const edge = this.shownDark + Math.sin(this.phase * 0.12) * 0.06;
    // Le bord respire : quelques colonnes de plus en plus noires, puis le mur.
    const steps = 14;
    for (let i = 0; i < steps; i++)
      sheet(edge + i * 0.5, edge + (i + 1) * 0.5 + 0.02, 0x07080f, 0.3 + (0.56 * i) / steps);
    sheet(edge + steps * 0.5, X1, 0x07080f, 0.88);
    const line = (at: number, color: number, alpha: number, width: number, dash: number): void => {
      g.lineStyle(width, color, alpha);
      for (let y = CONVOY_TOP - 5; y < CONVOY_BOTTOM + 5; y += dash * 2) {
        const p = gridToScreen(at - 0.5, y, DECK);
        const q = gridToScreen(at - 0.5, y + (dash > 0.6 ? dash * 2 : dash), DECK);
        g.lineBetween(p.x, p.y, q.x, q.y);
      }
    };
    line(edge, 0x8ea2e8, 0.7, 4, 1);
    line(
      Math.max(2, Math.min(dark, convoyEnd(state) + 1) - nightAdvance(state)),
      0x8ea2e8,
      0.8,
      3,
      0.3,
    );
    // Le reste de la route est déjà au crépuscule.
    this.veil
      .clear()
      .fillStyle(0x0d1024, 0.42)
      .fillPoints(
        [
          gridToScreen(X0, Y0, 0),
          gridToScreen(X1, Y0, 0),
          gridToScreen(X1, Y1, 0),
          gridToScreen(X0, Y1, 0),
        ],
        true,
      );
  }

  /** Poussière derrière tout ce qui roule. */
  private blow(deltaMs: number): void {
    this.puff += deltaMs * this.speed;
    if (this.speed > 2 && this.puff > 900 && this.vehicles.length > 0) {
      this.puff = 0;
      const free = this.dust.find((d) => d.life <= 0);
      const v = this.vehicles[Math.floor(Math.random() * this.vehicles.length)];
      if (free && v) {
        const { w, h } = vehicleSize(v.kind);
        const at = this.place(v);
        free.life = 1;
        free.x = at.x + w - 0.6;
        free.y = at.y - 0.4 + Math.random() * h;
        free.image.setDepth(depthOf(Math.round(free.x), Math.round(free.y), 0, false) - 4);
      }
    }
    for (const d of this.dust) {
      if (d.life <= 0) continue;
      d.life -= deltaMs / 1300;
      d.x += (this.speed * 0.45 * deltaMs) / 1000;
      const p = gridToScreen(d.x, d.y, 0.2 + (1 - d.life) * 0.7);
      d.image
        .setVisible(d.life > 0)
        .setPosition(p.x, p.y)
        .setScale(0.5 + (1 - d.life) * 1.5)
        .setAlpha(Math.max(0, d.life) * 0.42);
    }
  }

  /** Des corbillards : tout y est plus sombre. */
  private mourning = false;

  /** Les deux côtés que l'on voit, peints : le flanc sud et le bout est. */
  private sides(v: RoadVehicle, at: XY, lead: number, w: number, h: number): void {
    const style = flankOf(v);
    const [x, y] = [Math.round(at.x), Math.round(at.y)];
    const tint = this.mourning && !v.own && !isWagon(v) ? GRAVE : 0xffffff;
    // Le coin gauche de la case, puis son coin bas.
    // Une planche de rive, à peine plus haute que le plancher.
    const south = gridToScreen(at.x + lead - 0.5, at.y + h - 0.5, DECK + LIP);
    const east = gridToScreen(at.x + w - 0.5, at.y + h - 0.5, DECK + LIP);
    this.art.flank(
      v.id,
      'flanc',
      style,
      w - lead,
      south,
      // Devant les parois du bord aussi.
      (i) => depthOf(x + lead + i, y + h - 1, DECK + 2, false) + 3,
      tint,
    );
    this.art.flank(
      v.id,
      'bout',
      style,
      h,
      east,
      (i) => depthOf(x + w - 1, y + h - 1 - i, DECK + 2, false) + 3,
      tint,
    );
  }

  /** Roues du flanc sud, celui qu'on voit. */
  private roll(): void {
    for (const v of this.vehicles) {
      let g = this.wheels.get(v.id);
      if (!g) {
        g = this.scene.add.graphics();
        this.wheels.set(v.id, g);
      }
      const { w, h } = vehicleSize(v.kind);
      const at = this.place(v);
      g.clear().setDepth(
        depthOf(Math.round(at.x) + w - 1, Math.round(at.y) + h - 1, DECK, false) + 2,
      );
      const ride = depthOf(Math.round(at.x) + 1, Math.round(at.y), DECK, false);
      const floor = (x0: number, x1: number, y0: number, y1: number): void =>
        void g
          .fillStyle(0x0e0807, 0.35)
          .fillPoints(
            [
              gridToScreen(at.x + x0, at.y + y0, 0),
              gridToScreen(at.x + x1, at.y + y0, 0),
              gridToScreen(at.x + x1 + 0.2, at.y + y1, 0),
              gridToScreen(at.x + x0 + 0.2, at.y + y1, 0),
            ],
            true,
          );
      if (v.kind === 'cheval') {
        // Le cavalier est peint par-dessus.
        const depth = ride + 1 + rideLift(Math.round(at.y));
        g.setDepth(depth - 0.5);
        floor(-0.5, 2.6, 0.35, 0.9);
        const pose = Math.floor(this.phase * 0.9) & 3;
        const id = `cheval-${v.own ? 'blanc' : 'brun'}-${pose}` as RoadArtId;
        const bob = this.speed > 1 ? (pose === 1 ? 2 : pose === 2 ? -3 : 0) : 0;
        // La selle vient sous le cavalier, debout sur la seconde case.
        const saddle = gridToScreen(at.x + 1, at.y, DECK);
        const gap = seatOf(this.scene, id, { x: 0, y: 0 });
        const foot = { x: saddle.x - gap.x, y: saddle.y - SADDLE_UP - 9 - gap.y + bob };
        this.art.put(v.id, id, foot, depth);
        continue;
      }
      if (v.kind === 'sidecar') {
        const depth = ride - 1 + rideLift(Math.round(at.y));
        g.setDepth(depth - 0.5);
        floor(-0.9, 2.1, 0.2, 1.6);
        const foot = gridToScreen(at.x + 0.2, at.y + 0.95, 0);
        const shake = this.speed > 1 ? Math.sin(this.phase * 7) * 0.8 : 0;
        this.art.put(v.id, 'sidecar', { x: foot.x, y: foot.y + shake }, depth);
        continue;
      }
      const lead = v.kind === 'plateau' || !isWagon(v) ? 0 : 1;
      const side = at.y + h - 0.5;
      const r = isWagon(v) ? 0.72 : 0.6;
      const spots = isWagon(v) ? [lead + 0.6, lead + 2.9, w - 1.1] : [0.4, w - 1.4];
      // Ombre portée sur la route.
      const s = [
        gridToScreen(at.x + lead - 0.4, side, 0),
        gridToScreen(at.x + w - 0.6, side, 0),
        gridToScreen(at.x + w - 0.1, side + 0.7, 0),
        gridToScreen(at.x + lead, side + 0.7, 0),
      ];
      g.fillStyle(0x0e0807, 0.35).fillPoints(s, true);
      spots.forEach((dx, i) =>
        this.art.wheel(
          `${v.id}-roue-${i}`,
          gridToScreen(at.x + dx, side + 0.04, 0),
          r,
          this.phase / r,
          depthOf(Math.round(at.x) + w + 1, Math.round(at.y) + h - 1, DECK, false) + 2.1,
        ),
      );
      // Vue à plat : il n'y a pas de côtés à montrer.
      if (mapViewMode() === 'relief') this.sides(v, at, lead, w, h);
      if (!isWagon(v) && !isCar(v)) {
        const nose = gridToScreen(at.x - 0.5, at.y + h / 2 - 0.5, 0.9);
        this.art
          .put(
            `${v.id}-eperon`,
            v.own || v.kind === 'fourgon' || v.kind === 'batterie'
              ? 'eperon-fer'
              : 'eperon-pillard',
            nose,
            depthOf(Math.round(at.x) - 1, Math.round(at.y) + h - 1, DECK, false) + 1,
          )
          .setTint(this.mourning && !v.own ? GRAVE : 0xffffff);
        if (v.kind === 'chaire') mirror(g, at.x, at.y + h / 2 - 0.5);
      }
      if (v.kind === 'batterie') {
        const whole = v.gun !== 'broken';
        const foot = gridToScreen(at.x + 1.7, at.y + 1.3, DECK);
        this.art
          .put(`${v.id}-engin`, 'mangonneau', foot, g.depth + 0.2)
          .setAngle(whole ? 0 : -16)
          .setTint(whole ? 0xffffff : 0x6a5c52);
      }
      if (v.gear === 'ramp')
        this.art.put(
          `${v.id}-engin`,
          'tremplin',
          gridToScreen(at.x + w - 2.4, at.y + 3.2, DECK),
          g.depth + 0.2,
        );
      if (v.gear === 'harpoon')
        this.art
          .put(
            `${v.id}-engin`,
            'harpon',
            gridToScreen(at.x + w - 1.4, at.y + 3.3, DECK),
            g.depth + 0.2,
          )
          .setFlipX(true);
      // La Serre : des fougères sur ses bacs.
      if (v.kind === 'serre' && mapViewMode() === 'relief')
        for (const dy of [0, 3])
          for (const dx of [1, 2, 4, 5])
            this.art.decor(
              `${v.id}-plante-${dx}-${dy}`,
              'fougeres',
              gridToScreen(at.x + dx, at.y + dy, DECK + 1),
              depthOf(Math.round(at.x) + dx, Math.round(at.y) + dy, DECK + 1, false) + 4,
              0.5,
              0.72,
            );
      if (v.spikes)
        for (const [edge, y] of [
          ['n', at.y - 0.5],
          ['s', at.y + h - 0.5],
        ] as const)
          for (let i = 0; i < 3; i++) {
            const from = gridToScreen(at.x + lead - 0.5 + i * 2, y, DECK);
            const row = edge === 'n' ? Math.round(at.y) - 1 : Math.round(at.y) + h - 1;
            this.art.put(
              `${v.id}-fil-${edge}-${i}`,
              'barbeles',
              from,
              depthOf(Math.round(at.x) + lead + i * 2 + 1, row, DECK, true) + 2,
            );
          }
    }
  }

  /** Le pilote sur le dos de Grand-Mère : sa figurine, coupée à la selle. */
  private rider: Phaser.GameObjects.Image | null = null;
  private riderKey = '';
  private seatRider(state: GameState): void {
    const c = state.creatures.find((x) => isRiding(x) && !x.dead);
    const fig = c ? figureOf(this.scene, c) : null;
    if (!c || !fig) {
      this.rider?.setVisible(false);
      this.riderKey = '';
      return;
    }
    if (this.riderKey === c.templateId) return;
    this.riderKey = c.templateId;
    this.rider ??= this.scene.add.image(0, 0, fig.key).setDepth(this.beast.depth + 1);
    const { width, height } = this.scene.textures.get(fig.key).getSourceImage();
    // Au-dessus des genoux : la bête cache le reste.
    const cut = fig.originY - 0.34 * (fig.contentH / height);
    this.rider
      .setTexture(fig.key)
      .setVisible(true)
      .setOrigin(fig.originX, cut)
      .setCrop(0, 0, width, height * cut)
      .setScale(-fig.scale, fig.scale);
    const tint = borrowedTint(c);
    if (tint === null) this.rider.clearTint();
    else this.rider.setTint(tint);
  }

  /** Grand-Mère : une bête à demi machine, au pas sous son harnais. */
  private drawBeast(): void {
    const g = this.beast.clear();
    const at = (x: number, y: number, z: number): XY => gridToScreen(x, y, z);
    g.fillStyle(0x0e0807, 0.38).fillPoints(
      [at(-0.8, 9.7, 0), at(5, 9.7, 0), at(5.4, 10.9, 0), at(-0.4, 10.9, 0)],
      true,
    );
    const id = `grand-mere-${Math.floor(this.phase * 0.55) & 3}` as RoadArtId;
    const breath = Math.sin(this.scene.time.now / 900) * 0.8;
    const foot = at(2.35, 10.55, 0);
    this.art.put('grand-mere', id, { x: foot.x, y: foot.y + breath }, g.depth + 0.5);
    // Le marchepied, devant elle.
    if (mapViewMode() === 'relief')
      this.art.flank(
        'grand-mere',
        'flanc',
        'planches',
        5,
        gridToScreen(1.5, CONVOY_BOTTOM + 0.5, DECK + LIP),
        (i) => depthOf(2 + i, CONVOY_BOTTOM, DECK, false) + 3,
        0xffffff,
      );
    // Le pilote, à califourchon sur la selle.
    const seat = seatOf(this.scene, id, { x: foot.x, y: foot.y + breath });
    this.rider?.setPosition(seat.x, seat.y);
  }

  private foreseen: OrderForecast['moves'] = [];

  /** Où les chars finiraient si le pilote donnait cet ordre (null : plus d'aperçu). */
  foresee(moves: OrderForecast['moves'] | null, state: GameState): void {
    this.foreseen = moves ?? [];
    this.sync(state);
  }

  /** La Guêpe arrimée au flanc du convoi, tant qu'elle ne roule pas. */
  private readonly parked: Phaser.GameObjects.Graphics;
  private drawParked(state: GameState): void {
    const g = this.parked.clear();
    const { road } = state;
    if (
      !road?.buggy ||
      road.buggy.out ||
      road.vehicles.some((v) => v.own && v.kind === 'guepe') ||
      road.scene
    )
      return;
    const { x, y } = waspCell(state);
    const foot = gridToScreen(x + 1.2, y + 1.1, 0.6);
    // Deux filins la tiennent contre le bord.
    for (const k of [0.4, 2.3]) {
      const a = gridToScreen(x + k, CONVOY_BOTTOM + 0.5, DECK);
      const b = gridToScreen(x + k, y + 0.5, 1.5);
      g.lineStyle(3, 0x1c120c, 1).lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(1.5, 0xd8c08a, 1).lineBetween(a.x, a.y, b.x, b.y);
    }
    this.art.put('guepe-garee', 'guepe', foot, g.depth + 0.5);
  }

  private spots: readonly { at: XY; hot: boolean; bad: boolean }[] = [];
  private spotKind: 'guepe' | 'cheval' = 'guepe';
  showSpots(
    list: readonly { at: XY; hot: boolean; bad: boolean }[],
    state: GameState,
    kind: 'guepe' | 'cheval' = 'guepe',
  ): void {
    this.spots = list;
    this.spotKind = kind;
    this.sync(state);
  }
  private drawSpots(g: Phaser.GameObjects.Graphics, state: GameState): void {
    const { w, h } = vehicleSize(this.spotKind);
    const own = state.road?.vehicles.find((v) => v.own && v.kind === this.spotKind);
    for (const { at, hot, bad } of this.spots) {
      const c = [
        gridToScreen(at.x - 0.5, at.y - 0.5, 0),
        gridToScreen(at.x + w - 0.5, at.y - 0.5, 0),
        gridToScreen(at.x + w - 0.5, at.y + h - 0.5, 0),
        gridToScreen(at.x - 0.5, at.y + h - 0.5, 0),
      ];
      const color = bad ? 0xff6a3c : 0x8fd0e8;
      g.fillStyle(color, hot ? 0.34 : 0.12).fillPoints(c, true);
      g.lineStyle(hot ? 5 : 2, color, hot ? 1 : 0.7).strokePoints(c, true, true);
      if (hot && own)
        arrow(
          g,
          gridToScreen(own.x + (w - 1) / 2, own.y + (h - 1) / 2, 1),
          gridToScreen(at.x + (w - 1) / 2, at.y + (h - 1) / 2, 0),
          color,
        );
    }
  }

  /** Étiquettes et manœuvres annoncées. */
  sync(state: GameState): void {
    const road = state.road;
    const g = this.ghosts.clear();
    this.seatRider(state);
    if (!road) return;
    for (const v of this.vehicles) {
      const real = road.vehicles.find((x) => x.id === v.id);
      if (!real) continue;
      // Son mouvement n'est pas encore joué à l'écran : l'étiquette reste sur lui.
      if (v.x !== real.x || v.y !== real.y) {
        this.label(state, { ...real, x: v.x, y: v.y });
        continue;
      }
      if (real.line) this.showLine(g, real);
      if (road.step === 'chase' && !isWagon(real) && !real.own) {
        const move = this.foreseen.find((m) => m.id === real.id);
        if (move) this.showMove(g, real, move, ORDER_COLOR);
        else this.announce(g, state, real);
      }
      this.label(state, real);
    }
    this.showFuses(g, state);
    this.showPots(g, state);
    this.showGoals(g, state);
    this.drawSpots(g, state);
  }

  /** À l'arrêt : les cases où l'on travaille, et ceux qu'il faut dégager. */
  private showGoals(g: Phaser.GameObjects.Graphics, state: GameState): void {
    const sc = state.road?.scene;
    if (!sc || (sc.open && sceneOf(state)?.goal === 'work')) return;
    const mark = (x: number, y: number, z: number): void => {
      const p = [
        gridToScreen(x - 0.5, y - 0.5, z),
        gridToScreen(x + 0.5, y - 0.5, z),
        gridToScreen(x + 0.5, y + 0.5, z),
        gridToScreen(x - 0.5, y + 0.5, z),
      ];
      g.lineStyle(4, 0xffe2a0, 0.95).strokePoints(p, true, true);
    };
    const gone = new Set(sc.gone);
    const spots = (groundNow(state)?.spots ?? []).filter((p) => !gone.has(`${p.x},${p.y}`));
    // Un éboulis d'un seul tenant : un seul contour.
    if (spots.length > 6) {
      const ys = spots.map((p) => p.y);
      const x = spots[0]?.x ?? 0;
      const [a, b] = [Math.min(...ys) - 0.5, Math.max(...ys) + 0.5];
      const p = [
        gridToScreen(x - 0.5, a, 0),
        gridToScreen(x + 0.5, a, 0),
        gridToScreen(x + 0.5, b, 0),
        gridToScreen(x - 0.5, b, 0),
      ];
      g.lineStyle(3, 0xffe2a0, 0.8).strokePoints(p, true, true);
    } else for (const p of spots) mark(p.x, p.y, 0);
    for (const c of state.creatures) if (c.pinned && !c.dead) mark(c.pos.x, c.pos.y, 0);
  }

  /** Où les pots à braise vont tomber, et d'où ils viennent. */
  private showPots(g: Phaser.GameObjects.Graphics, state: GameState): void {
    const live = new Set<string>();
    for (const { from: v, at } of potTargets(state)) {
      const id = `pot-${v.id}`;
      live.add(id);
      const box = [
        gridToScreen(at.x - 1.5, at.y - 1.5, DECK),
        gridToScreen(at.x + 1.5, at.y - 1.5, DECK),
        gridToScreen(at.x + 1.5, at.y + 1.5, DECK),
        gridToScreen(at.x - 1.5, at.y + 1.5, DECK),
      ];
      g.fillStyle(0xff4b2e, 0.09).fillPoints(box, true);
      g.lineStyle(7, 0x2a0805, 0.7).strokePoints(box, true, true);
      g.lineStyle(4, 0xff5a3a, 1).strokePoints(box, true, true);
      // La trajectoire, en cloche.
      const a = gridToScreen(v.x + 2, v.y + 1, DECK + 4);
      const b = gridToScreen(at.x, at.y, DECK);
      const arc = Array.from({ length: 19 }, (_, i) => {
        const t = i / 18;
        return {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 130,
        };
      });
      g.fillStyle(0xff7a4a, 0.9);
      for (const p of arc) g.fillCircle(p.x, p.y, 4);
      let t = this.labels.get(id);
      if (!t) {
        t = this.scene.add
          .text(0, 0, 'Pot à braise', {
            fontFamily: FONT_TEXT,
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#ffb59a',
            stroke: '#3a0a05',
            strokeThickness: 5,
          })
          .setOrigin(0.5, 0)
          .setDepth(LABELS + 1);
        this.labels.set(id, t);
      }
      const low = gridToScreen(at.x + 1.5, at.y + 1.5, DECK);
      t.setPosition(low.x, low.y + 4);
    }
    for (const [id, t] of this.labels)
      if (id.startsWith('pot-') && !live.has(id)) {
        t.destroy();
        this.labels.delete(id);
      }
  }

  /** Qui va sauter, et où. */
  private showFuses(g: Phaser.GameObjects.Graphics, state: GameState): void {
    const live = new Set<string>();
    for (const f of state.road?.fuses ?? []) {
      const c = state.creatures.find((x) => x.id === f.creatureId);
      if (!c || c.dead) continue;
      const id = `meche-${c.id}`;
      live.add(id);
      const from = gridToScreen(c.pos.x, c.pos.y, DECK + 1.5);
      const to = gridToScreen(f.at.x, f.at.y, DECK);
      arrow(g, from, to, 0xff3a5e);
      let t = this.labels.get(id);
      if (!t) {
        t = this.scene.add
          .text(0, 0, '', {
            fontFamily: FONT_TEXT,
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#ff9fb0',
            stroke: '#3a0512',
            strokeThickness: 5,
          })
          .setOrigin(0.5, 0)
          .setDepth(LABELS + 1);
        this.labels.set(id, t);
      }
      t.setText(`${c.name} saute ici`).setPosition(to.x, to.y + 6);
    }
    for (const [id, t] of this.labels)
      if (id.startsWith('meche-') && !live.has(id)) {
        t.destroy();
        this.labels.delete(id);
      }
  }

  private label(state: GameState, v: RoadVehicle): void {
    const far = state.road?.step === 'salvo';
    const chase = state.road?.step === 'chase' || far;
    const wagon = isWagon(v);
    const hurt = v.hp < v.hpMax;
    const rest = state.road?.step === 'halt' || state.road?.step === 'crew';
    const text =
      // À la halte, une étiquette cliquable le dit déjà.
      rest && wagon
        ? state.road?.step === 'halt'
          ? ''
          : v.name
        : wagon
          ? hurt || v.leaving !== undefined
            ? `${v.name} ${v.hp}/${v.hpMax}${v.leaving !== undefined ? `\n${manoeuvreText(state, v)}` : ''}`
            : ''
          : isCar(v)
            ? `${v.name}${hurt ? ` ${v.hp}/${v.hpMax}` : ''}\n${v.taken ? 'à vous' : v.leaving !== undefined ? manoeuvreText(state, v) : !v.module ? 'le chef est ici' : helps(v) ? MODULES[v.module].short : 'brisé'}`
            : v.own
              ? `${v.name} ${v.hp}/${v.hpMax}${v.leaving !== undefined ? `\n${manoeuvreText(state, v)}` : ''}`
              : `${v.name}${hurt ? ` ${v.hp}/${v.hpMax}` : ''}${far ? '' : `\n${manoeuvreText(state, v)}`}`;
    let t = this.labels.get(v.id);
    if (!text || (!chase && !rest)) {
      t?.setVisible(false);
      return;
    }
    if (!t) {
      t = this.scene.add
        .text(0, 0, '', {
          fontFamily: FONT_TEXT,
          fontSize: '14px',
          fontStyle: 'bold',
          align: 'center',
          stroke: '#140b07',
          strokeThickness: 5,
        })
        .setDepth(LABELS);
      this.labels.set(v.id, t);
    }
    const bad = ['ram', 'hook', 'haul', 'close', 'fire', 'charge'].includes(v.plan?.kind ?? '');
    const { w, h } = vehicleSize(v.kind);
    // Pendant la salve, les cibles sont au-dessus des chars : leur nom passe dessous, à gauche.
    const up = (wagon || v.side === 'north') && (wagon || !far);
    const p = up
      ? gridToScreen(v.x + w / 2 - 0.5, v.y - 0.8, DECK + (wagon ? 3 : 5.6))
      : gridToScreen(v.x + w / 2 - 0.5, v.y + h + 0.3, 0);
    t.setText(text)
      .setVisible(true)
      .setOrigin(far && !wagon ? 1 : 0.5, up ? 1 : 0)
      .setPosition(far && !wagon ? p.x - 46 : p.x, p.y)
      .setColor(
        v.own
          ? v.leaving !== undefined
            ? '#ff8f6b'
            : '#9fdcf2'
          : v.taken
            ? '#a9e08a'
            : v.leaving !== undefined
              ? wagon
                ? '#ff8f6b'
                : '#a9e08a'
              : bad
                ? '#ffb45e'
                : '#ecdfc4',
      );
  }

  /** Le filin tendu entre le wagon et le char. */
  private showLine(g: Phaser.GameObjects.Graphics, v: RoadVehicle): void {
    if (!v.line) return;
    const { w, h } = vehicleSize(v.kind);
    const a = gridToScreen(v.line.x, v.line.y, DECK + 1.3);
    const b = gridToScreen(v.x + (w - 1) / 2, v.y + (h - 1) / 2, DECK + 0.4);
    g.lineStyle(6, 0x140b07, 0.8).lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(3, 0xe8d9a8, 1).lineBetween(a.x, a.y, b.x, b.y);
  }

  /** Le contour d'un char à sa prochaine place, et la flèche qui y mène. */
  private showMove(g: Phaser.GameObjects.Graphics, v: RoadVehicle, to: XY, color: number): void {
    const { w, h } = vehicleSize(v.kind);
    const center = (x: number, y: number): XY =>
      gridToScreen(x + (w - 1) / 2, y + (h - 1) / 2, DECK);
    const c = [
      gridToScreen(to.x - 0.5, to.y - 0.5, DECK),
      gridToScreen(to.x + w - 0.5, to.y - 0.5, DECK),
      gridToScreen(to.x + w - 0.5, to.y + h - 0.5, DECK),
      gridToScreen(to.x - 0.5, to.y + h - 0.5, DECK),
    ];
    g.fillStyle(color, 0.12).fillPoints(c, true);
    g.lineStyle(3, color, 0.85).strokePoints(c, true, true);
    arrow(g, center(v.x, v.y), center(to.x, to.y), color);
  }

  /** Où ce char sera au prochain round, ou ce qu'il va faire au convoi. */
  private announce(g: Phaser.GameObjects.Graphics, state: GameState, v: RoadVehicle): void {
    const p = v.plan;
    if (!p || v.leaving !== undefined || v.slot === undefined || !v.side || !v.lane) return;
    const kind = v.kind as ChariotKind;
    const { w, h } = vehicleSize(v.kind);
    const to =
      p.kind === 'slide' || p.kind === 'charge'
        ? { x: slotX(state, p.slot), y: v.y }
        : p.kind === 'close' || p.kind === 'drift'
          ? { x: v.x, y: laneY(kind, v.side, p.kind === 'close' ? 'near' : 'far') }
          : null;
    if (p.kind === 'charge' && to && v.lane === 'near') {
      // Les deux rangées que la lance balaie en passant.
      const [r0, r1] = railRows(v.side);
      const [x0, x1] = [Math.min(v.x, to.x), Math.max(v.x, to.x) + 1];
      const zone = [
        gridToScreen(x0 - 0.5, r0 - 0.5, DECK),
        gridToScreen(x1 + 0.5, r0 - 0.5, DECK),
        gridToScreen(x1 + 0.5, r1 + 0.5, DECK),
        gridToScreen(x0 - 0.5, r1 + 0.5, DECK),
      ];
      g.fillStyle(0xff4b2e, 0.16).fillPoints(zone, true);
      g.lineStyle(3, 0xff4b2e, 0.75).strokePoints(zone, true, true);
    }
    if (to) {
      const color = p.kind === 'charge' ? 0xff4b2e : p.kind === 'close' ? 0xff8a3c : 0xe8d9a8;
      this.showMove(g, v, to, color);
      return;
    }
    if (p.kind !== 'ram' && p.kind !== 'hook' && p.kind !== 'haul') return;
    const edge = v.side === 'north' ? CONVOY_TOP - 0.5 : CONVOY_BOTTOM + 0.5;
    const from = v.side === 'north' ? v.y + h - 0.6 : v.y - 0.4;
    for (const k of [0.25, 0.5, 0.75]) {
      const x = v.x - 0.5 + w * k;
      arrow(g, gridToScreen(x, from, DECK), gridToScreen(x, edge, DECK), 0xff4b2e);
    }
    const a = gridToScreen(v.x - 0.5, edge, DECK);
    const b = gridToScreen(v.x + w - 0.5, edge, DECK);
    g.lineStyle(6, 0xff4b2e, 0.8).lineBetween(a.x, a.y, b.x, b.y);
  }

  /** Une créature libérée passe : son ombre, son dos, ou sa patte. */
  beastPass(id: BeastId, at?: XY): void {
    const g = this.scene.add.graphics().setDepth(2_500_000);
    const done = (): void => g.destroy();
    if (id === 'raie') {
      // Une aile immense, d'est en ouest : on ne voit que son ombre.
      const from = gridToScreen(X1 * 0.7, -2, 0);
      const to = gridToScreen(X0 - 10, 18, 0);
      const ray = this.scene.add
        .image(from.x, from.y, 'rte-raie')
        .setDepth(2_500_000)
        .setScale(roadArt('raie').scale * 1.25, roadArt('raie').scale * 0.8)
        .setAngle(-64)
        .setTintFill(0x0a1420)
        .setAlpha(0.55);
      this.scene.tweens.add({
        targets: ray,
        x: to.x,
        y: to.y,
        duration: 2200,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          ray.destroy();
          done();
        },
      });
      return;
    }
    const p = at ? gridToScreen(at.x, at.y, 0) : { x: 0, y: 0 };
    if (id === 'ver') {
      // Le dos sort du sel, plaque après plaque, et y replonge.
      const a = roadArt('ver');
      const worm = this.scene.add
        .image(p.x, p.y + 30, 'rte-ver')
        .setOrigin(a.x, 0)
        .setScale(a.scale)
        .setDepth(2_500_001);
      // La poussière cache l'endroit où il sort du sol.
      const puffs = Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const near = i % 2 ? 0.62 : 1;
        return this.scene.add
          .image(
            p.x + Math.cos(a) * 165 * near,
            p.y + 24 + Math.sin(a) * 26 * near,
            'route-poussiere',
          )
          .setTint(0xd8a888)
          .setDepth(2_500_002);
      });
      const rise = { k: 0 };
      this.scene.tweens.add({
        targets: rise,
        k: 1,
        duration: 650,
        yoyo: true,
        hold: 350,
        ease: 'Sine.easeOut',
        onUpdate: () => {
          puffs.forEach((f, i) =>
            f
              .setScale(0.7 + ((i * 7) % 5) * 0.28 + rise.k * 0.6)
              .setAlpha(rise.k * (0.45 + (i % 3) * 0.15)),
          );
          worm
            .setY(p.y + 30 - worm.displayHeight * rise.k)
            .setCrop(0, 0, worm.width, worm.height * rise.k);
        },
        onComplete: () => {
          worm.destroy();
          for (const f of puffs) f.destroy();
          done();
        },
      });
      return;
    }
    // Berthe : une patte descend, pince, et remonte.
    const a = roadArt('patte');
    const claw = this.scene.add
      .image(p.x, p.y - 900, 'rte-patte')
      .setOrigin(a.x, a.y)
      .setScale(a.scale * 1.7)
      .setDepth(2_500_001);
    const leg = { k: 0 };
    this.scene.tweens.add({
      targets: leg,
      k: 1,
      duration: 520,
      yoyo: true,
      hold: 260,
      ease: 'Cubic.easeIn',
      onUpdate: () => {
        claw.setY(p.y + 10 - 900 * (1 - leg.k));
        // Le reste de la patte, au-dessus de ce que montre l'image.
        const top = claw.y - claw.displayHeight * a.y + 6;
        const x = p.x + claw.displayWidth * (0.653 - a.x);
        const w = claw.displayWidth * 0.235;
        g.clear();
        g.fillStyle(0x2a2620, 1).fillRect(x - w / 2 - 2, top - 1200, w + 4, 1200);
        g.fillStyle(0x776d63, 1).fillRect(x - w / 2, top - 1200, w, 1200);
        g.fillStyle(0x4f4840, 1).fillRect(x + w / 6, top - 1200, w / 3, 1200);
      },
      onComplete: () => {
        claw.destroy();
        done();
      },
    });
  }

  /** Bulle au-dessus de quelqu'un. */
  shout(at: XY, text: string, zoom: number): void {
    const t = this.scene.add
      .text(at.x, at.y - 74, `« ${text} »`, {
        fontFamily: FONT_TITLE,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#ffe0a0',
        stroke: '#3a0d05',
        strokeThickness: 6,
        align: 'center',
        wordWrap: { width: 380 },
      })
      .setOrigin(0.5, 1)
      .setDepth(2_600_000)
      .setScale(0.7 / zoom);
    this.scene.tweens.add({ targets: t, scale: 1 / zoom, duration: 180, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      delay: 2300 + text.length * 18,
      duration: 450,
      onComplete: () => t.destroy(),
    });
  }

  destroy(): void {
    this.ground.destroy();
    this.beast.destroy();
    this.art.destroy();
    this.sand.destroy();
    this.rider?.destroy();
    this.parked.destroy();
    this.ghosts.destroy();
    this.night.destroy();
    this.under.destroy();
    this.veil.destroy();
    for (const d of [...this.drifts, ...this.dust]) d.image.destroy();
    for (const g of this.wheels.values()) g.destroy();
    for (const t of this.labels.values()) t.destroy();
  }
}

function arrow(g: Phaser.GameObjects.Graphics, a: XY, b: XY, color: number): void {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  g.lineStyle(9, 0x1a0805, 0.55).lineBetween(a.x, a.y, b.x, b.y);
  g.lineStyle(5, color, 0.95).lineBetween(a.x, a.y, b.x, b.y);
  const tip = (d: number, s: number): XY => ({
    x: b.x + Math.cos(angle) * d + Math.cos(angle + Math.PI / 2) * s,
    y: b.y + Math.sin(angle) * d + Math.sin(angle + Math.PI / 2) * s,
  });
  g.fillStyle(color, 1).fillPoints([tip(12, 0), tip(-7, 10), tip(-7, -10)], true);
}

/** Le miroir de la Chaire. */
function mirror(g: Phaser.GameObjects.Graphics, x: number, mid: number): void {
  const m = gridToScreen(x + 4.2, mid, 5);
  g.fillStyle(0x2a1a10, 1).fillCircle(m.x, m.y, 27);
  g.fillStyle(0xf3d68c, 1).fillCircle(m.x, m.y, 23);
  g.fillStyle(0xfff6d8, 0.9).fillCircle(m.x - 6, m.y - 6, 9);
}

const LIP = 0.2;
/** Le bois des morts. */
const GRAVE = 0x77718a;
const FLANKS: Readonly<Partial<Record<RoadVehicle['kind'], FlankStyle>>> = {
  plateau: 'planches',
  dortoir: 'pierre',
  tour: 'boucliers',
  forge: 'plaques',
  serre: 'bande',
  citerne: 'bande',
  chapelle: 'pierre',
  cage: 'plaques',
  belier: 'plaques',
  catapulte: 'boucliers',
  batterie: 'plaques',
  fourgon: 'bande',
  guepe: 'bande',
};
const flankOf = (v: RoadVehicle): FlankStyle => FLANKS[v.kind] ?? 'pillards';

function textures(scene: Phaser.Scene): void {
  const make = (
    key: string,
    w: number,
    h: number,
    draw: (c: CanvasRenderingContext2D) => void,
  ): void => {
    if (scene.textures.exists(key)) return;
    const t = scene.textures.createCanvas(key, w, h);
    if (!t) return;
    draw(t.getContext());
    t.refresh();
  };
  make('route-trait', 150, 6, (c) => {
    const g = c.createLinearGradient(0, 0, 150, 0);
    g.addColorStop(0, 'rgba(255,226,180,0)');
    g.addColorStop(0.5, 'rgba(255,226,180,0.8)');
    g.addColorStop(1, 'rgba(255,226,180,0)');
    c.fillStyle = g;
    c.fillRect(0, 1, 150, 4);
  });
  make('route-caillou', 20, 14, (c) => {
    c.fillStyle = 'rgba(20,12,9,0.6)';
    c.beginPath();
    c.ellipse(11, 9, 8, 4, 0, 0, 7);
    c.fill();
    c.fillStyle = '#8d6a4e';
    c.beginPath();
    c.ellipse(9, 6, 7, 5, 0, 0, 7);
    c.fill();
  });
  make('route-bougie', 40, 48, (c) => {
    const halo = c.createRadialGradient(20, 18, 0, 20, 18, 19);
    halo.addColorStop(0, 'rgba(255,206,120,0.6)');
    halo.addColorStop(1, 'rgba(255,170,70,0)');
    c.fillStyle = halo;
    c.fillRect(0, 0, 40, 40);
    c.fillStyle = '#d9cdb0';
    c.fillRect(17, 24, 6, 17);
    c.fillStyle = '#a89a7c';
    c.fillRect(21, 24, 2, 17);
    c.fillStyle = '#ffe9ad';
    c.beginPath();
    c.ellipse(20, 18, 3, 6, 0, 0, Math.PI * 2);
    c.fill();
  });
  make('route-poussiere', 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(226,178,124,0.9)');
    g.addColorStop(0.5, 'rgba(206,154,104,0.4)');
    g.addColorStop(1, 'rgba(196,144,96,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}
