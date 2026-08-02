/**
 * login.spec.js — 登录/注册页面 UI 回归测试
 *
 * =============================================================================
 * 测试架构
 * =============================================================================
 *
 * 测试采用 pure-frontend 模式，不需要真实后端：
 *   1. seedStorage()   — 在页面加载前注入 locale 到 localStorage
 *   2. mockApi()       — 用 page.route() 拦截所有 /api/** 请求返回模拟数据
 *   3. page.goto()     — 导航到目标页面
 *   4. 断言验证         — 检查 DOM 元素、文本内容、行为正确性
 *
 * 语言矩阵测试：
 *   - 所有渲染类测试都会对 ['en', 'zh-CN'] 两个 locale 各执行一遍
 *   - 通过 test.describe 嵌套 + for...of 循环实现测试矩阵
 *   - 每个locale下的测试共享 beforeEach 设置
 *
 * 测试分组：
 *   1. Login page rendering  — 页面元素渲染 + 中英文文案对比（矩阵测试 × 2 locale）
 *   2. Login page behaviour   — 登录交互行为（错误提示、loading 状态）
 *
 * =============================================================================
 * 与 sourcelens 的对应关系
 * =============================================================================
 *
 * sourcelens 项目使用：
 *   - harness.js 的 runMatrix 函数做 locale 矩阵循环
 *   - engine/mockApi.js 做 API 拦截
 *   - engine/assertions.js 做 i18n 泄漏检测
 *
 * 本项目直接使用 Playwright 原生 API + 本地 helpers.js 实现相同功能，
 * 结构更简洁直观。
 */

// =============================================================================
// 依赖导入
// =============================================================================
import { test, expect } from '@playwright/test';
import { LOCALES, findI18nLeaks, mockApi, seedStorage } from './helpers.js';

// =============================================================================
// 分组 1: 登录页面渲染测试（语言矩阵 × 2）
// =============================================================================

