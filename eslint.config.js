// ESLint 9 (flat config) — Comunidad Eléctrica FET
// - TypeScript + React (src/**): typescript-eslint recommended, react-hooks y jsx-a11y en modo estricto.
// - Node (server/**, tests/**, scripts/**, configs): globals de Node.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'playwright-report/**', 'test-results/**', '**/*.min.js'],
  },

  js.configs.recommended,

  // ---- Cliente: TypeScript + React ----
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [...tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      eqeqeq: ['error', 'smart'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },

  // ---- Accesibilidad estricta en componentes JSX (PLAN.md §8: jsx-a11y en modo estricto) ----
  {
    files: ['src/**/*.tsx'],
    ...jsxA11y.flatConfigs.strict,
    rules: {
      ...jsxA11y.flatConfigs.strict.rules,
      // Nota: 'control-has-associated-label' no se activa porque no reconoce <label htmlFor> (falsos positivos);
      // las etiquetas de campos las cubre 'label-has-associated-control' y axe en Playwright.
      'jsx-a11y/no-autofocus': ['error', { ignoreNonDOM: true }],
    },
  },

  // ---- Pruebas del cliente (Vitest + Testing Library) ----
  {
    files: ['src/**/*.test.{ts,tsx}', 'src/test/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },

  // ---- Servidor, pruebas de API, scripts y archivos de configuración (Node) ----
  {
    files: [
      'server/**/*.{js,mjs,cjs}',
      'tests/**/*.{js,mjs,cjs}',
      'scripts/**/*.{js,mjs,cjs}',
      '*.config.{js,mjs,cjs}',
    ],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      eqeqeq: ['error', 'smart'],
      'no-console': 'off',
    },
  },
  // ---- Modo demostración: la API de server/ ejecutándose en el navegador (GitHub Pages) ----
  {
    files: ['demo/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      eqeqeq: ['error', 'smart'],
    },
  },
  {
    files: ['demo/**/*.d.ts'],
    extends: [...tseslint.configs.recommended],
  },
  {
    files: ['tests/**/*.{js,mjs,cjs}'],
    languageOptions: { globals: { ...globals.node, ...globals.vitest } },
  },

  // ---- Configuraciones y E2E en TypeScript (Node) ----
  {
    files: ['*.config.ts', 'e2e/**/*.ts'],
    extends: [...tseslint.configs.recommended],
    languageOptions: { globals: { ...globals.node } },
  },
);
