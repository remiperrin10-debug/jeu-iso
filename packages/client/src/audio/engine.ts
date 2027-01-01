/**
 * Son du jeu. Les bruitages sont courts : téléchargés d'avance, décodés au premier usage. La
 * musique est lue au fil de l'eau, une ambiance à la fois, avec un fondu quand elle change. Les
 * navigateurs n'autorisent le son qu'après un premier geste (clic, touche) : tout attend ce moment.
 */
import { onSettings, settings } from '../settings.ts';
import { ALL_FILES, filesOf, type SoundName } from './catalog.ts';
import { PLAYLISTS, type Mood, type TrackId } from './tracks.ts';

export interface PlayOptions {
  /** 0 à 1 (1 par défaut). */
  volume?: number;
  /** −1 à gauche, 1 à droite. */
  pan?: number;
  /** Attente avant le son, en secondes. */
  delay?: number;
  /** Vitesse de lecture : au-dessus de 1, plus aigu. */
  rate?: number;
  /** Baisse la musique le temps du son (cor de vague, montée de niveau…). */
  duck?: boolean;
}

/** Une musique en cours : son lecteur et son volume. */
interface Deck {
  id: TrackId;
  el: HTMLAudioElement;
  gain: GainNode;
}

/** Sons joués en même temps au plus : au-delà, les suivants sont ignorés. */
const MAX_VOICES = 16;
/** Un même son ne se répète pas avant ce délai (zones, tours accélérés). */
const GAP_MS = 60;
/** Fondu de la musique qui part et de celle qui arrive, en secondes, selon l'ambiance d'arrivée. */
const FADE: Readonly<Record<Mood, readonly [number, number]>> = {
  menu: [2.5, 1.5],
  calme: [3.5, 4],
  palabre: [2, 2],
  noir: [2, 2.5],
  coeur: [2.5, 3],
  combat: [1.2, 1.5],
  boss: [1, 1],
  victoire: [0.8, 0.1],
  defaite: [1.2, 1],
};
/** Silence entre deux morceaux : l'ambiance calme respire, le combat enchaîne. */
const PAUSE_MS: Readonly<Record<Mood, number>> = {
  menu: 2000,
  calme: 7000,
  palabre: 3000,
  noir: 3000,
  coeur: 4000,
  combat: 400,
  boss: 400,
  victoire: 0,
  defaite: 0,
};

/** Curseur de 0 à 1 vers un volume : le carré suit mieux l'oreille. */
const level = (slider: number): number => slider * slider;

class Sound {
  private ctx: AudioContext | null = null;
  private fx: GainNode | null = null;
  private mouth: GainNode | null = null;
  /** Celui qui parle en ce moment : une voix à la fois. */
  private speaking: AudioBufferSourceNode | null = null;
  private music: GainNode | null = null;
  private duck: GainNode | null = null;
  private readonly bytes = new Map<string, Promise<ArrayBuffer | null>>();
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private readonly last = new Map<string, { at: number; k: number }>();
  private voices = 0;
  private mood: Mood | null = null;
  get current(): Mood | null {
    return this.mood;
  }
  private deck: Deck | null = null;
  /** Musique calme mise en pause par un combat : elle reprend où elle en était. */
  private waiting: Deck | null = null;
  private readonly played = new Map<Mood, TrackId>();
  private timer = 0;
  /** Morceau écouté depuis les réglages : il remplace l'ambiance tant qu'il joue. */
  private trial: Deck | null = null;
  private readonly trialListeners = new Set<() => void>();

  constructor() {
    const wake = (): void => this.wake();
    for (const type of ['pointerdown', 'keydown', 'touchend'])
      window.addEventListener(type, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.onVisibility());
    onSettings(() => this.applySettings());
  }

  // -------------------------------------------------------------------------
  // Mise en route

