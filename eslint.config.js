import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import eslintConfigPrettier from 'eslint-config-prettier'
import security from 'eslint-plugin-security'
import simpleImportSort from 'eslint-plugin-simple-import-sort'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(
    [
      'dist',
      'dist-ssr',
      'coverage',
      'coverage-ts',
      '.lighthouseci',
      'lighthouse-reports',
      'perf-results',
      '.scannerwork',
      'zap-reports',
      'sarif-results',
      'codeql-db',
    ],
    'solar-system/ignores',
  ),
  {
    name: 'solar-system/base',
    files: ['**/*.{ts,tsx,js,mjs}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, security.configs.recommended],
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
    languageOptions: {
      ecmaVersion: 'latest',
    },
    rules: {
      'security/detect-object-injection': 'off',
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-non-literal-regexp': 'off',
      'security/detect-unsafe-regex': 'off',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-alert': 'error',
      'max-depth': ['error', 4],
      'max-params': ['error', 6],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'simple-import-sort/imports': [
        'error',
        {
          groups: [
            // 1. Core Libraries, Node built-ins, and Third-Party Packages
            ['^node:', '^@?\\w'],
            // 2. Absolute Internal Imports (configured with @/ alias)
            ['^@/'],
            // 3. Relative Internal Imports
            ['^\\.'],
            // 4. Styles
            ['^.+\\.s?css$'],
          ],
        },
      ],
      'simple-import-sort/exports': 'error',
    },
  },
  {
    name: 'solar-system/typescript',
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', disallowTypeAnnotations: false },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
    },
  },
  {
    name: 'solar-system/browser-globals',
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*-worker.ts'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    name: 'solar-system/worker-globals',
    files: ['src/**/*-worker.ts'],
    languageOptions: {
      globals: globals.worker,
    },
  },
  {
    name: 'solar-system/src-console',
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}'],
    rules: {
      'no-console': ['error', { allow: ['warn', 'error', 'debug'] }],
    },
  },
  {
    name: 'solar-system/components-limits',
    files: ['src/components/**/*.ts'],
    ignores: ['**/*.test.ts', '**/*.spec.ts'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 420, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    name: 'solar-system/core-limits',
    files: ['src/{config,store,utils}/**/*.ts'],
    ignores: ['**/*.test.ts', '**/*.spec.ts'],
    rules: {
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 350, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    name: 'solar-system/service-worker',
    files: ['public/sw.js'],
    languageOptions: {
      globals: globals.serviceworker,
    },
  },
  {
    name: 'solar-system/node-configs',
    files: ['*.config.{js,mjs,ts}'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    name: 'solar-system/scripts-globals',
    files: ['scripts/**/*.{js,mjs}'],
    languageOptions: {
      // Includes browser globals for Playwright page.evaluate() callbacks
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },
  {
    name: 'solar-system/scripts-limits',
    files: ['scripts/**/*.{js,mjs}'],
    ignores: ['**/*.test.{js,mjs}', '**/*.spec.{js,mjs}'],
    rules: {
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 15],
    },
  },
  eslintConfigPrettier,
  {
    name: 'solar-system/curly',
    // Re-enabled after eslint-config-prettier, which turns off `curly`
    files: ['**/*.{ts,tsx,js,mjs}'],
    rules: {
      curly: ['error', 'all'],
    },
  },
])
