import Phaser from 'phaser';
import type { Creature } from '@jeu-iso/shared';
import { heroPointsEligible, heroPointsOf, isHero, maxHpOf } from '@jeu-iso/shared';
import { addPortrait, portraitOf } from '../render/art.ts';
import { MAP_LABELS, UI_BAR_HEIGHT, characterColor, setCustomColor } from '../config.ts';
import type { Session } from '../session.ts';

const CARD_W = 150;
const CARD_H = 56;
const CARD_GAP = 12;

const HELP =
  'Clic : déplacer · Clic sur un pion ou 1–6 : sélectionner (Maj : ajouter) · A : tout le groupe · Clic sur un habitant : parler, un coffre : fouiller, un ennemi : combat\n' +
  'ZQSD / flèches ou clic droit glissé : caméra · Molette : zoom · Espace : centrer · I : sac · L : quêtes · C : fiche · J : journal · G : grille · P : images/s · H : aide';

const HELP_COMBAT =
  'Combat : clic sur une case = Marcher · clic sur un ennemi = Frapper · 1–9 : actions · 0 : page suivante · Tab : onglet · Entrée : fin du tour · Échap ou clic droit : annuler · Réaction : O / N\n' +
  'ZQSD / flèches ou clic droit glissé : caméra · Molette : zoom · Espace : centrer · I : sac · C : fiche · J : journal · G : grille · P : images/s · H : masquer l’aide';

interface Card {
  id: string;
  box: Phaser.GameObjects.Rectangle;
  hint: Phaser.GameObjects.Text;
  /** En ligne : qui joue ce héros (clic : le prendre ou le rendre). */
  owner: Phaser.GameObjects.Text | null;
  container: Phaser.GameObjects.Container;
  disc: Phaser.GameObjects.Arc | Phaser.GameObjects.Rectangle;
  /** Portrait affiché (null : disque et initiale). */
  art: string | null;
  initial: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
}

/** Interface : barre de portraits (F6), aide, nom de la carte, compteur d'images (F11), messages. */
/** Lot 9 : points d'héroïsme d'un héros (« · ★2 »). */
function heroStars(c: Creature): string {
  const n = heroPointsOf(c);
  return heroPointsEligible(c) ? ` · ★${n}` : '';
}

export class UIScene extends Phaser.Scene {
  private session!: Session;
  private cards: Card[] = [];
  /** Choix du joueur (touche H) ; null : aide en exploration, masquée en combat. */
  private helpPref: boolean | null = null;

  private helpShown(): boolean {
    return this.helpPref ?? !this.session.state.combat;
  }
  private bar!: Phaser.GameObjects.Rectangle;
  private help!: Phaser.GameObjects.Text;
  private mapLabel!: Phaser.GameObjects.Text;
  private fps!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private fpsVisible = false;
  private fpsElapsed = 0;

  constructor() {
    super('UI');
  }

