import { resolve } from 'node:path';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import type { Db } from './src/online/server';

/**
 * `npm run dev` answers /api/chase itself, on an in-memory Postgres (PGlite),
 * so the crew boards work without the live database. It starts empty each run.
 */
function devApi(): Plugin {
  return {
    name: 'chase-dev-api',
    apply: 'serve',
    configureServer(server) {
      let db: Promise<Db> | null = null;
      server.middlewares.use('/api/chase', (req, res) => {
        let text = '';
        req.on('data', (c: Buffer) => (text += c.toString()));
        req.on('end', () => {
          void (async () => {
            const { handle, ApiError } = await import('./src/online/server');
            db ??= import('@electric-sql/pglite').then(({ PGlite }) => {
              const pg = new PGlite();
              return { query: (q: string, p?: unknown[]) => pg.query(q, p) as never };
            });
            const op = new URL(req.url ?? '', 'http://dev').searchParams.get('op') ?? '';
            let status = 200;
            let body: unknown;
            try {
              body = await handle(
                await db,
                op,
                JSON.parse(text || '{}') as Record<string, unknown>,
              );
            } catch (e) {
              status = e instanceof ApiError ? e.status : 500;
              body = { error: e instanceof Error ? e.message : 'server' };
            }
            res.statusCode = status;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(body));
          })();
        });
      });
    },
  };
}

export default defineConfig({
  // Relative asset paths so the build works from any folder (preview hosts, Capacitor).
  base: './',
  // The commit this build is from, stamped on every logged race.
  define: { __BUILD__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev').slice(0, 7)) },
  plugins: [
    devApi(),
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
        // The crew boards' server is never cached.
        navigateFallbackDenylist: [/^\/api\//],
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
