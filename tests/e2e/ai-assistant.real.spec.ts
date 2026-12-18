import { createServer, type ServerResponse } from 'node:http'

import type { Locator, Page, Route } from '@playwright/test'

import { boxOf, expectMaxWidth, expectNoHorizontalOverflow } from './support/layout'
import { expect, test } from './support/test'
import { DESKTOP_VIEWPORT, MOBILE_VIEWPORT } from './support/viewports'

/**
 * AI 助手对话页 E2E 用例（真实后端套件）。
 *
 * 真实后端链路断言：未登录访问 `/assistant` 重定向登录页、首页悬浮入口与布局、
 * 对话页布局与输入交互（500 字上限、Enter / Shift+Enter / IME 组合、多行自适应、
 * 响应式与 `role="log"` 可访问性）。
 *
 * 发送链路用 `page.route('**\/api/assistant/chat', ...)` 返回确定性 SSE，只验证浏览器侧
 * 流式渲染契约（增量渲染、生成期间禁用、新对话、流内 error、非 2xx 统一 JSON 错误信封、
 * Markdown 与原始 HTML 安全渲染、同源请求）。**本用例不验证真实模型输出**：真实模型受
 * 账号、成本与不确定性限制，不在 E2E 断言范围内。
 *
 * `/api/assistant/conversations/latest` 是 Next 服务端取数，浏览器 `page.route` 拦截不到，
 * 因此空态用测试内新注册并完成邮箱验证的账号断言（不伪造服务端取数结果）；历史加载失败
 * 提示同样依赖服务端 latest 失败，由前端页面单元测试覆盖，不在本文件中断言。
 *
 * 运行方式：`npm run test:e2e:real -- tests/e2e/ai-assistant.real.spec.ts`，需要 dev
 * profile 后端（含 dev 发件箱），见 `tests/e2e/README.md`。
 */

const BASE_URL = 'http://localhost:3000'
const HOME_URL = `${BASE_URL}/`
const ASSISTANT_URL = `${BASE_URL}/assistant`
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:8081'

/** dev 种子账号：与 backend 的 DEV_SEED_EMAIL / DEV_SEED_PASSWORD 默认值一致。 */
const SEED_EMAIL = process.env.DEV_SEED_EMAIL ?? 'demo@example.com'
const SEED_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'Password123'
const FRESH_ACCOUNT_PASSWORD = 'Password123'

const ENTRY_LABEL = 'AI 助手'
const BACK_LABEL = '返回首页'
const INPUT_LABEL = '输入消息'
const FORM_LABEL = '发送消息'
const LOG_LABEL = '对话消息'
const SEND_BUTTON = '发送'
const NEW_CONVERSATION_BUTTON = '新对话'
const PAGE_TITLE = 'AI 助手'
const INPUT_PLACEHOLDER = '输入一条消息…'
const EMPTY_STATE = '还没有对话，告诉我你想去哪里旅行吧'
const GENERATING_HINT = '正在生成…'
const HISTORY_LOAD_FAILED = '历史对话加载失败，你可以直接开始新的对话。'
const ASSISTANT_UNAVAILABLE_MESSAGE = 'AI 助手暂时不可用，请稍后再试'

/** 契约要求 64 位标识为十进制字符串；这里用字符串字面量模拟后端帧。 */
const CONVERSATION_ID = '1840000000000000001'
const ASSISTANT_MESSAGE_ID = '1840000000000000002'

/** 与 frontend/components/assistant/assistant-client.tsx 的 MAX_INPUT_LENGTH / MAX_INPUT_HEIGHT 保持一致。 */
const MAX_INPUT_LENGTH = 500
const MAX_INPUT_HEIGHT = 144

type AssistantStreamEventPayload =
  | { type: 'meta'; conversationId: string }
  | { type: 'delta'; content: string }
  | { type: 'done'; conversationId: string; messageId: string }
  | { type: 'error'; code: number; message: string }

interface ChatRequestRecord {
  url: string
  method: string
  body: Record<string, unknown> | null
}

interface MailMessage {
  to: string
  body: string
}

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

function newConversationButton(page: Page): Locator {
  return page.getByRole('button', { name: NEW_CONVERSATION_BUTTON })
}

function sendForm(page: Page): Locator {
  return page.getByRole('form', { name: FORM_LABEL })
}

