import { defineConfig } from 'vitest/config';

// Le front vit dans web/ ; le serveur Node (server/index.ts) monte Vite en middleware
// en dev et sert dist/ en prod.
export default defineConfig({
  root: 'web',
  build: { outDir: '../dist', emptyOutDir: true },
  test: { root: '.', include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
