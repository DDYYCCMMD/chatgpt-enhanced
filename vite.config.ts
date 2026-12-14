import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'chrome111',
    outDir: 'dist',
    rollupOptions: { input: {
      popup: resolve(import.meta.dirname, 'src/popup/index.html'),
      bookmarks: resolve(import.meta.dirname, 'src/bookmarks/index.html'),
      colorOverview: resolve(import.meta.dirname, 'src/color-overview/index.html'),
    } },
  },
});
