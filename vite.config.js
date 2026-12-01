import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Сборка в один HTML-файл: открывается с диска без сервера и без интернета
export default defineConfig({
  base: './',
  plugins: [preact(), viteSingleFile()],
  build: { chunkSizeWarningLimit: 4000, assetsInlineLimit: 100000000 },
  server: { port: 5180 },
});
