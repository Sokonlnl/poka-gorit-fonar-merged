/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // Относительные пути: сборка работает и на GitHub Pages (/poka-gorit-fonar/), и в любой папке/хостинге.
  base: './',
  resolve: {
    alias: {
      '@core': dir('./src/core'),
      '@game': dir('./src/game'),
      '@ui': dir('./src/ui'),
      '@content': dir('./src/content'),
      '@app': dir('./src/app'),
    },
  },
  server: { port: 5182, strictPort: true, host: 'localhost' },
  preview: { port: 5183, strictPort: true, host: 'localhost' },
  build: {
    target: 'es2023',
    // Phaser ~1.4 МБ (≈375 КБ gzip) — ожидаемо для движка; выносится в отдельный чанк.
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      input: { town: dir('./index.html'), sea: dir('./sea.html') },
      output: {
        // У исходных иллюстраций есть пробелы и кириллица. Для CDN нужны стабильные URL.
        assetFileNames: 'assets/[hash][extname]',
        manualChunks: (id) => (id.includes('node_modules/phaser') ? 'phaser' : undefined),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,js}'],
    environment: 'node',
  },
});
