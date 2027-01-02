/**
 * La fenêtre de dialogue (demande de Rémi, 01/01/2027), à la manière des vieux jeux de rôle : en bas, son
 * propre fond, un visage à gauche, le texte qui arrive mot à mot, puis des réponses en rouge, numérotées.
 * Aventures, palabres, butins et bilan passent par elle. En combat elle se fait petite : le dé y roule,
 * et l'on y suit les coups. Sa taille se règle à la souris, une pour chaque usage.
 */
import type { Concept } from './concepts.ts';
import { concept, conceptOf } from './concepts.ts';
import { roll20 } from './dice20.ts';
import type { Roll20 } from './dice20.ts';
import { button, h } from './dom.ts';
import { isPaused } from './pause.ts';
import { sound } from '../audio/engine.ts';
import { voiceFor } from '../audio/voices.ts';

export type Tone = 'sees' | 'story' | 'ok' | 'ko' | 'chose' | 'title' | 'note' | 'xp';
export interface TalkLine {
  text: string;
  tone?: Tone;
  /** Dite une fois dans ce lieu, elle ne se redit pas. */
  id?: string;
  /** Une notion, devant la phrase. */
  icon?: Concept;
  /** Qui parle : son nom précède la phrase. */
  who?: string;
  /** Ce qui en sort : une icône et quelques mots chacun. */
  gains?: readonly (readonly [string, boolean])[];
}
export interface TalkWho {
  id: string;
  name: string;
  img: HTMLElement | null;
  pct: number;
  title: string;
}
export interface TalkOption {
  label: string;
  /** « Diplomatie » : devant la réponse, avec les chances de qui parle. */
  skill?: string;
  who?: readonly TalkWho[];
  cost?: readonly (readonly [Concept, string])[];
  /** Ce qui est en jeu, sans dire ni combien, ni dans quel sens. */
  stakes?: readonly Concept[];
  /** « grâce à Isolde Vair ». */
  thanks?: string;
  icon?: HTMLElement | null;
  /** En dessous, en clair (butins). */
  note?: string;
  why?: string | null;
  /** Continuer : pas une réponse, une simple flèche. */
  next?: boolean;
  pick: (who?: string) => void;
}
export interface TalkScene {
  /** Un même lieu, une même histoire : le fil reste ; sinon il s'efface. */
  group: string;
  /** Ce moment précis : la même clé ne se redit pas. */
  key: string;
  title?: string;
  face?: HTMLElement | null;
  name?: string;
  lines: readonly TalkLine[];
  options: readonly TalkOption[];
  purse?: HTMLElement | null;
  /** Un tableau derrière la fenêtre, tant que dure la scène (adresse de l'image). */
  back?: string;
}

/** Entre deux mots (ms) ; une fin de phrase respire. */
const WORD_MS = 34;
const STOP_MS = 150;
const KEEP = 70;
const SIZE_KEY = 'jeuIso.fenetre';
type Kind = 'talk' | 'fight';
type Size = readonly [number, number];
const DEFAULTS: Readonly<Record<Kind, Size>> = { talk: [900, 310], fight: [560, 138] };
const LEAST: Readonly<Record<Kind, Size>> = { talk: [420, 190], fight: [340, 104] };

function sizes(): Record<Kind, Size> {
  const ok = (v: unknown, d: Size): Size =>
    Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && n > 80)
      ? (v as unknown as Size)
      : d;
  try {
    const x = JSON.parse(localStorage.getItem(SIZE_KEY) ?? '{}') as Partial<Record<Kind, Size>>;
    return { talk: ok(x.talk, DEFAULTS.talk), fight: ok(x.fight, DEFAULTS.fight) };
  } catch {
    return { ...DEFAULTS };
  }
}

/** Pas de signe seul en début de ligne. */
const tied = (text: string): string =>
  text.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

export class TalkBox {
  private readonly face = h('div', { class: 'tk-face' });
  private readonly name = h('div', { class: 'tk-name' });
  private readonly log = h('div', { class: 'tk-log', 'aria-live': 'polite' });
  private readonly list = h('div', { class: 'tk-options' });
  private readonly body = h('div', { class: 'tk-body' }, this.log, this.list);
  private readonly purse = h('div', { class: 'tk-purse' });
  /** Le tableau derrière la fenêtre : à poser juste avant elle dans la page. */
  readonly back = h('div', { class: 'tk-back', 'aria-hidden': 'true' });
  private backNow = '';
  readonly el: HTMLElement;
  private readonly size = sizes();
  private kind: Kind = 'talk';
  private group = '';
  private readonly said = new Set<string>();
  private key = '';
  private timer = 0;
  private choices: readonly TalkOption[] = [];
  /** Le texte est entièrement là, les réponses aussi. */
  private ready = true;
  private die: Roll20 | null = null;
  private quiet = 0;

