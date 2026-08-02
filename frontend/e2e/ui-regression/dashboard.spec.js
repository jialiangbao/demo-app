/**
 * dashboard.spec.js — 仪表盘页面 UI 回归测试
 *
 * =============================================================================
 * 测试架构
 * =============================================================================
 *
 * 测试采用 pure-frontend 模式，需要模拟已登录状态：
 *   1. seedStorage({ authed: true }) — 注入 mock token 到 localStorage
 *   2. mockApi()                     — 拦截 /api/auth/profile/ 返回模拟用户数据
 *   3. page.goto('/dashboard')       — 导航到仪表盘
 *   4. 断言验证                       — 检查 DOM 元素和个人信息展示
 *
 * 认证状态注入细节：
 *   - accessToken='mock-access-token' → Pinia store 初始化时读取该值，
 *     确认用户已登录，路由守卫允许访问 /dashboard
 *   - refreshToken='mock-refresh-token' → token 刷新用（测试中不刷新）
 *   - 这些值通过 page.addInitScript() 在 Vue 应用启动前注入，
 *     确保 Pinia store 的初始化代码能读取到
 *
 * 测试分组：
 *   1. Dashboard page      — 仪表盘渲染 + 个人信息展示（矩阵测试 × 2 locale）
 *   2. Dashboard auth guard — 路由守卫（重定向测试）
 *
 * =============================================================================
 * 与 sourcelens 的对应关系
 * =============================================================================
 *
 * sourcelens 的仪表盘测试使用类似结构：
 *   - state: { authed, mockProfile } 注入认证状态
 *   - route: '/dashboard' 路由定义
 *   - tests: [title, welcome, profile, header, redirect, ...]
 */

// =============================================================================
// 依赖导入
// =============================================================================
import { test, expect } from '@playwright/test';
import { LOCALES, findI18nLeaks, mockApi, seedStorage } from './helpers.js';

// =============================================================================
// 分组 1: 仪表盘页面测试（语言矩阵 × 2）
// =============================================================================

