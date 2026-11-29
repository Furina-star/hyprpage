// Vite config for hyprpage: relative base for GitHub Pages, small modern bundle.
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
    reportCompressedSize: true,
  },
});
