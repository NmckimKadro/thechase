import { resolve } from 'node:path';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths so the build works from any folder (preview hosts, Capacitor).
  base: './',
  plugins: [
    // Installable web app: home screen icon, full screen, landscape, and offline play.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-32.png'],
      manifest: {
        id: './',
        name: 'The Chase',
        short_name: 'The Chase',
        description: 'Stock car racing with two thumbs.',
        start_url: './',
        scope: './',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        background_color: '#141619',
        theme_color: '#141619',
        categories: ['games', 'sports'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        // Each new deploy takes over right away, so a refresh always gets the latest build.
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  server: {
    host: true, // reachable from a phone on the same network
    open: '/',
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        // The chase-cam prototype ships with the build until its port replaces it.
        prototype: resolve(import.meta.dirname, 'prototype/index.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts', 'tools/**/*.test.ts'],
    environment: 'node',
  },
});
