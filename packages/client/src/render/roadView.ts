/**
 * Rogue Riders : la route qui défile sous le convoi (fixe à l'écran), la poussière, les roues,
 * Grand-Mère, et ce que chaque char s'apprête à faire.
 *
 * Images provisoires, dessinées ici : la peinture viendra à la fin du lot.
 */
import type Phaser from 'phaser';
import type { BeastId, ChariotKind, GameState, OrderForecast, RoadVehicle } from '@jeu-iso/shared';
import { borrowedTint, figureOf } from './art.ts';
import {
  BENCH_X,
  isRiding,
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
import { drawBike, drawHorse, rideLift } from './mountArt.ts';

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

/** Aperçu d'un ordre du pilote : ce que ses chars feraient. */
const ORDER_COLOR = 0x8fe36b;

export class RoadView {
  private readonly scene: Phaser.Scene;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly drifts: Drift[] = [];
  private readonly dust: Dust[] = [];
  private readonly wheels = new Map<string, Phaser.GameObjects.Graphics>();
  private readonly beast: Phaser.GameObjects.Graphics;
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
    for (let i = 0; i < 190; i++) this.drifts.push(this.newDrift(i));
    for (let i = 0; i < 46; i++)
      this.dust.push({
        image: scene.add.image(0, 0, 'route-poussiere').setVisible(false),
        life: 0,
        x: 0,
        y: 0,
      });
    this.beast = scene.add.graphics().setDepth(depthOf(4, 10, DECK, false) + 3);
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
    const kind = onRoad
      ? ['route-trait', 'route-trait', 'route-caillou'][i % 3]
      : ['route-rocher', 'route-os', 'route-touffe', 'route-rocher'][i % 4];
    const image = this.scene.add
      .image(0, 0, kind ?? 'route-trait')
      .setDepth(GROUND + 10 + Math.round((y - Y0) * 10))
      .setScale(0.6 + Math.random() * (onRoad ? 0.6 : 1.1));
    if (kind === 'route-trait') image.setAngle(26.565).setAlpha(0.2 + Math.random() * 0.25);
    else if (kind !== 'route-caillou') image.setOrigin(0.5, 0.85).setFlipX(Math.random() < 0.5);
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
    for (const d of this.drifts) {
      d.x += move * d.k;
      if (d.x > X1) d.x -= X1 - X0;
      const p = gridToScreen(d.x, d.y, 0);
      d.image.setPosition(p.x, p.y);
      // Les bords du décor s'effacent au lieu d'apparaître d'un coup.
      const edge = Math.min(1, (d.x - X0) / 6, (X1 - d.x) / 6);
      d.image.setVisible(edge > 0.05);
    }
    for (const t of this.labels.values()) t.setScale(1 / this.scene.cameras.main.zoom);
    this.drawNight(deltaMs, state);
    this.paintSite(state);
    this.blow(deltaMs);
    this.roll();
    this.drawBeast();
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
      if (v.kind === 'cheval') {
        // Le cavalier est peint par-dessus.
        g.setDepth(
          depthOf(Math.round(at.x) + 1, Math.round(at.y), DECK, false) +
            1 +
            rideLift(Math.round(at.y)),
        );
        drawHorse(g, at.x, at.y, this.phase, !!v.own);
        continue;
      }
      if (v.kind === 'sidecar') {
        g.setDepth(
          depthOf(Math.round(at.x) + 1, Math.round(at.y), DECK, false) -
            1 +
            rideLift(Math.round(at.y)),
        );
        drawBike(g, at.x, at.y, this.phase, (x, y, r, turn) => wheel(g, x, y, r, turn));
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
      for (const dx of spots) wheel(g, at.x + dx, side + 0.04, r, this.phase / r);
      if (!isWagon(v) && !isCar(v))
        prow(g, at.x, at.y, h, v.kind === 'chaire', v.own ? 0x8fd0e8 : 0xc8bfae);
      if (v.kind === 'batterie') mangonel(g, at.x, at.y, v.gun !== 'broken', this.phase);
      if (v.gear && v.gear !== 'flamer') gearOn(g, v.gear, at.x, at.y, w);
      if (v.kind === 'belier') ramPlates(g, at.x + lead, side, w - lead);
      if (v.spikes) wire(g, at.x + lead, at.y, w - lead, h);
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

  /** Grand-Mère : une bête à demi machine, plaques, pattes et braise. */
  private drawBeast(): void {
    const g = this.beast.clear();
    const t = this.phase;
    const bob = Math.sin(t * 0.9) * 0.08;
    const at = (x: number, y: number, z: number): XY => gridToScreen(x, y, z);
    // Pattes, du côté qu'on voit.
    for (let i = 0; i < 4; i++) {
      const x = 0.9 + i * 1.15;
      const swing = Math.sin(t * 0.9 + (i * Math.PI) / 2);
      const hip = at(x, 10.35, 1.9 + bob);
      const knee = at(x + swing * 0.45 - 0.15, 10.6, 1.05 + Math.max(0, swing) * 0.3);
      const foot = at(x + swing * 0.85, 10.55, Math.max(0, swing) * 0.45);
      g.lineStyle(13, 0x1a120e, 1).strokePoints([hip, knee, foot], false);
      g.lineStyle(8, 0x5c4634, 1).strokePoints([hip, knee, foot], false);
      g.fillStyle(0xb98d45, 1).fillCircle(knee.x, knee.y, 4);
    }
    // Corps : la silhouette d'abord, puis les plaques de l'arrière à l'avant.
    const part = (i: number): { x: number; y: number; w: number; h: number } => {
      const k = i / 12;
      const big = 1 - Math.pow(Math.abs(k - 0.38) * 1.35, 2) * 0.5;
      const breath = 1 + Math.sin(t * 0.45 + k * 2) * 0.012;
      return {
        ...at(4.7 - k * 4.4, 9.5, 2.75 + bob + big * 0.35),
        w: 40 * big * breath,
        h: 34 * big * breath,
      };
    };
    g.fillStyle(0x130d0a, 1);
    for (let i = 0; i <= 12; i++) {
      const p = part(i);
      g.fillEllipse(p.x, p.y, (p.w + 4) * 2, (p.h + 4) * 2);
    }
    for (let i = 0; i <= 12; i++) {
      const p = part(i);
      g.fillStyle(mix(0x4a3526, 0x7d5d41, i / 12), 1).fillEllipse(p.x, p.y, p.w * 2, p.h * 2);
      g.fillStyle(0xa98257, 0.35).fillEllipse(p.x - 4, p.y - p.h * 0.5, p.w * 1.2, p.h * 0.7);
      if (i % 2) continue;
      // Jointure des plaques, où couve la braise.
      const glow = 0.35 + 0.3 * Math.sin(t * 0.7 + i);
      g.lineStyle(5, 0x1d130d, 0.9).beginPath();
      g.arc(p.x, p.y, p.w * 0.92, -Math.PI * 0.42, Math.PI * 0.62).strokePath();
      g.lineStyle(2.5, 0xff7a2a, glow).beginPath();
      g.arc(p.x, p.y, p.w * 0.92, -Math.PI * 0.1, Math.PI * 0.5).strokePath();
    }
    // Une rangée de rivets le long de l'échine.
    for (let i = 1; i < 12; i += 2) {
      const p = part(i);
      g.fillStyle(0xd9b36a, 0.9).fillCircle(p.x - 2, p.y - p.h * 0.78, 3);
    }
    // Tête basse, une corne de cuivre, un œil de braise.
    const head = at(-0.55, 9.75, 2.15 + bob * 2);
    g.fillStyle(0x15100d, 1).fillEllipse(head.x, head.y, 66, 50);
    g.fillStyle(0x6b5038, 1).fillEllipse(head.x, head.y, 58, 43);
    const horn = [at(-0.7, 9.3, 2.9), at(-1.9, 9.1, 3.3), at(-0.9, 9.8, 2.7)];
    g.fillStyle(0xc79a4c, 1).fillPoints(horn, true);
    g.fillStyle(0xffb04a, 1).fillCircle(head.x - 6, head.y + 3, 5);
    g.fillStyle(0xffe9b0, 1).fillCircle(head.x - 7, head.y + 2, 2);
    // Le pilote, à califourchon sur la croupe ; les rênes vont du mors à ses mains.
    const seat = at(3.9, 9.5, 4.55 + bob * 1.4);
    this.rider?.setPosition(seat.x, seat.y);
    const hands = this.rider?.visible
      ? { x: seat.x - 9, y: seat.y - 14 }
      : at(BENCH_X, 9.7, DECK + 0.7);
    const bit = at(-0.5, 10, 2.4);
    for (const dy of [-3, 3])
      g.lineStyle(2.5, 0x2a1a10, 0.9).lineBetween(bit.x, bit.y + dy, hands.x, hands.y + dy);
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
    const [w, h, lo, hi] = [2.7, 1.3, 0.75, 1.15];
    const face = (pts: XY[], color: number): void => {
      g.fillStyle(color, 1).fillPoints(pts, true);
      g.lineStyle(3, 0x1c120c, 1).strokePoints(pts, true, true);
    };
    for (const k of [0.4, w - 0.4]) {
      const a = gridToScreen(x + k, CONVOY_BOTTOM + 0.5, DECK);
      const b = gridToScreen(x + k, y + 0.2, hi);
      g.lineStyle(4, 0xd8c08a, 1).lineBetween(a.x, a.y, b.x, b.y);
    }
    face(
      [
        gridToScreen(x, y + h, hi),
        gridToScreen(x + w, y + h, hi),
        gridToScreen(x + w, y + h, lo),
        gridToScreen(x, y + h, lo),
      ],
      0x4a3423,
    );
    face(
      [
        gridToScreen(x + w, y, hi),
        gridToScreen(x + w, y + h, hi),
        gridToScreen(x + w, y + h, lo),
        gridToScreen(x + w, y, lo),
      ],
      0x35241a,
    );
    face(
      [
        gridToScreen(x, y, hi),
        gridToScreen(x + w, y, hi),
        gridToScreen(x + w, y + h, hi),
        gridToScreen(x, y + h, hi),
      ],
      0x7a5a3a,
    );
    face(
      [gridToScreen(x, y, hi), gridToScreen(x, y + h, hi), gridToScreen(x - 0.9, y + h / 2, hi)],
      0x8fd0e8,
    );
    for (const k of [0.55, w - 0.55]) wheel(g, x + k, y + h + 0.05, 0.4, 0);
  }

  /** Places où la Guêpe peut aller ; `hot` : celle que l'on survole. */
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
    this.drawParked(state);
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
      // Une aile immense, d'est en ouest.
      const from = gridToScreen(X1 * 0.7, -2, 0);
      const to = gridToScreen(X0 - 10, 18, 0);
      g.fillStyle(0x0a1420, 0.55);
      g.fillPoints(
        [
          { x: -520, y: 0 },
          { x: -120, y: -210 },
          { x: 190, y: -330 },
          { x: 90, y: -40 },
          { x: 560, y: 10 },
          { x: 90, y: 50 },
          { x: 190, y: 330 },
          { x: -120, y: 210 },
        ],
        true,
      );
      g.setPosition(from.x, from.y);
      this.scene.tweens.add({
        targets: g,
        x: to.x,
        y: to.y,
        duration: 2200,
        ease: 'Sine.easeInOut',
        onComplete: done,
      });
      return;
    }
    const p = at ? gridToScreen(at.x, at.y, 0) : { x: 0, y: 0 };
    if (id === 'ver') {
      // Le dos sort du sel, plaque après plaque, et y replonge.
      const rise = { k: 0 };
      this.scene.tweens.add({
        targets: rise,
        k: 1,
        duration: 650,
        yoyo: true,
        hold: 350,
        ease: 'Back.easeOut',
        onUpdate: () => {
          g.clear();
          g.fillStyle(0xf0e6d0, 0.7).fillEllipse(p.x, p.y + 24, 380 * rise.k, 90 * rise.k);
          const spine = Array.from({ length: 27 }, (_, i) => {
            const a = (i / 26) * Math.PI;
            return {
              x: p.x - Math.cos(a) * 165,
              y: p.y + 24 - Math.sin(a) * 200 * rise.k,
              r: 34 + 16 * Math.sin(a),
            };
          });
          g.fillStyle(0x1d130f, 1);
          for (const q of spine) g.fillCircle(q.x, q.y, q.r + 6);
          g.fillStyle(0xa87f68, 1);
          for (const q of spine) g.fillCircle(q.x, q.y, q.r);
          g.fillStyle(0xd8b79a, 0.55);
          for (const q of spine) g.fillCircle(q.x - 5, q.y - q.r * 0.42, q.r * 0.5);
          // Les anneaux, et le sel qui colle encore.
          g.lineStyle(4, 0x4a3026, 0.75);
          spine.forEach((q, i) => {
            if (i % 3 !== 1) return;
            const a = (i / 26) * Math.PI;
            const [nx, ny] = [-Math.cos(a), -Math.sin(a)];
            g.lineBetween(q.x - nx * q.r, q.y - ny * q.r, q.x + nx * q.r, q.y + ny * q.r);
          });
        },
        onComplete: done,
      });
      return;
    }
    // Berthe : une patte descend, pince, et remonte.
    const leg = { k: 0 };
    this.scene.tweens.add({
      targets: leg,
      k: 1,
      duration: 520,
      yoyo: true,
      hold: 260,
      ease: 'Cubic.easeIn',
      onUpdate: () => {
        const y = p.y - 60 - 900 * (1 - leg.k);
        g.clear();
        g.lineStyle(26, 0x1a1512, 1).lineBetween(p.x + 60, y - 1200, p.x, y);
        g.lineStyle(16, 0xb8a98f, 1).lineBetween(p.x + 60, y - 1200, p.x, y);
        for (const dx of [-54, 0, 50]) {
          g.lineStyle(20, 0x1a1512, 1).lineBetween(p.x, y, p.x + dx, y + 62);
          g.lineStyle(11, 0xb8a98f, 1).lineBetween(p.x, y, p.x + dx, y + 62);
        }
      },
      onComplete: done,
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

/** Roue vue de trois quarts : un cercle dans le plan du flanc. */
function wheel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
  turn: number,
): void {
  const ring = (k: number): XY[] =>
    Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2;
      return gridToScreen(x + Math.cos(a) * r * k, y, r + Math.sin(a) * r * k);
    });
  g.fillStyle(0x120c09, 1).fillPoints(ring(1), true);
  g.fillStyle(0x4a3423, 1).fillPoints(ring(0.8), true);
  g.lineStyle(3, 0xb98d45, 0.9);
  const hub = gridToScreen(x, y, r);
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * Math.PI * 2;
    const p = gridToScreen(x + Math.cos(a) * r * 0.76, y, r - Math.sin(a) * r * 0.76);
    g.lineBetween(hub.x, hub.y, p.x, p.y);
  }
  g.fillStyle(0xd9b36a, 1).fillCircle(hub.x, hub.y, 3.5);
}

