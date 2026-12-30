// The board as a static page, built into dist-web/. Run it through `make web`,
// which compiles the Go rules first. The desktop app's build is vite.config.js.
import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';

export default defineConfig({
  root: 'web',
  // Relative, so the folder works at a domain's root or under any path.
  base: './',
  plugins: [solidPlugin()],
  // As in vite.config.js: pre-bundling would break how PGlite finds its files.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  build: { outDir: '../dist-web', emptyOutDir: true },
});
