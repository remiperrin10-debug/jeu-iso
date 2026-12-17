import Phaser from 'phaser';

export interface ShortcutHandlers {
  /** Touches 1 à 4 (rangée du haut ou pavé numérique) ; `add` si Maj est enfoncée. */
  selectIndex: (index: number, add: boolean) => void;
  /** Touche A : tout le groupe. */
  selectAll: () => void;
  /** Espace : centrer la caméra sur la sélection. */
  centerOnSelection: () => void;
  /** G (ou F1) : grille de debug. */
  toggleGrid: () => void;
}

/**
 * Raccourcis clavier de la scène du monde. Les touches sont lues par leur code :
 * sur AZERTY, la touche « 1/& » fonctionne sans Maj.
 * F1 reste un alias de G, mais n'existe pas sur un Chromebook et ouvre l'aide de Chrome sous Windows.
 */
export function bindShortcuts(scene: Phaser.Scene, h: ShortcutHandlers): void {
  const kb = scene.input.keyboard;
  if (!kb) return;
  const K = Phaser.Input.Keyboard.KeyCodes;
  const digits = [
    [K.ONE, K.NUMPAD_ONE],
    [K.TWO, K.NUMPAD_TWO],
    [K.THREE, K.NUMPAD_THREE],
    [K.FOUR, K.NUMPAD_FOUR],
    [K.FIVE, K.NUMPAD_FIVE],
    [K.SIX, K.NUMPAD_SIX],
  ] as const;
  digits.forEach((codes, i) => {
    for (const code of codes) {
      kb.addKey(code).on('down', (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent) =>
        h.selectIndex(i, event.shiftKey),
      );
    }
  });
  kb.addKey(K.A).on('down', () => h.selectAll());
  kb.addKey(K.SPACE).on('down', () => h.centerOnSelection());
  kb.addKey(K.G).on('down', () => h.toggleGrid());
  kb.addKey(K.F1).on('down', () => h.toggleGrid());
}
