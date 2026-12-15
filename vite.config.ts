import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { noticeFiles } from './scripts/notices.ts';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'extension-notices',
    buildStart() {
      for (const fileName of noticeFiles) {
        const path = resolve(import.meta.dirname, fileName);
        this.addWatchFile(path);
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
      }
    },
  }],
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
