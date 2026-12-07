import type { Page } from '@playwright/test'

import { expect, test } from './support/test'

/**
 * 邮箱验证闭环 E2E。
 *
 * 需要本机以 `dev` profile 启动后端（8081）：既有种子账号，也有内存发件箱
 * `GET /api/dev/mailbox`。验证码只经由该发件箱读取，测试不猜测也不伪造。
 * 运行方式：`npm run test:e2e:real -- tests/e2e/verification-real.spec.ts`。
 */

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8081'

/** dev 发件箱的一封邮件。 */
interface MailMessage {
  to: string
  subject: string
  body: string
  sentAt: string
}

/** 每次注册都换新邮箱，避免与历史数据或前一次运行冲突。 */
function uniqueEmail(): string {
  return `verify.${Date.now()}@example.com`
}

async function readMailbox(page: Page): Promise<MailMessage[]> {
  const response = await page.request.get(`${BACKEND_URL}/api/dev/mailbox`)

  expect(response.ok(), `发件箱不可用：${BACKEND_URL}/api/dev/mailbox`).toBeTruthy()

  const payload = (await response.json()) as { code: number; data: MailMessage[] }

  expect(payload.code).toBe(0)

  return payload.data
}

/** 轮询发件箱直到出现该收件人的邮件，并取正文中的 6 位码。 */
async function waitForLatestCode(page: Page, email: string): Promise<string> {
  let code = ''

  await expect
    .poll(
      async () => {
        const messages = await readMailbox(page)
        const latest = messages.find(
          (message) => message.to.toLowerCase() === email.toLowerCase(),
        )

        code = latest?.body.match(/\d{6}/)?.[0] ?? ''

        return code
      },
      { timeout: 15_000, message: `等待 ${email} 的验证邮件` },
    )
    .toMatch(/^\d{6}$/)

  return code
}

async function countMails(page: Page, email: string): Promise<number> {
  const messages = await readMailbox(page)

  return messages.filter((message) => message.to.toLowerCase() === email.toLowerCase()).length
}

async function register(page: Page, email: string): Promise<void> {
  await page.goto('/register', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('邮箱').fill(email)
  await page.getByLabel('密码').fill('Password123')
  await page.getByRole('button', { name: '注册', exact: true }).click()

  await expect.poll(() => new URL(page.url()).pathname, { timeout: 15_000 }).toBe('/verify')
}

test.describe('邮箱验证 — 真实后端', () => {
  // 前置探测：没有可用的 dev 后端或发件箱时直接失败，避免把环境缺失误判为产品缺陷。
  test.beforeEach(async ({ page }) => {
    const health = await page.request.get(`${BACKEND_URL}/api/health`)

    expect(health.ok(), `后端未就绪：${BACKEND_URL}/api/health`).toBeTruthy()

    const mailbox = await page.request.get(`${BACKEND_URL}/api/dev/mailbox`)

    expect(
      mailbox.ok(),
      `dev 发件箱不可用（需 dev profile）：${BACKEND_URL}/api/dev/mailbox`,
    ).toBeTruthy()
  })

  test('注册 → 从发件箱取码 → 验证 → 登录', async ({ page }) => {
    const email = uniqueEmail()

    await register(page, email)

    // 验证页不渲染邮箱；输入来自注册页写入的 sessionStorage。
    await expect(page.getByLabel('验证码')).toBeVisible()
    await expect(page.locator('body')).not.toContainText(email)

    const code = await waitForLatestCode(page, email)

    await page.getByLabel('验证码').fill(code)
    await page.getByRole('button', { name: '验证', exact: true }).click()

    // 成功后登录页出现一次性提示，verified 参数随后从地址栏移除。
    await expect(page.getByRole('status')).toHaveText(/验证成功/)
    await expect.poll(() => new URL(page.url()).pathname).toBe('/login')
    await expect.poll(() => new URL(page.url()).searchParams.get('verified')).toBeNull()

    await page.getByLabel('邮箱').fill(email)
    await page.getByLabel('密码').fill('Password123')
    await page.getByRole('button', { name: '登录', exact: true }).click()

    await expect.poll(() => new URL(page.url()).pathname, { timeout: 15_000 }).toBe('/')
  })

  test('重发在冷却内沉默成功：不新增邮件，按钮进入倒计时', async ({ page }) => {
    const email = uniqueEmail()

    await register(page, email)

    await waitForLatestCode(page, email)
    expect(await countMails(page, email)).toBe(1)

    await page.getByRole('button', { name: '重新发送验证码' }).click()

    await expect(page.getByText(/秒后可重新发送/)).toBeVisible()
    await expect(page.getByRole('button', { name: '重新发送验证码' })).toBeDisabled()

    // 冷却内后端沉默成功：旧码仍有效，发件箱不新增。
    expect(await countMails(page, email)).toBe(1)
  })
})
