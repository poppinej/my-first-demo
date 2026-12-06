import type { Locator, Page } from '@playwright/test'

import { boxOf, expectMaxWidth, expectNoHorizontalOverflow } from './support/layout'
import { expect, test } from './support/test'
import { DESKTOP_VIEWPORT, MOBILE_VIEWPORT } from './support/viewports'

/**
 * homepage-ai-assistant-entry 的 E2E 用例（真实后端套件）。
 *
 * 覆盖 docs/specs/homepage-ai-assistant-entry.md 第 2 章「核心场景」的全部 WHEN/THEN：
 * S1 悬浮入口可见、S2 点击跳转、S3 对话页骨架、S4 发送消息与占位应答、
 * S5 空消息不发送、S6 超长输入、S7 移动端键盘适配。
 *
 * `/assistant` 已加服务端门禁：每个用例先用 dev 种子账号登录，再用 `npm run test:e2e:real` 运行。
 * 对话内容本身仍是纯前端状态，不产生额外网络请求。
 */

const BASE_URL = 'http://localhost:3000'
const HOME_URL = `${BASE_URL}/`
const ASSISTANT_URL = `${BASE_URL}/assistant`

/** dev 种子账号：与 backend 的 DEV_SEED_EMAIL / DEV_SEED_PASSWORD 默认值一致。 */
const SEED_EMAIL = process.env.DEV_SEED_EMAIL ?? 'demo@example.com'
const SEED_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'Password123'

const ENTRY_LABEL = 'AI 助手'
const BACK_LABEL = '返回首页'
const INPUT_LABEL = '输入消息'
const FORM_LABEL = '发送消息'
const LOG_LABEL = '对话消息'
const SEND_BUTTON = '发送'
const PAGE_TITLE = 'AI 助手'
const PLACEHOLDER_REPLY = '（AI 回复能力即将上线）'
const INPUT_PLACEHOLDER = '输入一条消息…'

/** 与 frontend/app/assistant/page.tsx 的 MAX_INPUT_LENGTH / MAX_INPUT_HEIGHT 保持一致。 */
const MAX_INPUT_LENGTH = 500
const MAX_INPUT_HEIGHT = 144

/** 悬浮入口：Button + asChild，aria-label 落在链接节点上。 */
function entry(page: Page): Locator {
  return page.getByRole('link', { name: ENTRY_LABEL })
}

function backLink(page: Page): Locator {
  return page.getByRole('link', { name: BACK_LABEL })
}

function messageLog(page: Page): Locator {
  return page.getByRole('log', { name: LOG_LABEL })
}

/** 消息列表的滚动容器（role=log 的父节点，flex-1 overflow-y-auto）。 */
function scrollArea(page: Page): Locator {
  return messageLog(page).locator('..')
}

function input(page: Page): Locator {
  return page.getByRole('textbox', { name: INPUT_LABEL })
}

function sendButton(page: Page): Locator {
  return page.getByRole('button', { name: SEND_BUTTON })
}

function sendForm(page: Page): Locator {
  return page.getByRole('form', { name: FORM_LABEL })
}

/** 对话页根容器：从表单向上三层（form → footer → 对话区 → 页面 wrapper）。 */
function pageRoot(page: Page): Locator {
  return sendForm(page).locator('xpath=../../..')
}

/** 当前消息气泡数量（每条消息一个 div）。 */
async function messageCount(page: Page): Promise<number> {
  return messageLog(page).locator(':scope > div').count()
}

/** 断言元素盒完全落在当前视口内。 */
async function expectInsideViewport(page: Page, locator: Locator): Promise<void> {
  const viewport = page.viewportSize()
  if (!viewport) {
    throw new Error('当前用例没有固定视口')
  }
  const box = await boxOf(locator)
  expect(box.x).toBeGreaterThanOrEqual(-1)
  expect(box.y).toBeGreaterThanOrEqual(-1)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1)
}

test.beforeEach(async ({ page }) => {
  // 门禁前置：先走真实后端登录，Set-Cookie 写入当前用例的浏览器上下文。
  const response = await page.request.post('/api/auth/login', {
    data: { email: SEED_EMAIL, password: SEED_PASSWORD },
  })

  expect(response.status()).toBe(200)

  // 统一导航：所有用例从首页开始，等待悬浮入口就绪。
  await page.goto(HOME_URL, { waitUntil: 'domcontentloaded' })
  await expect(entry(page)).toBeVisible()
})

