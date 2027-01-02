/**
 * Graphismes provisoires, générés en code (Graphics.generateTexture) : aucun fichier image.
 * Les textures sont blanches ou en niveaux de gris, puis teintées à l'affichage.
 */
import type Phaser from 'phaser';
import { LEVEL_PX, Z_MAX } from '@jeu-iso/shared';

/** Losange supérieur dessiné avec 1 px de débord de chaque côté, pour éviter les jointures. */
const TW = 66;
const TH = 34;
const HALF_W = TW / 2;
const HALF_H = TH / 2;

/** Épaisseur visuelle d'un tablier de pont, en pixels. */
export const DECK_THICKNESS = 6;

/** Gabarit d'un pion : les pieds sont au point (w / 2, feetY). */
export const PAWN = { w: 30, h: 48, feetY: 45 } as const;

export const TEX = {
  block: (levels: number): string => `block-${levels}`,
  stairs: (levels: number): string => `stairs-${levels}`,
  deck: 'deck',
  hover: 'hover',
  /** Liseré d'un bord de haut de mur : n, e, s ou o (à l'écran : haut droite, bas droite…). */
  rim: (side: number): string => `rim-${side}`,
  pawn: 'pawn',
  pawnOutline: 'pawn-outline',
  ring: 'ring',
  shadow: 'shadow',
  arrow: 'arrow',
  pathDot: 'path-dot',
  // Lot 5
  chest: 'chest',
  crate: 'crate',
  sack: 'sack',
  marker: 'quest-marker',
} as const;

/** Origine verticale d'une texture de bloc dont les faces mesurent `facePx` pixels. */
export function blockOriginY(facePx: number): number {
  return HALF_H / (TH + facePx);
}

type Pt = { x: number; y: number };

function topDiamond(): Pt[] {
  return [
    { x: HALF_W, y: 0 },
    { x: TW, y: HALF_H },
    { x: HALF_W, y: TH },
    { x: 0, y: HALF_H },
  ];
}

function drawBlock(
  g: Phaser.GameObjects.Graphics,
  facePx: number,
  stairs: boolean,
  planks: boolean,
): void {
  if (facePx > 0) {
    // Face gauche (vers +y) plus claire, face droite (vers +x) plus sombre.
    g.fillStyle(0xb8b8b8, 1);
    g.fillPoints(
      [
        { x: 0, y: HALF_H },
        { x: HALF_W, y: TH },
        { x: HALF_W, y: TH + facePx },
        { x: 0, y: HALF_H + facePx },
      ],
      true,
    );
    g.fillStyle(0x8e8e8e, 1);
    g.fillPoints(
      [
        { x: HALF_W, y: TH },
        { x: TW, y: HALF_H },
        { x: TW, y: HALF_H + facePx },
        { x: HALF_W, y: TH + facePx },
      ],
      true,
    );
    // Traits de niveau sur les faces, un par niveau de hauteur.
    g.lineStyle(1, 0x000000, 0.12);
    for (let y = LEVEL_PX; y < facePx; y += LEVEL_PX) {
      g.lineBetween(0, HALF_H + y, HALF_W, TH + y);
      g.lineBetween(HALF_W, TH + y, TW, HALF_H + y);
    }
  }
  g.fillStyle(0xffffff, 1);
  g.fillPoints(topDiamond(), true);
  if (stairs) {
    // Marches : bandes parallèles à un côté du losange.
    g.lineStyle(2, 0x000000, 0.28);
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      g.lineBetween(HALF_W * t, HALF_H + HALF_H * t, HALF_W + HALF_W * t, HALF_H * t);
    }
  }
  if (planks) {
    g.lineStyle(1, 0x000000, 0.22);
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      g.lineBetween(HALF_W * t, HALF_H - HALF_H * t, HALF_W + HALF_W * t, TH - HALF_H * t);
    }
  }
  g.lineStyle(1, 0x000000, 0.2);
  g.strokePoints(topDiamond(), true);
}

