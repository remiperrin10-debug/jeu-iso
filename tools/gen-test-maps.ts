/**
 * Génère les deux cartes de test au format Tiled JSON (.tmj), ainsi que les images de
 * tuiles qui permettent de les ouvrir et de les modifier dans Tiled.
 *
 * Usage : npm run maps   (Node ≥ 22.18 exécute le TypeScript directement)
 */
import { deepStrictEqual } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  GENERATED_TILESETS,
  MARKER_TILES,
  TILE_H,
  TILE_W,
  Z_MAX,
  buildTestMaps,
  mapDefToTmj,
  parseTmj,
} from '../packages/shared/src/index.ts';
import type { Rgba } from './png.ts';
import { createImage, drawGlyph, encodePng, fillDiamond } from './png.ts';

const outDir = fileURLToPath(new URL('../packages/client/public/maps/', import.meta.url));
mkdirSync(`${outDir}tuiles`, { recursive: true });

/** JSON indenté, mais avec les listes de nombres sur une seule ligne (comme Tiled). */
function toTiledJson(value: unknown): string {
  return `${JSON.stringify(value, null, 1).replace(/\[\s*(-?\d+(?:,\s*-?\d+)*)\s*\]/g, (_m, nums: string) => `[${nums.replace(/\s+/g, '')}]`)}\n`;
}

for (const def of buildTestMaps()) {
  const tmj = mapDefToTmj(def);
  const text = toTiledJson(tmj);
  // Vérification : relire le fichier écrit redonne exactement la même carte.
  deepStrictEqual(parseTmj(JSON.parse(text)), def);
  const file = `${outDir}${def.id}.tmj`;
  writeFileSync(file, text);
  console.log(`Carte écrite : ${file} (${def.width} × ${def.height}, ${def.cells.length} cases)`);
}

// Images des jeux de tuiles (pour Tiled uniquement).
const WHITE: Rgba = [255, 255, 255, 255];
const BLACK: Rgba = [20, 20, 20, 255];

const sol = createImage(TILE_W, TILE_H);
fillDiamond(sol, 0, 0, TILE_W, TILE_H, [78, 125, 58, 255]);

const hauteurs = createImage(TILE_W * (Z_MAX + 1), TILE_H);
for (let z = 0; z <= Z_MAX; z++) {
  const t = z / Z_MAX;
  const color: Rgba = [
    Math.round(78 + t * 150),
    Math.round(125 + t * 90),
    Math.round(58 + t * 120),
    255,
  ];
  fillDiamond(hauteurs, z * TILE_W, 0, TILE_W, TILE_H, color);
  drawGlyph(hauteurs, String(z), z * TILE_W + TILE_W / 2, TILE_H / 2, 3, z > 3 ? BLACK : WHITE);
}

const marqueurs = createImage(TILE_W * GENERATED_TILESETS.marqueurs.tilecount, TILE_H);
fillDiamond(marqueurs, MARKER_TILES.bloque * TILE_W, 0, TILE_W, TILE_H, [107, 107, 115, 220]);
drawGlyph(marqueurs, 'X', MARKER_TILES.bloque * TILE_W + 32, 16, 3, WHITE);
fillDiamond(marqueurs, MARKER_TILES.escalier * TILE_W, 0, TILE_W, TILE_H, [179, 155, 114, 220]);
drawGlyph(marqueurs, 'E', MARKER_TILES.escalier * TILE_W + 32, 16, 3, BLACK);
fillDiamond(marqueurs, MARKER_TILES.difficile * TILE_W, 0, TILE_W, TILE_H, [110, 82, 51, 200]);
fillDiamond(marqueurs, MARKER_TILES.tresDifficile * TILE_W, 0, TILE_W, TILE_H, [60, 44, 28, 220]);
// Lot 8 : ouvertures dans les murs.
fillDiamond(marqueurs, MARKER_TILES.meurtriere * TILE_W, 0, TILE_W, TILE_H, [90, 120, 170, 220]);
drawGlyph(marqueurs, 'M', MARKER_TILES.meurtriere * TILE_W + 32, 16, 3, WHITE);
fillDiamond(marqueurs, MARKER_TILES.fenetre * TILE_W, 0, TILE_W, TILE_H, [140, 180, 230, 220]);
drawGlyph(marqueurs, 'F', MARKER_TILES.fenetre * TILE_W + 32, 16, 3, BLACK);
// Lot 8, étape 3 : nature des cases (eau, bois, pierre, feuillage, ruine).
for (const [tile, rgba, glyph] of [
  [MARKER_TILES.eau, [52, 104, 170, 220], 'O'],
  [MARKER_TILES.bois, [150, 104, 60, 220], 'B'],
  [MARKER_TILES.pierre, [140, 140, 150, 220], 'P'],
  [MARKER_TILES.feuillage, [46, 120, 52, 220], 'V'],
  [MARKER_TILES.ruine, [120, 110, 96, 220], 'R'],
  // Cartes de survie : vide d'un ravin, roche pleine.
  [MARKER_TILES.gouffre, [16, 14, 24, 235], 'G'],
  [MARKER_TILES.roche, [70, 66, 74, 235], 'K'],
] as const) {
  fillDiamond(marqueurs, tile * TILE_W, 0, TILE_W, TILE_H, [...rgba]);
  drawGlyph(marqueurs, glyph, tile * TILE_W + 32, 16, 3, WHITE);
}

const images = { sol, hauteurs, marqueurs } as const;
for (const name of Object.keys(GENERATED_TILESETS) as (keyof typeof GENERATED_TILESETS)[]) {
  const file = `${outDir}${GENERATED_TILESETS[name].image}`;
  writeFileSync(file, encodePng(images[name]));
  console.log(`Image de tuiles écrite : ${file}`);
}