  constructor() {
    const grip = (side: 'left' | 'right' | 'top'): HTMLElement => {
      const g = h('div', { class: `tk-grip ${side}`, title: 'Tirer pour changer la taille' });
      g.addEventListener('pointerdown', (e) => this.pull(e, side));
      // En combat, la fenêtre au repos laisse passer les clics ; son bord la réveille.
      g.addEventListener('pointerenter', () => this.rest());
      g.addEventListener('dblclick', () => this.resize(DEFAULTS[this.kind]));
      return g;
    };
    this.el = h(
      'section',
      { class: 'tk hidden', role: 'log', 'aria-label': 'Dialogue' },
      h('div', { class: 'tk-left' }, this.face, this.name),
      this.body,
      this.purse,
      grip('top'),
      grip('left'),
      grip('right'),
    );
    this.el.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('button, .tk-grip')) return;
      this.hasten();
    });
    window.addEventListener('keydown', (e) => this.onKey(e), true);
  }

  get open(): boolean {
    return this.key !== '';
  }

  // --- Taille ----------------------------------------------------------------------------------

  private resize(to: Size): void {
    const least = LEAST[this.kind];
    const w = Math.max(least[0], Math.min(window.innerWidth - 24, to[0]));
    const t = Math.max(least[1], Math.min(window.innerHeight * 0.72, to[1]));
    this.size[this.kind] = [Math.round(w), Math.round(t)];
    this.fit();
    try {
      localStorage.setItem(SIZE_KEY, JSON.stringify(this.size));
    } catch {
      /* stockage indisponible */
    }
  }
  private fit(): void {
    const [w, t] = this.size[this.kind];
    this.el.style.setProperty('--tk-w', `${w}px`);
    this.el.style.setProperty('--tk-h', `${t}px`);
  }
  private pull(e: PointerEvent, side: 'left' | 'right' | 'top'): void {
    e.preventDefault();
    const [w, t] = [this.el.offsetWidth, this.el.offsetHeight];
    const move = (m: PointerEvent): void => {
      // La fenêtre reste centrée : un bord tiré de 10 en gagne 20.
      const dx =
        side === 'top' ? 0 : (side === 'left' ? e.clientX - m.clientX : m.clientX - e.clientX) * 2;
      this.el.style.removeProperty('--tk-need');
      this.resize([w + dx, t + (e.clientY - m.clientY)]);
      this.down();
    };
    const end = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
  }
  private as(kind: Kind): void {
    this.kind = kind;
    this.el.style.removeProperty('--tk-need');
    this.el.classList.toggle('fight', kind === 'fight');
    this.fit();
  }

  // --- Texte -----------------------------------------------------------------------------------

  private down(): void {
    this.body.scrollTop = this.body.scrollHeight;
  }

  /** Ce qui vient d'être dit et toutes les réponses tiennent à l'écran : la fenêtre monte s'il le faut. */
  private grow(): void {
    this.el.style.removeProperty('--tk-need');
    const first = this.log.querySelector('.tk-line:not(.past)');
    if (!first) return;
    const need = this.list.getBoundingClientRect().bottom - first.getBoundingClientRect().top;
    const spare = this.el.offsetHeight - this.body.clientHeight;
    this.el.style.setProperty('--tk-need', `${Math.ceil(need + spare + 8)}px`);
  }

  /** Une ligne, mot à mot ; rend le moment où elle est finie. */
  private write(l: TalkLine, from: number): number {
    const tone = l.tone ?? 'story';
    let at = from;
    const words = (text: string): HTMLElement[] =>
      tied(text)
        .split(/[ \n\t]+/)
        .map((w) => {
          const el = h('span', { style: `animation-delay:${Math.round(at)}ms` }, `${w} `);
          at += WORD_MS + Math.min(40, w.length * 3) + (/[.!?…:»]$/.test(w) ? STOP_MS : 0);
          return el;
        });
    const typed = tone === 'sees' || tone === 'story' || tone === 'ok' || tone === 'ko';
    const p = h(
      'p',
      { class: `tk-line ${tone}` },
      l.icon ? concept(l.icon) : null,
      l.who ? h('b', {}, `${l.who}\u00a0: `) : null,
      ...(typed ? words(l.text) : [tied(l.text)]),
    );
    if (l.gains?.length) {
      const row = h(
        'span',
        { class: 'tk-gains', style: typed ? `animation-delay:${Math.round(at)}ms` : '' },
        ...l.gains.map(([t, good]) => {
          const c = conceptOf(t);
          const el = concept(c, t, good ? 'up' : 'down');
          if (c === 'xp') el.classList.add('xp');
          return el;
        }),
      );
      p.append(row);
      at += 120;
    }
    this.log.append(p);
    while (this.log.childElementCount > KEEP) this.log.firstElementChild?.remove();
    return at;
  }

  /** Tout de suite : le texte finit d'arriver, ou le dé se pose. */
  private hasten(): void {
    this.die?.skip();
    if (this.ready) return;
    window.clearTimeout(this.timer);
    this.log.classList.add('all');
    this.offer();
  }

  // --- Réponses --------------------------------------------------------------------------------

  private offer(): void {
    this.ready = true;
    const many = this.choices.some((o) => !o.next);
    let n = 0;
    this.list.replaceChildren(
      ...this.choices.map((o) => {
        if (o.next)
          return h(
            'div',
            { class: 'tk-next' },
            button(o.label, () => this.take(o), { primary: !many }),
          );
        n++;
        const who = [...(o.who ?? [])].sort((a, b) => b.pct - a.pct);
        const best = who[0];
        const off = !!o.why;
        return h(
          'div',
          { class: `tk-option${off ? ' off' : ''}` },
          h(
            'button',
            {
              type: 'button',
              class: 'tk-pick',
              disabled: off,
              title: o.why ?? best?.title ?? '',
              onclick: () => this.take(o, best?.id),
            },
            h('i', {}, `${n}.`),
            o.icon ?? null,
            h(
              'span',
              {},
              o.skill && best ? h('em', {}, `[${o.skill}, ${best.pct} %] `) : null,
              o.label,
              o.thanks ? h('small', { class: 'tk-thanks' }, ` (${o.thanks})`) : null,
              o.why ? h('small', { class: 'tk-why' }, ` ${o.why}`) : null,
              o.note ? h('small', { class: 'tk-note' }, o.note) : null,
            ),
          ),
          o.cost?.length || o.stakes?.length
            ? h(
                'span',
                { class: 'tk-stakes' },
                ...(o.cost ?? []).map(([c, t]) => concept(c, t, 'down')),
                ...(o.stakes ?? []).map((c) => concept(c)),
              )
            : null,
          // Un autre que le meilleur peut s'y essayer.
          who.length > 1 && !off
            ? h(
                'span',
                { class: 'tk-who' },
                ...who.map((x) =>
                  h(
                    'button',
                    {
                      type: 'button',
                      title: `${x.name} : ${x.title}`,
                      onclick: () => this.take(o, x.id),
                    },
                    x.img,
                    h('small', {}, `${x.pct} %`),
                  ),
                ),
              )
            : null,
        );
      }),
    );
    this.grow();
    this.down();
  }

  private take(o: TalkOption, who?: string): void {
    if (o.why) return sound.play('ui-refus');
    if (!o.next) this.say({ text: o.label, tone: 'chose' });
    this.list.replaceChildren();
    this.choices = [];
    sound.play('ui-clic');
    o.pick(who);
  }

  private onKey(e: KeyboardEvent): void {
    if (this.el.classList.contains('hidden') || e.repeat || e.ctrlKey || e.metaKey) return;
    if (e.target instanceof HTMLInputElement || isPaused()) return;
    if (!this.open) return;
    const stop = (): void => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (!this.ready) {
        stop();
        return this.hasten();
      }
      const only = this.choices.find((o) => o.next);
      if (!only || this.choices.length > 1) return;
      stop();
      return this.take(only);
    }
    const n = Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] ?? 0);
    if (!n) return;
    const o = this.choices.filter((x) => !x.next)[n - 1];
    if (!o) return;
    stop();
    if (!this.ready) return this.hasten();
    this.take(o, [...(o.who ?? [])].sort((a, b) => b.pct - a.pct)[0]?.id);
  }

  // --- Ce que l'on montre ----------------------------------------------------------------------

  private clear(group: string): void {
    if (group === this.group) return;
    this.group = group;
    this.said.clear();
    this.log.replaceChildren();
  }

  /** Le tableau de fond : il vient doucement, et s'en va de même. */
  private paint(url: string | undefined): void {
    if ((url ?? '') === this.backNow) return;
    this.backNow = url ?? '';
    if (url) {
      this.back.style.setProperty('--tk-img', `url('${url}')`);
      // Les lieux sont peints avec leur horizon au milieu ; les fonds de menu, avec leur sujet en bas.
      this.back.style.setProperty('--tk-pos', url.includes('/lieu-') ? '42%' : 'bottom');
    }
    this.back.classList.toggle('on', !!url);
  }

  /** Une scène : ses lignes nouvelles, puis ses réponses. Null : la fenêtre se ferme. */
  show(scene: TalkScene | null): void {
    if (!scene) {
      if (!this.key) return;
      this.key = '';
      this.choices = [];
      this.list.replaceChildren();
      window.clearTimeout(this.timer);
      if (this.kind === 'talk') this.el.classList.add('hidden');
      this.paint(undefined);
      return;
    }
    this.el.classList.remove('hidden', 'calm');
    this.paint(scene.back);
    if (scene.key === this.key) return;
    this.as('talk');
    this.clear(scene.group);
    this.key = scene.key;
    this.choices = scene.options;
    this.list.replaceChildren();
    window.clearTimeout(this.timer);
    // Ce qui est déjà dit ne se retape pas.
    this.log.classList.remove('all');
    for (const p of this.log.children) p.classList.add('past');
    if (scene.title) this.write({ text: scene.title, tone: 'title' }, 0);
    this.face.replaceChildren(...(scene.face ? [scene.face] : []));
    this.name.textContent = scene.name ?? '';
    this.el.classList.toggle('faceless', !scene.face);
    this.purse.replaceChildren(...(scene.purse ? [scene.purse] : []));
    let at = 120;
    const fresh = scene.lines.filter((l) => !l.id || !this.said.has(l.id));
    for (const l of fresh) {
      if (l.id) this.said.add(l.id);
      at = this.write(l, at) + 180;
    }
    if (fresh.some((l) => l.gains?.some(([t]) => /XP/.test(t))))
      window.setTimeout(() => sound.play('xp'), Math.min(at, 1400));
    // Ceux qui parlent ont une voix, pour leur première phrase.
    const voices = fresh.flatMap((l) => (l.who ? (voiceFor(l.text)?.id ?? []) : []));
    if (voices.length > 0) sound.converse(voices);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.ready = false;
    this.down();
    if (still || at <= 120) return this.hasten();
    // Le texte suit le regard : on descend avec lui.
    const follow = window.setInterval(() => {
      if (this.ready) window.clearInterval(follow);
      else this.down();
    }, 240);
    this.timer = window.setTimeout(() => this.offer(), at);
  }

  /** Une ligne de plus, sans attendre (bilan d'un choix, coups d'un combat). */
  say(l: TalkLine): void {
    this.write(l, 0);
    this.down();
  }

  // --- En combat -------------------------------------------------------------------------------

  fight(on: boolean, id = 'combat'): void {
    if (on) {
      if (this.key) this.show(null);
      const fresh = this.group !== id;
      this.clear(id);
      this.as('fight');
      this.purse.replaceChildren();
      this.list.replaceChildren();
      if (fresh) this.face.replaceChildren();
      this.name.textContent = '';
      this.el.classList.remove('hidden', 'faceless');
      this.el.classList.toggle('vide', this.log.childElementCount === 0);
      if (fresh) this.rest();
      return;
    }
    if (this.kind !== 'fight') return;
    window.clearTimeout(this.quiet);
    this.el.classList.remove('vide', 'calm');
    this.el.classList.add('hidden');
    this.kind = 'talk';
  }
  /** Rien de neuf depuis un moment : elle s'efface à moitié. */
  private rest(): void {
    window.clearTimeout(this.quiet);
    if (this.kind !== 'fight') return;
    this.el.classList.remove('calm');
    this.quiet = window.setTimeout(() => {
      if (this.kind === 'fight') this.el.classList.add('calm');
    }, 4500);
  }
  blow(l: TalkLine): void {
    if (this.kind !== 'fight') return;
    this.el.classList.remove('vide');
    this.rest();
    this.say(l);
  }

  /** Le dé roule ici ; le verdict ne vient qu'une fois qu'il est posé. */
  roll(
    r: { natural: number; who: string; what: string; sum: string; verdict: string; tone: string },
    ms: number,
    done: () => void,
  ): void {
    this.el.classList.remove('vide');
    this.rest();
    const verdict = h('b', { class: `tk-verdict ${r.tone}` }, '…');
    const line = h(
      'p',
      { class: 'tk-line roll' },
      h('b', {}, `${r.who} : `),
      `${r.what} `,
      verdict,
    );
    this.log.append(line);
    while (this.log.childElementCount > KEEP) this.log.firstElementChild?.remove();
    this.down();
    if (ms > 500) sound.play('de-roule');
    const size = Math.max(70, Math.min(150, this.el.offsetHeight - 22));
    this.die = roll20(
      r.natural,
      size,
      ms,
      () => {
        this.die = null;
        sound.play(r.natural === 20 ? 'de-vingt' : r.natural === 1 ? 'de-un' : 'de-pose');
        verdict.textContent = `${r.sum}, ${r.verdict.toLowerCase()}`;
        verdict.classList.add('on');
        this.down();
        done();
      },
      size * 1.35,
    );
    this.face.replaceChildren(this.die.el);
  }
}
