import type { Page } from '@playwright/test'

import { expect, test } from './support/test'

/**
 * 帖子互动 E2E：投票/收藏切换与刷新后保持、发表/回复/删除评论、未登录跳登录。
 *
 * 与 `posts.real.spec.ts` 同一前提：本机以 `dev` profile 启动后端（8081）并提供
 * `AUTH_JWT_SECRET`；种子账号默认 demo@example.com / Password123。
 * 运行方式：`npx playwright test --config playwright.real.config.ts tests/e2e/interactions.real.spec.ts`。
 */

const SEED_EMAIL = process.env.DEV_SEED_EMAIL ?? 'demo@example.com'
const SEED_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'Password123'
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8081'

async function loginAsSeed(page: Page): Promise<void> {
  const response = await page.request.post('/api/auth/login', {
    data: { email: SEED_EMAIL, password: SEED_PASSWORD },
  })

  expect(response.status()).toBe(200)
  expect(((await response.json()) as { code: number }).code).toBe(0)
}

/** 用同源代理创建一篇已发布攻略：评论与互动需要一个稳定的目标，避免依赖历史数据。 */
async function createPost(page: Page): Promise<string> {
  const response = await page.request.post('/api/posts', {
    data: {
      title: `互动 E2E ${Date.now()}`,
      content: '互动链路的正文。',
      status: 'published',
    },
  })

  expect(response.ok()).toBeTruthy()

  const body = (await response.json()) as { code: number; data?: { id?: string } }

  expect(body.code).toBe(0)
  expect(body.data?.id).toBeTruthy()

  return body.data!.id!
}

async function removePost(page: Page, postId: string): Promise<void> {
  const response = await page.request.delete(`/api/posts/${postId}`)

  expect(response.ok()).toBeTruthy()
}

/** 从按钮的 `aria-label`（如「赞 3」）读出当前计数。 */
async function countOf(label: string, page: Page): Promise<number> {
  const button = page.getByRole('button', { name: new RegExp(`^${label} \\d+$`) })
  const text = (await button.getAttribute('aria-label')) ?? ''

  return Number(text.replace(`${label} `, ''))
}

/**
 * 等一个已注册的写请求真正拿到响应，并断言统一信封成功。
 *
 * Next 开发态首次命中路由会按需编译，乐观 UI 随后立刻刷新页面会中断在途请求，
 * 服务端什么都没写入；因此必须等响应落库后再 reload。
 */
async function waitEnvelope(pending: Promise<Response>): Promise<void> {
  const response = await pending
  const body = (await response.json()) as { code: number; message: string }

  expect(response.status(), body.message).toBe(200)
  expect(body.code).toBe(0)
}