/** 对话页根容器：从表单向上三层（form → footer → 对话区 → 页面 wrapper）。 */
function pageRoot(page: Page): Locator {
  return sendForm(page).locator('xpath=../../..')
}

/** 当前消息气泡数量（每条消息一个 div；空态与错误提示是 p 节点）。 */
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

async function expectBackendReady(page: Page): Promise<void> {
  const health = await page.request.get(`${BACKEND_URL}/api/health`)

  expect(health.ok(), `后端未就绪：${BACKEND_URL}/api/health`).toBeTruthy()
}

async function loginWith(page: Page, email: string, password: string): Promise<void> {
  const response = await page.request.post('/api/auth/login', {
    data: { email, password },
  })

  expect(response.status()).toBe(200)
  expect(((await response.json()) as { code: number }).code).toBe(0)
}

async function loginAsSeed(page: Page): Promise<void> {
  await loginWith(page, SEED_EMAIL, SEED_PASSWORD)
}

async function readMailbox(page: Page): Promise<MailMessage[]> {
  const response = await page.request.get(`${BACKEND_URL}/api/dev/mailbox`)

  expect(
    response.ok(),
    `dev 发件箱不可用（需 dev profile）：${BACKEND_URL}/api/dev/mailbox`,
  ).toBeTruthy()

  const payload = (await response.json()) as { code: number; data: MailMessage[] }

  expect(payload.code).toBe(0)

  return payload.data
}

/**
 * 注册并登录一个新账号：验证码只从 dev 发件箱读取，不猜测也不伪造。
 *
 * 新账号没有历史会话，用于断言 `/assistant` 的空态（服务端取数 latest 返回 null）。
 */
async function registerFreshAccount(page: Page): Promise<void> {
  const email = `assistant.${Date.now()}@example.com`

  const registered = await page.request.post('/api/auth/register', {
    data: { email, password: FRESH_ACCOUNT_PASSWORD },
  })

  expect(registered.status()).toBe(200)
  expect(((await registered.json()) as { code: number }).code).toBe(0)

  let code = ''

  await expect
    .poll(
      async () => {
        const messages = await readMailbox(page)
        const latest = messages.find((message) => message.to.toLowerCase() === email.toLowerCase())

        code = latest?.body.match(/\d{6}/)?.[0] ?? ''

        return code
      },
      { timeout: 15_000, message: `等待 ${email} 的验证邮件` },
    )
    .toMatch(/^\d{6}$/)

  const confirmed = await page.request.post('/api/auth/verify/confirm', {
    data: { email, code },
  })

  expect(confirmed.status()).toBe(200)
  expect(((await confirmed.json()) as { code: number }).code).toBe(0)

  await loginWith(page, email, FRESH_ACCOUNT_PASSWORD)
}

/** 生成一个合法的 SSE 数据帧；默认 CRLF 行尾，覆盖浏览器解析器对 `\r\n` 的归一化。 */
function sseFrame(event: AssistantStreamEventPayload, lineEnding = '\r\n'): string {
  return `data: ${JSON.stringify(event)}${lineEnding}${lineEnding}`
}

function sseBody(events: AssistantStreamEventPayload[], lineEnding = '\r\n'): string {
  return events.map((event) => sseFrame(event, lineEnding)).join('')
}

function recordChatRequest(route: Route): ChatRequestRecord {
  const request = route.request()
  const rawBody = request.postData()

  return {
    url: request.url(),
    method: request.method(),
    body: rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : null,
  }
}

/**
 * 拦截浏览器侧聊天请求并返回确定性 SSE 事件流。
 *
 * 只模拟浏览器侧流式渲染契约，不验证真实模型输出；`respond` 按调用序号返回响应体。
 */
async function routeChatSse(
  page: Page,
  respond: string | ((index: number) => string),
): Promise<ChatRequestRecord[]> {
  const calls: ChatRequestRecord[] = []

  await page.route('**/api/assistant/chat', async (route) => {
    calls.push(recordChatRequest(route))

    const body = typeof respond === 'function' ? respond(calls.length - 1) : respond

    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
      },
      body,
    })
  })

  return calls
}

