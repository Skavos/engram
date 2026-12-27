import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
import pkg from './package.json' with { type: 'json' };

const FSRS_BINDING = '@open-spaced-repetition/binding-wasm32-wasip1';

/**
 * The optimiser binding pins @emnapi 2.x, but its peer @napi-rs/wasm-runtime would pick up the
 * hoisted @emnapi 1.x (pulled in by Tailwind) – mismatched halves fail at runtime. Resolve
 * @emnapi for the optimiser's runtime exactly as the binding itself resolves it.
 */
function fsrsBindingEmnapi(): Plugin {
  return {
    name: 'engram:fsrs-binding-emnapi',
    enforce: 'pre',
    async resolveId(id, importer, options) {
      if (!importer || !/^@emnapi\/(core|runtime)$/.test(id)) return null;
      if (!/@napi-rs[\\/]wasm-runtime|binding-wasm32-wasip1/.test(importer)) return null;
      const binding = await this.resolve(FSRS_BINDING, undefined, { ...options, skipSelf: true });
      if (!binding) return null;
      return this.resolve(id, binding.id, { ...options, skipSelf: true });
    },
  };
}

const base = '/engram/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Which build runs on the phone, for the report in „Auswertung“.
    __BUILD__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'lokal'),
  },
  // The official FSRS optimiser ships its own wasm + WASI runtime; Vite must not pre-bundle it,
  // and the worker uses top-level await (ES module worker).
  optimizeDeps: { exclude: [FSRS_BINDING] },
  worker: { format: 'es', plugins: () => [fsrsBindingEmnapi()] },
  plugins: [
    fsrsBindingEmnapi(),
    react(),
    tailwindcss(),
    VitePWA({
      // New versions wait for a calm moment (src/ui/updates.ts) instead of replacing files mid-sprint.
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Recall',
        short_name: 'Recall',
        description: 'Ruhig lernen, klug wiederholen.',
        lang: 'de',
        start_url: base,
        scope: base,
        // Full screen: no status/navigation bar, no white system bars in dark mode. The page pads
        // itself by env(safe-area-inset-*) (index.css), so the camera cut-out covers nothing.
        display: 'fullscreen',
        orientation: 'portrait',
        // Dark, like the other own apps: Android paints the strip beside the camera and the start
        // screen in it, and a bright strip above a dark page is what stands out.
        background_color: '#0a1b1f',
        theme_color: '#0a1b1f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The optimiser (≈ 1.7 MB) runs about once a month and is fetched only then.
        globIgnores: ['**/fsrs-binding*', '**/optimizer.worker*', '**/sql-wasm*'],
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
  test: {
    include: ['src/**/__tests__/**/*.test.ts'],
    environment: 'node',
    // the contrast test reads tokens.css as text
    css: { include: [/tokens\.css/] },
  },
});
