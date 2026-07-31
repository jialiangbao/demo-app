/**
 * Shared helpers for UI regression tests.
 */

export const LOCALES = ['en', 'zh-CN'];

/**
 * Walk DOM text nodes looking for untranslated i18n keys (dot-delimited patterns).
 * Returns an array of leaked key strings, or empty array if all is well.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<string[]>}
 */
export async function findI18nLeaks(page) {
  return page.evaluate(() => {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const leaks = [];
    /** Matches vue-i18n fallback patterns like "some.nested.key" */
    const KEY_RE = /^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/;
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      if (text && KEY_RE.test(text)) {
        leaks.push(text);
      }
    }
    return leaks;
  });
}

/**
 * Mock all API routes so the app works without a real backend.
 * @param {import('@playwright/test').Page} page
 * @param {object} [overrides] - optional per-test overrides
 */
export async function mockApi(page, overrides = {}) {
  await page.route('**/api/**', async (route) => {
    const requestUrl = route.request().url();

    // Safely parse URL — relative/about:blank/data: URLs cause Invalid URL error
    let path, method;
    try {
      const url = new URL(requestUrl);
      path = url.pathname;
      method = route.request().method;
    } catch {
      // Can't parse URL — pass through
      return route.continue();
    }

    // Only intercept /api/* paths
    if (!path.startsWith('/api/')) return route.continue();

    // --- Overrides from test (check before defaults so they can override) ---
    if (overrides[`${method} ${path}`]) {
      const override = overrides[`${method} ${path}`];
      return route.fulfill({
        status: override.status || 200,
        contentType: 'application/json',
        body: JSON.stringify(override.body || {}),
      });
    }

    if (path === '/api/auth/login/') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access: 'mock-access-token',
          refresh: 'mock-refresh-token',
          user: { id: 1, username: 'testuser', email: 'test@example.com', date_joined: '2026-01-15T08:00:00Z' },
        }),
      });
    }

    if (path === '/api/auth/register/') {
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          access: 'mock-access-token',
          refresh: 'mock-refresh-token',
          user: { id: 1, username: 'testuser', email: 'test@example.com', date_joined: '2026-01-15T08:00:00Z' },
        }),
      });
    }

    if (path === '/api/auth/profile/') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 1,
          username: 'testuser',
          email: 'test@example.com',
          date_joined: '2026-01-15T08:00:00Z',
        }),
      });
    }

    // --- Fallback: 404 ---
    return route.fulfill({ status: 404, body: '{}' });
  });
}

/**
 * Seed auth tokens and locale into localStorage before the page loads.
 * @param {import('@playwright/test').Page} page
 * @param {object} options
 * @param {string} [options.locale='en']
 * @param {boolean} [options.authed=false]
 * @param {object} [options.extraStorage={}]
 */
export async function seedStorage(page, { locale = 'en', authed = false, extraStorage = {} } = {}) {
  const storage = {
    locale,
    ...extraStorage,
  };
  if (authed) {
    storage.accessToken = 'mock-access-token';
    storage.refreshToken = 'mock-refresh-token';
  }
  await page.addInitScript((items) => {
    for (const [k, v] of Object.entries(items)) {
      window.localStorage.setItem(k, v);
    }
  }, storage);
}