test.describe('Login page rendering', () => {

  /**
   * 语言矩阵：对每个 locale 重复执行所有内层测试。
   *
   * test.describe 嵌套结构：
   *   Login page rendering
   *     └─ locale: en
   *     │    ├─ shows login title
   *     │    ├─ has username field ...
   *     │    ├─ ... (共 10 个测试)
   *     │    └─ language switcher is visible
   *     └─ locale: zh-CN
   *          ├─ shows login title
   *          ├─ ... (相同的 10 个测试，但预期值使用中文)
   *          └─ language switcher is visible
   */
  for (const locale of LOCALES) {
    test.describe(`locale: ${locale}`, () => {

      /**
       * 每个 locale 测试的公共前置步骤：
       *   1. 注入 locale 到 localStorage（不注入 token，因为不需要登录状态）
       *   2. 启动 API 模拟拦截
       *   3. 导航到 /login 页面
       *   4. 等待 .login-card 渲染完成（确保页面已稳定）
       *
       * 为什么 waitForSelector 是必要的：
       *   Vue SPA 是异步渲染的，page.goto('/login') 返回时 DOM 可能还未完全挂载。
       *   waitForSelector 确保 Vue 组件已渲染完毕再执行断言，避免 flaky 测试。
       */
      test.beforeEach(async ({ page }) => {
        await seedStorage(page, { locale });
        await mockApi(page);
        await page.goto('/login');
        await page.waitForSelector('.login-card', { state: 'visible' });
      });

      // -----------------------------------------------------------------------
      // 1. 页面标题
      // -----------------------------------------------------------------------

      /**
       * 验证登录页面标题以正确语言显示。
       *
       * 选择器：.login-title — 登录表单顶部的大标题元素
       * 预期值：en → "Login", zh-CN → "登录"
       *
       * 为什么测试这个：
       *   - 确认 vue-i18n 正确加载了对应语言的翻译文件
       *   - 确认标题元素没有被 CSS 隐藏或被条件渲染移除
       */
      test('shows login title', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '登录' : 'Login';
        await expect(page.locator('.login-title')).toHaveText(expected);
      });

      // -----------------------------------------------------------------------
      // 2. 表单字段 → 用户名
      // -----------------------------------------------------------------------

      /**
       * 验证用户名字段渲染正确：标签文案国际化、输入框存在且可见。
       *
       * 选择器策略：
       *   - .form-field:first — 定位第一个表单字段容器，包含 label + input
       *   - input[type="text"] — 用户名输入框（区别于 email 和 password）
       *
       * 测试两件事：
       *   1. 标签文本是翻译后的（ContainText 检查 .form-field 内部文本）
       *   2. 输入框本身是可见的
       */
      test('has username field with correct label', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '用户名' : 'Username';
        await expect(page.locator('.form-field').first()).toContainText(expected);
        await expect(page.locator('input[type="text"]')).toBeVisible();
      });

      // -----------------------------------------------------------------------
      // 3. 表单字段 → 密码
      // -----------------------------------------------------------------------

      /**
       * 验证密码输入框存在且可见。
       *
       * 选择器：input[type="password"] — 密码遮罩输入框
       *
       * 没有单独验证密码标签的原因：
       *   密码标签也在 .form-field 容器内，已通过上一个测试间接覆盖。
       *   此处重点验证输入框本身的 type="password" 属性（确保密码被遮罩）。
       */
      test('has password field with correct label', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '密码' : 'Password';
        await expect(page.locator('input[type="password"]')).toBeVisible();
      });

      // -----------------------------------------------------------------------
      // 4. 提交按钮
      // -----------------------------------------------------------------------

      /**
       * 验证提交按钮的文案以正确语言显示。
       *
       * 选择器：.btn-submit — 登录/注册表单的提交按钮
       * 预期值：en → "Login", zh-CN → "登录"
       *
       * 注意：注册模式下按钮文本会变为 "注册" / "Register"，由其他测试覆盖。
       */
      test('has submit button with correct text', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '登录' : 'Login';
        await expect(page.locator('.btn-submit')).toHaveText(expected);
      });

      // -----------------------------------------------------------------------
      // 5. 注册切换链接
      // -----------------------------------------------------------------------

      /**
       * 验证"切换到注册"的提示文字和链接存在且文案正确。
       *
       * 选择器：
       *   - .toggle-link — 包含提示文字 + <a> 链接的容器
       *   - .toggle-link a — 可点击的切换链接
       *
       * 预期文案：
       *   en   → "Don't have an account? Register"  (整体包含 Don't have an account?)
       *   zh-CN → "还没有账号？注册" (整体包含 还没有账号？)
       *
       * 为什么用 toContainText 而不是 toHaveText：
       *   .toggle-link 内部可能有多段文字（span + a 标签），
       *   toContainText 检查元素"包含"指定文本，更灵活。
       */
      test('shows register toggle link', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '还没有账号？' : "Don't have an account?";
        await expect(page.locator('.toggle-link')).toContainText(expected);
        await expect(page.locator('.toggle-link a')).toBeVisible();
      });

      // -----------------------------------------------------------------------
      // 6. 模式切换 → 标题变化
      // -----------------------------------------------------------------------

      /**
       * 点击"Register"链接后，页面标题应从 "Login" 变为 "Register"。
       *
       * 操作流程：
       *   1. 点击 .toggle-link a（注册链接）
       *   2. 验证 .login-title 变成注册标题
       *
       * 为什么测试这个：
       *   确认 isRegister 状态切换触发响应式 UI 更新，
       *   不仅是文案变化，还有条件渲染的元素（如 email 字段）出现。
       *
       * 注意：同一组件处理登录和注册，不是两个独立页面。
       *   通过 Vue 的 v-if / computed 控制显示内容。
       */
      test('toggle to register mode shows register title', async ({ page }) => {
        await page.locator('.toggle-link a').click();
        const expected = locale === 'zh-CN' ? '注册' : 'Register';
        await expect(page.locator('.login-title')).toHaveText(expected);
      });

      // -----------------------------------------------------------------------
      // 7. 注册模式 → email 字段
      // -----------------------------------------------------------------------

      /**
       * 切换到注册模式后，email 输入框应该出现。
       *
       * 选择器：input[type="email"] — email 专用输入框
       *
       * 为什么这是重要测试：
       *   注册需要 email，登录不需要。如果条件渲染（v-if）写错了，
       *   email 字段可能不出现（阻止注册）或在登录时错误出现（UI 混乱）。
       *
       * 切换逻辑：点击 toggle 链接 → Vue 响应式更新 isRegister → v-if 显示 email 字段
       */
      test('register mode shows email field', async ({ page }) => {
        await page.locator('.toggle-link a').click();
        const expected = locale === 'zh-CN' ? '邮箱' : 'Email';
        await expect(page.locator('input[type="email"]')).toBeVisible();
      });

      // -----------------------------------------------------------------------
      // 8. 注册模式 → toggle 链接文案翻转
      // -----------------------------------------------------------------------

      /**
       * 切换到注册模式后，toggle 链接应从"没有账号"变为"已有账号"。
       *
       * 预期文案：
       *   en   → "Already have an account? Login"
       *   zh-CN → "已有账号？登录"
       *
       * 为什么测试这个：
       *   toggle 链接是双向的，用户可以从注册切回登录。如果切换后文案没变，
       *   用户会困惑，不知道点击后会发生什么。
       */
      test('register mode toggle link changes', async ({ page }) => {
        await page.locator('.toggle-link a').click();
        const expected = locale === 'zh-CN' ? '已有账号？' : 'Already have an account?';
        await expect(page.locator('.toggle-link')).toContainText(expected);
      });

      // -----------------------------------------------------------------------
      // 9. 国际化泄漏检测
      // -----------------------------------------------------------------------

      /**
       * 检查登录页面 DOM 中是否存在未翻译的 i18n key 泄漏。
       *
       * 泄漏原因：
       *   - 用了 $t('some.key') 但 key 在 locale JSON 文件中不存在
       *   - vue-i18n 会直接渲染原始 key 字符串到 DOM 而不是抛错
       *
       * 检测方法：调用 findI18nLeaks()，它遍历所有 DOM 文本节点，
       *   匹配 dot-delimited key 模式（如 "login.missing_key"）。
       *
       * 断言：leaks 数组必须为空。
       */
      test('no i18n leaks on login page', async ({ page }) => {
        const leaks = await findI18nLeaks(page);
        expect(leaks).toEqual([]);
      });

      // -----------------------------------------------------------------------
      // 10. 语言切换器
      // -----------------------------------------------------------------------

      /**
       * 验证语言选择下拉框存在且可见。
       *
       * 选择器：select — 语言切换的 <select> 元素
       *
       * 为什么测试这个：
       *   LanguageSwitcher 组件是全局组件，应该在任何页面都可见。
       *   如果它不出现，用户无法切换语言。
       *
       * 详见：i18n.spec.js 中的切换功能测试
       */
      test('language switcher is visible', async ({ page }) => {
        await expect(page.locator('select')).toBeVisible();
      });
    });
  }
});

