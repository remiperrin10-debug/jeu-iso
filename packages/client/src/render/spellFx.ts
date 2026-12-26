/**
 * Habillage, étape 4 : effets de sorts, d'invocations et de coups. Uniquement de l'affichage : le
 * moteur dit quel sort est lancé et sur qui, ce fichier choisit les images et les mouvements.
 */
import Phaser from 'phaser';
import type { SoundName } from '../audio/catalog.ts';
import type { PlayOptions } from '../audio/engine.ts';
import type { EffectName } from './art.ts';

/** Point d'effet : pieds de la créature (ou centre de la case) à l'écran, et profondeur. */
export interface FxPoint {
  x: number;
  y: number;
  depth: number;
}

export interface CastFx {
  spellId: string;
  /** Type de dégâts du sort, s'il en a. */
  damage?: string | undefined;
  targeting: string;
  /** Lanceur, ou null s'il est hors de vue. */
  from: FxPoint | null;
  targets: FxPoint[];
  /** Cases de la zone visibles par le joueur. */
  cells: FxPoint[];
  /** Sans bruit : l'appelant a le sien (huile, rocher de catapulte). */
  silent?: boolean;
}

interface Theme {
  /** Éclat principal. */
  burst: EffectName;
  color: number;
  /** Lumière ajoutée (faux : image opaque, pour les ombres et les matières). */
  glow: boolean;
  /** Seconde image, sous la première. */
  under?: EffectName;
  /** Bruit de l'impact, et celui des grandes zones s'il est différent. */
  sound: SoundName;
  big?: SoundName;
}

const THEMES = {
  fire: {
    burst: 'feu',
    color: 0xff8a30,
    glow: true,
    under: 'fumee',
    sound: 'sort-feu',
    big: 'sort-feu-gros',
  },
  cold: { burst: 'glace', color: 0xa8e4ff, glow: true, sound: 'sort-glace' },
  electricity: {
    burst: 'foudre',
    color: 0x86b8ff,
    glow: true,
    sound: 'sort-foudre',
    big: 'sort-foudre-gros',
  },
  acid: { burst: 'acide', color: 0x9be83a, glow: true, sound: 'sort-acide' },
  holy: { burst: 'lumiere', color: 0xffdf8a, glow: true, sound: 'sort-sacre' },
  arcane: { burst: 'arcane', color: 0xb98cff, glow: true, sound: 'sort-arcane' },
  shadow: { burst: 'ombres', color: 0x9a58e0, glow: false, sound: 'sort-ombre' },
  sonic: { burst: 'onde', color: 0xcfe6ff, glow: true, sound: 'sort-onde' },
  nature: { burst: 'lianes', color: 0x9fd86a, glow: false, sound: 'sort-nature' },
  claw: { burst: 'griffes', color: 0xff6a5a, glow: true, sound: 'sort-griffes' },
  rock: { burst: 'roches', color: 0xb8a88c, glow: false, sound: 'sort-roche' },
} as const satisfies Record<string, Theme>;
type ThemeName = keyof typeof THEMES;

const BY_DAMAGE: Readonly<Record<string, ThemeName>> = {
  fire: 'fire',
  cold: 'cold',
  electricity: 'electricity',
  acid: 'acid',
  vitality: 'holy',
  spirit: 'holy',
  void: 'shadow',
  force: 'arcane',
  mental: 'arcane',
  sonic: 'sonic',
  slashing: 'claw',
  bludgeoning: 'rock',
  piercing: 'claw',
  poison: 'acid',
};

type Style = 'missile' | 'touch' | 'blast' | 'spray' | 'aura' | 'wave' | 'arc' | 'sky' | 'beam';

