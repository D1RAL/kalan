/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // The app shell is precached so Kalan reloads and works with no connection at all.
    // Only static build assets are cached: Firebase / Gemini requests always hit the network.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Kalan — offline-first AI study companion',
        short_name: 'Kalan',
        description:
          'Turn course notes into summaries and flashcards with on-device AI. Works offline, saves mobile data.',
        theme_color: '#0f766e',
        background_color: '#f8fafc',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        // pdf.js (~1.7 MB) is not precached: students who never import a PDF should not pay for
        // it on a data plan. It is cached on first use instead, so later imports work offline.
        globIgnores: ['**/assets/pdf*'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/pdf[.-][^/]*\.m?js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'kalan-pdfjs', expiration: { maxEntries: 10 } },
          },
        ],
        navigateFallback: 'index.html',
        // The Firebase SDK bundle is larger than Workbox's 2 MiB default.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
