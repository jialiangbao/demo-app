/**
 * Internationalization (i18n) test suite.
 *
 * Tests:
 *  - All defined locale keys render correctly (no "raw key" leakage)
 *  - Language switcher changes locale and persists the choice
 *  - Both en and zh-CN locale files have the same set of keys (parity check)
 */
const { test, expect } = require('@playwright/test');
const { LOCALES, findI18nLeaks, mockApi, seedStorage } = require('./helpers.cjs');

test.describe('i18n locale switching', () => {
  test('switching locale on login page updates text', async ({ page }) => {
    await seedStorage(page, { locale: 'en' });
    await mockApi(page);
    await page.goto('/login');
    await page.waitForSelector('.login-card', { state: 'visible' });

    // Start in English
    await expect(page.locator('.login-title')).toHaveText('Login');
    await expect(page.locator('.btn-submit')).toHaveText('Login');

    // Switch to Chinese
    await page.locator('select').selectOption('zh-CN');
    await expect(page.locator('.login-title')).toHaveText('登录');
    await expect(page.locator('.btn-submit')).toHaveText('登录');

    // Switch back to English
    await page.locator('select').selectOption('en');
    await expect(page.locator('.login-title')).toHaveText('Login');
    await expect(page.locator('.btn-submit')).toHaveText('Login');
  });

  test('locale choice persists across page navigation', async ({ page }) => {
    await seedStorage(page, { locale: 'zh-CN', authed: true });
    await mockApi(page);

    await page.goto('/login');
    await expect(page.locator('.login-title')).toHaveText('登录');

    // Navigate to dashboard (will auto-redirect since authed)
    await page.goto('/dashboard');
    await expect(page.locator('.dashboard h2')).toHaveText('仪表盘');
  });
});

test.describe('i18n key parity', () => {
  test('en and zh-CN locale files have matching keys', async ({ page }) => {
    // Navigate to trigger locale loading, then check the i18n instance
    await seedStorage(page, { locale: 'en' });
    await mockApi(page);
    await page.goto('/login');
    await page.waitForSelector('.login-card', { state: 'visible' });

    // Access the vue-i18n instance via the Vue app
    const result = await page.evaluate(() => {
      // @ts-ignore
      const app = document.getElementById('app').__vue_app__;
      const i18n = app.config.globalProperties.$i18n;

      const enMessages = i18n.messages.en;
      const zhMessages = i18n.messages['zh-CN'];

      /**
       * Flatten a nested object to dot-notation keys.
       */
      function flattenKeys(obj, prefix = '') {
        const keys = [];
        for (const [k, v] of Object.entries(obj)) {
          const full = prefix ? `${prefix}.${k}` : k;
          if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
            keys.push(...flattenKeys(v, full));
          } else {
            keys.push(full);
          }
        }
        return keys;
      }

      const enKeys = new Set(flattenKeys(enMessages));
      const zhKeys = new Set(flattenKeys(zhMessages));

      const onlyInEn = [...enKeys].filter((k) => !zhKeys.has(k));
      const onlyInZh = [...zhKeys].filter((k) => !enKeys.has(k));

      return {
        enCount: enKeys.size,
        zhCount: zhKeys.size,
        onlyInEn,
        onlyInZh,
      };
    });

    expect(result.onlyInEn, `Keys only in English (${result.onlyInEn.join(', ')})`).toEqual([]);
    expect(result.onlyInZh, `Keys only in Chinese (${result.onlyInZh.join(', ')})`).toEqual([]);
    expect(result.enCount).toBeGreaterThan(0);
    expect(result.enCount).toEqual(result.zhCount);
  });
});

test.describe('i18n leak detection', () => {
  test('no i18n leaks on login page in both locales', async ({ page }) => {
    for (const locale of LOCALES) {
      await seedStorage(page, { locale });
      await mockApi(page);
      await page.goto('/login');
      await page.waitForSelector('.login-card', { state: 'visible' });

      const leaks = await findI18nLeaks(page);
      expect(leaks, `Leaked keys in ${locale}: ${leaks.join(', ')}`).toEqual([]);
    }
  });

  test('no i18n leaks on dashboard in both locales', async ({ page }) => {
    for (const locale of LOCALES) {
      await seedStorage(page, { locale, authed: true });
      await mockApi(page);
      await page.goto('/dashboard');

      const leaks = await findI18nLeaks(page);
      expect(leaks, `Leaked keys in ${locale}: ${leaks.join(', ')}`).toEqual([]);
    }
  });
});
