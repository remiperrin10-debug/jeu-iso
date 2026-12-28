/**
 * Rogue Riders, lot D : les moments où tout s'arrête un instant. Un chef parle avant le combat ; un
 * combat gagné se raconte avant le butin ; un nouvel acte s'annonce. Une chose à la fois.
 */
import { ACTS, actOf, landHere } from '@jeu-iso/shared';
import type { Creature, GameState, RoadWon } from '@jeu-iso/shared';
import { artId, heroLook } from '../render/art.ts';
import { button, h, portraitImg } from './dom.ts';
import { landArt } from './landArt.ts';
import { paintPanel } from './menuFrame.ts';

const SEEN = 'route-rideau';
const ACT_NUM = ['', 'I', 'II', 'III'] as const;

/** Ce que l'on a déjà regardé, même après un rechargement de la page. */
function seen(): string {
  try {
    return sessionStorage.getItem(SEEN) ?? '';
  } catch {
    return '';
  }
}
function note(id: string): void {
  try {
    sessionStorage.setItem(SEEN, id);
  } catch {
    // Rien à retenir : l'écran reviendra une fois.
  }
}

const some = (n: number, one: string, many: string): string =>
  n > 0 ? `${n} ${n > 1 ? many : one}` : '';

/** « Passés ! » : le lieu, qui a tenu, le coup du combat. */
function wonPage(s: GameState, w: RoadWon, on: () => void): HTMLElement[] {
  const trip = s.road?.trip;
  const act = w.boss ?? actOf(trip);
  const look = heroLook(s);
  const down = w.held.filter((c) => c.hp <= 0);
  const facts = [
    some(w.kills, 'ennemi vaincu', 'ennemis vaincus'),
    some(w.tally.thrown, 'tombé sur la route', 'tombés sur la route'),
    some(w.tally.chariots, 'char laissé derrière', 'chars laissés derrière'),
  ].filter(Boolean);
  const lost = [...w.tally.lost, ...w.tally.wagons];
  return [
    h(
      'div',
      { class: `rr-scene pas-1${w.boss ? ' grand' : ''}` },
      landArt(
        w.dark ? 'noir' : ((trip && landHere(trip)?.land) ?? 'piste'),
        act,
        'convoi',
      ) as unknown as HTMLElement,
      h(
        'div',
        { class: 'rr-curtain-title' },
        h('b', {}, w.boss ? `Fin de l’acte ${ACT_NUM[w.boss]}` : 'Passés !'),
        h('span', {}, w.name),
      ),
    ),
    h(
      'div',
      { class: 'gp-body' },
      h('p', { class: 'story' }, w.text),
      h(
        'div',
        { class: 'rr-held' },
        ...w.held.map((c) => {
          const who = s.creatures.find((x) => x.id === c.id);
          return h(
            'figure',
            { class: c.hp <= 0 ? 'down' : '' },
            who ? portraitImg(artId(who, look), who.id) : null,
            h('b', {}, c.name),
            h(
              'span',
              { class: `rr-bar${c.hp / c.max <= 0.35 ? ' low' : ''}` },
              h('i', { style: `width:${Math.round((100 * c.hp) / c.max)}%` }),
            ),
            h('small', {}, c.hp <= 0 ? 'à terre' : `${c.hp}/${c.max} PV`),
          );
        }),
      ),
      w.blow
        ? h(
            'p',
            { class: 'rr-fact' },
            h('b', {}, 'Le coup du combat :'),
            ` ${w.blow.name}, ${w.blow.amount} dégâts sur ${w.blow.target}.`,
          )
        : null,
      h(
        'p',
        { class: 'rr-fact' },
        h('b', {}, `En ${w.rounds} round${w.rounds > 1 ? 's' : ''} :`),
        ` ${facts.join(', ') || 'personne n’a rien lâché'}.`,
      ),
      down.length === 0 && lost.length === 0
        ? h('p', { class: 'rr-fact ok' }, 'Tout le monde est encore debout.')
        : lost.length
          ? h('p', { class: 'rr-fact bad' }, h('b', {}, 'Perdus :'), ` ${lost.join(', ')}.`)
          : null,
    ),
    h(
      'div',
      { class: 'gp-foot' },
      button(w.boss ? 'Continuer' : 'Voir le butin', on, { primary: true }),
    ),
  ];
}