/** 点击「新对话」把当前账号可能存在的服务端历史清空，让发送链路从确定的空态开始。 */
async function startFreshConversation(page: Page): Promise<void> {
  await newConversationButton(page).click()
  await expect(messageLog(page).getByText(EMPTY_STATE)).toBeVisible()
}

interface ControlledSseStream {
  /** 浏览器请求到达并已写出 SSE 响应头。 */
  opened: Promise<ServerResponse>
  /** 把同源聊天请求转发到该地址。 */
  url: string
  close: () => Promise<void>
}

/**
 * 启动本地可控 SSE 服务。
 *
 * Playwright 的 `route.fulfill` 无法逐块推送响应体，因此生成中状态用 `page.route` 把
 * 同源聊天请求转发到这里的本地流服务，再由用例逐帧写入并观察中间渲染状态。
 */
async function startControlledSseStream(): Promise<ControlledSseStream> {
  let resolveOpened!: (response: ServerResponse) => void
  const opened = new Promise<ServerResponse>((resolve) => {
    resolveOpened = resolve
  })

  const server = createServer((request, response) => {
    request.on('data', () => {})
    request.on('end', () => {
      response.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
      })
      response.flushHeaders()
      resolveOpened(response)
    })
  })

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve)
  })

  const address = server.address()
  if (address === null || typeof address === 'string') {
    throw new Error('无法为可控 SSE 服务分配本地端口')
  }

  return {
    url: `http://127.0.0.1:${address.port}/api/assistant/chat`,
    opened,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}

test.describe('AI 助手门禁 — 真实后端', () => {
  test.beforeEach(async ({ page }) => {
    await expectBackendReady(page)
  })

  // session.real.spec.ts 也覆盖匿名访问门禁；这里保留对话页入口的独立断言。
  test('未登录访问 /assistant 被重定向到登录页并携带回跳路径', async ({ page }) => {
    await page.goto(ASSISTANT_URL, { waitUntil: 'domcontentloaded' })

    await expect
      .poll(() => {
        const url = new URL(page.url())

        return `${url.pathname}|${url.searchParams.get('next')}`
      })
      .toBe('/login|/assistant')

    await expect(input(page)).toHaveCount(0)
  })
})