test.describe('AI 助手入口 — 桌面端 1280x720', () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  // S1-WHEN: 用户浏览首页任意滚动位置
  // S1-THEN: 悬浮 AI 入口按钮固定可见，且带可读标签
  test('S1 悬浮入口固定定位且带可读标签', async ({ page }) => {
    const button = entry(page)
    await expect(button).toBeVisible()
    await expect(button).toHaveAttribute('aria-label', ENTRY_LABEL)

    // fixed 定位：不随内容滚动消失。
    expect(await button.evaluate((element) => getComputedStyle(element).position)).toBe('fixed')
    await expectInsideViewport(page, button)
  })

  // S1-WHEN: 用户滚动到页面底部
  // S1-THEN: 入口按钮仍固定可见，位置不变
  test('S1 滚动到页面底部后入口仍可见', async ({ page }) => {
    const before = await boxOf(entry(page))

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    // 等一帧，确保滚动与 fixed 定位的重排都已生效。
    await page.waitForTimeout(200)

    await expect(entry(page)).toBeVisible()
    const after = await boxOf(entry(page))
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1)
    await expectInsideViewport(page, entry(page))
  })

  // S2-WHEN: 用户点击悬浮入口按钮
  // S2-THEN: 路由跳转至 /assistant 独立对话页
  test('S2 点击入口跳转至 /assistant', async ({ page }) => {
    await Promise.all([
      page.waitForURL(`**${new URL(ASSISTANT_URL).pathname}`, { timeout: 15_000 }),
      entry(page).click(),
    ])

    expect(new URL(page.url()).pathname).toBe('/assistant')
    await expect(page.getByRole('heading', { level: 1, name: PAGE_TITLE })).toBeVisible()
  })

  // S2-WHEN: 键盘聚焦悬浮入口并按下 Enter
  // S2-THEN: 与点击等价地跳转至 /assistant
  test('S2 键盘激活入口同样跳转', async ({ page }) => {
    await entry(page).focus()
    await expect(entry(page)).toBeFocused()

    await Promise.all([
      page.waitForURL('**/assistant', { timeout: 15_000 }),
      page.keyboard.press('Enter'),
    ])

    expect(new URL(page.url()).pathname).toBe('/assistant')
  })
})