/** Le bras du mangonneau, au milieu de son char. */
function mangonel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  whole: boolean,
  phase: number,
): void {
  const foot = gridToScreen(x + 1.5, y + 1, DECK + 1);
  const tip = whole
    ? gridToScreen(x + 3.1, y + 1, DECK + 4.4 + Math.sin(phase * 0.6) * 0.08)
    : gridToScreen(x + 3.4, y + 1.6, DECK + 0.6);
  for (const dy of [0.6, 1.4]) {
    const a = gridToScreen(x + 0.9, y + dy, DECK);
    const b = gridToScreen(x + 2.1, y + dy, DECK);
    const top = gridToScreen(x + 1.5, y + dy, DECK + 2.6);
    g.lineStyle(8, 0x1c120c, 1).strokePoints([a, top, b], false);
    g.lineStyle(4, 0x7a5a3a, 1).strokePoints([a, top, b], false);
  }
  g.lineStyle(10, 0x1c120c, 1).lineBetween(foot.x, foot.y, tip.x, tip.y);
  g.lineStyle(5, 0x9a7448, 1).lineBetween(foot.x, foot.y, tip.x, tip.y);
  if (!whole) return;
  g.fillStyle(0x24150d, 1).fillCircle(tip.x, tip.y, 13);
  g.fillStyle(0xff8a3c, 0.75 + 0.2 * Math.sin(phase)).fillCircle(tip.x, tip.y - 2, 8);
}

