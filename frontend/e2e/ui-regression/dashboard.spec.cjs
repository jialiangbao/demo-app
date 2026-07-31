/**
 * Dashboard page UI tests (pure frontend — no backend required).
 *
 * Tests:
 *  - Dashboard renders correctly when authenticated (mock API)
 *  - Profile information is displayed with correct labels
 *  - Welcome message contains username
 *  - Authenticated header shows user greeting and logout
 *  - No i18n leaks or console errors
 */
const { test, expect } = require('@playwright/test');
const { LOCALES, findI18nLeaks, mockApi, seedStorage } = require('./helpers.cjs');

test.describe('Dashboard page', () => {
  for (const locale of LOCALES) {
    test.describe(`locale: ${locale}`, () => {
      test.beforeEach(async ({ page }) => {
        await seedStorage(page, { locale, authed: true });
        await mockApi(page);
        await page.goto('/dashboard');
      });

      test('shows dashboard title', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '仪表盘' : 'Dashboard';
        await expect(page.locator('.dashboard h2')).toHaveText(expected);
      });

      test('shows welcome message with username', async ({ page }) => {
        if (locale === 'zh-CN') {
          await expect(page.locator('.welcome')).toContainText('欢迎');
          await expect(page.locator('.welcome')).toContainText('testuser');
        } else {
          await expect(page.locator('.welcome')).toContainText('Welcome');
          await expect(page.locator('.welcome')).toContainText('testuser');
        }
      });

      test('shows profile card with info rows', async ({ page }) => {
        await expect(page.locator('.profile-card')).toBeVisible();

        const expectedProfileHeader = locale === 'zh-CN' ? '个人信息' : 'Profile Info';
        await expect(page.locator('.profile-card h3')).toHaveText(expectedProfileHeader);

        // Should have at least 4 info rows (userId, username, email, date)
        const rows = page.locator('.info-row');
        await expect(rows).toHaveCount(4);

        const expectedUserId = locale === 'zh-CN' ? '用户ID' : 'User ID';
        await expect(rows.nth(0).locator('.label')).toHaveText(expectedUserId);
        await expect(rows.nth(0)).toContainText('1');

        const expectedUsername = locale === 'zh-CN' ? '用户名' : 'Username';
        await expect(rows.nth(1).locator('.label')).toHaveText(expectedUsername);
        await expect(rows.nth(1)).toContainText('testuser');

        const expectedEmail = locale === 'zh-CN' ? '邮箱' : 'Email';
        await expect(rows.nth(2).locator('.label')).toHaveText(expectedEmail);
        await expect(rows.nth(2)).toContainText('test@example.com');

        const expectedDate = locale === 'zh-CN' ? '注册时间' : 'Joined';
        await expect(rows.nth(3).locator('.label')).toHaveText(expectedDate);
      });

      test('header shows user greeting and logout button', async ({ page }) => {
        await expect(page.locator('.user-greeting')).toContainText('testuser');

        const logoutText = locale === 'zh-CN' ? '退出登录' : 'Logout';
        await expect(page.locator('.btn-logout')).toHaveText(logoutText);
      });

      test('no i18n leaks on dashboard', async ({ page }) => {
        const leaks = await findI18nLeaks(page);
        expect(leaks).toEqual([]);
      });
    });
  }
});

test.describe('Dashboard auth guard', () => {
  test('redirects unauthenticated users to login', async ({ page }) => {
    await seedStorage(page, { locale: 'en', authed: false });
    await mockApi(page);
    await page.goto('/dashboard');

    // Should redirect to login page
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('.login-card')).toBeVisible();
  });

  test('redirects authenticated users from login to dashboard', async ({ page }) => {
    await seedStorage(page, { locale: 'en', authed: true });
    await mockApi(page);
    await page.goto('/login');

    // Should redirect to dashboard
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('.dashboard h2')).toBeVisible();
  });
});
