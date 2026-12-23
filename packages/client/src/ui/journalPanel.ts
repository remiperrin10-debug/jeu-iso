/**
 * Journal du combat (touche J) : toute la partie, à faire défiler. Une couleur par camp, un filtre
 * « Mes héros ». Ce qu'on ne voit pas s'écrit « Quelqu'un », avec son espèce dès qu'on en a vu une.
 * Chaque ligne garde ce qu'on savait au moment où elle est arrivée.
 */
import type { Creature, GameState } from '@jeu-iso/shared';
import { defensesKnown, isHero, loreKey, templateOf } from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { button, h } from './gamePanels.ts';

type Camp = 'hero' | 'guard' | 'foe' | 'none';

interface Line {
  kind: GameState['log'][number]['kind'];
  text: string;
  camp: Camp;
  /** La ligne parle d'un de mes héros (filtre). */
  mine: boolean;
}

/** Lignes qui suivent une action sans nommer personne : elles prennent la couleur de l'action. */
const FOLLOWS = /^(Dégâts|Résistance|Faiblesse|Solidité|Cœur de braise|D’abord)/;

export class JournalPanel {
  readonly el: HTMLElement;
  private readonly session: Session;
  private readonly list = h('div', { class: 'jp-list', tabindex: '0' });
  private readonly down: HTMLElement;
  private readonly filter: HTMLElement;
  private onlyMine = false;
  private raw: string[] = [];
  private lines: Line[] = [];
  /** Noms croisés depuis le début de la partie, avec leur camp (les morts disparaissent de l'état). */
  private readonly names = new Map<string, Camp>();
  private readonly seen = new Set<string>();

  constructor(session: Session) {
    this.session = session;
    this.filter = button('Mes héros', () => {
      this.onlyMine = !this.onlyMine;
      this.filter.classList.toggle('on', this.onlyMine);
      this.render();
    });
    this.down = button('▼ Dernières lignes', () => this.toEnd());
    this.down.classList.add('jp-down', 'hidden');
    this.el = h(
      'div',
      { class: 'gp-panel jp hidden' },
      h(
        'div',
        { class: 'gp-head' },
        h('span', { class: 'gp-title' }, 'Journal'),
        h('span', { class: 'gp-sub' }, 'J'),
        this.filter,
      ),
      this.list,
      this.down,
    );
    this.list.addEventListener('scroll', () => this.down.classList.toggle('hidden', this.atEnd()));
    document.body.append(this.el);
  }

  /** `top` et `bottom` : place laissée entre la barre d'initiative et la barre d'actions. */
  show(on: boolean, top: number, bottom: number): void {
    const opening = on && this.el.classList.contains('hidden');
    this.el.classList.toggle('hidden', !on);
    if (!on) return;
    const camp = document.querySelector('.sv-camp:not(.hidden)')?.getBoundingClientRect();
    this.el.style.top = `${top}px`;
    this.el.style.bottom = `${bottom}px`;
    this.el.style.right = `${camp ? window.innerWidth - camp.left + 8 : 8}px`;
    if (opening) this.toEnd();
  }

  /** Nouvelles lignes de la partie ; `hidden` : créatures hors de vue en ce moment. */
  update(state: GameState, hidden: ReadonlySet<string>): void {
    for (const c of state.creatures) {
      this.names.set(c.name, campOf(c));
      if (c.side === 'enemy' && !hidden.has(c.id)) this.seen.add(loreKey(c));
    }
    const raw = state.log.map((l) => `${l.kind}|${l.text}`);
    const kept = overlap(this.raw, raw);
    // Autre partie, ou retour à une sauvegarde : on repart du journal reçu.
    if (kept === 0) this.lines = [];
    const fresh = state.log.slice(kept);
    this.raw = raw;
    if (fresh.length === 0 && kept > 0) return;
    for (const l of fresh) this.lines.push(this.lineOf(state, l, hidden));
    if (this.lines.length > 600) this.lines = this.lines.slice(-600);
    if (kept === 0 || this.onlyMine) this.render();
    else {
      const end = this.atEnd();
      this.list.append(...this.lines.slice(-fresh.length).map(rowOf));
      while (this.list.childElementCount > 600) this.list.firstElementChild?.remove();
      if (end) this.toEnd();
    }
  }

  private lineOf(state: GameState, l: GameState['log'][number], hidden: ReadonlySet<string>): Line {
    const text = this.mask(state, l.text, hidden);
    let camp: Camp = 'none';
    let at = Infinity;
    let mine = false;
    for (const [name, side] of this.names) {
      const i = l.text.indexOf(name);
      if (i < 0) continue;
      if (side === 'hero') mine = true;
      // Le premier nommé agit ; à égalité, le nom le plus long (« Garde 1 », « Garde 10 »).
      if (i < at) {
        at = i;
        camp = side;
      }
    }
    const before = this.lines.at(-1);
    if (before && FOLLOWS.test(l.text)) {
      camp = before.camp;
      mine ||= before.mine;
    }
    if (l.kind === 'turn' && camp === 'none') mine = true;
    return { kind: l.kind, text, camp, mine };
  }

  private mask(state: GameState, text: string, hidden: ReadonlySet<string>): string {
    const unseen = [...hidden]
      .map((id) => state.creatures.find((c) => c.id === id))
      .filter((c) => c !== undefined)
      .sort((a, b) => b.name.length - a.name.length);
    for (const c of unseen) {
      if (!text.includes(c.name)) continue;
      const known = this.seen.has(loreKey(c)) || defensesKnown(state, c);
      const kind = templateOf(this.session.world, c).name.toLowerCase();
      const re = new RegExp(`${c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\d)`, 'g');
      text = text.replace(re, known ? `Quelqu’un (${kind})` : 'Quelqu’un');
    }
    return text;
  }

  private render(): void {
    const lines = this.onlyMine ? this.lines.filter((l) => l.mine) : this.lines;
    this.list.replaceChildren(...lines.map(rowOf));
    this.toEnd();
  }

  private atEnd(): boolean {
    const l = this.list;
    return l.scrollHeight - l.scrollTop - l.clientHeight < 30;
  }

  private toEnd(): void {
    this.list.scrollTop = this.list.scrollHeight;
    this.down.classList.add('hidden');
  }
}

const rowOf = (l: Line): HTMLElement => h('div', { class: `jp-line ${l.kind} ${l.camp}` }, l.text);

function campOf(c: Creature): Camp {
  if (c.side === 'enemy') return 'foe';
  if (c.structure) return 'none';
  return isHero(c) ? 'hero' : 'guard';
}

/** Nombre de lignes de `next` déjà connues : la fin de `prev` est le début de `next`. */
function overlap(prev: readonly string[], next: readonly string[]): number {
  for (let k = 0; k < prev.length; k++) {
    const n = prev.length - k;
    if (n > next.length || prev[k] !== next[0] || prev[prev.length - 1] !== next[n - 1]) continue;
    let same = true;
    for (let i = 0; i < n && same; i++) same = prev[k + i] === next[i];
    if (same) return n;
  }
  return 0;
}
