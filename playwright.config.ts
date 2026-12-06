import { defineConfig, devices } from '@playwright/test'

/** E2E 统一入口：前端以 3000 端口启动（frontend 的 dev 脚本默认是 5173）。 */
const BASE_URL = 'http://localhost:3000'

/**
 * Playwright 配置。
 *
 * - 用例位于 tests/e2e/，单个测试 30s（与 docs/specs/homepage-hero.md 技术约束一致）。
 * - 视口由用例内的 test.use() 配合 tests/e2e/support/viewports.ts 切换（桌面 1280x720 / 移动 375x667），因此只保留一个 project。
 * - 串行执行：dev server 需要按需编译路由，并发易引入与用例无关的抖动。
 * - webServer 用 cwd 指定前端目录，避免 npm --prefix 不改变工作目录的坑。
 */
export default defineConfig({
  testDir: './tests/e2e',
  // 真实后端用例（*.real.spec.ts）由 playwright.real.config.ts 单独运行。
  testIgnore: '**/*.real.spec.ts',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: BASE_URL,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    trace: 'retain-on-failure',
    video: 'off',
    // 失败截图由 tests/e2e/support/test.ts 的 autouse fixture 负责（全页 + 完整用例路径命名），此处不重复截图。
    screenshot: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } },
    },
  ],
  webServer: {
    // 子进程 PATH 可能不含 node，且本机仅有 npx.ps1；用当前 node 的绝对路径调前端本地 next。
    command: `"${process.execPath}" node_modules/next/dist/bin/next dev -p 3000`,
    cwd: 'frontend',
    // 认证页面需要 mock 端点；process.env 的值可能是 undefined，断言成 string 只影响类型。
    env: { ...(process.env as Record<string, string>), AUTH_MOCK: '1' },
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
