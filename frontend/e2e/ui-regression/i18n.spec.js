/**
 * i18n.spec.js — 国际化（i18n）专项测试
 *
 * =============================================================================
 * 测试架构
 * =============================================================================
 *
 * 国际化测试分三个层次：
 *   1. 静态层面 — 检查 locale JSON 文件的 key 结构是否对等（无需浏览器）
 *   2. 运行时切换 — 验证语言下拉框切换后页面文案实时更新
 *   3. 运行时泄漏 — 验证所有页面的 DOM 中不存在未翻译的 raw key
 *
 * 为什么需要独立的 i18n 测试文件：
 *   虽然 login.spec.js 和 dashboard.spec.js 中也有 i18n 相关测试，
 *   但独立的 i18n 测试专注以下交叉覆盖：
 *     - 切换语言后所有文案更新（不只是初始渲染）
 *     - locale 选择跨页面持久化
 *     - key 结构对等性（漏翻一个 key，测试立即发现）
 *     - 跨页面的泄漏检测（不是每个页面单独检测）
 */

// =============================================================================
// 依赖导入
// =============================================================================
import { test, expect } from '@playwright/test';
import { LOCALES, findI18nLeaks, mockApi, seedStorage } from './helpers.js';

/**
 * Node.js 文件系统导入 — 用于读取 locale JSON 文件做 key 对等检查。
 *
 * 为什么用 fs 而不是通过浏览器访问 vue-i18n 内部 API：
 *   vue-i18n v9 在 Composition API 模式（legacy: false）下，
 *   其内部 $i18n.messages 的访问路径在不同版本中不一致。
 *   直接读取 JSON 文件更可靠、更快、不依赖浏览器环境。
 *
 * import.meta.url → fileURLToPath → dirname：
 *   在 ES Module 中，__dirname 不可用。需要通过 import.meta.url
 *   获取当前模块的文件路径，再转换为目录路径。
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// 计算当前文件所在目录，用于构造 locale 文件的绝对路径
const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * 加载两个 locale JSON 文件到内存。
 *
 * 路径计算：
 *   __dirname  = e2e/ui-regression/
 *   resolve()  = e2e/ui-regression/../../src/locales/en.json
 *              = src/locales/en.json
 *
 * 这两个对象在 key parity 测试中使用，不涉及浏览器。
 */
const enLocale = JSON.parse(readFileSync(resolve(__dirname, '../../src/locales/en.json'), 'utf-8'));
const zhLocale = JSON.parse(readFileSync(resolve(__dirname, '../../src/locales/zh-CN.json'), 'utf-8'));

// =============================================================================
// 分组 1: 运行时语言切换测试
// =============================================================================

test.describe('i18n locale switching', () => {

  /**
   * 测试 1: 在登录页切换语言 → 页面文案实时更新
   *
   * 测试流程：
   *   1. 以英文 locale 加载登录页
   *   2. 验证标题和按钮为英文
   *   3. 通过 <select> 切换到 zh-CN
   *   4. 验证标题和按钮变为中文
   *   5. 切回英文，验证恢复为英文
   *
   * 为什么测试"切回去"：
   *   确保切换不是单向的（如某些状态未清理导致切不回去），
   *   验证 vue-i18n 的 locale 切换是真正的响应式双向切换。
   *
   * 选择器：select → LanguageSwitcher 组件的 <select> 元素
   *   selectOption('zh-CN') → 对应 <option value="zh-CN">中文</option>
   */
  test('switching locale on login page updates text', async ({ page }) => {
    // 设置初始语言为英文
    await seedStorage(page, { locale: 'en' });
    await mockApi(page);
    await page.goto('/login');
    await page.waitForSelector('.login-card', { state: 'visible' });

    // 确认当前为英文
    await expect(page.locator('.login-title')).toHaveText('Login');
    await expect(page.locator('.btn-submit')).toHaveText('Login');

    // 切换到中文
    await page.locator('select').selectOption('zh-CN');
    // 断言页面已切换到中文
    await expect(page.locator('.login-title')).toHaveText('登录');
    await expect(page.locator('.btn-submit')).toHaveText('登录');

    // 切回英文
    await page.locator('select').selectOption('en');
    // 断言页面已切回英文
    await expect(page.locator('.login-title')).toHaveText('Login');
    await expect(page.locator('.btn-submit')).toHaveText('Login');
  });

  /**
   * 测试 2: locale 选择跨页面持久化
   *
   * 测试流程：
   *   1. seedStorage 注入 locale='zh-CN' + authed=true
   *   2. 直接导航到 /dashboard（已登录用户不能访问 /login）
   *   3. 验证仪表盘标题为中文
   *
   * 为什么测试这个：
   *   locale 存储在 localStorage 中，页面切换后（甚至刷新后），
   *   语言选择应该保持不变。用户的偏好不应该因为页面导航而重置。
   *
   * 为什么用 /dashboard 而不是 /login：
   *   已登录用户访问 /login 会被路由守卫重定向到 /dashboard，
   *   所以直接用 /dashboard 测试更直接。
   */
  test('locale choice persists across page navigation', async ({ page }) => {
    await seedStorage(page, { locale: 'zh-CN', authed: true });
    await mockApi(page);

    // 已经登录，直接访问仪表盘
    await page.goto('/dashboard');
    // 验证中文标题，证明 locale 持久化成功
    await expect(page.locator('.dashboard h2')).toHaveText('仪表盘');
  });
});

// =============================================================================
// 分组 2: locale JSON 文件的 key 结构对等性（静态检查，不依赖浏览器）
// =============================================================================

