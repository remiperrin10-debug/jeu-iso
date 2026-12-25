/** Un panneau écrit mais jamais installé ne se voit ni au typage ni ailleurs : on le cherche ici. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(import.meta.dirname, '../src');
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) =>
  f.endsWith('.ts'),
);
const text = new Map(files.map((f) => [f, readFileSync(join(src, f), 'utf8')]));

describe('branchements', () => {
  it('chaque classe exportée de l’interface est créée quelque part', () => {
    const missing: string[] = [];
    for (const [f, t] of text) {
      if (!f.startsWith('ui/')) continue;
      for (const m of t.matchAll(/^export class (\w+)/gm))
        if (![...text.values()].some((x) => new RegExp(`new ${m[1]}\\(`).test(x)))
          missing.push(`${f} : ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });
});
