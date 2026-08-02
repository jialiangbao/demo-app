/**
 * helpers.js — 共享工具函数，供所有 UI 回归测试使用
 *
 * 设计原则：
 *   - 所有测试不需要真实后端，完全通过 Playwright 的 page.route() 拦截 API 请求
 *   - 语言和认证状态通过页面加载前的 addInitScript 注入 localStorage
 *   - 与 sourcelens 项目保持一致：每个测试独立设置前置条件，不依赖其他测试
 *
 * 使用方式：
 *   import { LOCALES, findI18nLeaks, mockApi, seedStorage } from './helpers.js';
 */

// =============================================================================
// 常量
// =============================================================================

/**
 * 支持的语言列表（对应 src/locales/ 下的文件名）。
 * 所有 UI 测试都会遍历这两个 locale 各执行一遍。
 */
export const LOCALES = ['en', 'zh-CN'];

// =============================================================================
// findI18nLeaks — 国际化泄漏检测
// =============================================================================

/**
 * 遍历页面 DOM 中的所有文本节点，检测是否存在未翻译的 i18n key。
 *
 * 背景：vue-i18n 在找不到翻译 key 时，会在页面上直接显示原始 key 字符串
 * （如 "dashboard.welcome"）而不是抛错。这个函数通过正则匹配这类 dot-delimited
 * key 模式来发现问题翻译。
 *
 * 检测逻辑：
 *   1. 使用 TreeWalker 遍历 document.body 下所有文本节点
 *   2. 对每个文本节点，用正则匹配 `字母开头、含至少一个点的点分隔字符串`
 *      例如 "nav.home", "login.title" 等
 *   3. 收集所有匹配到的泄漏 key 并返回
 *
 * 局限性（已知且可接受）：
 *   - email 地址如 "user@example.com" 不会误匹配（正则要求至少一个点分隔两个纯字母段）
 *   - 但像 "file.txt" 这类点分隔纯字母的短文本可能会误报前缀，不过前端项目中
 *     通常不会有这种 DOM 文本
 *
 * @param {import('@playwright/test').Page} page — Playwright page 对象
 * @returns {Promise<string[]>} 泄漏的 i18n key 数组，无泄漏时返回空数组
 */
export async function findI18nLeaks(page) {
  return page.evaluate(() => {
    // 创建 TreeWalker，只遍历文本节点（跳过元素节点、注释等）
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT, // 只匹配文本节点
    );
    const leaks = [];

    /**
     * 匹配 vue-i18n 泄漏模式的 key：
     *   - 以字母开头
     *   - 包含一个或多个 `[字母].[字母]` 段
     *   - 典型例子：nav.home, auth.login.title
     *
     * 注意：仅匹配整段文本等于 key 模式的情况，不会误匹配段落中的 URL 或 email。
     */
    const KEY_RE = /^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/;

    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      // 空文本跳过；仅当整段文本完全匹配 key 模式时才收集
      if (text && KEY_RE.test(text)) {
        leaks.push(text);
      }
    }
    return leaks;
  });
}

// =============================================================================
// mockApi — 模拟后端 API
// =============================================================================

/**
 * 使用 Playwright 的 page.route() 拦截所有 /api/** 请求并返回模拟数据。
 * 这样前端 Vue 应用可以完全脱离后端独立运行测试。
 *
 * 拦截范围：
 *   - [**\/api\/**] — 匹配任意域名下的 /api/ 路径请求
 *
 * URL 安全解析：
 *   部分请求可能包含无效 URL（如 relative URL、about:blank、data: URLs），
 *   直接 new URL() 会抛 TypeError。此处使用 try-catch 安全处理，无效 URL
 *   直接放行（route.continue()）不拦截。
 *
 * 默认模拟的接口与返回数据：
 *   POST  /api/auth/login/    → 200 { access, refresh, user }
 *   POST  /api/auth/register/  → 201 { access, refresh, user }
 *   GET   /api/auth/profile/   → 200 { id, username, email, date_joined }
 *   其他  /api/*               → 404
 *
 * overrides 参数允许单个测试用例覆盖特定接口的返回值：
 *   mockApi(page, { 'POST /api/auth/login/': { status: 401, body: { detail: '...' } } })
 *
 * overrides 在默认处理器之前检查，确保覆盖能生效。
 *
 * @param {import('@playwright/test').Page} page — Playwright page 对象
 * @param {object} [overrides={}] — 可选，key 格式为 "METHOD /path/"
 *   例如 { 'POST /api/auth/login/': { status: 401, body: { detail: '错误信息' } } }
 */