test.describe('Dashboard page', () => {

  /**
   * 语言矩阵循环结构：
   *   Dashboard page
   *     └─ locale: en          （英文：6 个测试）
   *     └─ locale: zh-CN       （中文：6 个测试，预期值不同）
   *
   * 每个测试的 mock 返回相同的用户数据：
   *   username='testuser', email='test@example.com', id=1
   */
  for (const locale of LOCALES) {
    test.describe(`locale: ${locale}`, () => {

      /**
       * 公共前置步骤（已登录状态）：
       *   1. seedStorage({ locale, authed: true })
       *      - locale: 设置语言
       *      - authed: true → 注入 accessToken 和 refreshToken
       *   2. mockApi → 拦截 /api/auth/profile/ 返回模拟用户数据
       *   3. page.goto('/dashboard') → 导航到仪表盘页面
       *
       * 注意：
       *   - 没有 waitForSelector。Dashboard 组件同步渲染，
       *     Vue Router 的 beforeEach 守卫在路由切换时同步执行。
       *   - 如果路由守卫因 token 问题重定向，测试会在断言阶段失败，
       *     而不是在 goto 阶段。
       */
      test.beforeEach(async ({ page }) => {
        await seedStorage(page, { locale, authed: true });
        await mockApi(page);
        await page.goto('/dashboard');
      });

      // -----------------------------------------------------------------------
      // 1. 仪表盘标题
      // -----------------------------------------------------------------------

      /**
       * 验证仪表盘页面的主标题以正确语言显示。
       *
       * 选择器：.dashboard h2 — 仪表盘区域内的二级标题
       * 预期值：en → "Dashboard", zh-CN → "仪表盘"
       *
       * 为什么选择 .dashboard h2 而不是 h1：
       *   仪表盘页面内部使用 h2 作为区域标题（h1 可能留给 header/logo）。
       *   这里的选择器与实际 DOM 结构对应。
       */
      test('shows dashboard title', async ({ page }) => {
        const expected = locale === 'zh-CN' ? '仪表盘' : 'Dashboard';
        await expect(page.locator('.dashboard h2')).toHaveText(expected);
      });

      // -----------------------------------------------------------------------
      // 2. 欢迎消息
      // -----------------------------------------------------------------------

      /**
       * 验证欢迎消息包含正确的 greeting 文本 + 用户名。
       *
       * 选择器：.welcome — 欢迎信息容器
       * 预期值：
       *   en   → 包含 "Welcome" + "testuser"
       *   zh-CN → 包含 "欢迎"   + "testuser"
       *
       * 为什么用 toContainText 两次：
       *   .welcome 元素的完整文本可能是 "Welcome, testuser!"，
       *   用两次 toContainText 分别验证 greeting 和 username，
       *   比精确匹配更健壮（避免因标点变化而失败）。
       *
       * 数据来源：用户名来自 mockApi 返回的 /api/auth/profile/ 响应。
       */
      test('shows welcome message with username', async ({ page }) => {
        if (locale === 'zh-CN') {
          await expect(page.locator('.welcome')).toContainText('欢迎');
          await expect(page.locator('.welcome')).toContainText('testuser');
        } else {
          await expect(page.locator('.welcome')).toContainText('Welcome');
          await expect(page.locator('.welcome')).toContainText('testuser');
        }
      });

      // -----------------------------------------------------------------------
      // 3. 个人信息卡片
      // -----------------------------------------------------------------------

      /**
       * 验证个人信息卡片渲染：卡片存在、标题正确、4 行信息完整。
       *
       * 被测元素结构（推测）：
       *   .profile-card
       *     └─ h3               → "Profile Info" / "个人信息"
       *     └─ .info-row × 4    → User ID, Username, Email, Joined date
       *          ├─ .label       → 字段标签
       *          └─ 值内容         → 字段值
       *
       * 4 行对应的数据（来自 mockApi）：
       *   row 0: User ID   → 1
       *   row 1: Username  → "testuser"
       *   row 2: Email     → "test@example.com"
       *   row 3: Joined    → date from profile API
       *
       * 为什么每条都验证：
       *   - 单独验证每行确保字段映射正确，不会出现错位
       *     （如 email 显示在 username 的位置）
       *   - 包括 locale 切换测试，确保所有标签都被翻译
       */
      test('shows profile card with info rows', async ({ page }) => {
        // 个人信息卡片容器应该可见
        await expect(page.locator('.profile-card')).toBeVisible();

        // 卡片标题国际化
        const expectedProfileHeader = locale === 'zh-CN' ? '个人信息' : 'Profile Info';
        await expect(page.locator('.profile-card h3')).toHaveText(expectedProfileHeader);

        // 应该有恰好 4 行信息
        const rows = page.locator('.info-row');
        await expect(rows).toHaveCount(4);

        // 行 0: 用户 ID
        const expectedUserId = locale === 'zh-CN' ? '用户ID' : 'User ID';
        await expect(rows.nth(0).locator('.label')).toHaveText(expectedUserId);
        await expect(rows.nth(0)).toContainText('1');

        // 行 1: 用户名
        const expectedUsername = locale === 'zh-CN' ? '用户名' : 'Username';
        await expect(rows.nth(1).locator('.label')).toHaveText(expectedUsername);
        await expect(rows.nth(1)).toContainText('testuser');

        // 行 2: 邮箱
        const expectedEmail = locale === 'zh-CN' ? '邮箱' : 'Email';
        await expect(rows.nth(2).locator('.label')).toHaveText(expectedEmail);
        await expect(rows.nth(2)).toContainText('test@example.com');

        // 行 3: 注册时间
        const expectedDate = locale === 'zh-CN' ? '注册时间' : 'Joined';
        await expect(rows.nth(3).locator('.label')).toHaveText(expectedDate);
      });

      // -----------------------------------------------------------------------
      // 4. Header 用户问候 + 登出按钮
      // -----------------------------------------------------------------------

      /**
       * 验证顶部 header 显示用户问候语和登出按钮。
       *
       * 选择器：
       *   - .user-greeting — 用户问候文字（如 "Hi, testuser"）
       *   - .btn-logout    — 登出按钮
       *
       * 预期内容：
       *   - 用户问候包含用户名 "testuser"
       *   - 登出按钮文案随 locale 变化（"Logout" / "退出登录"）
       *
       * 为什么测试这个：
       *   确认 header 根据登录状态条件渲染：
       *   - 未登录 → 不显示 user-greeting 和 btn-logout
       *   - 已登录 → 显示上述元素
       *   如果 Pinia store 状态没有正确同步到 header 组件，这里会失败。
       */
      test('header shows user greeting and logout button', async ({ page }) => {
        await expect(page.locator('.user-greeting')).toContainText('testuser');

        const logoutText = locale === 'zh-CN' ? '退出登录' : 'Logout';
        await expect(page.locator('.btn-logout')).toHaveText(logoutText);
      });

      // -----------------------------------------------------------------------
      // 5. 国际化泄漏检测
      // -----------------------------------------------------------------------

      /**
       * 检查仪表盘页面 DOM 中是否存在未翻译的 i18n key 泄漏。
       *
       * 泄漏检测范围：
       *   - 仪表盘标题（h2）
       *   - 欢迎消息（.welcome）
       *   - 个人信息标签（.label × 4）
       *   - Header 问候语和登出按钮
       *
       * 如果 locale JSON 文件中缺少某个 key（如 dashboard.profile.header），
       * vue-i18n 会在 DOM 中渲染原始 key 字符串。findI18nLeaks() 会捕获这些泄漏。
       */
      test('no i18n leaks on dashboard', async ({ page }) => {
        const leaks = await findI18nLeaks(page);
        expect(leaks).toEqual([]);
      });
    });
  }
});

