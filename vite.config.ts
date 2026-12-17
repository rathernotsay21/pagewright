import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// Tauri expects a fixed port and its own env prefix; see https://v2.tauri.app/start/frontend/vite/
const host = process.env['TAURI_DEV_HOST'];

export default defineConfig({
  plugins: [svelte()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host ?? false,
    ...(host ? { ws: { protocol: 'ws', host, port: 1421 } } : {}),
    watch: { ignored: ['**/src-tauri/**'] },
  },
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
    include: ['src/**/*.test.ts'],
  },
});
