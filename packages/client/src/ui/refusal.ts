/** Un clic refusé : la raison en rouge, à côté de la souris, avec un bruit sourd. */
import { sound } from '../audio/engine.ts';
import { h } from './dom.ts';

export class Refusal {
  private readonly el = h('div', { class: 'refus', role: 'status' });
  private readonly mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  private timer = 0;

  constructor() {
    document.body.append(this.el);
    window.addEventListener(
      'pointermove',
      (e) => Object.assign(this.mouse, { x: e.clientX, y: e.clientY }),
      { passive: true, capture: true },
    );
  }

  show(text: string): void {
    sound.play('ui-refus');
    this.el.textContent = text;
    this.el.classList.remove('on');
    void this.el.offsetWidth;
    this.el.classList.add('on');
    const { offsetWidth: w, offsetHeight: tall } = this.el;
    const x = Math.min(window.innerWidth - w - 8, Math.max(8, this.mouse.x - w / 2));
    const y = this.mouse.y - tall - 26;
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y < 8 ? this.mouse.y + 28 : y}px`;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.el.classList.remove('on'), 2200);
  }
}
