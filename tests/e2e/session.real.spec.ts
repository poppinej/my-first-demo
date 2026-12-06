import type { Page } from '@playwright/test'

import { expect, test } from './support/test'

/**
 * 真实后端会话闭环 E2E。
 *
 * 需要本机以 `dev` profile 启动后端（8081），并提供 `AUTH_JWT_SECRET`（≥32 字节）；
 * 种子账号默认 demo@example.com / Password123，可用 DEV_SEED_EMAIL / DEV_SEED_PASSWORD 覆盖。
 * 运行方式：`npm run test:e2e:real`——该配置显式关闭 AUTH_MOCK，登录与登出都打到真实后端。
 */

const SEED_EMAIL = process.env.DEV_SEED_EMAIL ?? 'demo@example.com'
const SEED_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'Password123'
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8081'

/** 种子账号的邮箱本地部分：账户区只展示 `@` 之前这一段。 */
const LOCAL_PART = SEED_EMAIL.slice(0, SEED_EMAIL.indexOf('@'))

function accountNav(page: Page) {
  return page.getByRole('navigation', { name: '账户' })
}

/** 走 Next 的登录转发路由登录：响应里的 Set-Cookie 会写入当前浏览器上下文。 */
async function loginAsSeed(page: Page): Promise<void> {
  const response = await page.request.post('/api/auth/login', {
    data: { email: SEED_EMAIL, password: SEED_PASSWORD },
  })

  expect(response.status()).toBe(200)
  expect(((await response.json()) as { code: number }).code).toBe(0)
}

test.describe('会话闭环 — 真实后端', () => {
  // 前置探测：没有可用的 dev 后端时直接失败，避免把环境缺失误判为产品缺陷。
  test.beforeEach(async ({ page }) => {
    const health = await page.request.get(`${BACKEND_URL}/api/health`)

    expect(health.ok(), `后端未就绪：${BACKEND_URL}/api/health`).toBeTruthy()
  })

  test('种子账号登录后首页显示本地部分，/assistant 放行，退出后回到未登录', async ({ page }) => {
    await loginAsSeed(page)

    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(accountNav(page).getByText(LOCAL_PART, { exact: true })).toBeVisible()
    await expect(accountNav(page).getByRole('button', { name: '退出' })).toBeVisible()
    // 可见文本只出现本地部分，完整邮箱不外露。
    await expect(page.locator('body')).not.toContainText(SEED_EMAIL)

    await page.goto('/assistant', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: 'AI 助手' })).toBeVisible()
    await expect(accountNav(page).getByText(LOCAL_PART, { exact: true })).toBeVisible()

    await accountNav(page).getByRole('button', { name: '退出' }).click()
    await expect.poll(() => new URL(page.url()).pathname).toBe('/')
    await expect(accountNav(page).getByRole('link', { name: '登录' })).toBeVisible()
    await expect(accountNav(page).getByRole('button', { name: '退出' })).toHaveCount(0)
  })

  test('匿名访问 /assistant 被重定向到登录页并携带回跳路径', async ({ page }) => {
    await page.goto('/assistant', { waitUntil: 'domcontentloaded' })

    await expect
      .poll(() => {
        const url = new URL(page.url())

        return `${url.pathname}|${url.searchParams.get('next')}`
      })
      .toBe('/login|/assistant')
  })
})
