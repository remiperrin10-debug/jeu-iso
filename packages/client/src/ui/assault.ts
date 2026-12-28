/**
 * L'entrée en combat (demande de Rémi, 28/12/2026) : l'écran se resserre, la caméra va voir ceux
 * d'en face, leur nom tombe, les deux camps se font face, puis le choc. Deux secondes et demie, un
 * clic ou une touche pour abréger.
 */
import { artId, heroLook } from '../render/art.ts';
import { isRiding, pursuitOf, templateOf } from '@jeu-iso/shared';
import type { Creature, GameState, World } from '@jeu-iso/shared';
import { h, portraitImg } from './dom.ts';
import './assault.css';

const MS = 2700;
const FACES = 5;

interface Face {
  art: string;
  who?: string;
  n: number;
  chief: boolean;
}

/** Un visage par sorte, les chefs devant. */
function faces(s: GameState, list: readonly Creature[]): Face[] {
  const look = heroLook(s);
  const out = new Map<string, Face>();
  for (const c of list) {
    const ours = c.side === 'party';
    const art = artId(c, look);
    const key = ours ? c.id : c.templateId;
    const chief = !!c.chief || c.id === s.survival?.boss?.creatureId;
    const seen = out.get(key);
    if (seen) seen.n += 1;
    else out.set(key, { art, ...(ours ? { who: c.id } : {}), n: 1, chief });
  }
  return [...out.values()].sort((a, b) => Number(b.chief) - Number(a.chief)).slice(0, FACES);
}

const row = (cls: string, list: readonly Face[]): HTMLElement =>
  h(
    'div',
    { class: cls },
    ...list.map((f) =>
      h(
        'figure',
        { class: f.chief ? 'chief' : '' },
        portraitImg(f.art, f.who),
        f.n > 1 ? h('b', {}, `×${f.n}`) : null,
      ),
    ),
  );

export interface AssaultText {
  title: string;
  sub?: string;
}

/** Ce que l'on annonce : la poursuite, la rencontre ou la vague. */
export function assaultText(s: GameState, wave?: number): AssaultText {
  if (s.road && ['salvo', 'chase'].includes(s.road.step)) {
    const p = pursuitOf(s);
    return {
      title: p.name,
      sub: `${p.rounds} rounds, jusqu’${`à ${p.goal}`.replace(/^à le /, 'au ').replace(/^à les /, 'aux ')}`,
    };
  }
  if (wave) return { title: `Vague ${wave}` };
  return { title: 'Combat !' };
}

export class Assault {
  private readonly el = h('div', { class: 'as hidden', role: 'status' });
  private timer = 0;
  private done: (() => void) | null = null;

  constructor() {
    document.body.append(this.el);
    this.el.addEventListener('pointerdown', () => this.end());
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.done || e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        this.end();
      },
      { capture: true },
    );
  }

  play(s: GameState, world: World, text: AssaultText, done: () => void): void {
    this.end();
    const here = s.creatures.filter(
      (c) => !c.dead && c.hp > 0 && !c.structure && (c.mapId === s.mapId || isRiding(c)),
    );
    const foes = faces(
      s,
      here.filter((c) => c.side === 'enemy'),
    );
    const ours = faces(
      s,
      here.filter((c) => c.side === 'party' && !c.npcAlly && !c.summon),
    );
    const chief = here.find((c) => c.chief && c.side === 'enemy');
    this.el.replaceChildren(
      h('i', { class: 'as-bar top' }),
      h('i', { class: 'as-bar low' }),
      h(
        'div',
        { class: 'as-title' },
        h('b', {}, text.title),
        h('i', { class: 'as-cut' }),
        chief ? h('span', { class: 'who' }, templateOf(world, chief).name) : null,
        text.sub ? h('span', {}, text.sub) : null,
      ),
      row('as-row ours', ours),
      row('as-row foes', foes),
      h('i', { class: 'as-flash' }),
    );
    this.el.classList.remove('hidden');
    this.done = done;
    this.timer = window.setTimeout(() => this.end(), MS);
  }

  private end(): void {
    window.clearTimeout(this.timer);
    this.el.classList.add('hidden');
    const go = this.done;
    this.done = null;
    go?.();
  }
}
