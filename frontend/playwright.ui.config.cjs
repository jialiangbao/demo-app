/**
 * Pure frontend UI regression test config.
 * Self-hosts the Vite build — no backend, no database required.
 * Run: npx playwright test --config=playwright.ui.config.cjs
 */
const baseURL = process.env.BASE_URL || 'http://localhost:4173';

module.exports = {
  testDir: './e2e/ui-regression',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 30000,
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173',
    url: baseURL,
    timeout: 180000,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: { channel: 'chromium' } },
  ],
};
