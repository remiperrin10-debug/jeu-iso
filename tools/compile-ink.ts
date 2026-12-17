/**
 * Compile les dialogues ink (packages/shared/ink) dans packages/shared/src/content/story.gen.ts.
 * Usage : npm run dialogues
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileInk, readInkDir } from './ink.ts';

const inkDir = fileURLToPath(new URL('../packages/shared/ink/', import.meta.url));
const out = fileURLToPath(new URL('../packages/shared/src/content/story.gen.ts', import.meta.url));

const json = compileInk(readInkDir(inkDir));
fs.writeFileSync(
  out,
  `// Fichier généré par « npm run dialogues » à partir de packages/shared/ink : ne pas modifier.\n` +
    `export const STORY_JSON = ${JSON.stringify(json)};\n`,
);
console.log(`Dialogues compilés : ${out} (${Math.round(json.length / 1024)} Ko)`);