/** Sorts dont l'effet ne se déduit pas du type de dégâts ou du ciblage. */
const SPECIAL: Readonly<Record<string, { theme?: ThemeName; style?: Style }>> = {
  bless: { theme: 'holy' },
  sleep: { theme: 'arcane' },
  grease: { theme: 'acid' },
  electricArc: { style: 'arc' },
  light: { theme: 'holy' },
  shield: { theme: 'arcane' },
  stabilize: { theme: 'holy' },
  healersBlessing: { theme: 'holy' },
  tangleVine: { theme: 'nature' },
  mysticArmor: { theme: 'arcane' },
  grimTendrils: { style: 'spray' },
  spiderSting: { theme: 'acid' },
  fear: { theme: 'shadow', style: 'touch' },
  slow: { theme: 'arcane', style: 'touch' },
  scrambleBody: { theme: 'nature', style: 'touch' },
  daze: { style: 'touch' },
  frostbite: { style: 'touch' },
  vitalityLash: { style: 'touch' },
  voidWarp: { style: 'touch' },
  guidance: { theme: 'holy' },
  command: { theme: 'sonic', style: 'touch' },
  enfeeble: { theme: 'shadow' },
  dizzyingColors: { theme: 'arcane' },
  thunderstrike: { style: 'sky' },
  tempestSurge: { style: 'sky' },
  layOnHands: { theme: 'holy' },
  spiritShields: { theme: 'holy' },
  sanctuary: { theme: 'holy' },
  heroism: { theme: 'holy' },
  haste: { theme: 'electricity' },
  runicWeapon: { theme: 'arcane' },
  blur: { theme: 'shadow' },
  invisibility: { theme: 'shadow' },
  blindness: { theme: 'shadow', style: 'touch' },
  lightningBolt: { style: 'beam' },
  darkness: { theme: 'shadow' },
  dispelMagic: { theme: 'arcane', style: 'blast' },
  courageousAnthem: { theme: 'holy' },
  flurryOfClaws: { style: 'touch' },
  mist: { theme: 'sonic', style: 'blast' },
  web: { theme: 'nature', style: 'blast' },
  wallOfThorns: { theme: 'nature', style: 'blast' },
  wallOfFire: { style: 'blast' },
  wallOfStone: { theme: 'rock', style: 'blast' },
  floatingFlame: { style: 'blast' },
  earthbind: { theme: 'rock', style: 'touch' },
  paralyze: { theme: 'arcane', style: 'touch' },
  confusion: { theme: 'arcane', style: 'touch' },
  fly: { theme: 'sonic' },
  translocate: { theme: 'arcane', style: 'aura' },
  mountainResilience: { theme: 'rock' },
  weaponStorm: { theme: 'claw' },
  toxicCloud: { style: 'blast' },
  impalingSpike: { theme: 'rock', style: 'touch' },
  invokeSpirits: { theme: 'shadow', style: 'blast' },
  dirgeOfDoom: { theme: 'shadow' },
  spiralOfHorrors: { theme: 'shadow' },
  shiftingForm: { theme: 'nature' },
};

/** Bienfaits qui rendent des PV : le son d'un soin, pas celui d'une bénédiction. */
const HEALING = new Set(['heal', 'layOnHands', 'soothe', 'stabilize', 'healersBlessing']);

/** Force du tremblement de l'écran (0 : aucun). */
const SHAKE: Readonly<Record<string, number>> = {
  fireball: 0.012,
  lightningBolt: 0.009,
  thunderstrike: 0.008,
  tempestSurge: 0.006,
  noiseBlast: 0.009,
  breatheFire: 0.005,
  causticBlast: 0.003,
  wallOfStone: 0.01,
  howlingBlizzard: 0.01,
  wallOfFire: 0.007,
  impalingSpike: 0.008,
  weaponStorm: 0.006,
};

const RAINBOW = [0xff5a5a, 0xffb03a, 0xfff25a, 0x5aff7a, 0x5ac8ff, 0xc07aff] as const;
const ADD = Phaser.BlendModes.ADD;
const DOT = 'fx-point';
/** Au-dessus du décor et des pions, sous les textes flottants. */
const TOP = 1_400_000;
/** Cercles au sol : au-dessus des deux rangées de cases placées devant, sinon elles les coupent. */
const GROUND = 205;
/** Milieu du corps, au-dessus des pieds. */
const CHEST = 34;

function styleOf(fx: CastFx): Style {
  const own = SPECIAL[fx.spellId]?.style;
  if (own) return own;
  switch (fx.targeting) {
    case 'cone':
    case 'line':
      return 'spray';
    case 'burst2x2':
    case 'burst':
    case 'point':
      return 'blast';
    case 'emanation':
      return 'wave';
    case 'enemy':
      return 'missile';
    default:
      return 'aura';
  }
}

