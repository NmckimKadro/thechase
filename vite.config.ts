import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths so the build works from any folder (preview hosts, Capacitor).
  base: './',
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
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    environment: 'node',
  },
});