// =============================================================================
// 分组 2: 路由守卫测试（认证重定向）
// =============================================================================

test.describe('Dashboard auth guard', () => {

  // ---------------------------------------------------------------------------
  // 路由守卫测试 1: 未登录 → 访问 /dashboard → 重定向到 /login
  // ---------------------------------------------------------------------------

  /**
   * 未登录用户直接访问 /dashboard 时，应被路由守卫重定向到 /login。
   *
   * 路由守卫逻辑（src/router/index.js）：
   *   router.beforeEach((to, from, next) => {
   *     const isAuthenticated = store.isLoggedIn;        // 读取 localStorage 中的 accessToken
   *     if (to.path === '/login' && isAuthenticated)     // 已登录 → 重定向到 /dashboard
   *       next('/dashboard');
   *     else if (to.meta.requiresAuth && !isAuthenticated)  // 需要认证但未登录 → 重定向到 /login
   *       next('/login');
   *     else
   *       next();  // 正常放行
   *   });
   *
   * 测试流程：
   *   1. seedStorage({ authed: false }) → 不注入 token
   *   2. page.goto('/dashboard') → 尝试访问受保护页面
   *   3. 断言 URL 变为 /login，且 .login-card 可见
   *
   * 为什么这是重要测试：
   *   如果路由守卫失效，未登录用户可以访问 /dashboard 看到其他用户的数据
   *   或空白页面，这是严重的安全漏洞。
   */
  test('redirects unauthenticated users to login', async ({ page }) => {
    // 设置为未登录状态（不注入 token）
    await seedStorage(page, { locale: 'en', authed: false });
    await mockApi(page);

    // 尝试访问受保护的仪表盘页面
    await page.goto('/dashboard');

    // 断言：URL 应该被重定向到 /login
    await expect(page).toHaveURL(/\/login/);
    // 断言：登录表单应该显示
    await expect(page.locator('.login-card')).toBeVisible();
  });

  // ---------------------------------------------------------------------------
  // 路由守卫测试 2: 已登录 → 访问 /login → 重定向到 /dashboard
  // ---------------------------------------------------------------------------

  /**
   * 已登录用户访问 /login 时，应被路由守卫重定向到 /dashboard。
   *
   * 这是路由守卫的另一个方向：已登录用户不需要再看登录页。
   *
   * 测试流程：
   *   1. seedStorage({ authed: true }) → 注入 mock token
   *   2. page.goto('/login') → 尝试访问登录页
   *   3. 断言 URL 变为 /dashboard，且仪表盘内容可见
   *
   * 用户体验角度：
   *   如果已登录用户访问 /login，看到登录表单会困惑（以为自己被登出了）。
   *   自动重定向到 /dashboard 是正确的 UX 行为。
   */
  test('redirects authenticated users from login to dashboard', async ({ page }) => {
    // 设置为已登录状态（注入 mock token）
    await seedStorage(page, { locale: 'en', authed: true });
    await mockApi(page);

    // 尝试访问登录页
    await page.goto('/login');

    // 断言：URL 应该被重定向到 /dashboard
    await expect(page).toHaveURL(/\/dashboard/);
    // 断言：仪表盘标题应该可见
    await expect(page.locator('.dashboard h2')).toBeVisible();
  });
});
