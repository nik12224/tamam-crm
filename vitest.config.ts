import { defineConfig } from 'vitest/config';

// Юнит-тесты чистых функций (телефоны, даты, ссылки, правила шага). Браузер не нужен.
export default defineConfig({
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
