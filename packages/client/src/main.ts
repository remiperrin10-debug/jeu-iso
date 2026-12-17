import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.ts';
import { CombatHud } from './scenes/CombatHud.ts';
import { UIScene } from './scenes/UIScene.ts';
import { WorldScene } from './scenes/WorldScene.ts';

declare global {
  interface Window {
    /** Accès au jeu depuis la console du navigateur, en mode développement seulement. */
    jeuIso?: Phaser.Game;
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jeu',
  backgroundColor: '#1b1f24',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  render: { antialias: true, roundPixels: false },
  disableContextMenu: true,
  scene: [BootScene, WorldScene, UIScene, CombatHud],
});

if (import.meta.env.DEV) window.jeuIso = game;