export async function mockApi(page, overrides = {}) {
  await page.route('**/api/**', async (route) => {
    const requestUrl = route.request().url();

    // --- 安全解析 URL ---
    // 部分请求（relative URL、about:blank、data: 协议）new URL() 会报 Invalid URL
    let path, method;
    try {
      const url = new URL(requestUrl);
      path = url.pathname;
      method = route.request().method;
    } catch {
      // 无法解析的 URL 不做拦截，直接放行
      return route.continue();
    }

    // 仅拦截 /api/ 开头的路径
    if (!path.startsWith('/api/')) return route.continue();

    // --- 测试用例自定义覆盖（优先检查，保证能覆盖默认返回值）---
    const overrideKey = `${method} ${path}`;
    if (overrides[overrideKey]) {
      const override = overrides[overrideKey];
      return route.fulfill({
        status: override.status || 200,
        contentType: 'application/json',
        body: JSON.stringify(override.body || {}),
      });
    }

    // --- 默认模拟：登录 ---
    if (path === '/api/auth/login/') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tokens: {
            access: 'mock-access-token',
            refresh: 'mock-refresh-token',
          },
          user: {
            id: 1,
            username: 'testuser',
            email: 'test@example.com',
            date_joined: '2026-01-15T08:00:00Z',
          },
        }),
      });
    }

    // --- 默认模拟：注册 ---
    if (path === '/api/auth/register/') {
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          tokens: {
            access: 'mock-access-token',
            refresh: 'mock-refresh-token',
          },
          user: {
            id: 1,
            username: 'testuser',
            email: 'test@example.com',
            date_joined: '2026-01-15T08:00:00Z',
          },
        }),
      });
    }

    // --- 默认模拟：获取用户信息 ---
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

    // --- 未匹配的 API 返回 404 ---
    return route.fulfill({ status: 404, body: '{}' });
  });
}

// =============================================================================
// seedStorage — 页面加载前注入 localStorage 数据
// =============================================================================

/**
 * 在页面导航之前，通过 addInitScript 向 localStorage 注入初始数据。
 *
 * 为什么用 addInitScript 而不是 page.evaluate：
 *   addInitScript 在页面 script 执行之前就运行，因此 Vue 应用启动时就能
 *   读取到已注入的 locale 和 token，避免时序问题。
 *
 * 注入的数据项：
 *   - locale        → localStorage.setItem('locale', 'en'|'zh-CN')
 *                     用于初始化 vue-i18n 的当前语言
 *   - accessToken   → localStorage.setItem('accessToken', 'mock-access-token')
 *   - refreshToken  → localStorage.setItem('refreshToken', 'mock-refresh-token')
 *                     仅当 authed=true 时注入，用于 Pinia store 判断登录状态
 *   - extraStorage  → 任意额外的 key-value 对，按需注入
 *
 * 注意：
 *   - token 的 key 名必须与 Pinia store（src/store/user.js）中的读取 key 一致
 *   - store 使用 localStorage.getItem('accessToken') 判断登录状态，
 *     这里注入的 key 是 accessToken（驼峰命名）
 *
 * @param {import('@playwright/test').Page} page — Playwright page 对象
 * @param {object} options — 配置项
 * @param {string} [options.locale='en'] — 初始语言（'en' 或 'zh-CN'）
 * @param {boolean} [options.authed=false] — 是否注入模拟的认证 token
 * @param {object} [options.extraStorage={}] — 额外的 localStorage 键值对
 */
export async function seedStorage(page, { locale = 'en', authed = false, extraStorage = {} } = {}) {
  // 组装要注入的所有 key-value 对
  const storage = {
    locale,              // i18n 语言选择
    ...extraStorage,     // 额外的自定义数据
  };

  // 仅在需要认证状态时注入 token
  // store 会在应用启动时从 localStorage 读取这些 key 来判断是否已登录
  if (authed) {
    storage.accessToken = 'mock-access-token';
    storage.refreshToken = 'mock-refresh-token';
  }

  // addInitScript：在每个页面 script 标签执行前运行
  // 确保 Vue 应用的 Pinia store 初始化时就能读到这些数据
  await page.addInitScript((items) => {
    for (const [k, v] of Object.entries(items)) {
      window.localStorage.setItem(k, v);
    }
  }, storage); // storage 作为参数传入，避免闭包捕获问题
}