const mid = (p: FxPoint): FxPoint => ({ ...p, y: p.y - CHEST });

export class SpellFx {
  private readonly scene: Phaser.Scene;
  private readonly calm: boolean;
  /** Joue un bruit à cet endroit de l'écran (branché par la scène). */
  private readonly play: (sound: SoundName, at: FxPoint, o?: PlayOptions) => void;
  /** Sort en cours sans bruit (voir CastFx.silent). */
  private hush = false;

  constructor(
    scene: Phaser.Scene,
    play: (sound: SoundName, at: FxPoint, o?: PlayOptions) => void = () => undefined,
  ) {
    this.scene = scene;
    this.play = play;
    this.calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!scene.textures.exists(DOT)) {
      const t = scene.textures.createCanvas(DOT, 32, 32);
      const ctx = t?.getContext();
      if (t && ctx) {
        const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.35, 'rgba(255,255,255,.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 32, 32);
        t.refresh();
      }
    }
  }

  // -------------------------------------------------------------------------
  // Briques

  private say(sound: SoundName, at: FxPoint, o: PlayOptions = {}): void {
    if (!this.hush) this.play(sound, at, o);
  }

  private after(ms: number, fn: () => void): void {
    if (ms <= 0) fn();
    else this.scene.time.delayedCall(ms, fn);
  }

  private shake(force: number, ms: number): void {
    if (force > 0 && !this.calm) this.scene.cameras.main.shake(ms, force);
  }

  /** Image qui éclate puis s'efface. `size` : largeur finale en pixels au zoom 1. */
  private pop(
    name: EffectName,
    p: FxPoint,
    size: number,
    ms: number,
    o: { glow?: boolean; alpha?: number; spin?: number; tint?: number; from?: number } = {},
  ): void {
    const key = `fx-${name}`;
    if (!this.scene.textures.exists(key)) return;
    const img = this.scene.add.image(p.x, p.y, key).setDepth(p.depth);
    if (o.glow ?? true) img.setBlendMode(ADD);
    if (o.tint !== undefined) img.setTint(o.tint);
    const k = size / img.width;
    img.setScale(k * (o.from ?? 0.25)).setAlpha(0);
    const alpha = o.alpha ?? 1;
    this.scene.tweens.add({ targets: img, alpha, duration: ms * 0.18 });
    this.scene.tweens.add({ targets: img, scale: k, duration: ms * 0.55, ease: 'Cubic.easeOut' });
    if (o.spin)
      this.scene.tweens.add({ targets: img, rotation: o.spin, duration: ms, ease: 'Sine.easeOut' });
    this.scene.tweens.add({
      targets: img,
      alpha: 0,
      delay: ms * 0.5,
      duration: ms * 0.5,
      onComplete: () => img.destroy(),
    });
  }

  /** Cercle de runes couché au sol, qui tourne. */
  private circle(name: EffectName, p: FxPoint, size: number, ms: number): void {
    const key = `fx-${name}`;
    if (!this.scene.textures.exists(key)) return;
    const img = this.scene.add.image(0, 0, key).setBlendMode(ADD);
    const box = this.scene.add.container(p.x, p.y, [img]).setDepth(p.depth + GROUND);
    const k = size / img.width;
    // Le conteneur est aplati, l'image tourne dedans : le cercle reste couché.
    box.setScale(k * 0.4, k * 0.2).setAlpha(0);
    this.scene.tweens.add({ targets: img, rotation: 1.4, duration: ms });
    this.scene.tweens.add({
      targets: box,
      alpha: 0.85,
      scaleX: k,
      scaleY: k * 0.5,
      duration: Math.min(320, ms * 0.35),
      ease: 'Back.easeOut',
    });
    this.scene.tweens.add({
      targets: box,
      alpha: 0,
      delay: ms * 0.65,
      duration: ms * 0.35,
      onComplete: () => box.destroy(),
    });
  }

  /** Gerbe d'étincelles. */
  private sparks(
    p: FxPoint,
    color: number,
    count: number,
    o: {
      speed?: number;
      life?: number;
      gravity?: number;
      size?: number;
      rise?: boolean;
      spread?: number;
      glow?: boolean;
    } = {},
  ): void {
    const speed = o.speed ?? 130;
    const life = o.life ?? 650;
    const spread = o.spread ?? 4;
    const e = this.scene.add.particles(p.x, p.y, DOT, {
      x: { min: -spread, max: spread },
      y: { min: -spread / 2, max: spread / 2 },
      speed: { min: speed * 0.25, max: speed },
      angle: o.rise ? { min: 255, max: 285 } : { min: 0, max: 360 },
      gravityY: o.gravity ?? (o.rise ? 0 : 160),
      lifespan: { min: life * 0.5, max: life },
      scale: { start: o.size ?? 0.4, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: color,
      blendMode: (o.glow ?? true) ? 'ADD' : 'NORMAL',
      emitting: false,
    });
    e.setDepth(p.depth + 1);
    e.explode(count);
    this.after(life + 80, () => e.destroy());
  }

  /** Lueur ronde brève (éclaire la scène). */
  flare(p: FxPoint, color: number, size: number, ms: number, alpha = 0.6): void {
    const img = this.scene.add
      .image(p.x, p.y, DOT)
      .setBlendMode(ADD)
      .setTint(color)
      .setDepth(p.depth)
      .setScale(size / 32, size / 48)
      .setAlpha(alpha);
    this.scene.tweens.add({
      targets: img,
      alpha: 0,
      duration: ms,
      ease: 'Quad.easeOut',
      onComplete: () => img.destroy(),
    });
  }

  /** Éclair brisé entre deux points, redessiné plusieurs fois. */
  private bolt(a: FxPoint, b: FxPoint, color: number, ms: number, width = 3): void {
    const g = this.scene.add.graphics().setBlendMode(ADD).setDepth(TOP);
    const draw = (): void => {
      g.clear();
      for (let strand = 0; strand < 3; strand++) {
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const n = Math.max(4, Math.round(len / 16));
        const amp = strand === 0 ? 7 : 14;
        const nx = -(b.y - a.y) / (len || 1);
        const ny = (b.x - a.x) / (len || 1);
        const pts = Array.from({ length: n + 1 }, (_, i) => {
          const t = i / n;
          const j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 2 * amp;
          return new Phaser.Math.Vector2(
            a.x + (b.x - a.x) * t + nx * j,
            a.y + (b.y - a.y) * t + ny * j,
          );
        });
        if (strand === 0) g.lineStyle(width * 4, color, 0.18).strokePoints(pts);
        g.lineStyle(strand === 0 ? width : 1.2, color, strand === 0 ? 0.9 : 0.55).strokePoints(pts);
        if (strand === 0) g.lineStyle(width * 0.4, 0xffffff, 1).strokePoints(pts);
      }
    };
    draw();
    const timer = this.scene.time.addEvent({ delay: 55, loop: true, callback: draw });
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      delay: ms * 0.6,
      duration: ms * 0.4,
      onComplete: () => {
        timer.remove();
        g.destroy();
      },
    });
  }

  /** Projectile avec sa traînée ; appelle `hit` à l'arrivée. */
  private missile(
    a: FxPoint,
    b: FxPoint,
    t: Theme,
    ms: number,
    size: number,
    arc: number,
    hit: () => void,
  ): void {
    this.say('trait', a);
    const core = this.scene.add
      .image(a.x, a.y, `fx-${t.burst}`)
      .setDepth(TOP)
      .setBlendMode(t.glow ? ADD : Phaser.BlendModes.NORMAL);
    core.setScale(size / core.width);
    const halo = this.scene.add
      .image(a.x, a.y, DOT)
      .setDepth(TOP - 1)
      .setBlendMode(ADD)
      .setTint(t.color)
      .setScale((size * 1.7) / 32);
    const trail = this.scene.add.particles(0, 0, DOT, {
      speed: { min: 4, max: 26 },
      lifespan: { min: 180, max: 420 },
      scale: { start: size / 70, end: 0 },
      alpha: { start: 0.8, end: 0 },
      tint: t.color,
      blendMode: 'ADD',
      frequency: 12,
      quantity: 2,
    });
    trail.setDepth(TOP - 2);
    const at = { t: 0 };
    this.scene.tweens.add({
      targets: at,
      t: 1,
      duration: ms,
      ease: 'Sine.easeIn',
      onUpdate: () => {
        const x = a.x + (b.x - a.x) * at.t;
        const y = a.y + (b.y - a.y) * at.t - Math.sin(at.t * Math.PI) * arc;
        core.setPosition(x, y).setRotation(at.t * 7);
        halo.setPosition(x, y);
        trail.setParticleSpeed(4, 26);
        trail.setPosition(x, y);
      },
      onComplete: () => {
        core.destroy();
        halo.destroy();
        trail.stop();
        this.after(450, () => trail.destroy());
        hit();
      },
    });
  }

  /** Impact sur une créature. */
  private impact(p: FxPoint, t: Theme, size = 84): void {
    this.say(t.sound, p);
    const at = { ...mid(p), depth: p.depth + 3 };
    if (t.under)
      this.pop(t.under, { ...at, y: at.y - 14 }, size * 1.2, 1100, { glow: false, alpha: 0.5 });
    // Les ombres et les lianes sortent du sol ; les autres éclatent sur le corps.
    const low = t.burst === 'lianes';
    if (low) size *= 1.35;
    this.pop(t.burst, low ? { ...at, y: p.y - size * 0.36 } : at, size, t.glow ? 700 : 1000, {
      glow: t.glow,
      spin: low || t.burst === 'onde' || t.burst === 'griffes' ? 0 : 0.5,
    });
    this.flare(at, t.color, size * 2, 420, 0.28);
    this.sparks(at, t.color, 18);
  }

  /** Bienfait : cercle au sol, lumière qui monte. */
  private aura(p: FxPoint, t: Theme, heals = false): void {
    this.say(heals ? 'soin' : 'bienfait', p);
    const holy = t.burst === 'lumiere';
    this.circle(holy ? 'cercle-sacre' : 'cercle-arcane', p, 96, 1300);
    this.flare(mid(p), t.color, 130, 900, 0.45);
    this.pop(t.burst, { ...mid(p), depth: p.depth + 2 }, 88, 900, {
      glow: t.glow,
      alpha: t.glow ? 0.65 : 0.55,
      spin: 0.6,
    });
    for (let i = 0; i < 4; i++)
      this.after(i * 130, () =>
        this.sparks({ ...p, y: p.y - 4, depth: p.depth + 2 }, t.color, 7, {
          rise: true,
          speed: 85,
          life: 1000,
          spread: 22,
          size: 0.3,
        }),
      );
  }

  /** Explosion de zone. */
  private blast(p: FxPoint, t: Theme, width: number, cells: FxPoint[]): void {
    this.say(t.big ?? t.sound, p, t.big ? {} : { rate: 0.85 });
    const at = { ...p, y: p.y - width * 0.12, depth: TOP };
    this.flare(at, t.color, width * 1.6, 600, 0.4);
    this.pop('onde', { ...p, depth: TOP - 10 }, width * 1.2, 700, {
      tint: t.color,
      alpha: 0.55,
    });
    this.pop(t.burst, at, width, t.glow ? 900 : 1300, { glow: t.glow, spin: 0.35 });
    this.sparks(at, t.color, Math.min(70, 20 + Math.round(width / 5)), {
      speed: 90 + width * 0.8,
      life: 1000,
      size: 0.5,
    });
    if (t.under)
      this.after(180, () => {
        for (let i = 0; i < 3; i++)
          this.pop(
            'fumee',
            {
              ...at,
              x: at.x + (i - 1) * width * 0.24,
              y: at.y - 20 - (i % 2) * 24,
              depth: TOP - 5,
            },
            width * 0.6,
            1500,
            { glow: false, alpha: 0.55, spin: 0.4 },
          );
      });
    if (t.burst === 'feu')
      for (const c of pick(cells, 14)) this.after(120 + Math.random() * 260, () => this.fire(c));
  }

  private fire(p: FxPoint): void {
    this.pop('flamme', { ...p, y: p.y - 18, depth: p.depth + 2 }, 54, 900, { from: 0.5 });
  }

  // -------------------------------------------------------------------------
  // Effets complets

  /** Joue un sort ; renvoie la durée avant que ses conséquences s'affichent, en ms. */
  cast(fx: CastFx): number {
    const special = SPECIAL[fx.spellId];
    const theme: Theme = THEMES[special?.theme ?? BY_DAMAGE[fx.damage ?? ''] ?? 'arcane'];
    const style = styleOf(fx);
    const { from, targets, cells } = fx;
    this.hush = !!fx.silent;
    const heals = HEALING.has(fx.spellId);
    // Incantation : cercle sous le lanceur, lueur dans ses mains.
    let t0 = 0;
    if (from) {
      const holy = theme.burst === 'lumiere';
      const dark = theme.burst === 'ombres';
      this.circle(holy ? 'cercle-sacre' : dark ? 'cercle-mort' : 'cercle-arcane', from, 84, 900);
      if (fx.spellId !== 'breath')
        this.say(holy ? 'incante-sacre' : dark ? 'incante-ombre' : 'incante-arcane', from);
      this.flare(mid(from), theme.color, 90, 500, 0.5);
      this.sparks({ ...from, depth: from.depth + 2 }, theme.color, 10, {
        rise: true,
        speed: 90,
        life: 700,
        spread: 18,
        size: 0.26,
      });
      t0 = 380;
    }
    const force = SHAKE[fx.spellId] ?? 0;
    const center = middle(cells);
    switch (style) {
      case 'missile': {
        if (targets.length === 0) return 650;
        if (!from) {
          targets.forEach((p) => this.impact(p, theme));
          return 450;
        }
        let longest = 0;
        targets.forEach((p, i) => {
          const a = mid(from);
          const b = mid(p);
          const ms = Phaser.Math.Clamp(Math.hypot(b.x - a.x, b.y - a.y) * 1.3, 160, 620);
          const barrage = fx.spellId === 'forceBarrage';
          const wait = t0 + i * (barrage ? 90 : 140);
          longest = Math.max(longest, wait + ms);
          // Barrage : un trait par projectile, ou un éventail si une seule cible est donnée.
          const shots = barrage && targets.length === 1 ? 3 : 1;
          for (let k = 0; k < shots; k++)
            this.after(wait + k * 90, () =>
              this.missile(a, b, theme, ms, barrage ? 24 : 34, 10 + (barrage ? i : k) * 26, () =>
                this.impact(p, theme, barrage ? 58 : 84),
              ),
            );
        });
        return longest + 160;
      }
      case 'arc': {
        this.after(t0, () => {
          let a = from ? mid(from) : null;
          for (const p of targets) {
            const b = mid(p);
            if (a) this.bolt(a, b, theme.color, 520);
            this.impact(p, theme);
            a = b;
          }
        });
        return t0 + 380;
      }
      case 'sky': {
        this.after(t0, () => {
          for (const p of targets) {
            this.bolt({ ...p, x: p.x + 40, y: p.y - 460 }, p, theme.color, 620, 5);
            this.impact(p, theme, 110);
            if (theme.big) this.say(theme.big, p);
            this.pop('onde', { ...p, depth: p.depth + GROUND }, 170, 700, { tint: theme.color });
          }
          if (targets.length > 0) this.shake(force, 320);
        });
        return t0 + 420;
      }
      case 'beam': {
        this.after(t0, () => {
          const far = from ? farthest(cells, from) : null;
          if (from && far) {
            this.bolt(mid(from), { ...far, y: far.y - 20 }, theme.color, 760, 6);
            this.bolt(mid(from), { ...far, y: far.y - 12 }, theme.color, 620, 3);
          }
          for (const p of targets) this.impact(p, theme);
          const o = from ?? targets[0];
          if (o) this.say(theme.big ?? theme.sound, o);
          this.shake(force, 380);
        });
        return t0 + 450;
      }
      case 'touch': {
        this.after(t0, () => targets.forEach((p) => this.impact(p, theme, 96)));
        return t0 + 300;
      }
      case 'spray': {
        // Vague qui part du lanceur et gagne les cases l'une après l'autre.
        const o = from ?? cells[0];
        let last = 0;
        if (o)
          for (const p of cells) {
            const d = Math.hypot(p.x - o.x, (p.y - o.y) * 2);
            const wait = t0 + d * 2.1;
            last = Math.max(last, wait);
            this.after(wait, () => {
              if (theme.burst === 'feu') this.fire(p);
              else if (fx.spellId === 'dizzyingColors')
                this.pop('onde', { ...p, y: p.y - 10, depth: p.depth + GROUND }, 96, 900, {
                  tint: RAINBOW[Math.floor(Math.random() * RAINBOW.length)] ?? 0xffffff,
                });
              else
                this.pop(
                  theme.burst,
                  { ...p, y: p.y - 16, depth: p.depth + 2 },
                  66,
                  theme.glow ? 650 : 950,
                  { glow: theme.glow, spin: 0.5, alpha: 0.85 },
                );
              this.sparks({ ...p, y: p.y - 14, depth: p.depth + 2 }, theme.color, 5, { speed: 80 });
            });
          }
        if (o)
          this.after(t0, () => {
            this.flare(mid(o), theme.color, 220, 600, 0.6);
            this.say(theme.burst === 'feu' ? 'sort-feu-souffle' : theme.sound, o);
          });
        this.after(t0 + 120, () => this.shake(force, 380));
        return Math.max(last, t0) + 220;
      }
      case 'blast': {
        if (!center) return 650;
        const width = Phaser.Math.Clamp(spanOf(cells) * 1.05, 120, 560);
        const boom = (): void => {
          this.blast(center, theme, width, cells);
          this.shake(force, 450);
        };
        if (fx.targeting === 'burst' && fx.damage === 'fire' && from) {
          const a = mid(from);
          const ms = Phaser.Math.Clamp(Math.hypot(center.x - a.x, center.y - a.y), 260, 700);
          this.after(t0, () => this.missile(a, center, theme, ms, 38, 40, boom));
          return t0 + ms + 260;
        }
        this.after(t0, boom);
        return t0 + 300;
      }
      case 'wave': {
        const o = from ?? center;
        if (!o) return 650;
        this.after(t0 * 0.5, () => {
          if (theme.sound === 'sort-onde') this.say('sort-onde', o);
          for (let i = 0; i < 2; i++)
            this.after(i * 220, () =>
              this.pop('onde', { ...o, depth: TOP - 10 }, i ? 300 : 420, 1000, {
                tint: theme.color,
                from: 0.1,
              }),
            );
        });
        this.after(t0, () => targets.forEach((p) => this.aura(p, theme, heals)));
        return t0 + 500;
      }
      default: {
        const on = targets.length > 0 ? targets : from ? [from] : [];
        this.after(from ? 200 : 0, () => on.forEach((p) => this.aura(p, theme, heals)));
        return 700;
      }
    }
  }

  /** Arrivée d'une créature convoquée ; son pion apparaît au bout de `return` ms. */
  summon(p: FxPoint, kind: 'undead' | 'animal' | 'elemental'): number {
    const color = kind === 'undead' ? 0x6fe08a : kind === 'animal' ? 0xffdf8a : 0x7ac0ff;
    const ring: EffectName =
      kind === 'undead' ? 'cercle-mort' : kind === 'animal' ? 'cercle-sacre' : 'cercle-arcane';
    this.circle(ring, p, 150, 1900);
    this.play(
      kind === 'undead'
        ? 'convocation-mort'
        : kind === 'animal'
          ? 'convocation-bete'
          : 'convocation-element',
      p,
    );
    for (let i = 0; i < 6; i++)
      this.after(i * 110, () =>
        this.sparks({ ...p, depth: p.depth + 2 }, color, 9, {
          rise: true,
          speed: 130,
          life: 900,
          spread: 30,
          size: 0.34,
        }),
      );
    this.after(520, () => {
      this.flare(mid(p), color, 220, 700, 0.8);
      if (kind === 'animal')
        this.pop('lianes', { ...p, y: p.y - 26, depth: p.depth + 3 }, 86, 1000, { glow: false });
      if (kind === 'undead')
        this.pop('ombres', { ...mid(p), depth: p.depth + 3 }, 110, 1000, {
          glow: false,
          tint: 0x9fffb8,
          spin: 0.6,
        });
      if (kind === 'elemental')
        this.pop('arcane', { ...mid(p), depth: p.depth + 3 }, 120, 900, { tint: color, spin: 1.2 });
      this.puff(p, 1);
    });
    return 560;
  }

  /** Nuage de fumée : créature qui disparaît, ouvrage qui s'effondre. */
  puff(p: FxPoint, scale = 1): void {
    for (let i = 0; i < 3; i++)
      this.pop(
        'fumee',
        { x: p.x + (i - 1) * 14 * scale, y: p.y - 20 - (i % 2) * 12, depth: p.depth + 4 },
        70 * scale,
        1000,
        { glow: false, alpha: 0.7, spin: 0.5, from: 0.5 },
      );
  }

  /** Coup d'arme qui porte : sang, éclats d'os ou de bois. */
  hit(p: FxPoint, matter: 'blood' | 'bone' | 'wood', critical: boolean): void {
    const at = { ...mid(p), depth: p.depth + 3 };
    if (critical) {
      this.pop('griffes', at, 92, 520, { from: 0.6 });
      this.shake(0.003, 160);
    }
    if (matter === 'wood') {
      this.pop('roches', { ...at, y: at.y + 14 }, critical ? 90 : 66, 700, {
        glow: false,
        tint: 0xc8a070,
      });
      return;
    }
    const color = matter === 'blood' ? 0xa01818 : 0xd8d0b8;
    this.sparks(at, color, critical ? 26 : 14, {
      glow: false,
      speed: critical ? 170 : 120,
      gravity: 420,
      life: 560,
      size: 0.3,
    });
  }

  /** Flèche, carreau ou pierre lancée ; renvoie la durée du vol. */
  shot(a: FxPoint, b: FxPoint): number {
    const p = mid(a);
    const q = mid(b);
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const ms = Phaser.Math.Clamp(len * 0.9, 120, 420);
    const g = this.scene.add.graphics().setDepth(TOP);
    g.lineStyle(2, 0x6b4a2a, 1).lineBetween(-13, 0, 9, 0);
    g.fillStyle(0xd0d4da, 1).fillTriangle(9, -3, 9, 3, 16, 0);
    g.fillStyle(0xe8e0d0, 1).fillTriangle(-15, -3, -15, 3, -8, 0);
    const at = { t: 0 };
    const lift = Math.min(34, len * 0.09);
    const place = (): void => {
      const slope = -Math.cos(at.t * Math.PI) * Math.PI * lift;
      g.setPosition(
        p.x + (q.x - p.x) * at.t,
        p.y + (q.y - p.y) * at.t - Math.sin(at.t * Math.PI) * lift,
      ).setRotation(Math.atan2(q.y - p.y + slope, q.x - p.x));
    };
    place();
    this.scene.tweens.add({
      targets: at,
      t: 1,
      duration: ms,
      onUpdate: place,
      onComplete: () => g.destroy(),
    });
    return ms;
  }

  /** Soin sans sort (potion, premiers secours). */
  mend(p: FxPoint): void {
    this.flare(mid(p), 0x9fffa0, 110, 700, 0.45);
    this.sparks({ ...p, depth: p.depth + 2 }, 0x9fffa0, 14, {
      rise: true,
      speed: 85,
      life: 900,
      spread: 18,
      size: 0.3,
    });
  }
}

/** Centre d'une zone, à la profondeur de sa case la plus proche. */
function middle(cells: readonly FxPoint[]): FxPoint | null {
  if (cells.length === 0) return null;
  const n = cells.length;
  return {
    x: cells.reduce((s, c) => s + c.x, 0) / n,
    y: cells.reduce((s, c) => s + c.y, 0) / n,
    depth: Math.max(...cells.map((c) => c.depth)),
  };
}

/** Largeur à l'écran d'une zone. */
function spanOf(cells: readonly FxPoint[]): number {
  const xs = cells.map((c) => c.x);
  return Math.max(...xs) - Math.min(...xs) + 64;
}

function farthest(cells: readonly FxPoint[], o: FxPoint): FxPoint | null {
  let best: FxPoint | null = null;
  let d = -1;
  for (const c of cells) {
    const k = Math.hypot(c.x - o.x, c.y - o.y);
    if (k > d) {
      d = k;
      best = c;
    }
  }
  return best;
}

function pick<T>(list: readonly T[], n: number): T[] {
  return [...list].sort(() => Math.random() - 0.5).slice(0, n);
}