/** Le lever de rideau d'un acte. */
function actPage(act: 1 | 2 | 3, on: () => void): HTMLElement[] {
  const a = ACTS[act];
  return [
    h(
      'div',
      { class: 'rr-scene grand pas-1' },
      landArt(act === 3 ? 'os' : 'piste', act, 'convoi') as unknown as HTMLElement,
      h(
        'div',
        { class: 'rr-curtain-title' },
        h('b', {}, `Acte ${ACT_NUM[act]}`),
        h('span', {}, a.name),
      ),
    ),
    h('div', { class: 'gp-body' }, h('p', { class: 'story' }, a.intro)),
    h('div', { class: 'gp-foot' }, button('En route', on, { primary: true })),
  ];
}

/** Durée de l'écran d'un combat ordinaire, s'il n'est pas survolé. */
const WON_MS = 5000;

export class Curtain {
  readonly el = h('div', { class: 'gp-panel rr-offer rr-event rr-curtain hidden', role: 'dialog' });
  private readonly changed: () => void;
  private page = '';
  private act = 0;
  private timer = 0;
  private speech: (() => void) | null = null;

  constructor(changed: () => void) {
    this.changed = changed;
    paintPanel(this.el, 'cote');
    this.el.addEventListener('mouseenter', () => this.hold());
  }

  get open(): boolean {
    return this.page !== '';
  }

  /** On lit : l'écran reste. */
  private hold(): void {
    window.clearTimeout(this.timer);
    this.el.classList.remove('timed');
  }

  private raise(page: string, parts: HTMLElement[]): void {
    this.page = page;
    this.el.replaceChildren(...parts);
    this.el.classList.remove('hidden');
    this.el.classList.toggle('speech', page === 'speech');
    queueMicrotask(() =>
      this.el.querySelector<HTMLButtonElement>('.gp-foot button')?.focus({ preventScroll: true }),
    );
  }

  private drop(): void {
    this.hold();
    this.page = '';
    this.el.classList.add('hidden');
    this.changed();
  }

  /** Un chef parle ; `done` lance le combat. */
  say(s: GameState, c: Creature, text: string, done: () => void): void {
    this.speech = done;
    const next = (): void => {
      const go = this.speech;
      this.speech = null;
      this.drop();
      go?.();
    };
    this.raise('speech', [
      h(
        'div',
        { class: 'rr-speech' },
        portraitImg(artId(c, heroLook(s))),
        h(
          'div',
          {},
          h('span', { class: 'gp-title' }, c.name),
          h('p', { class: 'story' }, `« ${text} »`),
        ),
      ),
      h('div', { class: 'gp-foot' }, button('Au combat', next, { primary: true })),
    ]);
  }

  /** Y a-t-il quelque chose à raconter ? */
  sync(s: GameState, busy: boolean): void {
    const road = s.road;
    if (!road?.trip || this.speech) return;
    const act = actOf(road.trip);
    if (this.act === 0) this.act = act;
    if (busy || this.open) return;
    const { won } = road;
    if (won && seen() !== won.id && road.step !== 'chase') {
      this.raise(
        won.id,
        wonPage(s, won, () => {
          note(won.id);
          this.drop();
        }),
      );
      this.el.classList.toggle('timed', !won.boss);
      if (!won.boss)
        this.timer = window.setTimeout(() => {
          note(won.id);
          this.drop();
        }, WON_MS);
      return;
    }
    if (act > this.act && road.step === 'halt' && !road.prize) {
      this.act = act;
      this.raise(
        `acte${act}`,
        actPage(act, () => this.drop()),
      );
    }
  }
}
