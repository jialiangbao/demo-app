/**
 * Pure frontend UI regression test config.
 * Self-hosts the Vite build — no backend, no database required.
 *
 * Run:     npx playwright test --config=playwright.ui.config.cjs
 * Headed:  npx playwright test --config=playwright.ui.config.cjs --headed
 * Slow:    npm run test:ui:slow        (headed + 300ms delay between actions)
 */
const baseURL = process.env.BASE_URL || 'http://localhost:4173';
const slow = !!process.env.SLOWMO;

module.exports = {
  testDir: './e2e/ui-regression',
  fullyParallel: !slow,
  forbidOnly: !!process.env.CI,
  retries: slow ? 0 : (process.env.CI ? 1 : 0),
  workers: slow ? 1 : (process.env.CI ? 2 : 1),
  timeout: slow ? 60000 : 30000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173',
    url: baseURL,
    timeout: 180000,
    reuseExistingServer: !process.env.CI && !slow,
  },
  projects: [
    {
      name: 'chrome',
      use: {
        channel: 'chrome',
        ...(slow ? { launchOptions: { slowMo: 300 } } : {}),
      },
    },
  ],
};
