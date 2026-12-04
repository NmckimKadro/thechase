// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // The prototype is a frozen reference and the harness evals it; neither is linted.
  { ignores: ['dist/', 'node_modules/', 'prototype/', 'tools/', 'ios/', 'android/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['tests/**', '*.config.*'],
    languageOptions: { globals: { ...globals.node } },
  },
  // Hard rule 2: the sim is pure and deterministic.
  {
    files: ['src/sim/**'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'navigator',
          'requestAnimationFrame',
          'performance',
          'localStorage',
        ].map((name) => ({ name, message: 'src/sim/ must not touch the DOM or wall-clock time.' })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG in src/sim/.' },
        { object: 'Date', property: 'now', message: 'The sim runs on its own fixed 60 Hz clock.' },
      ],
    },
  },
  prettier,
);
