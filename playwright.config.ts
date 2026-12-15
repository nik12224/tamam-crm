import { defineConfig, devices } from '@playwright/test';

const PORT = 8799;
export const BASE_URL = `http://localhost:${PORT}`;

/**
 * Сквозные проверки на 1440 и 390. Сервер отдельный: чистая локальная база в .wrangler/e2e
 * и тестовый пароль, поэтому ваши данные и настоящий пароль не используются.
 * Браузер: установленный Google Chrome (скачивать ничего не нужно).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  reporter: [['list']],
  use: { baseURL: BASE_URL, channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop-1440',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'mobile-390',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `rm -rf .wrangler/e2e && npx wrangler dev --local --port ${PORT} --persist-to .wrangler/e2e --var CRM_PASSWORD:e2e-test-pass`,
    url: `${BASE_URL}/login.html`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