  /** Premier geste du joueur : le son peut démarrer. */
  private wake(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    // Filet de sécurité : plusieurs gros coups ensemble ne saturent pas.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(ctx.destination);
    this.fx = ctx.createGain();
    this.fx.connect(limiter);
    this.mouth = ctx.createGain();
    this.mouth.connect(limiter);
    this.duck = ctx.createGain();
    this.duck.connect(limiter);
    this.music = ctx.createGain();
    this.music.connect(this.duck);
    this.ctx = ctx;
    this.levels();
    this.startMood(null);
    // Le reste du téléchargement attend que la page soit au calme.
    window.setTimeout(() => void this.fetchAll(), 1500);
  }

  private async fetchAll(): Promise<void> {
    const todo = [...ALL_FILES];
    const worker = async (): Promise<void> => {
      for (let f = todo.shift(); f; f = todo.shift()) await this.load(f);
    };
    await Promise.all([worker(), worker(), worker()]);
  }

  private load(file: string): Promise<ArrayBuffer | null> {
    let p = this.bytes.get(file);
    if (!p) {
      p = fetch(`sons/${file}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
      this.bytes.set(file, p);
    }
    return p;
  }

  private decode(file: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(file);
    if (!p) {
      const ctx = this.ctx;
      p = this.load(file)
        .then((b) => (b && ctx ? ctx.decodeAudioData(b.slice(0)) : null))
        .catch(() => null);
      this.buffers.set(file, p);
      // Réseau coupé : on réessaiera au prochain usage.
      void p.then((b) => {
        if (b) return;
        this.buffers.delete(file);
        this.bytes.delete(file);
      });
    }
    return p;
  }

  /** Musique coupée : rien ne se télécharge. */
  private get muted(): boolean {
    const s = settings();
    return s.mute || s.music <= 0;
  }

  private levels(): void {
    const s = settings();
    const t = this.ctx?.currentTime ?? 0;
    this.fx?.gain.setTargetAtTime(s.mute ? 0 : level(s.effects), t, 0.03);
    this.mouth?.gain.setTargetAtTime(s.mute ? 0 : level(s.voices), t, 0.03);
    this.music?.gain.setTargetAtTime(s.mute ? 0 : level(s.music), t, 0.08);
  }

  private applySettings(): void {
    if (!this.ctx) return;
    this.levels();
    const { skipped } = settings();
    if (this.waiting && skipped.includes(this.waiting.id)) {
      this.drop(this.waiting);
      this.waiting = null;
    }
    const d = this.deck;
    if (d && this.muted) d.el.pause();
    // Un morceau que le joueur vient d'écarter s'arrête, un autre prend sa place.
    else if (d && skipped.includes(d.id)) this.startMood(null);
    else if (d?.el.paused && !this.trial && !document.hidden)
      void d.el.play().catch(() => undefined);
    else if (!d && !this.timer) this.startMood(null);
  }

  private onVisibility(): void {
    if (!this.ctx) return;
    if (document.hidden) {
      this.deck?.el.pause();
      this.trial?.el.pause();
      void this.ctx.suspend();
    } else {
      void this.ctx.resume();
      const d = this.trial ?? (this.muted ? null : this.deck);
      if (d) void d.el.play().catch(() => undefined);
    }
  }

  // -------------------------------------------------------------------------
  // Bruitages

  play(name: SoundName, o: PlayOptions = {}): void {
    const { ctx, fx } = this;
    const s = settings();
    if (!ctx || !fx || s.mute || s.effects <= 0 || document.hidden) return;
    const now = performance.now() + (o.delay ?? 0) * 1000;
    const seen = this.last.get(name);
    if (seen && Math.abs(now - seen.at) < GAP_MS) return;
    const files = filesOf(name);
    let k = Math.floor(Math.random() * files.length);
    if (files.length > 1 && seen?.k === k) k = (k + 1) % files.length;
    this.last.set(name, { at: now, k });
    const file = files[k];
    if (!file) return;
    const start = ctx.currentTime + (o.delay ?? 0);
    void this.decode(file).then((buffer) => {
      if (!buffer || this.voices >= MAX_VOICES) return;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      // Un léger écart de hauteur : deux coups de suite ne sonnent jamais pareil.
      src.playbackRate.value = (o.rate ?? 1) * (files.length > 1 ? 0.96 + Math.random() * 0.08 : 1);
      const gain = ctx.createGain();
      gain.gain.value = o.volume ?? 1;
      src.connect(gain);
      if (o.pan) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.max(-1, Math.min(1, o.pan));
        gain.connect(pan).connect(fx);
      } else gain.connect(fx);
      this.voices++;
      src.onended = () => {
        this.voices--;
        gain.disconnect();
      };
      src.start(Math.max(ctx.currentTime, start));
      if (o.duck) this.lower(Math.max(ctx.currentTime, start), buffer.duration);
    });
  }

  /**
   * Une voix (public/voix). Une seule à la fois : un cri attend son tour et se perd ; `first` coupe
   * celle qui parle (un dialogue). Rend faux si rien ne sera dit.
   */
  speak(id: string, first = false): boolean {
    const { ctx, mouth } = this;
    const s = settings();
    if (this.speaking && !first) return false;
    if (!ctx || !mouth || s.mute || s.voices <= 0 || document.hidden) return true;
    this.hushVoice();
    const src = ctx.createBufferSource();
    this.speaking = src;
    void this.decode(`../voix/${id}`).then((buffer) => {
      if (this.speaking !== src) return;
      if (!buffer) {
        this.speaking = null;
        return;
      }
      src.buffer = buffer;
      src.connect(mouth);
      src.onended = () => {
        if (this.speaking !== src) return;
        this.speaking = null;
        this.converse(this.toSay);
      };
      src.start();
      this.lower(ctx.currentTime, buffer.duration);
    });
    return true;
  }
  /** Plusieurs voix, l'une après l'autre (un dialogue à deux). */
  converse(ids: readonly string[]): void {
    const [id, ...rest] = ids;
    if (!id || !this.speak(id, true)) return;
    this.toSay = rest;
  }
  private toSay: readonly string[] = [];
  /** Coupe la voix en cours, et celles qui attendent. */
  hushVoice(): void {
    this.toSay = [];
    const src = this.speaking;
    this.speaking = null;
    try {
      if (src?.buffer) src.stop();
    } catch {
      /* pas encore partie */
    }
  }

  /** Silence complet de la musique pendant `s` secondes (mort d'un boss). */
  hush(s: number): void {
    const g = this.duck?.gain;
    const { ctx } = this;
    if (!g || !ctx) return;
    const at = ctx.currentTime;
    g.cancelScheduledValues(at);
    g.setTargetAtTime(0, at, 0.05);
    g.setTargetAtTime(1, at + s, 0.8);
  }

  /** Musique en retrait pendant `s` secondes. */
  private lower(at: number, s: number): void {
    const g = this.duck?.gain;
    if (!g) return;
    g.cancelScheduledValues(at);
    g.setTargetAtTime(0.3, at, 0.08);
    g.setTargetAtTime(1, at + s * 0.7, 0.5);
  }

  // -------------------------------------------------------------------------
  // Musique

  /** Ambiance tranquille à reprendre après la musique de fin de run. */
  private rest: Mood = 'calme';

  /** Change d'ambiance ; la même ambiance continue sans coupure. */
  setMood(mood: Mood): void {
    if (mood === this.mood) return;
    // Le morceau de fin de run va jusqu'au bout avant le retour au calme.
    const quiet = mood === 'calme' || mood === 'menu';
    if (quiet) this.rest = mood;
    if (quiet && (this.mood === 'victoire' || this.mood === 'defaite') && this.deck) return;
    const before = this.mood;
    this.mood = mood;
    if (this.ctx) this.startMood(before);
  }

  private startMood(before: Mood | null): void {
    const { mood, ctx } = this;
    window.clearTimeout(this.timer);
    this.timer = 0;
    if (mood === 'menu') this.played.delete(mood);
    if (!mood || !ctx || this.trial || (this.muted && !this.deck)) return;
    const [out, into] = FADE[mood];
    const old = this.deck;
    this.deck = null;
    if (old) {
      this.fade(old, 0, out);
      const keep = before === 'calme' && mood !== 'calme' && !settings().skipped.includes(old.id);
      if (keep) {
        if (this.waiting) this.drop(this.waiting);
        this.waiting = old;
      }
      window.setTimeout(
        () => {
          if (keep) {
            if (this.waiting === old) old.el.pause();
          } else this.drop(old);
        },
        out * 1000 + 100,
      );
    }
    if (mood === 'calme' && this.waiting) {
      const d = this.waiting;
      this.waiting = null;
      this.deck = d;
      this.fade(d, 1, into);
      if (!document.hidden) void d.el.play().catch(() => undefined);
      return;
    }
    this.next(into);
  }

  /** Morceau suivant de l'ambiance : au hasard sans rejouer le dernier ; dans l'ordre aux menus. */
  private next(fadeIn: number): void {
    const { mood } = this;
    if (!mood || this.muted) return;
    const list = PLAYLISTS[mood].filter((id) => !settings().skipped.includes(id));
    const last = this.played.get(mood);
    const pool = list.length > 1 ? list.filter((id) => id !== last) : list;
    const id =
      mood === 'menu'
        ? list[(list.findIndex((x) => x === last) + 1) % list.length]
        : pool[Math.floor(Math.random() * pool.length)];
    if (!id) return;
    this.played.set(mood, id);
    const d = this.open(id);
    if (!d) return;
    this.deck = d;
    this.fade(d, 1, fadeIn);
    d.el.onended = () => {
      this.drop(d);
      if (this.waiting === d) this.waiting = null;
      if (this.deck !== d) return;
      this.deck = null;
      if (this.mood === 'victoire' || this.mood === 'defaite') {
        this.mood = this.rest;
        this.startMood(null);
        return;
      }
      const wait = PAUSE_MS[this.mood ?? 'calme'];
      this.timer = window.setTimeout(() => {
        this.timer = 0;
        this.next(0.4);
      }, wait);
    };
    if (!document.hidden) void d.el.play().catch(() => undefined);
  }

  private open(id: TrackId): Deck | null {
    const { ctx, music } = this;
    if (!ctx || !music) return null;
    const el = new Audio(`sons/musique/${id}.mp3`);
    el.preload = 'auto';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(el).connect(gain).connect(music);
    return { id, el, gain };
  }

  private fade(d: Deck, to: number, s: number): void {
    const t = this.ctx?.currentTime ?? 0;
    d.gain.gain.cancelScheduledValues(t);
    d.gain.gain.setValueAtTime(d.gain.gain.value, t);
    d.gain.gain.linearRampToValueAtTime(to, t + s);
  }

  private drop(d: Deck): void {
    d.el.onended = null;
    d.el.pause();
    d.el.removeAttribute('src');
    d.el.load();
    d.gain.disconnect();
  }

  // -------------------------------------------------------------------------
  // Écoute depuis les réglages

  /** Morceau en cours d'écoute, ou null. */
  get trying(): TrackId | null {
    return this.trial?.id ?? null;
  }

  onTrial(listener: () => void): () => void {
    this.trialListeners.add(listener);
    return () => this.trialListeners.delete(listener);
  }

  /** Écoute un morceau à la place de l'ambiance ; null : retour à l'ambiance. */
  listen(id: TrackId | null): void {
    if (this.trial) this.drop(this.trial);
    this.trial = null;
    if (id && this.ctx) {
      window.clearTimeout(this.timer);
      this.timer = 0;
      if (this.deck) this.drop(this.deck);
      this.deck = null;
      const d = this.open(id);
      this.trial = d;
      if (d) {
        this.fade(d, 1, 0.1);
        d.el.onended = () => this.listen(null);
        void d.el.play().catch(() => undefined);
      }
    } else this.startMood(null);
    for (const l of this.trialListeners) l();
  }
}

export const sound = new Sound();