/** Le tremplin, planche relevée au bord ; le harpon, sur son pied. */
function gearOn(
  g: Phaser.GameObjects.Graphics,
  gear: 'ramp' | 'harpoon',
  x: number,
  y: number,
  w: number,
): void {
  if (gear === 'ramp') {
    const y1 = y + 3.4;
    const quad = [
      gridToScreen(x + w - 3.2, y1 - 1, DECK),
      gridToScreen(x + w - 1.8, y1 - 1, DECK),
      gridToScreen(x + w - 1.8, y1 + 0.5, DECK + 1.1),
      gridToScreen(x + w - 3.2, y1 + 0.5, DECK + 1.1),
    ];
    g.fillStyle(0xb98d45, 1).fillPoints(quad, true);
    g.lineStyle(3, 0x2a1a10, 1).strokePoints(quad, true, true);
    return;
  }
  const foot = gridToScreen(x + w - 1.4, y + 3.3, DECK);
  const top = gridToScreen(x + w - 1.4, y + 3.3, DECK + 1.6);
  const tip = gridToScreen(x + w - 0.6, y + 4.6, DECK + 1.9);
  g.lineStyle(7, 0x1c120c, 1).lineBetween(foot.x, foot.y, top.x, top.y);
  g.lineStyle(9, 0x1c120c, 1).lineBetween(top.x, top.y, tip.x, tip.y);
  g.lineStyle(4, 0xd8cdb8, 1).lineBetween(top.x, top.y, tip.x, tip.y);
}

