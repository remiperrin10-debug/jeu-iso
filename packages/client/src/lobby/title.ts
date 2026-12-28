/**
 * Page d'accueil de Rogue Riders : une image peinte (cadre, médaillon, six plaques vides) et, par
 * dessus, les vrais boutons. Le texte est écrit par le jeu : il s'allume, se grise et se corrige
 * sans toucher à l'image (tools/assets/accueil.py). Un écran en hauteur empile le tout.
 */
import './title.css';

export interface TitleButton {
  label: string;
  /** Deuxième ligne, en petit. */
  sub?: string;
  /** Pourquoi le bouton est éteint. */
  off?: string;
  pick: () => void;
}

/** Trois à gauche, puis trois à droite, de haut en bas. */
export type TitleButtons = readonly [
  TitleButton,
  TitleButton,
  TitleButton,
  TitleButton,
  TitleButton,
  TitleButton,
];

const SPARKS = 14;

function el(tag: string, cls: string, ...children: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  e.append(...children);
  return e;
}

function picture(src: string, cls: string, alt = ''): HTMLImageElement {
  const i = document.createElement('img');
  i.src = src;
  i.className = cls;
  i.alt = alt;
  return i;
}

function plate(b: TitleButton, at: number): HTMLButtonElement {
  const e = document.createElement('button');
  e.type = 'button';
  e.className = `ti-btn ti-${at + 1} ${at < 3 ? 'left' : 'right'}`;
  e.disabled = b.off !== undefined;
  if (b.off) e.title = b.off;
  e.append(el('span', 'ti-label', b.label));
  if (b.sub) e.append(el('span', 'ti-sub', b.sub));
  e.addEventListener('click', b.pick);
  return e;
}

export class Title {
  readonly el: HTMLElement;
  /** Ligne du bas : le compte, et le bouton du son. */
  readonly foot = el('div', 'ti-foot');
  private readonly plates = el('nav', 'ti-plates');
  private readonly status = el('p', 'ti-status');

  constructor() {
    const name = el('h1', 'ti-name', picture('/images/ui/accueil-titre.webp', '', 'Rogue Riders'));
    const sparks = el('div', 'ti-sparks');
    sparks.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < SPARKS; i++) {
      const s = document.createElement('i');
      // Réparties sans hasard : la page est la même à chaque visite.
      s.style.left = `${36 + ((i * 37) % 29)}%`;
      s.style.animationDelay = `${-((i * 1.7) % 7)}s`;
      s.style.animationDuration = `${5 + ((i * 13) % 5)}s`;
      sparks.append(s);
    }
    this.foot.append(this.status);
    this.el = el(
      'div',
      'ti',
      el(
        'div',
        'ti-stage',
        name,
        picture('/images/ui/accueil-medaillon.webp', 'ti-medal'),
        el('i', 'ti-ember left'),
        el('i', 'ti-ember right'),
        sparks,
        this.plates,
        this.foot,
      ),
    );
  }

  show(buttons: TitleButtons, status: string): void {
    const held = [...this.plates.children].indexOf(document.activeElement as Element);
    this.plates.replaceChildren(...buttons.map(plate));
    // Le serveur répond après coup : on redessine sans perdre la touche Tab du joueur.
    if (held >= 0) (this.plates.children[held] as HTMLElement).focus();
    this.status.textContent = status;
  }
}