test.describe('AI 助手对话页 — 桌面端 1280x720', () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test.beforeEach(async ({ page }) => {
    // 对话页用例直接进入 /assistant，避免每次都从首页点击。
    await page.goto(ASSISTANT_URL, { waitUntil: 'domcontentloaded' })
    await expect(input(page)).toBeVisible()
  })

  // S3-WHEN: 用户进入 /assistant
  // S3-THEN: 页面渲染消息列表区域与输入框
  test('S3 对话页渲染消息列表与输入框', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: PAGE_TITLE })).toBeVisible()
    // 空列表容器没有尺寸，Playwright 会判为不可见；这里校验它存在且可访问。
    await expect(messageLog(page)).toBeAttached()
    await expect(messageLog(page)).toHaveAttribute('aria-live', 'polite')
    await expect(sendForm(page)).toBeVisible()
    await expect(input(page)).toBeVisible()
    await expect(input(page)).toHaveAttribute('placeholder', INPUT_PLACEHOLDER)
    await expect(sendButton(page)).toBeVisible()

    // shadcn/ui Textarea 的结构证据。
    await expect(page.locator('textarea[data-slot="textarea"]')).toHaveCount(1)
  })

  // S3-WHEN: 对话页渲染完成
  // S3-THEN: 列表区自适应、输入区贴底（h-dvh + flex-1 列表 + footer）
  test('S3 列表区自适应高度且输入区贴在视口底部', async ({ page }) => {
    const rootBox = await boxOf(pageRoot(page))
    expect(Math.abs(rootBox.height - DESKTOP_VIEWPORT.height)).toBeLessThanOrEqual(1)

    const footerBox = await boxOf(page.locator('footer'))
    expect(footerBox.y + footerBox.height).toBeGreaterThanOrEqual(DESKTOP_VIEWPORT.height - 1)
    expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(DESKTOP_VIEWPORT.height + 1)

    // 列表区占满剩余高度并可滚动。
    const area = scrollArea(page)
    expect(await area.evaluate((element) => getComputedStyle(element).flexGrow)).toBe('1')
    expect(await area.evaluate((element) => getComputedStyle(element).overflowY)).toBe('auto')
  })

  // S3-WHEN: 用户从对话页返回首页
  // S3-THEN: 页头「返回首页」链接键盘可达并跳回 /
  test('S3 返回首页链接可键盘激活', async ({ page }) => {
    await expect(backLink(page)).toBeVisible()
    await backLink(page).focus()
    await expect(backLink(page)).toBeFocused()

    await Promise.all([
      page.waitForURL(HOME_URL, { timeout: 15_000 }),
      page.keyboard.press('Enter'),
    ])

    expect(new URL(page.url()).pathname).toBe('/')
    await expect(entry(page)).toBeVisible()
  })

  // S4-WHEN: 用户输入 "hi" 并发送
  // S4-THEN: 消息列表追加用户消息一条，并立即追加占位应答一条
  test('S4 发送消息追加用户消息与占位应答', async ({ page }) => {
    await input(page).fill('hi')
    await sendButton(page).click()

    await expect(messageLog(page).getByText('hi', { exact: true })).toBeVisible()
    await expect(messageLog(page).getByText(PLACEHOLDER_REPLY)).toBeVisible()
    expect(await messageCount(page)).toBe(2)
  })

  // S4-WHEN: 用户发送一条消息
  // S4-THEN: 输入框清空
  test('S4 发送后输入框清空', async ({ page }) => {
    await input(page).fill('hello')
    await sendButton(page).click()

    await expect(messageLog(page).getByText('hello', { exact: true })).toBeVisible()
    await expect(input(page)).toHaveValue('')
  })

  // S4-WHEN: 用户发送一条消息
  // S4-THEN: 不产生任何网络请求（占位应答完全在本地生成）
  test('S4 发送消息不产生网络请求', async ({ page }) => {
    const apiRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/')) {
        apiRequests.push(request.url())
      }
    })

    await input(page).fill('hi')
    await sendButton(page).click()
    // 等占位应答落地，确保这段时间内也没有请求发出。
    await expect(messageLog(page).getByText(PLACEHOLDER_REPLY)).toBeVisible()

    expect(apiRequests).toEqual([])
  })

  // S4-WHEN: 用户输入后按 Enter
  // S4-THEN: 直接发送（不需要点击按钮）
  test('S4 按 Enter 直接发送', async ({ page }) => {
    await input(page).fill('enter 发送')
    await input(page).press('Enter')

    await expect(messageLog(page).getByText('enter 发送', { exact: true })).toBeVisible()
    expect(await messageCount(page)).toBe(2)
  })

  // S4-WHEN: 用户按 Shift+Enter
  // S4-THEN: 仅换行，不发送
  test('S4 Shift+Enter 仅换行不发送', async ({ page }) => {
    await input(page).fill('第一行')
    await input(page).press('Shift+Enter')

    await expect(input(page)).toHaveValue('第一行\n')
    expect(await messageCount(page)).toBe(0)
  })

  // S4-WHEN: 输入法组合期间按下 Enter
  // S4-THEN: 不发送（由 isComposing 判定拦截）
  test('S4 输入法组合期间 Enter 不发送', async ({ page }) => {
    await input(page).fill('组合中')

    // 浏览器无法真实触发 IME，这里注入 isComposing=true 的 keydown 模拟组合期回车。
    await input(page).dispatchEvent('keydown', {
      key: 'Enter',
      isComposing: true,
      bubbles: true,
    })

    expect(await messageCount(page)).toBe(0)
    await expect(input(page)).toHaveValue('组合中')
  })

  // S4-WHEN: 消息数量超出列表区高度
  // S4-THEN: 列表自动滚动至最新消息
  test('S4 新消息到达后列表滚动至最新', async ({ page }) => {
    const longText = '这是一条用于撑开列表高度的长消息，'.repeat(6)

    for (let index = 0; index < 6; index += 1) {
      await input(page).fill(`${longText}${index}`)
      await input(page).press('Enter')
    }

    await expect(messageLog(page).getByText(PLACEHOLDER_REPLY)).toHaveCount(6)

    const areaBox = await boxOf(scrollArea(page))
    const lastReplyBox = await boxOf(messageLog(page).getByText(PLACEHOLDER_REPLY).last())

    // 最新一条落在滚动容器可视区域内，且容器确实发生了滚动。
    expect(lastReplyBox.y).toBeGreaterThanOrEqual(areaBox.y - 2)
    expect(lastReplyBox.y + lastReplyBox.height).toBeLessThanOrEqual(
      areaBox.y + areaBox.height + 2,
    )
    expect(await scrollArea(page).evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
  })

  // S5-WHEN: 输入框为空且用户点击发送
  // S5-THEN: 不追加任何消息，不产生占位应答
  test('S5 空输入点击发送不追加消息', async ({ page }) => {
    await sendButton(page).click()

    expect(await messageCount(page)).toBe(0)
    await expect(messageLog(page).getByText(PLACEHOLDER_REPLY)).toHaveCount(0)
  })

  // S5-WHEN: 输入框仅含空白字符且用户按 Enter
  // S5-THEN: 不追加任何消息
  test('S5 纯空白输入按 Enter 不追加消息', async ({ page }) => {
    await input(page).fill('     ')
    await input(page).press('Enter')

    expect(await messageCount(page)).toBe(0)
  })

  // S6-WHEN: 用户输入超过 500 个字符
  // S6-THEN: 输入框阻止继续输入（maxLength=500）
  test('S6 超过 500 字符的输入被截断', async ({ page }) => {
    await expect(input(page)).toHaveAttribute('maxlength', String(MAX_INPUT_LENGTH))

    await input(page).fill('a'.repeat(600))
    await expect(input(page)).toHaveValue('a'.repeat(MAX_INPUT_LENGTH))
  })

  // S6-WHEN: 超长输入被截断后发送
  // S6-THEN: 已输入内容（前 500 字符）正常发送
  test('S6 截断后的内容可正常发送', async ({ page }) => {
    await input(page).fill('b'.repeat(600))
    await sendButton(page).click()

    await expect(
      messageLog(page).getByText('b'.repeat(MAX_INPUT_LENGTH), { exact: true }),
    ).toBeVisible()
  })

  // S6-WHEN: 用户输入多行内容
  // S6-THEN: 输入框随内容增高，达到上限（约 6 行）后内部滚动
  test('S6 多行输入自动增高到上限后内部滚动', async ({ page }) => {
    const singleLineHeight = (await boxOf(input(page))).height

    await input(page).fill('第一行\n第二行\n第三行\n第四行\n第五行\n第六行\n第七行')
    const grownHeight = (await boxOf(input(page))).height

    expect(grownHeight).toBeGreaterThan(singleLineHeight)
    expect(grownHeight).toBeLessThanOrEqual(MAX_INPUT_HEIGHT + 1)

    const metrics = await input(page).evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }))
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight)
  })
})

