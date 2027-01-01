/**
 * À qui le tour (demande de Rémi, 01/01/2027) : un bandeau avec le visage et le nom, en haut. Large et
 * doré pour un personnage du joueur ; petit, et sans rien ralentir, pour les autres.
 */
import type Phaser from 'phaser';
import type { Creature } from '@jeu-iso/shared';
import { artId } from '../render/art.ts';
import { h, portraitImg } from './dom.ts';

export interface TurnNews {
  c: Creature;
  mine: boolean;
  look?: string | undefined;
}

export class TurnBanner {
  private readonly el = h('div', { class: 'tb hidden', role: 'status' });
  private timer = 0;

  constructor(game: Phaser.Game) {
    document.body.append(this.el);
    game.events.on('turn-news', (n: TurnNews | null) => (n ? this.show(n) : this.hide()));
  }

  private show({ c, mine, look }: TurnNews): void {
    window.clearTimeout(this.timer);
    const side = mine ? 'mine' : c.side === 'party' ? 'ally' : 'foe';
    this.el.className = `tb ${side}`;
    this.el.replaceChildren(
      portraitImg(artId(c, look), c.side === 'party' ? c.id : undefined) ?? '',
      h('span', {}, mine ? h('small', {}, 'À vous de jouer') : null, h('b', {}, c.name)),
    );
    // Rejoue l'entrée, même si le bandeau était déjà là.
    void this.el.offsetWidth;
    this.el.classList.add('on');
    this.timer = window.setTimeout(() => this.hide(), mine ? 1500 : 900);
  }

  private hide(): void {
    this.el.classList.remove('on');
  }
}
