import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// BASE_PATH permite publicar num subcaminho (ex.: /vistorias/ no GitHub Pages). Padrão: caminho relativo.
const base = process.env.BASE_PATH || './';

export default defineConfig({
  base,
  define: { __VERSAO__: JSON.stringify(pkg.version) },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon-180.png', 'icon-192.png', 'icon-512.png', 'logo-lle.png', 'logo-lle-marca.png'],
      manifest: {
        name: 'Vistorias',
        short_name: 'Vistorias',
        description: 'Vistoria de estruturas temporárias para eventos',
        lang: 'pt-BR',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icon-180.png', sizes: '180x180', type: 'image/png' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  build: { target: 'es2020' },
});