  create(): void {
    this.session = this.registry.get('session') as Session;
    const font = { fontFamily: 'Arial, sans-serif' };

    this.bar = this.add.rectangle(0, 0, 10, UI_BAR_HEIGHT, 0x0d1014, 0.82).setOrigin(0, 0);
    this.session.state.creatures
      .filter((c) => isHero(c))
      .forEach((c, i) => this.cards.push(this.makeCard(c, i)));

    this.help = this.add
      .text(10, 10, HELP, {
        ...font,
        fontSize: '12px',
        color: '#e8e8e8',
        backgroundColor: 'rgba(0,0,0,0.55)',
        padding: { x: 8, y: 6 },
        lineSpacing: 4,
      })
      .setOrigin(0, 0);
    this.mapLabel = this.add
      .text(0, 10, '', {
        ...font,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe9a8',
        backgroundColor: 'rgba(0,0,0,0.55)',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(1, 0);
    this.fps = this.add
      .text(0, 44, '', {
        ...font,
        fontSize: '13px',
        color: '#9be59b',
        backgroundColor: 'rgba(0,0,0,0.55)',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setVisible(false);
    this.toast = this.add
      .text(0, 0, '', {
        ...font,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: 'rgba(160,30,30,0.85)',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 1)
      .setAlpha(0);

    const kb = this.input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      kb.addKey(K.P).on('down', () => this.toggleFps());
      // Refonte du HUD : l'aide se masque en combat ; H l'affiche ou la masque.
      kb.addKey(K.H).on('down', () => {
        this.helpPref = !this.helpShown();
        this.refreshCards();
      });
      kb.addKey(K.F2).on('down', () => this.toggleFps());
    }

    const unsubscribe = this.session.subscribe(() => this.refreshCards());
    const offMembers = this.session.onMembers(() => this.refreshCards());
    const onToast = (msg: string, kind?: 'error' | 'info'): void => this.showToast(msg, kind);
    const onMap = (mapId: string): void => {
      this.mapLabel.setText(`Carte : ${MAP_LABELS[mapId] ?? mapId}`);
    };
    this.game.events.on('toast', onToast);
    this.game.events.on('map-displayed', onMap);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      offMembers();
      this.game.events.off('toast', onToast);
      this.game.events.off('map-displayed', onMap);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
    });

    onMap(this.session.state.mapId);
    this.layout();
    this.refreshCards();
  }

  private makeCard(c: Creature, i: number): Card {
    const font = { fontFamily: 'Arial, sans-serif' };
    const color = characterColor(c.id);
    const box = this.add
      .rectangle(0, 0, CARD_W, CARD_H, 0x1f252d, 1)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x3a424d)
      .setInteractive({ useHandCursor: true });
    // Habillage : portrait peint, cerclé de la couleur du personnage ; sinon un disque.
    const art = portraitOf(this, c, this.session.state.survival?.hero?.ancestry);
    const disc = art
      ? this.add.rectangle(27, CARD_H / 2, 46, 50, color)
      : this.add.circle(30, CARD_H / 2, 18, color).setStrokeStyle(2, 0x000000, 0.6);
    const face = art ? addPortrait(this, art, 6, 5, 42, CARD_H - 10) : null;
    const initial = this.add
      .text(30, CARD_H / 2, art ? '' : c.name.charAt(0), {
        ...font,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#111111',
      })
      .setOrigin(0.5);
    const online = this.session.online;
    const name = this.add.text(56, online ? 6 : 12, c.name, {
      ...font,
      fontSize: '15px',
      color: '#ffffff',
    });
    const hint = this.add.text(56, online ? 25 : 32, `[${i + 1}]`, {
      ...font,
      fontSize: '11px',
      color: '#9aa3ad',
    });
    const owner = online
      ? this.add
          .text(56, 40, '', { ...font, fontSize: '11px', fontStyle: 'bold', color: '#9fd8ff' })
          .setInteractive({ useHandCursor: true })
      : null;
    owner?.on('pointerdown', () => this.toggleOwner(c.id));
    const container = this.add.container(0, 0, [
      box,
      disc,
      ...(face ? [face] : []),
      initial,
      name,
      hint,
      ...(owner ? [owner] : []),
    ]);
    box.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.session.state.combat) {
        this.game.events.emit('open-sheet', c.id);
        return;
      }
      if (!this.session.canControl(c.id)) {
        this.showToast(this.session.refusal(c.id));
        return;
      }
      const shift = pointer.event instanceof MouseEvent && pointer.event.shiftKey;
      const current = this.session.state.selectedIds;
      if (!shift) this.session.select([c.id]);
      else if (current.includes(c.id)) this.session.select(current.filter((id) => id !== c.id));
      else this.session.select([...current, c.id]);
    });
    return { art, id: c.id, box, hint, owner, container, disc, initial, name };
  }

  /** Prendre un héros libre (ou celui d'un joueur absent), rendre le sien. */
  private toggleOwner(id: string): void {
    const owner = this.session.controllerOf(id);
    if (owner?.me) this.session.release(id);
    else if (owner && this.session.isOnline(owner.userId)) this.showToast(this.session.refusal(id));
    else this.session.claim(id);
  }

  private ownerLabel(id: string): { text: string; color: string } {
    const owner = this.session.controllerOf(id);
    if (!owner) return { text: 'Libre · prendre', color: '#8fe39b' };
    if (owner.me) return { text: 'À toi · rendre', color: '#ffd23f' };
    if (!this.session.isOnline(owner.userId))
      return { text: `${owner.pseudo} (absent) · prendre`, color: '#c9a36b' };
    return { text: owner.pseudo, color: '#9fd8ff' };
  }

  private refreshCards(): void {
    const state = this.session.state;
    // Lot 11 : un renfort engagé en mode survie (ou tombé) : la barre suit la liste des héros.
    const heroes = state.creatures.filter((c) => isHero(c));
    const ancestry = state.survival?.hero?.ancestry;
    if (
      heroes.map((c) => `${c.id}:${portraitOf(this, c, ancestry)}`).join('|') !==
      this.cards.map((c) => `${c.id}:${c.art}`).join('|')
    ) {
      for (const card of this.cards) card.container.destroy();
      this.cards = heroes.map((c, i) => this.makeCard(c, i));
      this.layout();
    }
    const selected = state.selectedIds;
    this.help.setText(state.combat ? HELP_COMBAT : HELP);
    const shown = this.helpShown();
    this.help.setVisible(shown);
    if (this.registry.get('helpVisible') !== shown) {
      this.registry.set('helpVisible', shown);
      this.game.events.emit('help-toggled', shown);
    }
    this.cards.forEach((card, i) => {
      const c = state.creatures.find((x) => x.id === card.id);
      const max = c ? maxHpOf(this.session.world, c) : 0;
      const hp = c
        ? c.dead
          ? 'Mort'
          : `${c.hp}/${max} PV${c.dying ? ` · mourant ${c.dying}` : ''}${heroStars(c)}`
        : '';
      card.hint.setText(state.combat ? hp : `[${i + 1}] ${hp}`);
      // Lot 7, étape 3 : le magicien créé par le joueur (nom et couleur choisis).
      if (c?.color) {
        setCustomColor(c.id, c.color);
        card.disc.setFillStyle(characterColor(c.id));
        if (card.name.text !== c.name) card.name.setText(c.name);
        if (!card.art && card.initial.text !== c.name.charAt(0))
          card.initial.setText(c.name.charAt(0));
      }
      if (card.owner) {
        const label = this.ownerLabel(card.id);
        card.owner.setText(label.text).setColor(label.color);
      }
    });
    for (const card of this.cards) {
      const pos = selected.indexOf(card.id);
      if (pos === 0) card.box.setStrokeStyle(3, 0xffe066);
      else if (pos > 0) card.box.setStrokeStyle(3, 0xb8a04a);
      else card.box.setStrokeStyle(2, 0x3a424d);
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.bar.setPosition(0, height - UI_BAR_HEIGHT).setSize(width, UI_BAR_HEIGHT);
    // 6 portraits : on les réduit si l'écran est trop étroit.
    // Lot 5 : à gauche, les boutons « Sac » et « Quêtes » (ui/gamePanels.ts).
    const left = 96;
    const natural = this.cards.length * CARD_W + (this.cards.length - 1) * CARD_GAP;
    const k = Math.min(1, (width - left - 10) / natural);
    const x0 = Math.round(left + (width - left - natural * k) / 2);
    const y = height - UI_BAR_HEIGHT + Math.round((UI_BAR_HEIGHT - CARD_H * k) / 2);
    this.cards.forEach((card, i) =>
      card.container.setScale(k).setPosition(x0 + i * (CARD_W + CARD_GAP) * k, y),
    );
    this.mapLabel.setPosition(width - 10, 10);
    // En ligne, le cadre de la partie occupe le coin en haut à droite.
    this.fps.setPosition(width - 10, this.session.online ? 150 : 44);
    this.toast.setPosition(width / 2, height - UI_BAR_HEIGHT - 12);
    this.help.setWordWrapWidth(Math.max(300, width - 260));
  }

  private toggleFps(): void {
    this.fpsVisible = !this.fpsVisible;
    this.fps.setVisible(this.fpsVisible);
    this.fpsElapsed = Infinity;
  }

  /** Message en bas de l'écran : rouge pour un refus, bleu pour une information. */
  private showToast(message: string, kind: 'error' | 'info' = 'error'): void {
    if (!message) return;
    this.tweens.killTweensOf(this.toast);
    this.toast
      .setText(message)
      .setBackgroundColor(kind === 'info' ? 'rgba(30,70,110,0.9)' : 'rgba(160,30,30,0.85)')
      .setAlpha(1);
    this.tweens.add({
      targets: this.toast,
      alpha: 0,
      delay: kind === 'info' ? 2200 : 1000,
      duration: 400,
    });
  }

  override update(_time: number, delta: number): void {
    if (!this.fpsVisible) return;
    this.fpsElapsed += delta;
    if (this.fpsElapsed >= 250) {
      this.fpsElapsed = 0;
      this.fps.setText(`${Math.round(this.game.loop.actualFps)} images/s`);
    }
  }
}