export function generateTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics({}, false);
  const make = (key: string, w: number, h: number, draw: () => void): void => {
    g.clear();
    draw();
    g.generateTexture(key, w, h);
  };

  for (let levels = 0; levels <= Z_MAX; levels++) {
    const face = levels * LEVEL_PX;
    make(TEX.block(levels), TW, TH + face, () => drawBlock(g, face, false, false));
    make(TEX.stairs(levels), TW, TH + face, () => drawBlock(g, face, true, false));
  }
  make(TEX.deck, TW, TH + DECK_THICKNESS, () => drawBlock(g, DECK_THICKNESS, false, true));
  // Un reflet sur l'eau (render/mapView.ts).
  make('vie-reflet', 30, 10, () => {
    g.fillStyle(0xd8f6ff, 0.35).fillEllipse(15, 5, 28, 6);
    g.fillStyle(0xffffff, 0.85).fillEllipse(15, 5, 13, 2.4);
  });

  // Bords du losange : 0 vers (x, y−1), 1 vers (x+1, y), 2 vers (x, y+1), 3 vers (x−1, y).
  topDiamond().forEach((a, i, all) => {
    const b = all[(i + 1) % all.length] ?? a;
    make(TEX.rim(i), TW, TH, () => {
      g.lineStyle(2.5, 0xffffff, 1);
      g.lineBetween(a.x, a.y, b.x, b.y);
    });
  });
  make(TEX.hover, TW, TH, () => {
    g.fillStyle(0xffffff, 0.22);
    g.fillPoints(topDiamond(), true);
    g.lineStyle(3, 0xffffff, 1);
    g.strokePoints(
      [
        { x: HALF_W, y: 2 },
        { x: TW - 3, y: HALF_H },
        { x: HALF_W, y: TH - 2 },
        { x: 3, y: HALF_H },
      ],
      true,
    );
  });

  const pawnShape = (fill: boolean): void => {
    const cx = PAWN.w / 2;
    if (fill) {
      g.fillStyle(0xffffff, 1);
      g.fillEllipse(cx, 32, 24, 26);
      g.fillCircle(cx, 12, 9);
      g.lineStyle(2, 0x000000, 0.55);
      g.strokeEllipse(cx, 32, 24, 26);
      g.strokeCircle(cx, 12, 9);
    } else {
      g.lineStyle(3, 0xffffff, 1);
      g.strokeEllipse(cx, 32, 24, 26);
      g.strokeCircle(cx, 12, 9);
    }
  };
  make(TEX.pawn, PAWN.w, PAWN.h, () => pawnShape(true));
  make(TEX.pawnOutline, PAWN.w, PAWN.h, () => pawnShape(false));

  make(TEX.ring, 44, 24, () => {
    g.lineStyle(3, 0xffffff, 1);
    g.strokeEllipse(22, 12, 38, 18);
  });
  make(TEX.shadow, 32, 16, () => {
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(16, 8, 28, 12);
  });
  make(TEX.arrow, 12, 10, () => {
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(0, 0, 12, 5, 0, 10);
  });
  make(TEX.pathDot, 10, 6, () => {
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(5, 3, 10, 6);
  });
  // Lot 5 : coffre, caisse renversée, sac de butin (teintés à l'affichage).
  make(TEX.chest, 30, 24, () => {
    g.fillStyle(0xffffff, 1);
    g.fillRect(2, 8, 26, 15);
    g.fillRoundedRect(2, 1, 26, 10, 4);
    g.lineStyle(2, 0x000000, 0.6);
    g.strokeRect(2, 8, 26, 15);
    g.strokeRoundedRect(2, 1, 26, 10, 4);
    g.fillStyle(0x000000, 0.55);
    g.fillRect(13, 9, 4, 5);
  });
  make(TEX.crate, 30, 24, () => {
    g.fillStyle(0xffffff, 1);
    g.fillRect(3, 5, 24, 18);
    g.lineStyle(2, 0x000000, 0.55);
    g.strokeRect(3, 5, 24, 18);
    g.lineBetween(3, 5, 27, 23);
    g.lineBetween(27, 5, 3, 23);
  });
  make(TEX.sack, 26, 26, () => {
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(13, 17, 22, 16);
    g.fillTriangle(8, 4, 18, 4, 13, 11);
    g.lineStyle(2, 0x000000, 0.55);
    g.strokeEllipse(13, 17, 22, 16);
  });
  make(TEX.marker, 16, 22, () => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(5, 0, 6, 14, 3);
    g.fillCircle(8, 19, 3);
  });
  g.destroy();
}
