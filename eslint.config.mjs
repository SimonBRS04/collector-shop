// @ts-check
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import security from 'eslint-plugin-security';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['**/node_modules/', '**/dist/', '**/coverage/', 'sandbox/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  security.configs.recommended,
  {
    rules: {
      // Parameters prefixed with "_" are required by a signature but intentionally unused
      // (e.g. "next" in an Express error handler, which Express recognises by its 4 parameters).
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Plain JavaScript scripts run by Node.js: declare its globals (console, process...).
    files: ['scripts/**/*.js'],
    languageOptions: { globals: globals.node },
  },
  prettier,
);
