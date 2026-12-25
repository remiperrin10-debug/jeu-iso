/**
 * Infobulles du jeu à la place de celles du navigateur : tout élément qui a un `title` montre le même
 * texte dans une bulle au style du jeu, près de la souris. Au premier survol, le `title` devient un
 * `data-tip`, pour que les deux ne s'affichent pas ensemble.
 */
import { h } from './dom.ts';

const DELAY_MS = 260;
const TIPPED = '[title],[data-tip]';

export function installTips(): void {
  const tip = h('div', { class: 'ui-tip hidden', role: 'tooltip' });
  document.body.append(tip);
  let over: HTMLElement | null = null;
  let text = '';
  let timer = 0;
  let at = { x: 0, y: 0 };

  const place = (): void => {
    const r = tip.getBoundingClientRect();
    const x = Math.min(at.x + 14, window.innerWidth - r.width - 8);
    const under = at.y + 20 + r.height < window.innerHeight - 8;
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, under ? at.y + 20 : at.y - r.height - 12)}px`;
  };
  const leave = (): void => {
    window.clearTimeout(timer);
    over = null;
    text = '';
    tip.classList.add('hidden');
  };
  const look = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    at = { x: e.clientX, y: e.clientY };
    const target = document.elementFromPoint(e.clientX, e.clientY);
    // Même élément : la bulle suit la souris.
    if (over?.isConnected && target && over.contains(target)) {
      const inner = target.closest<HTMLElement>(TIPPED);
      if (!inner || inner === over || !over.contains(inner)) {
        if (!tip.classList.contains('hidden')) place();
        return;
      }
    }
    leave();
    const el = target?.closest<HTMLElement>(TIPPED);
    const words = (el?.getAttribute('title') ?? el?.dataset['tip'])?.trim();
    if (!el || !words) return;
    over = el;
    text = words;
    if (el.hasAttribute('title')) {
      el.dataset['tip'] = words;
      el.setAttribute('aria-description', words);
      el.removeAttribute('title');
    }
    timer = window.setTimeout(() => {
      if (!over?.isConnected) return leave();
      tip.textContent = text;
      tip.classList.remove('hidden');
      place();
    }, DELAY_MS);
  };
  window.addEventListener('pointermove', look, { passive: true });
  window.addEventListener('pointerdown', leave, { passive: true, capture: true });
  window.addEventListener('blur', leave);
  document.addEventListener('scroll', leave, { passive: true, capture: true });
}