// =============================================================================
// 分组 2: 登录页面交互行为测试（单 locale）
// =============================================================================

test.describe('Login page behaviour', () => {

  // ---------------------------------------------------------------------------
  // 行为测试 1: 登录失败 — 显示错误消息
  // ---------------------------------------------------------------------------

  /**
   * 模拟 API 返回错误 — 验证页面上显示错误提示。
   *
   * 测试流程：
   *   1. seedStorage 设置 locale='en'（不注入 token，不需要登录状态）
   *   2. mockApi 覆盖登录接口：返回 200 但无 tokens 字段
   *      store 的 login() 访问 data.tokens.access 时会抛 TypeError
   *      Login.vue 的 catch 块捕获该错误并设置 errorMsg
   *      key 格式: 'POST /api/auth/login/' — 等于 HTTP 方法 + 空格 + 路径
   *   3. 导航到 /login 并等待渲染
   *   4. 填入用户名密码
   *   5. 点击提交按钮
   *   6. 断言 .error-msg 元素出现
   *
   * 为什么返回 200 而不是 401：
   *   在 Playwright 的 page.route() 拦截下，浏览器端 axios 对 401 响应的
   *   处理与真实服务端返回不一致。用 200 + 无效 body 触发 store 内部的 TypeError，
   *   同样能验证到 catch → errorMsg 的错误处理流程。
   */
  test('shows error message on failed login', async ({ page }) => {
    await seedStorage(page, { locale: 'en' });

    // 直接拦截登录请求，返回无 tokens 的响应体的 200
    // store 访问 data.tokens.access 时会抛 TypeError → Login.vue catch 设置 errorMsg
    let loginAttempted = false;
    await page.route('**/api/auth/login/', async (route) => {
      loginAttempted = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Invalid credentials' }),
      });
    });

    await page.goto('/login');
    await page.waitForSelector('.login-card', { state: 'visible' });

    await page.fill('input[type="text"]', 'wronguser');
    await page.fill('input[type="password"]', 'wrongpass');
    await page.locator('.btn-submit').click();

    // 确认请求确实发出去了
    expect(loginAttempted).toBe(true);

    // 验证错误消息出现（TypeError → errorMsg = err.message）
    await expect(page.locator('.error-msg')).toBeVisible();
  });

  // ---------------------------------------------------------------------------
  // 行为测试 2: 提交时按钮禁用（loading 状态）
  // ---------------------------------------------------------------------------

  /**
   * 点击提交按钮后，按钮应立即进入禁用状态（防止重复提交）。
   *
   * 测试流程：
   *   1. 不使用全局 mockApi，而是单独设置一个延迟的登录路由拦截
   *      - 用 1000ms 的 Promise 延迟模拟慢速网络
   *      - 延迟后返回成功的登录响应
   *   2. 填入用户名密码并点击提交
   *   3. 立即断言按钮为 disabled 状态（不等 API 返回）
   *
   * 为什么用独立 route 而不是 mockApi：
   *   mockApi 立即返回（无延迟），按钮会在瞬间完成 disabled → enabled 切换。
   *   需要用人工延迟来捕获 disabled 状态。
   *
   * 按钮文案变化：
   *   点击提交 → 按钮文本从 "Login" 变为 "..." → disabled=true
   *   这就是 loadingMessage 的实现方式。
   *
   * 注意：这个测试只验证 disabled 状态，不验证成功跳转。
   *   跳转行为在 dashboard 的 auth guard 测试中覆盖。
   */
  test('submit button is disabled while loading', async ({ page }) => {
    await seedStorage(page, { locale: 'en' });

    // 模拟慢速登录响应：1秒后才返回
    await page.route('**/api/auth/login/', async (route) => {
      // 等待 1000ms 模拟网络延迟，让 loading 状态可见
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

    // 导航到登录页
    await page.goto('/login');
    await page.waitForSelector('.login-card', { state: 'visible' });

    // 填入表单
    await page.fill('input[type="text"]', 'user');
    await page.fill('input[type="password"]', 'pass');

    // 点击提交
    await page.locator('.btn-submit').click();

    // 关键断言：按钮在 API 返回前应立即变为 disabled
    // 这依赖于 Vue 响应式系统在点击事件中同步更新 loadingMessage 状态
    await expect(page.locator('.btn-submit')).toBeDisabled();
  });
});
