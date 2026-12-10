import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';

// Strict Content-Security-Policy for production builds (dev needs inline scripts for hot reload).
// connect-src: https (own sync server, and api.github.com for the in-app "check for updates" – 1.3.0);
// native apps also allow http for a self-hosted server on the home network.
// The Worker additionally sends a stricter CSP header (server/src/headers.ts) incl. frame-ancestors 'none'.
// Native builds (`vite build --mode native`, used for the Android/Windows apps): Capacitor injects its
// bridge as an inline script, so inline scripts are allowed there; no service worker is generated.
function cspFor(native: boolean): string {
  return "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'" + (native ? " 'unsafe-inline'" : '') + "; connect-src 'self' " + (native ? 'http: ' : '') + "https:; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";
}
function csp(native: boolean): Plugin {
  return {
    name: 'taraz-csp',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${cspFor(native)}" />`)
  };
}

export default defineConfig(({ mode }) => {
  const NATIVE = mode === 'native';
  return {
  base: './',
  plugins: [
    react(),
    csp(NATIVE),
    VitePWA({
      // no service worker / manifest in the Android and Windows apps (files are bundled locally)
      disable: NATIVE,
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'تراز – Taraz',
        short_name: 'تراز',
        description: 'مدیریت هوشمند مالی شما – Offline personal finance',
        lang: 'fa',
        dir: 'rtl',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0a1020',
        theme_color: '#0a1020',
        categories: ['finance', 'productivity'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024
      }
    })
  ],
  build: { target: 'es2020', chunkSizeWarningLimit: 700, outDir: NATIVE ? 'dist-native' : 'dist' },
  };
});
