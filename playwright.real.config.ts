import { defineConfig, devices } from '@playwright/test'

/** 与主配置一致：E2E 统一走 3000 端口（frontend 的 dev 脚本默认 5173）。 */
const BASE_URL = 'http://localhost:3000'

/** 真实后端地址：与前端 `BACKEND_URL` 默认值一致，可被环境变量覆盖。 */
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8081'

/**
 * 真实后端 E2E 配置。
 *
 * 只跑 `*.real.spec.ts`：这些用例需要本机以 `dev` profile 启动后端（种子账号 +
 * `AUTH_JWT_SECRET`），验证登录态、续期与门禁的真实链路。
 *
 * 与主配置的关键差异是 `webServer.env`：显式 `AUTH_MOCK: ''`（`isMockEnabled()`
 * 只认 `'1'`），并固化 `BACKEND_URL`。不用行内 `VAR=1 cmd`：PowerShell 不支持。
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.real.spec.ts',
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
    screenshot: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } },
    },
  ],
  webServer: {
    // 子进程 PATH 可能不含 node；与主配置同样用当前 node 的绝对路径。
    command: `"${process.execPath}" node_modules/next/dist/bin/next dev -p 3000`,
    cwd: 'frontend',
    env: {
      ...(process.env as Record<string, string>),
      AUTH_MOCK: '',
      BACKEND_URL,
    },
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