test.describe('AI 助手入口 — 桌面端 1280x720', () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test.beforeEach(async ({ page }) => {
    await expectBackendReady(page)
    // 门禁前置：先走真实后端登录，Set-Cookie 写入当前用例的浏览器上下文。
    await loginAsSeed(page)
    await page.goto(HOME_URL, { waitUntil: 'domcontentloaded' })
    await expect(entry(page)).toBeVisible()
  })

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
    await expectBackendReady(page)
    await loginAsSeed(page)
    // 对话页用例直接进入 /assistant，避免每次都从首页点击。
    await page.goto(ASSISTANT_URL, { waitUntil: 'domcontentloaded' })
    await expect(input(page)).toBeVisible()
  })

  // S3-WHEN: 用户进入 /assistant
  // S3-THEN: 页面渲染消息列表区域、输入框与「新对话」按钮
  test('S3 对话页渲染消息列表、输入框与新对话按钮', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: PAGE_TITLE })).toBeVisible()
    // 空列表容器没有尺寸，Playwright 会判为不可见；这里校验它存在且可访问。
    await expect(messageLog(page)).toBeAttached()
    await expect(messageLog(page)).toHaveAttribute('aria-live', 'polite')
    await expect(sendForm(page)).toBeVisible()
    await expect(input(page)).toBeVisible()
    await expect(input(page)).toHaveAttribute('placeholder', INPUT_PLACEHOLDER)
    await expect(sendButton(page)).toBeVisible()
    await expect(newConversationButton(page)).toBeVisible()
    await expect(backLink(page)).toBeVisible()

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

  // 真实流式对话场景：发送并逐步收到回复
  // WHEN 用户输入「你好」并触发发送
  // THEN 先出现用户消息与助手占位，随增量事件逐步显示文本；输入清空、生成期间禁止重复发送
  test('发送后逐步渲染回复，生成期间禁用发送与新对话且不直连后端', async ({ page }) => {
    const stream = await startControlledSseStream()
    const chatCalls: ChatRequestRecord[] = []
    const apiRequests: string[] = []

    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) {
        apiRequests.push(request.url())
      }
    })

    await page.route('**/api/assistant/chat', async (route) => {
      chatCalls.push(recordChatRequest(route))
      await route.continue({ url: stream.url })
    })

    try {
      await startFreshConversation(page)

      await input(page).fill('你好')
      await sendButton(page).click()

      const response = await stream.opened

      await expect(messageLog(page).getByText('你好', { exact: true })).toBeVisible()
      await expect(messageLog(page).getByText(GENERATING_HINT)).toBeVisible()
      await expect(input(page)).toHaveValue('')
      await expect(sendButton(page)).toBeDisabled()
      await expect(newConversationButton(page)).toBeDisabled()

      // 生成期间按 Enter 不发起新请求。
      await input(page).fill('生成期间的第二条')
      await input(page).press('Enter')
      await expect(input(page)).toHaveValue('生成期间的第二条')
      expect(chatCalls).toHaveLength(1)
      await expect(messageLog(page).getByText('生成期间的第二条')).toHaveCount(0)

      // meta + 第一段 delta：助手占位替换为增量文本，仍处于生成中。
      response.write(sseFrame({ type: 'meta', conversationId: CONVERSATION_ID }))
      response.write(sseFrame({ type: 'delta', content: '第一段' }))
      await expect(messageLog(page).getByText('第一段')).toBeVisible()
      await expect(messageLog(page).getByText(GENERATING_HINT)).toHaveCount(0)
      await expect(sendButton(page)).toBeDisabled()
      await expect(newConversationButton(page)).toBeDisabled()

      // 第二段 delta：文本继续拼接显示。
      response.write(sseFrame({ type: 'delta', content: '，第二段' }))
      await expect(messageLog(page).getByText('第一段，第二段')).toBeVisible()
      await expect(sendButton(page)).toBeDisabled()

      response.write(
        sseFrame({
          type: 'done',
          conversationId: CONVERSATION_ID,
          messageId: ASSISTANT_MESSAGE_ID,
        }),
      )
      response.end()

      await expect(sendButton(page)).toBeEnabled()
      await expect(newConversationButton(page)).toBeEnabled()
      await expect(messageLog(page).getByText('第一段，第二段')).toBeVisible()
      expect(await messageCount(page)).toBe(2)

      // 请求只发往同源 /api/assistant/chat：浏览器不直连后端主机或端口。
      expect(chatCalls).toHaveLength(1)
      expect(chatCalls[0]?.url).toBe(`${BASE_URL}/api/assistant/chat`)
      expect(chatCalls[0]?.method).toBe('POST')
      expect(chatCalls[0]?.body).toEqual({ content: '你好' })
      expect(apiRequests.length).toBeGreaterThan(0)
      for (const url of apiRequests) {
        expect(new URL(url).origin).toBe(BASE_URL)
        expect(url).not.toContain(BACKEND_URL)
        expect(url).not.toContain(':8081')
      }
    } finally {
      await stream.close()
    }
  })

  // 最近会话恢复与新对话场景：续接携带会话标识、新对话清空并解除会话
  test('点击新对话清空消息，续接会话携带 conversationId，新会话不带', async ({ page }) => {
    const replies = ['第一轮回复', '第二轮回复', '全新回复']
    const calls = await routeChatSse(page, (index) =>
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: replies[index] ?? `回复 ${index}` },
        {
          type: 'done',
          conversationId: CONVERSATION_ID,
          messageId: `18400000000000000${index + 2}`,
        },
      ]),
    )

    await startFreshConversation(page)

    await input(page).fill('第一句')
    await input(page).press('Enter')
    await expect(messageLog(page).getByText('第一轮回复')).toBeVisible()
    await expect(sendButton(page)).toBeEnabled()
    expect(calls[0]?.body).toEqual({ content: '第一句' })
    expect(calls[0]?.body).not.toHaveProperty('conversationId')

    await input(page).fill('第二句')
    await sendButton(page).click()
    await expect(messageLog(page).getByText('第二轮回复')).toBeVisible()
    await expect(sendButton(page)).toBeEnabled()
    expect(calls[1]?.body).toEqual({ conversationId: CONVERSATION_ID, content: '第二句' })

    // 点击「新对话」：清空消息并展示空态，下一条消息不携带会话标识。
    await newConversationButton(page).click()
    await expect(messageLog(page).getByText(EMPTY_STATE)).toBeVisible()
    expect(await messageCount(page)).toBe(0)
    await expect(messageLog(page).getByText('第一句')).toHaveCount(0)
    await expect(messageLog(page).getByText('第二轮回复')).toHaveCount(0)

    await input(page).fill('全新话题')
    await sendButton(page).click()
    await expect(messageLog(page).getByText('全新回复')).toBeVisible()
    expect(calls[2]?.body).toEqual({ content: '全新话题' })
    expect(calls[2]?.body).not.toHaveProperty('conversationId')
  })

  // 对话错误态场景：流内 error 事件展示 message 并保留已收到的部分文本
  test('流内 error 事件展示 message 并保留部分文本', async ({ page }) => {
    const errorMessage = '模型暂时不可用，请稍后再试'

    await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '部分回复' },
        { type: 'error', code: 50300, message: errorMessage },
      ]),
    )
    await startFreshConversation(page)

    await input(page).fill('问一下')
    await sendButton(page).click()

    // Next.js 自带的路由播报器（#__next-route-announcer__）同样是 role="alert"，
    // 因此错误提示限定在消息列表区域内断言。
    await expect(messageLog(page).getByRole('alert')).toHaveText(errorMessage)
    await expect(messageLog(page).getByText('部分回复')).toBeVisible()
    await expect(page.getByText(GENERATING_HINT)).toHaveCount(0)
    await expect(sendButton(page)).toBeEnabled()
    await expect(newConversationButton(page)).toBeEnabled()
    await expect(input(page)).toHaveValue('')
  })

  // 对话错误态场景：服务端返回非 2xx 统一 JSON 错误信封
  test('非 2xx 错误信封展示 role="alert" 并保留已追加消息', async ({ page }) => {
    const calls: ChatRequestRecord[] = []

    await page.route('**/api/assistant/chat', async (route) => {
      calls.push(recordChatRequest(route))
      await route.fulfill({
        status: 503,
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          code: 50300,
          message: ASSISTANT_UNAVAILABLE_MESSAGE,
          data: null,
        }),
      })
    })
    await startFreshConversation(page)

    await input(page).fill('会失败')
    await sendButton(page).click()

    await expect(messageLog(page).getByRole('alert')).toHaveText(ASSISTANT_UNAVAILABLE_MESSAGE)
    await expect(messageLog(page).getByText('会失败', { exact: true })).toBeVisible()
    // 助手空白占位被移除，已追加的用户消息保留。
    expect(await messageCount(page)).toBe(1)
    await expect(messageLog(page).getByText(GENERATING_HINT)).toHaveCount(0)
    await expect(sendButton(page)).toBeEnabled()
    await expect(input(page)).toHaveValue('')
    expect(calls).toHaveLength(1)
  })

  // 助手消息 Markdown 呈现场景：加粗按 Markdown 渲染，<script> 原文按文本转义且不执行
  test('助手回复按 Markdown 渲染并转义原始 HTML，用户消息保留换行', async ({ page }) => {
    const markdownReply = '**加粗回复** 与 <script>window.__assistantXss = true</script>'

    await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: markdownReply },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )
    await startFreshConversation(page)

    await input(page).fill('第一行\n**第二行原样**')
    await sendButton(page).click()

    const log = messageLog(page)
    const assistantBubble = log.locator(':scope > div').filter({ hasText: '加粗回复' })

    await expect(assistantBubble.locator('strong')).toHaveText('加粗回复')
    await expect(assistantBubble).toContainText('<script>window.__assistantXss = true</script>')
    await expect(log.locator('script')).toHaveCount(0)
    expect(
      await page.evaluate(() => (window as Window & { __assistantXss?: boolean }).__assistantXss),
    ).toBeUndefined()

    // 用户消息按纯文本保留原文换行，不解析 Markdown。
    const userBubble = log.locator(':scope > div p').filter({ hasText: '第一行' })

    expect(await userBubble.evaluate((element) => element.textContent)).toBe(
      '第一行\n**第二行原样**',
    )
    expect(await userBubble.evaluate((element) => getComputedStyle(element).whiteSpace)).toBe(
      'pre-wrap',
    )
    await expect(userBubble.locator('strong')).toHaveCount(0)
  })

  // S4-WHEN: 用户输入后按 Enter
  // S4-THEN: 直接发送（不需要点击按钮）并清空输入
  test('S4 按 Enter 直接发送', async ({ page }) => {
    const calls = await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '收到' },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )
    await startFreshConversation(page)

    await input(page).fill('enter 发送')
    await input(page).press('Enter')

    await expect(messageLog(page).getByText('enter 发送', { exact: true })).toBeVisible()
    await expect(messageLog(page).getByText('收到')).toBeVisible()
    await expect(input(page)).toHaveValue('')
    await expect(sendButton(page)).toBeEnabled()
    expect(calls[0]?.body).toEqual({ content: 'enter 发送' })
  })

  // S4-WHEN: 用户按 Shift+Enter
  // S4-THEN: 仅换行，不发送
  test('S4 Shift+Enter 仅换行不发送', async ({ page }) => {
    const calls = await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '不应出现' },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )
    await startFreshConversation(page)

    await input(page).fill('第一行')
    await input(page).press('Shift+Enter')

    await expect(input(page)).toHaveValue('第一行\n')
    expect(await messageCount(page)).toBe(0)
    expect(calls).toHaveLength(0)
  })

  // S4-WHEN: 输入法组合期间按下 Enter
  // S4-THEN: 不发送（由 isComposing 判定拦截）
  test('S4 输入法组合期间 Enter 不发送', async ({ page }) => {
    const calls = await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '不应出现' },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )
    await startFreshConversation(page)

    await input(page).fill('组合中')

    // 浏览器无法真实触发 IME，这里注入 isComposing=true 的 keydown 模拟组合期回车。
    await input(page).dispatchEvent('keydown', {
      key: 'Enter',
      isComposing: true,
      bubbles: true,
    })

    expect(await messageCount(page)).toBe(0)
    expect(calls).toHaveLength(0)
    await expect(input(page)).toHaveValue('组合中')
  })

  // 真实流式对话场景：消息超出列表高度时滚动至最新消息
  test('S4 新消息到达后列表滚动至最新', async ({ page }) => {
    const paragraphs = Array.from(
      { length: 30 },
      (_, index) => `第 ${index + 1} 段回复内容用于撑开消息列表高度`,
    )
    const lastParagraph = paragraphs[paragraphs.length - 1] ?? ''

    await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: paragraphs.join('\n\n') },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )
    await startFreshConversation(page)

    await input(page).fill('请给出一段很长的旅行建议')
    await sendButton(page).click()

    await expect(messageLog(page).getByText(lastParagraph)).toBeVisible()
    await expect(sendButton(page)).toBeEnabled()

    await expect
      .poll(async () => scrollArea(page).evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0)

    const areaBox = await boxOf(scrollArea(page))
    const lastBox = await boxOf(messageLog(page).getByText(lastParagraph))

    // 最新一条落在滚动容器可视区域内，且容器确实发生了滚动。
    expect(lastBox.y).toBeGreaterThanOrEqual(areaBox.y - 2)
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(areaBox.y + areaBox.height + 2)
  })

  // S5-WHEN: 输入框为空且用户点击发送
  // S5-THEN: 不追加任何消息，不发起聊天请求
  test('S5 空输入点击发送不追加消息且不发起请求', async ({ page }) => {
    const calls = await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '不应出现' },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )
    await startFreshConversation(page)

    await sendButton(page).click()

    await expect(messageLog(page).getByText(EMPTY_STATE)).toBeVisible()
    expect(await messageCount(page)).toBe(0)
    expect(calls).toHaveLength(0)
  })

  // S5-WHEN: 输入框仅含空白字符且用户按 Enter
  // S5-THEN: 不追加任何消息，不发起聊天请求
  test('S5 纯空白输入按 Enter 不追加消息且不发起请求', async ({ page }) => {
    const calls = await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '不应出现' },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )
    await startFreshConversation(page)

    await input(page).fill('     ')
    await input(page).press('Enter')

    await expect(messageLog(page).getByText(EMPTY_STATE)).toBeVisible()
    expect(await messageCount(page)).toBe(0)
    expect(calls).toHaveLength(0)
  })

  // S6-WHEN: 用户输入超过 500 个字符
  // S6-THEN: 输入框阻止继续输入（maxLength=500）
  test('S6 超过 500 字符的输入被截断', async ({ page }) => {
    await expect(input(page)).toHaveAttribute('maxlength', String(MAX_INPUT_LENGTH))

    await input(page).fill('a'.repeat(600))
    await expect(input(page)).toHaveValue('a'.repeat(MAX_INPUT_LENGTH))
  })

  // S6-WHEN: 超长输入被截断后发送
  // S6-THEN: 已输入内容（前 500 字符）正常发送并收到助手回复
  test('S6 截断后的内容可正常发送并收到回复', async ({ page }) => {
    const calls = await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '已收到长消息' },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )
    await startFreshConversation(page)

    await input(page).fill('b'.repeat(600))
    await sendButton(page).click()

    await expect(
      messageLog(page).getByText('b'.repeat(MAX_INPUT_LENGTH), { exact: true }),
    ).toBeVisible()
    await expect(messageLog(page).getByText('已收到长消息')).toBeVisible()
    expect(calls[0]?.body).toEqual({ content: 'b'.repeat(MAX_INPUT_LENGTH) })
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