test.describe('i18n key parity', () => {

  /**
   * 静态检查：en.json 和 zh-CN.json 的 key 完全一致。
   *
   * 为什么这是关键测试：
   *   开发过程中，开发者可能只在一种语言的 JSON 文件中添加了新 key，
   *   忘记在另一种语言中添加。结果是一方页面正常显示，另一方显示
   *   原始 key 字符串（如 "dashboard.new_feature"）。
   *
   *   这个测试在 CI 中运行，每次提 PR 时自动检查，防止漏翻译。
   *
   * flattenKeys 算法：
   *   递归遍历嵌套对象，将嵌套路径转换为 dot-notation：
   *     { nav: { home: "Home" } }          → ["nav.home"]
   *     { login: { title: "Login" } }      → ["login.title"]
   *     { user: { name: "Name" } }         → ["user.name"]
   *
   *   只有叶子节点（非 object）才被收集。中间节点（有子对象）不收集。
   *   这样确保比较的是最终翻译 key，而非结构节点。
   *
   * 断言逻辑：
   *   1. onlyInEn: en 中有但 zh-CN 中没有的 key → 必须为空
   *   2. onlyInZh: zh-CN 中有但 en 中没有的 key → 必须为空
   *   3. enKeys.size > 0 → 确保文件不是空的
   *   4. enKeys.size === zhKeys.size → 确保 key 数量完全相等
   */
  test('en and zh-CN locale files have matching keys', async () => {
    /**
     * 将嵌套对象拍平为 dot-notation 的 key 数组。
     *
     * 例如：
     *   { nav: { home: "首页", about: "关于" }, login: "登录" }
     *   拍平为: ["nav.home", "nav.about", "login"]
     *
     * @param {object} obj — 要拍平的嵌套对象
     * @param {string} prefix — 当前路径前缀（递归参数）
     * @returns {string[]} — dot-notation key 数组
     */
    function flattenKeys(obj, prefix = '') {
      const keys = [];
      for (const [k, v] of Object.entries(obj)) {
        // 构建当前 key 的完整路径
        const full = prefix ? `${prefix}.${k}` : k;
        if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
          // 递归处理嵌套对象
          keys.push(...flattenKeys(v, full));
        } else {
          // 叶子节点：收集其路径
          keys.push(full);
        }
      }
      return keys;
    }

    // 分别拍平两个 locale 文件
    const enKeys = new Set(flattenKeys(enLocale));
    const zhKeys = new Set(flattenKeys(zhLocale));

    // 找出只存在于一种语言中的 key
    const onlyInEn = [...enKeys].filter((k) => !zhKeys.has(k));
    const onlyInZh = [...zhKeys].filter((k) => !enKeys.has(k));

    // 断言：所有 key 应在两边都存在
    expect(onlyInEn, `Keys only in English (${onlyInEn.join(', ')})`).toEqual([]);
    expect(onlyInZh, `Keys only in Chinese (${onlyInZh.join(', ')})`).toEqual([]);

    // 确保文件不为空
    expect(enKeys.size).toBeGreaterThan(0);

    // 确保 key 数量完全相等（双重确认，防止不同类型的漏翻）
    expect(enKeys.size).toEqual(zhKeys.size);
  });
});

// =============================================================================
// 分组 3: 国际化泄漏检测（运行时跨页面）
// =============================================================================

test.describe('i18n leak detection', () => {

  /**
   * 测试: 登录页面在两个 locale 下均无 i18n key 泄漏。
   *
   * 与 login.spec.js 中 per-locale 的泄漏测试不同：
   *   这里的测试在同一个 test() 内遍历两个 locale，
   *   每个 locale 重新 seed storage + 重新导航，
   *   确保 locale 切换后不会残留上一个 locale 的 key。
   *
   * 测试流程：
   *   for locale of ['en', 'zh-CN']:
   *     1. seedStorage({ locale })  — 设置语言
   *     2. mockApi + goto('/login') — 加载页面
   *     3. findI18nLeaks()          — 遍历 DOM 查找泄漏
   *     4. expect(leaks).toEqual([]) — 断言无泄漏
   */
  test('no i18n leaks on login page in both locales', async ({ page }) => {
    for (const locale of LOCALES) {
      await seedStorage(page, { locale });
      await mockApi(page);
      await page.goto('/login');
      await page.waitForSelector('.login-card', { state: 'visible' });

      const leaks = await findI18nLeaks(page);
      // 如果失败，错误消息会列出具体泄漏的 key 和 locale
      expect(leaks, `Leaked keys in ${locale}: ${leaks.join(', ')}`).toEqual([]);
    }
  });

  /**
   * 测试: 仪表盘页面在两个 locale 下均无 i18n key 泄漏。
   *
   * 与 login 测试不同的是需要已登录状态：
   *   seedStorage({ locale, authed: true })
   *
   * 为什么用相同的 detect 逻辑：
   *   一致化原则 — 所有页面都应有 i18n 泄漏检测。
   *   新增页面时，只需复用 findI18nLeaks() 即可接入。
   */
  test('no i18n leaks on dashboard in both locales', async ({ page }) => {
    for (const locale of LOCALES) {
      await seedStorage(page, { locale, authed: true });
      await mockApi(page);
      await page.goto('/dashboard');

      const leaks = await findI18nLeaks(page);
      // 如果失败，错误消息会列出具体泄漏的 key 和 locale
      expect(leaks, `Leaked keys in ${locale}: ${leaks.join(', ')}`).toEqual([]);
    }
  });
});
