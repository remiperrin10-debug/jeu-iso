/**
 * Mini-encodeur PNG (RGBA 8 bits) pour dessiner les images de tuiles destinées à Tiled.
 * Le jeu ne les utilise pas : ses graphismes sont générés en code.
 */
import { deflateSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of buf) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export interface Image {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export function createImage(width: number, height: number): Image {
  return { width, height, rgba: new Uint8Array(width * height * 4) };
}

export type Rgba = readonly [number, number, number, number];

export function setPixel(img: Image, x: number, y: number, c: Rgba): void {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.rgba[i] = c[0];
  img.rgba[i + 1] = c[1];
  img.rgba[i + 2] = c[2];
  img.rgba[i + 3] = c[3];
}

/** Losange plein de taille w × h dont le coin haut-gauche de la boîte est (ox, oy). */
export function fillDiamond(
  img: Image,
  ox: number,
  oy: number,
  w: number,
  h: number,
  c: Rgba,
): void {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = Math.abs(x + 0.5 - w / 2) / (w / 2);
      const ny = Math.abs(y + 0.5 - h / 2) / (h / 2);
      if (nx + ny <= 1) setPixel(img, ox + x, oy + y, c);
    }
  }
}

/** Police 3 × 5 pour les chiffres 0 à 9 et la lettre X. */
const GLYPHS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  E: ['111', '100', '110', '100', '111'],
  B: ['110', '101', '110', '101', '110'],
  F: ['111', '100', '110', '100', '100'],
  M: ['101', '111', '111', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  P: ['110', '101', '110', '100', '100'],
  R: ['110', '101', '110', '101', '101'],
  V: ['101', '101', '101', '101', '010'],
  X: ['101', '101', '010', '101', '101'],
};

/** Écrit un caractère (agrandi `scale` fois) centré sur (cx, cy). */
export function drawGlyph(
  img: Image,
  ch: string,
  cx: number,
  cy: number,
  scale: number,
  c: Rgba,
): void {
  const rows = GLYPHS[ch];
  if (!rows) return;
  const ox = Math.round(cx - (3 * scale) / 2);
  const oy = Math.round(cy - (5 * scale) / 2);
  rows.forEach((row, ry) => {
    [...row].forEach((bit, rx) => {
      if (bit !== '1') return;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++)
          setPixel(img, ox + rx * scale + dx, oy + ry * scale + dy, c);
      }
    });
  });
}

export function encodePng(img: Image): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(img.width, 0);
  header.writeUInt32BE(img.height, 4);
  header[8] = 8; // profondeur
  header[9] = 6; // RGBA
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  const raw = Buffer.alloc((img.width * 4 + 1) * img.height);
  for (let y = 0; y < img.height; y++) {
    raw[y * (img.width * 4 + 1)] = 0; // filtre « aucun »
    Buffer.from(img.rgba.buffer, y * img.width * 4, img.width * 4).copy(
      raw,
      y * (img.width * 4 + 1) + 1,
    );
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
