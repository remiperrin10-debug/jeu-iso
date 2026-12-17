import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildInterieur, buildTestMaps, mapDefToTmj, parseTmj } from '../src/index.ts';

const mapsDir = new URL('../../client/public/maps/', import.meta.url);

describe('parseTmj', () => {
  for (const def of buildTestMaps()) {
    it(`la carte ${def.id} relue donne la même MapDef`, () => {
      const tmj = JSON.parse(JSON.stringify(mapDefToTmj(def))) as unknown;
      expect(parseTmj(tmj)).toEqual(def);
    });

    it(`le fichier ${def.id}.tmj livré est à jour (sinon : npm run maps)`, () => {
      const text = readFileSync(new URL(`${def.id}.tmj`, mapsDir), 'utf8');
      expect(parseTmj(JSON.parse(text))).toEqual(def);
    });
  }

  const base = (): Record<string, unknown> =>
    JSON.parse(JSON.stringify(mapDefToTmj(buildInterieur()))) as Record<string, unknown>;

  it('ignore les bits de retournement des tuiles', () => {
    const json = base();
    const layers = json['layers'] as { name: string; data?: number[] }[];
    const hauteur = layers.find((l) => l.name === 'hauteur');
    if (!hauteur?.data) throw new Error('calque hauteur absent');
    const original = parseTmj(base());
    hauteur.data = hauteur.data.map((g) => (g === 0 ? 0 : (g | 0x80000000) >>> 0));
    expect(parseTmj(json)).toEqual(original);
  });

  it('refuse une carte orthogonale', () => {
    const json = { ...base(), orientation: 'orthogonal' };
    expect(() => parseTmj(json)).toThrow(/isométrique/);
  });

  it('refuse un jeu de tuiles externe en expliquant quoi faire', () => {
    const json = base();
    json['tilesets'] = [{ firstgid: 1, source: 'regles.tsx' }];
    expect(() => parseTmj(json)).toThrow(/incorporez/);
  });

  it('refuse un calque encodé en base64', () => {
    const json = base();
    const layers = json['layers'] as Record<string, unknown>[];
    const sol = layers.find((l) => l['name'] === 'sol');
    if (!sol) throw new Error('calque sol absent');
    sol['encoding'] = 'base64';
    expect(() => parseTmj(json)).toThrow(/CSV/);
  });

  it('exige la propriété id de la carte', () => {
    const json = { ...base(), properties: [] };
    expect(() => parseTmj(json)).toThrow(/id/);
  });
});
