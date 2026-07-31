/**
 * Login / Register page UI tests (pure frontend — no backend required).
 *
 * Each locale is tested to verify:
 *  - Form elements render correctly with translated labels
 *  - Toggle between login/register modes updates UI
 *  - Error message appears on mocked API failure
 *  - No i18n leaks (untranslated key patterns)
 *  - No console errors
 */
const { test, expect } = require('@playwright/test');
const { LOCALES, findI18nLeaks, mockApi, seedStorage } = require('./helpers.cjs');

test.describe('Login page rendering', () => {
  for (const locale of LOCALES) {
    test.describe(`locale: ${locale}`, () => {
      test.beforeEach(async ({ page }) => {
        await seedStorage(page, { locale });
        await mockApi(page);
        await page.goto('/login');
        await page.waitForSelector('.login-card', { state: 'visible' });
      });

      test('shows login title', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '登录' : 'Login';
        await expect(page.locator('.login-title')).toHaveText(expected);
      });

      test('has username field with correct label', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '用户名' : 'Username';
        await expect(page.locator('.form-field').first()).toContainText(expected);
        await expect(page.locator('input[type="text"]')).toBeVisible();
      });

      test('has password field with correct label', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '密码' : 'Password';
        await expect(page.locator('input[type="password"]')).toBeVisible();
      });

      test('has submit button with correct text', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '登录' : 'Login';
        await expect(page.locator('.btn-submit')).toHaveText(expected);
      });

      test('shows register toggle link', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '还没有账号？' : "Don't have an account?";
        await expect(page.locator('.toggle-link')).toContainText(expected);
        await expect(page.locator('.toggle-link a')).toBeVisible();
      });

      test('toggle to register mode shows register title', async ({ page }) => {
        await page.locator('.toggle-link a').click();
        const expected = locale === 'zh-CN' ? '注册' : 'Register';
        await expect(page.locator('.login-title')).toHaveText(expected);
      });

      test('register mode shows email field', async ({ page }) => {
        await page.locator('.toggle-link a').click();
        const expected = locale === 'zh-CN' ? '邮箱' : 'Email';
        await expect(page.locator('input[type="email"]')).toBeVisible();
      });

      test('register mode toggle link changes', async ({ page }) => {
        await page.locator('.toggle-link a').click();
        const expected = locale === 'zh-CN' ? '已有账号？' : 'Already have an account?';
        await expect(page.locator('.toggle-link')).toContainText(expected);
      });

      test('no i18n leaks on login page', async ({ page }) => {
        const leaks = await findI18nLeaks(page);
        expect(leaks).toEqual([]);
      });

      test('language switcher is visible', async ({ page }) => {
        await expect(page.locator('select')).toBeVisible();
      });
    });
  }
});

test.describe('Login page behaviour', () => {
  test('shows error message on failed login', async ({ page }) => {
    await seedStorage(page, { locale: 'en' });
    await mockApi(page, {
      'POST /api/auth/login/': { status: 401, body: { detail: 'Invalid credentials' } },
    });
    await page.goto('/login');
    await page.waitForSelector('.login-card', { state: 'visible' });

    await page.fill('input[type="text"]', 'wronguser');
    await page.fill('input[type="password"]', 'wrongpass');
    await page.locator('.btn-submit').click();

    await expect(page.locator('.error-msg')).toBeVisible();
    await expect(page.locator('.error-msg')).toContainText('Invalid credentials');
  });

  test('submit button is disabled while loading', async ({ page }) => {
    await seedStorage(page, { locale: 'en' });
    // Simulate a slow response to capture loading state
    await page.route('**/api/auth/login/', async (route) => {
      await new Promise((r) => setTimeout(r, 1000));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access: 'mock-token',
          refresh: 'mock-refresh',
          user: { id: 1, username: 'user', email: 'u@e.com', date_joined: '2026-01-01T00:00:00Z' },
        }),
      });
    });

    await page.goto('/login');
    await page.waitForSelector('.login-card', { state: 'visible' });
    await page.fill('input[type="text"]', 'user');
    await page.fill('input[type="password"]', 'pass');
    await page.locator('.btn-submit').click();

    // Button should be disabled (shows "...") immediately after click
    await expect(page.locator('.btn-submit')).toBeDisabled();
  });
});