test.describe('AI 助手 — 移动端 375x667', () => {
  test.use({ viewport: MOBILE_VIEWPORT })

  // S7-WHEN: 移动端聚焦输入框唤起软键盘（以视口高度收缩模拟）
  // S7-THEN: 输入区保持可见，已发送消息不丢失
  test('S7 视口收缩后输入区仍可见且消息不丢失', async ({ page }) => {
    await page.goto(ASSISTANT_URL, { waitUntil: 'domcontentloaded' })
    await expect(input(page)).toBeVisible()

    await input(page).fill('移动端消息')
    await sendButton(page).click()
    await expect(messageLog(page).getByText('移动端消息', { exact: true })).toBeVisible()

    // 软键盘不改变布局视口，这里用高度收缩模拟可用高度变小的效果。
    await page.setViewportSize({ width: MOBILE_VIEWPORT.width, height: 400 })
    await page.waitForTimeout(200)

    await expect(sendButton(page)).toBeVisible()
    const footerBox = await boxOf(page.locator('footer'))
    expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(401)
    await expectInsideViewport(page, sendButton(page))

    // 消息仍在文档中，且没有被裁切到视口外。
    await expect(messageLog(page).getByText('移动端消息', { exact: true })).toBeVisible()
    await expectInsideViewport(page, messageLog(page).getByText('移动端消息', { exact: true }))
  })

  // S7-WHEN: 移动端进入对话页
  // S7-THEN: 对话页全宽渲染，无横向溢出
  test('S7 移动端对话页全宽且无横向溢出', async ({ page }) => {
    await page.goto(ASSISTANT_URL, { waitUntil: 'domcontentloaded' })
    await expect(input(page)).toBeVisible()

    await expectNoHorizontalOverflow(pageRoot(page))
    const formBox = await expectMaxWidth(sendForm(page), { min: 300, max: MOBILE_VIEWPORT.width })

    // 输入区随视口宽度铺开（扣除左右内边距），没有居中限宽。
    expect(formBox.width).toBeGreaterThanOrEqual(MOBILE_VIEWPORT.width - 40)
  })
})
