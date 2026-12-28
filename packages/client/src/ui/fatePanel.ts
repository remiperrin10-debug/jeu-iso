/**
 * Rogue Riders : la roue du destin pour chaque jet hors combat (événements, à pied, palabres, racket).
 * Elle tourne d'abord, le dénouement se lit ensuite ; ratée avec un point d'héroïsme en poche, elle
 * propose de s'y tenir ou de la relancer.
 */
import type { EventRoll, GameState } from '@jeu-iso/shared';
import {
  CHECK_NAMES,
  EXTORT,
  spotAt,
  fxLines,
  hintsOf,
  heroPointsOf,
  outcome,
  optionNow,
  roadEventById,
  throwDegree,
  throwOk,
} from '@jeu-iso/shared';
import { sound } from '../audio/engine.ts';
import { button, h } from './dom.ts';
import { fateWheel } from './fateWheel.ts';
import { paintedHead, paintPanel } from './menuFrame.ts';
import { holdGame } from './pause.ts';

/** Le temps de lire le résultat avant ce qui en sort. */
const READ_MS = 1100;

type Line = readonly [string, boolean];

/** Ce que coûte de s'en tenir à ce jet. */
function stakes(s: GameState, roll: EventRoll): Line[] {
  const road = s.road;
  const then = road?.fate?.then;
  const who = s.creatures.find((c) => c.id === then?.who);
  if (!road || !then || !who) return [];
  if (then.do === 'approach') return [['Il faudra se battre, contre un ennemi de plus', false]];
  if (then.do === 'midi')
    return then.answer === 'bargain'
      ? [['Un char de plus si vous refusez son offre', false]]
      : [['Personne n’hésitera, et ses Cavaliers auront +1 à l’attaque au premier round', false]];
  if (then.do === 'scout') return [['On n’en saura pas plus d’ici', false]];
  const option =
    then.do === 'extort'
      ? EXTORT
      : then.do === 'event'
        ? optionNow(s, then.option)
        : road.walk && spotAt(road.walk, then.spot)?.options.find((o) => o.id === then.option);
  if (!option) return [];
  // Une aventure ne dit jamais tout d'avance.
  const exact =
    then.do === 'extort' || (then.do === 'event' && !roadEventById(road.event?.id)?.walk);
  return (exact ? fxLines : hintsOf)(outcome(option, who, roll).fx);
}

export class FatePanel {
  readonly el = h('div', { class: 'gp-panel rr-offer rr-fate hidden', role: 'dialog' });
  private readonly settle: (reroll: boolean) => void;
  private readonly done: () => void;
  /** Dernier jet déjà montré. */
  private seen: number;
  private key = '';

  constructor(s: GameState, settle: (reroll: boolean) => void, done: () => void) {
    this.seen = s.road?.thrown?.n ?? 0;
    this.settle = settle;
    this.done = done;
    paintPanel(this.el, 'cote');
  }

  get open(): boolean {
    return this.key !== '';
  }

  sync(s: GameState): void {
    const road = s.road;
    const thrown = road?.thrown;
    // Une autre partie, ou un jet que la roue a déjà montré (« s'y tenir »).
    if (thrown && (thrown.n < this.seen || (thrown.roll.kept && thrown.n > this.seen)))
      this.seen = thrown.n;
    const fresh = thrown && thrown.n > this.seen ? thrown : undefined;
    const shown = road?.fate ?? fresh;
    const key = !shown
      ? ''
      : `${road?.fate ? 'choix' : 'jet'}|${thrown?.n ?? 0}|${shown.roll.natural}|${shown.title}`;
    if (key === this.key) return;
    this.key = key;
    this.el.classList.toggle('hidden', !key);
    holdGame('roue', !!key);
    if (!shown) return;
    const { roll } = shown;
    const hero = s.creatures.find((c) => c.id === roll.heroId);
    const who = `${hero?.name ?? 'Votre Capitaine'}, ${CHECK_NAMES[roll.check]}`;
    const choice = road?.fate && hero ? this.choice(s, roll, hero.name, heroPointsOf(hero)) : null;
    const wheel = fateWheel(roll, who, () => {
      sound.play(throwOk(roll) ? 'bienfait' : 'ui-refus');
      if (choice) return choice.classList.add('on');
      window.setTimeout(() => {
        this.seen = Math.max(this.seen, thrown?.n ?? 0);
        this.key = '';
        this.el.classList.add('hidden');
        holdGame('roue', false);
        this.done();
      }, READ_MS);
    });
    this.el.replaceChildren(
      paintedHead('carte', shown.title),
      h('div', { class: 'gp-body' }, wheel, choice),
    );
  }

  private choice(s: GameState, roll: EventRoll, name: string, points: number): HTMLElement {
    const good = roll.faces.filter((d) => d === 'success' || d === 'critSuccess').length;
    const lost = stakes(s, roll);
    const box = (title: string, cost: string, body: HTMLElement[], go: HTMLElement): HTMLElement =>
      h(
        'div',
        { class: 'sv-choice' },
        h(
          'div',
          { class: 'head' },
          h('b', {}, title),
          cost ? h('span', { class: 'cost' }, cost) : null,
        ),
        h('span', { class: 'fx' }, ...body),
        h('div', { class: 'who' }, go),
      );
    return h(
      'div',
      { class: 'sv-fate' },
      box(
        'S’y tenir',
        '',
        lost.length > 0
          ? lost.map(([t, up]) => h('i', { class: up ? 'up' : 'down' }, t))
          : [
              h(
                'i',
                {},
                throwDegree(roll) === 'critFailure' ? 'L’échec critique compte' : 'Rien de plus',
              ),
            ],
        button('Accepter', () => this.settle(false)),
      ),
      box(
        'Forcer le destin',
        `1 point d’héroïsme (${name} en a ${points})`,
        [h('i', {}, `${good * 5} % de réussir ; le second jet compte, même pire.`)],
        button('Relancer', () => this.settle(true), { primary: true }),
      ),
    );
  }
}
