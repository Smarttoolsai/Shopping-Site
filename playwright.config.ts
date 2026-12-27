/**
 * Runnable Playwright configuration for BazarMart BD responsive & E2E smoke tests.
 * Install Playwright locally when running:
 *   npx playwright install chromium
 *   npx playwright test
 */
export default {
  testDir: './tests/e2e',
  timeout: 30_000,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3000',
    headless: true,
    ignoreHTTPSErrors: true,
  },
  projects: [
    { name: 'w320', use: { viewport: { width: 320, height: 640 } } },
    { name: 'w375', use: { viewport: { width: 375, height: 812 } } },
    { name: 'w390', use: { viewport: { width: 390, height: 844 } } },
    { name: 'w412', use: { viewport: { width: 412, height: 915 } } },
    { name: 'w768', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'w1024', use: { viewport: { width: 1024, height: 768 } } },
    { name: 'w1280', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'w1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
};
