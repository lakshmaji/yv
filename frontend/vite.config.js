import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';
import { sentryVitePlugin } from '@sentry/vite-plugin';

// The version anchor is the root package.json, deliberately not
// frontend/package.json (which has none, see its own description field) —
// reusing it here means the release tag Sentry sees on uploaded source maps
// is the same one the running app reports at init.
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));

// A source map only needs to exist long enough for the plugin to upload it.
// Gated on SENTRY_AUTH_TOKEN so a build without it (local dev, forks, PRs)
// behaves exactly as before — nothing is generated or shipped.
const sentryEnabled = !!process.env.SENTRY_AUTH_TOKEN;

export default defineConfig({
  plugins: [
    solidPlugin(),
    sentryEnabled &&
      sentryVitePlugin({
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        release: { name: pkg.version },
        sourcemaps: { filesToDeleteAfterUpload: ['**/*.map'] },
      }),
  ].filter(Boolean),
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: sentryEnabled,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  // PGlite ships its own WASM and data bundles and loads them relative to its
  // module URL; pre-bundling would rewrite that URL and break the load.
  optimizeDeps: {
    exclude: ['@electric-sql/pglite'],
  },
  worker: {
    format: 'es',
  },
  test: {
    projects: [
      // Pure logic, no DOM. Reads docs/examples/ (outside this root) so the
      // documented example board is replayed, not just parsed.
      {
        extends: true,
        server: { fs: { allow: ['..'] } },
        // *.int.test.ts matches *.test.ts too: without the exclude every
        // integration test also ran here, under the 5s default timeout.
        test: { name: 'unit', environment: 'node', include: ['src/**/*.test.ts'], exclude: ['src/**/*.int.test.ts'] },
      },
      // Real modules wired together: PGlite in Node, the simulation worker.
      // Also reads docs/examples/, to run the documented board end to end.
      {
        extends: true,
        server: { fs: { allow: ['..'] } },
        test: {
          name: 'integration',
          environment: 'node',
          include: ['src/**/*.int.test.ts'],
          testTimeout: 30000,
          hookTimeout: 30000,
        },
      },
      // Components rendered into jsdom.
      {
        extends: true,
        resolve: { conditions: ['development', 'browser'] },
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['src/**/*.int.test.tsx'],
          testTimeout: 30000,
        },
      },
    ],
  },
});
