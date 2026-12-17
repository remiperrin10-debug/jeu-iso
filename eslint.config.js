import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const PHASER_INTERDIT =
  'Le paquet shared doit rester pur : aucun import de Phaser (il sera réutilisé tel quel par le serveur).';

export default defineConfig(
  {
    ignores: ['**/dist/**', '**/node_modules/**', 'packages/client/public/**'],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['packages/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'phaser', message: PHASER_INTERDIT }],
          patterns: [{ group: ['phaser/*', '**/client/**'], message: PHASER_INTERDIT }],
        },
      ],
    },
  },
  prettier,
);