/** Le Bélier : des plaques de fer et trois éperons sur le flanc. */
function ramPlates(g: Phaser.GameObjects.Graphics, x: number, side: number, w: number): void {
  const plate = [
    gridToScreen(x - 0.5, side, DECK),
    gridToScreen(x + w - 0.5, side, DECK),
    gridToScreen(x + w - 0.5, side, 0.55),
    gridToScreen(x - 0.5, side, 0.55),
  ];
  g.fillStyle(0x15100c, 1).fillPoints(plate, true);
  g.fillStyle(0x6f747c, 1).fillPoints(
    plate.map((p, i) => ({ x: p.x, y: p.y + (i < 2 ? 3 : -3) })),
    true,
  );
  for (let i = 0; i < 3; i++) {
    const at = x + 0.6 + (i * (w - 1.8)) / 2;
    const a = gridToScreen(at - 0.35, side, 1.3);
    const b = gridToScreen(at + 0.35, side, 0.75);
    const tip = gridToScreen(at, side + 0.75, 0.95);
    g.fillStyle(0x15100c, 1).fillTriangle(a.x - 2, a.y - 3, b.x + 2, b.y + 3, tip.x, tip.y + 4);
    g.fillStyle(0xc8bfae, 1).fillTriangle(a.x, a.y, b.x, b.y, tip.x, tip.y);
  }
}