test.describe('AI 助手空态 — 新账号（真实后端）', () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test.beforeEach(async ({ page }) => {
    await expectBackendReady(page)
    // 新账号注册依赖 dev 发件箱；缺失时明确报环境原因而不是把失败误判为产品缺陷。
    await readMailbox(page)
  })

  test('新账号进入 /assistant 显示空态，首条消息不携带 conversationId', async ({ page }) => {
    const latestRequests: string[] = []

    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/assistant/conversations/latest') {
        latestRequests.push(request.url())
      }
    })

    await registerFreshAccount(page)
    await page.goto(ASSISTANT_URL, { waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('heading', { level: 1, name: PAGE_TITLE })).toBeVisible()
    await expect(input(page)).toBeVisible()
    // 空态可见且无历史加载失败提示：证明服务端 latest 返回了 data:null。
    await expect(messageLog(page).getByText(EMPTY_STATE)).toBeVisible()
    await expect(messageLog(page).getByRole('alert')).toHaveCount(0)
    await expect(page.getByText(HISTORY_LOAD_FAILED)).toHaveCount(0)
    expect(await messageCount(page)).toBe(0)
    // latest 是 Next 服务端取数：浏览器不直接请求，也不伪造该取数结果。
    expect(latestRequests).toEqual([])

    const calls = await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '新会话回复' },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )

    await input(page).fill('新账号的第一句')
    await sendButton(page).click()

    await expect(messageLog(page).getByText('新会话回复')).toBeVisible()
    expect(calls[0]?.body).toEqual({ content: '新账号的第一句' })
    expect(calls[0]?.body).not.toHaveProperty('conversationId')
  })
})

