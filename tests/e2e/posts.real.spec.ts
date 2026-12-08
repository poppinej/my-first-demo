import type { Page } from '@playwright/test'

import { expect, test } from './support/test'

/**
 * 帖子闭环 E2E：发布 → 详情 → 编辑 → 撤回草稿 → 删除。
 *
 * 需要本机以 `dev` profile 启动后端（8081）并提供 `AUTH_JWT_SECRET`（≥32 字节）；
 * 种子账号默认 demo@example.com / Password123，可用 DEV_SEED_EMAIL / DEV_SEED_PASSWORD 覆盖。
 * 运行方式：`npx playwright test --config playwright.real.config.ts tests/e2e/posts.real.spec.ts`。
 *
 * 标题带时间戳：后端数据在本地多次运行间不会清空，固定标题会与历史帖子冲突。
 */

const SEED_EMAIL = process.env.DEV_SEED_EMAIL ?? 'demo@example.com'
const SEED_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'Password123'
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8081'

/** 走 Next 的登录转发路由登录：响应里的 Set-Cookie 会写入当前浏览器上下文。 */
async function loginAsSeed(page: Page): Promise<void> {
  const response = await page.request.post('/api/auth/login', {
    data: { email: SEED_EMAIL, password: SEED_PASSWORD },
  })

  expect(response.status()).toBe(200)
  expect(((await response.json()) as { code: number }).code).toBe(0)
}

function currentPath(page: Page): string {
  return new URL(page.url()).pathname
}

test.describe('帖子闭环 — 真实后端', () => {
  // 前置探测：没有可用的 dev 后端时直接失败，避免把环境缺失误判为产品缺陷。
  test.beforeEach(async ({ page }) => {
    const health = await page.request.get(`${BACKEND_URL}/api/health`)

    expect(health.ok(), `后端未就绪：${BACKEND_URL}/api/health`).toBeTruthy()

    await loginAsSeed(page)
  })

  test('发布 → 详情可见 → 编辑标题 → 撤回草稿 → 删除', async ({ page }) => {
    const title = `E2E 攻略 ${Date.now()}`
    const editedTitle = `${title}（已编辑）`
    const content = '第一天去了故宫，第二天爬了长城。'

    // 发布：编辑器是客户端动态载入的，先等标题输入框出现再填正文。
    await page.goto('/posts/create', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: '写攻略' })).toBeVisible()
    await page.getByLabel('标题').fill(title)
    await expect(page.getByLabel('正文')).toBeVisible()
    await page.getByLabel('正文').fill(content)
    await page.getByRole('button', { name: '发布', exact: true }).click()

    await expect.poll(() => currentPath(page), { timeout: 20_000 }).toMatch(/^\/posts\/\d+$/)

    const postPath = currentPath(page)

    // 详情：标题与正文都可见，且无「草稿」标记。
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page.getByText('第一天去了故宫，第二天爬了长城。')).toBeVisible()
    await expect(page.getByText('草稿', { exact: true })).toHaveCount(0)

    // 列表：新帖出现在第一页。
    await page.goto('/posts', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible()

    // 编辑：只改标题，保存后回到详情。
    await page.goto(postPath, { waitUntil: 'domcontentloaded' })
    await page.getByRole('link', { name: '编辑' }).click()
    await expect.poll(() => currentPath(page)).toBe(`${postPath}/edit`)
    await expect(page.getByRole('heading', { level: 1, name: '编辑攻略' })).toBeVisible()
    await page.getByLabel('标题').fill(editedTitle)
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect.poll(() => currentPath(page), { timeout: 20_000 }).toBe(postPath)
    await expect(page.getByRole('heading', { level: 1, name: editedTitle })).toBeVisible()

    // 撤回为草稿：详情出现「草稿」标记，公开列表不再出现。
    await page.getByRole('link', { name: '编辑' }).click()
    await expect(page.getByRole('button', { name: '撤回为草稿' })).toBeVisible()
    await page.getByRole('button', { name: '撤回为草稿' }).click()
    await expect.poll(() => currentPath(page), { timeout: 20_000 }).toBe(postPath)
    await expect(page.getByText('草稿', { exact: true })).toBeVisible()

    await page.goto('/posts', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('link', { name: editedTitle, exact: true })).toHaveCount(0)

    // 删除：两步确认，回列表后彻底消失。
    await page.goto(postPath, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: '删除', exact: true }).click()
    await expect(page.getByRole('group', { name: '确认删除' })).toBeVisible()
    await page.getByRole('button', { name: '确认删除' }).click()

    await expect.poll(() => currentPath(page), { timeout: 20_000 }).toBe('/posts')
    await expect(page.getByRole('link', { name: editedTitle, exact: true })).toHaveCount(0)

    // 再访问原地址应呈现「帖子不存在」，而不是残留内容。
    // 只断言页面内容：Next 流式响应渲染 notFound 时状态码仍为 200，规格约束的是
    // 「呈现同一页面并提供回列表入口」，不约束 HTTP 状态。
    await page.goto(postPath, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: '帖子不存在或已删除' })).toBeVisible()
    await expect(page.getByRole('link', { name: '回到攻略列表' })).toBeVisible()
  })
})
