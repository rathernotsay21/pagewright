import { createReadStream, existsSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Hands the browser preview the bundled classics, as the app's resources do. */
const serveClassics: Connect.NextHandleFunction = (request, response, next) => {
  const name = decodeURIComponent((request.url ?? '').replace(/^\//, ''));
  const path = new URL(`./src-tauri/classics/${name}`, import.meta.url);
  if (!/^[a-z0-9-]+\.(epub|txt|pdf|jpg)$/.test(name) || !existsSync(path)) {
    next();
    return;
  }
  response.setHeader('Content-Type', 'application/octet-stream');
  createReadStream(path).pipe(response);
};

/** Both the development server and `vite preview` (which the screen tests use) serve them. */
const starterShelf: Plugin = {
  name: 'pagewright-starter-shelf',
  configureServer(server) {
    server.middlewares.use('/classics', serveClassics);
  },
  configurePreviewServer(server) {
    server.middlewares.use('/classics', serveClassics);
  },
};

// Tauri expects a fixed port and its own env prefix; see https://v2.tauri.app/start/frontend/vite/
const host = process.env['TAURI_DEV_HOST'];

export default defineConfig({
  plugins: [svelte(), starterShelf],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host ?? false,
    ...(host ? { ws: { protocol: 'ws', host, port: 1421 } } : {}),
    watch: { ignored: ['**/src-tauri/**'] },
  },
  // The screen tests run against the built app on the same port.
  preview: { port: 1420, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    // Safari 16 is the WebKit that ships with macOS 13, the oldest supported Mac.
    target: 'safari16',
    sourcemap: false,
  },
  // Module workers can split code, so pdf.js loads only when a PDF is imported.
  worker: { format: 'es' },
  // The dev server only scans index.html for dependencies; scanning the import worker too means
  // its libraries are bundled at startup, not on first import, which would reload the page.
  optimizeDeps: { entries: ['index.html', 'src/lib/import/worker.ts'] },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