/** Barbelés : des pieux penchés vers la route, et du fil entre eux. */
function wire(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  for (const [edge, out] of [
    [y - 0.45, -0.45],
    [y + h - 0.55, 0.45],
  ] as const) {
    const feet: XY[] = [];
    const tips: XY[] = [];
    for (let k = 0; k <= w * 2; k++) {
      feet.push(gridToScreen(x - 0.4 + k * 0.5 - 0.05, edge, DECK));
      tips.push(gridToScreen(x - 0.4 + k * 0.5 + 0.05, edge + out, DECK + 0.75));
    }
    feet.forEach((a, k) => {
      const b = tips[k];
      if (!b) return;
      g.lineStyle(5, 0x15100c, 1).lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(2.5, 0xa9845a, 1).lineBetween(a.x, a.y, b.x, b.y);
    });
    for (const t of [0.45, 0.85]) {
      const line = feet.map((a, k) => {
        const b = tips[k] ?? a;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + (k % 2 ? 3 : -1) };
      });
      g.lineStyle(1.5, 0xc9ccd2, 0.95).strokePoints(line, false);
    }
  }
}

/** Éperon des chars, et miroir de la Chaire. */
function prow(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  h: number,
  mirror: boolean,
  metal = 0xc8bfae,
): void {
  const mid = y + h / 2 - 0.5;
  const tip = gridToScreen(x - 1.5, mid, 1.1);
  const a = gridToScreen(x - 0.5, mid - 0.5, 1.7);
  const b = gridToScreen(x - 0.5, mid + 0.5, 0.9);
  g.fillStyle(0x15100d, 1).fillPoints([tip, a, b], true);
  g.fillStyle(metal, 1).fillTriangle(tip.x, tip.y, a.x, a.y + 4, b.x, b.y - 5);
  if (!mirror) return;
  const m = gridToScreen(x + 4.2, mid, 5);
  g.fillStyle(0x2a1a10, 1).fillCircle(m.x, m.y, 27);
  g.fillStyle(0xf3d68c, 1).fillCircle(m.x, m.y, 23);
  g.fillStyle(0xfff6d8, 0.9).fillCircle(m.x - 6, m.y - 6, 9);
}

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
  make('route-rocher', 80, 70, (c) => {
    c.fillStyle = 'rgba(18,11,9,0.5)';
    c.beginPath();
    c.ellipse(44, 58, 34, 10, 0, 0, 7);
    c.fill();
    const poly = (pts: number[][], color: string): void => {
      c.fillStyle = color;
      c.beginPath();
      pts.forEach(([x = 0, y = 0], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fill();
    };
    poly(
      [
        [10, 58],
        [18, 24],
        [36, 8],
        [58, 20],
        [70, 58],
      ],
      '#5d4136',
    );
    poly(
      [
        [10, 58],
        [18, 24],
        [36, 8],
        [40, 30],
        [32, 58],
      ],
      '#a2704a',
    );
    poly(
      [
        [36, 8],
        [58, 20],
        [40, 30],
      ],
      '#c89460',
    );
  });
  make('route-os', 70, 60, (c) => {
    c.strokeStyle = '#d8c7a6';
    c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      c.lineWidth = 5 - i * 0.6;
      c.beginPath();
      c.arc(14 + i * 14, 54, 26 - i * 4, Math.PI * 1.05, Math.PI * 1.75);
      c.stroke();
    }
  });
  make('route-touffe', 40, 34, (c) => {
    c.strokeStyle = '#7a6a3c';
    c.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.moveTo(20, 32);
      c.quadraticCurveTo(14 + i * 2, 18, 4 + i * 5.4, 4 + (i % 3) * 5);
      c.stroke();
    }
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
