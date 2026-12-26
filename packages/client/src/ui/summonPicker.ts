/**
 * Quelle créature convoquer : une carte par créature, comme pour les renforts : portrait, quatre
 * chiffres, vitesse et capacités. Touches 1 à 9, Échap ou un clic à côté pour renoncer.
 */
import type { CreatureTemplate } from '@jeu-iso/shared';
import { h, portraitImg } from './dom.ts';
import { ESCAPE, onEscape } from './escape.ts';
import { statCard } from './statCard.ts';

/** Ce que la créature sait faire de plus que frapper. */
export function summonTraits(t: CreatureTemplate): string[] {
  const has = (id: string): boolean => t.attacks.some((a) => a.effects?.some((e) => e === id));
  return [
    t.fly ? 'vole' : '',
    t.abilities.breath ? `${t.abilities.breath.name.toLowerCase()} (cône)` : '',
    has('knockdown') ? 'renverse' : '',
    has('grab') ? 'empoigne' : '',
    t.attacks.some((a) => a.afflictionId) ? 'venin' : '',
    t.abilities.packAttackDie ? 'attaque en meute' : '',
    t.abilities.permanentlySlowed ? 'lente : une seule action' : '',
  ].filter(Boolean);
}

export class SummonPicker {
  readonly el = h('div', { class: 'sm-back hidden' });
  private picks: (() => void)[] = [];

  constructor() {
    document.body.append(this.el);
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.el) this.close();
    });
    onEscape(ESCAPE.menu, () => this.close());
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.isOpen || !/^Digit[1-9]$/.test(e.code)) return;
        e.stopImmediatePropagation();
        this.picks[Number(e.code.slice(5)) - 1]?.();
      },
      true,
    );
  }

  get isOpen(): boolean {
    return !this.el.classList.contains('hidden');
  }

  close(): boolean {
    if (!this.isOpen) return false;
    this.el.classList.add('hidden');
    return true;
  }

  open(title: string, choices: readonly CreatureTemplate[], pick: (id: string) => void): void {
    this.picks = choices.map((t) => () => {
      this.close();
      pick(t.id);
    });
    this.el.replaceChildren(
      h(
        'div',
        { class: 'gp-panel sm-panel', role: 'dialog' },
        h(
          'div',
          { class: 'gp-head' },
          h('span', { class: 'gp-title' }, title),
          h('span', { class: 'gp-sub' }, 'Quelle créature ?'),
        ),
        h(
          'div',
          { class: 'gp-body sm-cards' },
          ...choices.map((t, i) =>
            h(
              'button',
              { type: 'button', class: 'sm-card', title: t.summary, onclick: this.picks[i] },
              h('i', { class: 'key' }, `${i + 1}`),
              h('span', { class: 'pic' }, portraitImg(t.id) ?? t.name.charAt(0)),
              h('b', { class: 'name' }, t.name),
              h('span', { class: 'lvl' }, `Niveau ${t.level} · ${t.speedFeet} ft`),
              statCard(t.id, t),
              h('span', { class: 'traits' }, summonTraits(t).join(', ')),
            ),
          ),
        ),
      ),
    );
    this.el.classList.remove('hidden');
  }
}