test.describe('AI 助手 — 移动端 375x667', () => {
  test.use({ viewport: MOBILE_VIEWPORT })

  test.beforeEach(async ({ page }) => {
    await expectBackendReady(page)
    await loginAsSeed(page)
  })

  // S1-WHEN: 移动端浏览首页
  // S1-THEN: 悬浮入口可见且不超出视口
  test('S1 移动端悬浮入口可见且不超出视口', async ({ page }) => {
    await page.goto(HOME_URL, { waitUntil: 'domcontentloaded' })

    await expect(entry(page)).toBeVisible()
    await expectInsideViewport(page, entry(page))
  })

  // S7-WHEN: 移动端聚焦输入框唤起软键盘（以视口高度收缩模拟）
  // S7-THEN: 输入区保持可见，已发送消息不丢失
  test('S7 视口收缩后输入区仍可见且消息不丢失', async ({ page }) => {
    await routeChatSse(
      page,
      sseBody([
        { type: 'meta', conversationId: CONVERSATION_ID },
        { type: 'delta', content: '好的' },
        { type: 'done', conversationId: CONVERSATION_ID, messageId: ASSISTANT_MESSAGE_ID },
      ]),
    )

    await page.goto(ASSISTANT_URL, { waitUntil: 'domcontentloaded' })
    await expect(input(page)).toBeVisible()
    await startFreshConversation(page)

    await input(page).fill('移动端消息')
    await sendButton(page).click()
    await expect(messageLog(page).getByText('移动端消息', { exact: true })).toBeVisible()
    await expect(messageLog(page).getByText('好的')).toBeVisible()
    await expect(sendButton(page)).toBeEnabled()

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
