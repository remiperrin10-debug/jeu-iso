import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig({
  // Chemins relatifs : le dossier dist fonctionne servi depuis n'importe quelle URL.
  base: './',
  build: {
    outDir: `${rootDir}dist`,
    emptyOutDir: true,
    // Phaser pèse environ 1,2 Mo minifié : on relève le seuil d'avertissement.
    chunkSizeWarningLimit: 2000,
  },
  server: {
    port: 5173,
  },
});
