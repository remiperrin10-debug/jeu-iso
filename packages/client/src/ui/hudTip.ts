/**
 * Infobulle du jeu, en HTML pour passer au-dessus des panneaux. Elle se range en bas à droite, à
 * gauche du panneau qui occupe ce coin (Intendance, journal) et au-dessus du petit menu d'un sort ;
 * quand la souris vise par là, elle passe en bas à gauche.
 */
import { h } from './gamePanels.ts';

/** Zone à ne pas recouvrir, en pixels de la fenêtre. */
export interface TipRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MARGIN = 12;
/** On reste sur la même chose : l'infobulle dit tout. */
const UNFOLD_MS = 1300;

export class HudTip {
  private readonly el = h('div', { class: 'hud-tip hidden', role: 'status' });
  private bottom = MARGIN;
  private avoid: readonly TipRect[] = [];
  private on = false;
  text = '';
  private timer = 0;

  /** Rangée à gauche : la souris (ou ce qu'elle vise) était dans le coin habituel. */
  private left = false;
  private mouse = { x: 0, y: 0 };

  constructor() {
    document.body.append(this.el);
    window.addEventListener(
      'pointermove',
      (e) => {
        this.mouse = { x: e.clientX, y: e.clientY };
        this.dodge();
      },
      { passive: true },
    );
  }

  /** La souris approche : passer dans l'autre coin, pour ne rien cacher de ce qu'on vise. */
  private dodge(): void {
    if (!this.visible) return;
    const r = this.el.getBoundingClientRect();
    const near = 90;
    const over =
      this.mouse.x > r.left - near &&
      this.mouse.x < r.right + near &&
      this.mouse.y > r.top - near &&
      this.mouse.y < r.bottom + near;
    if (!over) return;
    this.left = !this.left;
    this.layout();
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  setVisible(on: boolean): this {
    this.on = on;
    this.el.classList.toggle('hidden', !on || !this.text);
    this.layout();
    return this;
  }

  setText(text: string): this {
    if (text === this.text && this.el.childElementCount > 0) return this;
    this.text = text;
    // La même raison ne se lit pas deux fois.
    const [head, ...lines] = [...new Set(text.split('\n'))];
    // Ce qui bloque et ce qui met les vôtres en danger ne se cache jamais.
    const vital = (l: string): boolean =>
      /ALLIÉ|Allié|Attention|Impossible|Hors d’atteinte/.test(l);
    const kept = new Set([...lines.filter(vital), ...lines.filter((l) => !vital(l))].slice(0, 2));
    for (const l of lines) if (vital(l)) kept.add(l);
    const more = lines.filter((l) => !kept.has(l)).length;
    this.el.replaceChildren(
      h('b', {}, head ?? ''),
      ...lines.map((l) =>
        h(
          'div',
          {
            class: [
              l.startsWith('  ') ? 'in' : '',
              kept.has(l) ? '' : 'more',
              /^(Impossible|Hors d’atteinte)/.test(l) ? 'ko' : '',
            ]
              .filter(Boolean)
              .join(' '),
          },
          l.trim(),
        ),
      ),
      ...(more > 1 ? [h('div', { class: 'etc' }, 'Restez dessus pour le détail')] : []),
    );
    // Une seule ligne de plus : autant la montrer.
    this.el.classList.toggle('full', more === 1);
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.el.classList.add('full');
      this.layout();
    }, UNFOLD_MS);
    this.el.classList.toggle('hidden', !this.on || !text);
    this.layout();
    return this;
  }

  /** `bottom` : hauteur des barres du bas ; `avoid` : petits menus à laisser visibles. */
  place(bottom: number, avoid: readonly TipRect[]): void {
    this.bottom = bottom + MARGIN;
    this.avoid = avoid;
    this.layout();
  }

  private layout(): void {
    if (!this.visible) return;
    // Panneau ouvert dans le coin : on se met à sa gauche.
    const right = [...document.querySelectorAll('.sv-camp, .jp')]
      .filter((p) => !p.classList.contains('hidden'))
      .reduce((x, p) => Math.min(x, p.getBoundingClientRect().left), window.innerWidth);
    this.el.style.left = '0px';
    const width = this.el.offsetWidth;
    const x = this.left ? MARGIN : right - MARGIN - width;
    this.el.style.left = `${Math.max(MARGIN, x)}px`;
    this.el.style.bottom = `${this.bottom}px`;
    const me = this.el.getBoundingClientRect();
    const hit = this.avoid.find(
      (r) => me.left < r.x + r.w && me.right > r.x && me.top < r.y + r.h && me.bottom > r.y,
    );
    if (hit) this.el.style.bottom = `${window.innerHeight - hit.y + 8}px`;
  }
}
