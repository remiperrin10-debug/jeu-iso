import Phaser from 'phaser';
import type { MapDef } from '@jeu-iso/shared';
import { createInitialState, createWorld, parseTmj } from '@jeu-iso/shared';
import { MAP_FILES, START_MAP, START_SPAWN } from '../config.ts';
import { generateTextures } from '../render/textures.ts';
import { Session } from '../session.ts';

/** Charge les cartes Tiled, génère les textures, crée la session puis lance le jeu. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 2, 'Chargement…', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '20px',
        color: '#dddddd',
      })
      .setOrigin(0.5);
    for (const id of MAP_FILES) this.load.json(`map:${id}`, `maps/${id}.tmj`);
  }

  create(): void {
    try {
      generateTextures(this);
      const defs: MapDef[] = MAP_FILES.map((id) => parseTmj(this.cache.json.get(`map:${id}`)));
      const world = createWorld(defs);
      // Graine des dés : ?graine=1234 dans l'URL pour rejouer exactement une partie.
      const param = Number(new URLSearchParams(window.location.search).get('graine'));
      const seed =
        Number.isFinite(param) && param > 0
          ? Math.floor(param)
          : Math.floor(Math.random() * 1_000_000) + 1;
      const session = new Session(
        world,
        createInitialState(world, START_MAP, START_SPAWN, { seed }),
      );
      this.registry.set('session', session);
      this.scene.start('World');
      this.scene.launch('UI');
      this.scene.launch('CombatHud');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(err);
      this.children.removeAll(true);
      this.add
        .text(20, 20, `Erreur au chargement des cartes :\n${message}`, {
          fontFamily: 'Arial, sans-serif',
          fontSize: '16px',
          color: '#ff8080',
          wordWrap: { width: this.scale.width - 40 },
        })
        .setOrigin(0, 0);
    }
  }
}