test.describe('帖子互动 — 真实后端', () => {
  test.beforeEach(async ({ page }) => {
    const health = await page.request.get(`${BACKEND_URL}/api/health`)

    expect(health.ok(), `后端未就绪：${BACKEND_URL}/api/health`).toBeTruthy()

    await loginAsSeed(page)
  })

  test('点赞、改投与收藏切换在刷新后保持', async ({ page }) => {
    const postId = await createPost(page)

    try {
      await page.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' })

      const up = page.getByRole('button', { name: /^赞 \d+$/ })

      await expect(up).toHaveAttribute('aria-pressed', 'false')

      const upBefore = await countOf('赞', page)
      const voted = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${postId}/vote`) &&
          response.request().method() === 'POST',
      )

      await up.click()
      await expect(up).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('button', { name: `赞 ${upBefore + 1}` })).toBeVisible()
      await waitEnvelope(voted)

      // 刷新后由服务端快照恢复：票与计数都还在。
      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(page.getByRole('button', { name: /^赞 \d+$/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(await countOf('赞', page)).toBe(upBefore + 1)

      // 改投：赞回到原值，踩 +1。
      const downBefore = await countOf('踩', page)
      const switched = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${postId}/vote`) &&
          response.request().method() === 'POST',
      )

      await page.getByRole('button', { name: /^踩 \d+$/ }).click()
      await expect(page.getByRole('button', { name: /^踩 \d+$/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect(page.getByRole('button', { name: `赞 ${upBefore}` })).toBeVisible()
      expect(await countOf('踩', page)).toBe(downBefore + 1)
      await waitEnvelope(switched)

      // 取消踩：回到无票。
      const unvoted = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${postId}/vote`) &&
          response.request().method() === 'POST',
      )

      await page.getByRole('button', { name: /^踩 \d+$/ }).click()
      await expect(page.getByRole('button', { name: /^踩 \d+$/ })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
      await waitEnvelope(unvoted)

      // 收藏切换并刷新保持。
      const collected = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${postId}/collect`) &&
          response.request().method() === 'POST',
      )

      await page.getByRole('button', { name: '收藏', exact: true }).click()
      await expect(page.getByRole('button', { name: '取消收藏' })).toBeVisible()
      await waitEnvelope(collected)

      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(page.getByRole('button', { name: '取消收藏' })).toBeVisible()

      const uncollected = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${postId}/collect`) &&
          response.request().method() === 'POST',
      )

      await page.getByRole('button', { name: '取消收藏' }).click()
      await expect(page.getByRole('button', { name: '收藏', exact: true })).toBeVisible()
      await waitEnvelope(uncollected)
    } finally {
      await removePost(page, postId)
    }
  })

  test('发表顶层评论、回复并删除本人评论', async ({ page }) => {
    const postId = await createPost(page)
    const content = `E2E 评论 ${Date.now()}`
    const reply = `E2E 回复 ${Date.now()}`

    try {
      await page.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' })

      const comments = page.getByRole('region', { name: '评论' })
      const input = comments.getByRole('textbox', { name: '写下你的评论…' })

      const created = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${postId}/comments`) &&
          response.request().method() === 'POST',
      )

      await input.fill(content)
      await comments.getByRole('button', { name: '发布', exact: true }).click()
      await waitEnvelope(created)

      // 段落定位避开仍带值的输入框；成功后输入框必须清空。
      await expect(input).toHaveValue('')
      await expect(comments.getByText('发布中…')).toHaveCount(0)
      await expect(comments.locator('p').filter({ hasText: content })).toBeVisible()

      // 刷新后评论仍在（真实持久化）。
      await page.reload({ waitUntil: 'domcontentloaded' })

      const scoped = page.getByRole('region', { name: '评论' })

      await expect(scoped.locator('p').filter({ hasText: content })).toBeVisible()

      // 回复同一条顶层评论。
      const replied = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${postId}/comments`) &&
          response.request().method() === 'POST',
      )

      await scoped.getByRole('button', { name: '回复', exact: true }).first().click()
      await scoped.getByRole('textbox', { name: '写下你的回复…' }).fill(reply)
      await scoped.getByRole('button', { name: '发表回复' }).click()
      await waitEnvelope(replied)

      await expect(scoped.getByText('1 条回复')).toBeVisible()
      await expect(scoped.locator('p').filter({ hasText: reply })).toBeVisible()

      // 删除本人评论：两步确认；有回复时以占位保留回复。
      const article = scoped.locator('li').filter({ hasText: content }).first()
      const deleted = page.waitForResponse(
        (response) =>
          response.url().includes('/api/comments/') && response.request().method() === 'DELETE',
      )

      await article.getByRole('button', { name: '删除', exact: true }).click()
      await scoped.getByRole('group', { name: '确认删除评论' }).getByRole('button', { name: '确认删除' }).click()
      await waitEnvelope(deleted)

      await expect(scoped.getByText('该评论已删除')).toBeVisible()
      await expect(scoped.locator('p').filter({ hasText: content })).toHaveCount(0)
      await expect(scoped.locator('p').filter({ hasText: reply })).toBeVisible()
    } finally {
      await removePost(page, postId)
    }
  })

  test('未登录点击赞跳登录并携带回跳地址', async ({ page, context }) => {
    const postId = await createPost(page)

    try {
      await context.clearCookies()
      await page.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' })

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.getByRole('button', { name: /^赞 \d+$/ }).click()

      await expect.poll(() => new URL(page.url()).pathname).toBe('/login')
      expect(new URL(page.url()).searchParams.get('next')).toBe(`/posts/${postId}`)
      await expect(page.getByRole('textbox', { name: '写下你的评论…' })).toHaveCount(0)
    } finally {
      await loginAsSeed(page)
      await removePost(page, postId)
    }
  })
})
