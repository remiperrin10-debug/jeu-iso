import Phaser from 'phaser';
import { preloadArt } from '../render/art.ts';
import { generateTextures } from '../render/textures.ts';

/** Génère les textures puis lance le jeu ; la session (seul ou en ligne) est préparée par main.ts. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  /** Habillage : figurines et textures ; une image absente laisse le dessin provisoire. */
  preload(): void {
    preloadArt(this);
  }

  create(): void {
    try {
      if (!this.registry.get('session')) throw new Error('Aucune partie à afficher.');
      generateTextures(this);
      this.scene.start('World');
      this.scene.launch('UI');
      this.scene.launch('CombatHud');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(err);
      this.add
        .text(20, 20, `Erreur au démarrage :\n${message}`, {
          fontFamily: 'Arial, sans-serif',
          fontSize: '16px',
          color: '#ff8080',
          wordWrap: { width: this.scale.width - 40 },
        })
        .setOrigin(0, 0);
    }
  }
}
