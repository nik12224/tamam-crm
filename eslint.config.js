import js from '@eslint/js';
import globals from 'globals';
import importPlugin from 'eslint-plugin-import';
import prettier from 'eslint-config-prettier';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

const unusedVars = [
  'warn',
  {
    vars: 'all',
    args: 'none',
    varsIgnorePattern: '^_',
    argsIgnorePattern: '^_',
    destructuredArrayIgnorePattern: '^_',
    caughtErrors: 'none',
  },
];

export default tseslint.config(
  // Файлы, которые линтер не проверяет
  {
    ignores: ['public/app', '.wrangler', 'dumps', '**/node_modules', 'src/shared/ui/glass/vendor'],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Весь TypeScript: интерфейсы с I, типы с T, константы UPPER_CASE, импорты, консоль
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { import: importPlugin },
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': unusedVars,
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
      'import/no-duplicates': 'error',
      // Числа с смыслом выносим в именованные константы (src/server/config, src/shared/config)
      '@typescript-eslint/no-magic-numbers': [
        'warn',
        {
          ignore: [0, 1, -1, 2, 100],
          ignoreArrayIndexes: true,
          ignoreEnums: true,
          ignoreNumericLiteralTypes: true,
          ignoreTypeIndexes: true,
          ignoreReadonlyClassProperties: true,
        },
      ],
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'interface',
          format: ['PascalCase'],
          custom: { regex: '^I[A-Z]', match: true },
        },
        {
          selector: 'typeAlias',
          format: ['PascalCase'],
          custom: { regex: '^T[A-Z]', match: true },
        },
        { selector: 'class', format: ['PascalCase'] },
        { selector: 'typeParameter', format: ['PascalCase'] },
      ],
    },
  },

  // В тестах числа в проверках допустимы
  {
    files: ['**/*.test.ts', 'e2e/**', 'src/shared/ui/glass/**', 'src/shared/ui/Icon.tsx'],
    rules: { '@typescript-eslint/no-magic-numbers': 'off' },
  },

  // React-интерфейс
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/server/**'],
    languageOptions: { globals: { ...globals.browser } },
    settings: { react: { version: 'detect' } },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactPlugin.configs['jsx-runtime'].rules,
      'react/jsx-filename-extension': ['error', { extensions: ['.tsx'] }],
      'react/prop-types': 'off',
      'react/jsx-no-target-blank': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },

  // Скрипты владельца (npm run user:*) работают в Node
  {
    files: ['scripts/**/*.mjs', 'public/helper/**/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
  },

  // Серверная часть и конфиги
  {
    files: ['src/server/**/*.ts', '*.config.{js,ts}'],
    languageOptions: { globals: { ...globals.node, ...globals.worker } },
  },

  // Отключает правила, которые спорят с Prettier. Всегда последним.
  prettier,
);
