/**
 * Compilation des dialogues ink en JSON (outil de développement : `npm run dialogues` et tests).
 * Outil de développement seulement : le jeu ne charge que le moteur d’exécution d’inkjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Compiler, CompilerOptions, JsonFileHandler } from 'inkjs/full';

/** Compile `main.ink` et ses INCLUDE ; lève une erreur lisible au moindre problème. */
export function compileInk(files: Record<string, string>, main = 'main.ink'): string {
  const errors: string[] = [];
  const source = files[main];
  if (source === undefined) throw new Error(`Fichier ${main} introuvable.`);
  const options = new CompilerOptions(
    main,
    [],
    false,
    (message, type) => {
      // 0 : information, 1 : avertissement, 2 : erreur (ErrorType d'inkjs).
      if (type === 2 || type === 1) errors.push(message);
    },
    new JsonFileHandler(files),
  );
  const story = new Compiler(source, options).Compile();
  if (errors.length > 0 || !story) throw new Error(`Erreurs ink :\n${errors.join('\n')}`);
  const json = story.ToJson();
  if (!json) throw new Error('Compilation ink vide.');
  return json;
}

/** Lit tous les fichiers .ink d'un dossier. */
export function readInkDir(dir: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const f of fs.readdirSync(dir)) {
    if (f.endsWith('.ink')) files[f] = fs.readFileSync(path.join(dir, f), 'utf8');
  }
  return files;
}
