/**
 * Internationalization (i18n) test suite.
 *
 * Tests:
 *  - All defined locale keys render correctly (no "raw key" leakage)
 *  - Language switcher changes locale and persists the choice
 *  - Both en and zh-CN locale files have the same set of keys (parity check)
 */
import { test, expect } from '@playwright/test';
import { LOCALES, findI18nLeaks, mockApi, seedStorage } from './helpers.js';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const enLocale = JSON.parse(readFileSync(resolve(__dirname, '../../src/locales/en.json'), 'utf-8'));
const zhLocale = JSON.parse(readFileSync(resolve(__dirname, '../../src/locales/zh-CN.json'), 'utf-8'));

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

    // Go to dashboard directly (authed users are redirected away from /login)
    await page.goto('/dashboard');
    await expect(page.locator('.dashboard h2')).toHaveText('仪表盘');
  });
});

test.describe('i18n key parity', () => {
  test('en and zh-CN locale files have matching keys', async () => {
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

    const enKeys = new Set(flattenKeys(enLocale));
    const zhKeys = new Set(flattenKeys(zhLocale));

    const onlyInEn = [...enKeys].filter((k) => !zhKeys.has(k));
    const onlyInZh = [...zhKeys].filter((k) => !enKeys.has(k));

    expect(onlyInEn, `Keys only in English (${onlyInEn.join(', ')})`).toEqual([]);
    expect(onlyInZh, `Keys only in Chinese (${onlyInZh.join(', ')})`).toEqual([]);
    expect(enKeys.size).toBeGreaterThan(0);
    expect(enKeys.size).toEqual(zhKeys.size);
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
