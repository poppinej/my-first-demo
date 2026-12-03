import { mkdirSync } from 'node:fs'
import path from 'node:path'

import { expect, test, type Locator, type Page } from '@playwright/test'

/**
 * homepage-hero 的 E2E 用例。
 *
 * 覆盖 docs/specs/homepage-hero.md 第 2 章「核心场景」的全部 WHEN/THEN：
 * S1 首屏完整渲染、S2 提交搜索关键词、S3 移动端响应式、S4 桌面端响应式、
 * S5 空关键词提交、S6 关键词含特殊字符、S7 背景图加载失败、S8 超长输入。
 *
 * 约束：测试 URL http://localhost:3000；桌面 1280x720、移动 375x667；单个测试 30s。
 */

const BASE_URL = 'http://localhost:3000'
const HOME_URL = `${BASE_URL}/`

/** 单个测试的超时时间（规格要求 30s）。 */
const TEST_TIMEOUT = 30_000

const HERO_LABEL = '首页主视觉'
const WORDMARK = 'WanderChina'
const SLOGAN = 'Explore China the Local Way'
const SUBTITLE = 'One home for the best of China travel'
const IMAGE_ALT = 'WanderChina 品牌主视觉背景'
const SEARCH_PLACEHOLDER = 'Search attractions, posts, cities…'
const SEARCH_FORM_LABEL = '站内搜索'
const SEARCH_INPUT_LABEL = '搜索关键词'
const SEARCH_BUTTON = '搜索'

/** HERO 根节点：section[aria-label] 的隐式 role 为 region。 */
function hero(page: Page): Locator {
  return page.getByRole('region', { name: HERO_LABEL })
}

function backgroundImage(page: Page): Locator {
  return hero(page).locator(`img[alt="${IMAGE_ALT}"]`)
}

function searchForm(page: Page): Locator {
  return hero(page).getByRole('form', { name: SEARCH_FORM_LABEL })
}

function searchInput(page: Page): Locator {
  return hero(page).getByRole('textbox', { name: SEARCH_INPUT_LABEL })
}

function searchButton(page: Page): Locator {
  return hero(page).getByRole('button', { name: SEARCH_BUTTON })
}

/** 取元素边界盒；元素不可见时直接失败，避免后续断言对 null 做算术。 */
async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error(`元素不可见，无法获取边界盒: ${locator}`)
  }
  return box
}

/** 等待跳转并校验 /search?q=<解码后关键词> 的查询结构。 */
async function expectSearchResult(page: Page, expectedKeyword: string): Promise<URL> {
  await expect(page).toHaveURL(/\/search\?q=/, { timeout: 15_000 })
  const url = new URL(page.url())
  expect(url.pathname).toBe('/search')
  expect(url.searchParams.get('q')).toBe(expectedKeyword)
  expect(url.searchParams.getAll('q')).toHaveLength(1)
  expect([...url.searchParams.keys()]).toEqual(['q'])
  return url
}

test.beforeEach(async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT)
  // 统一导航：所有用例从首页开始，等待 HERO 区就绪后再执行断言。
  await page.goto(HOME_URL, { waitUntil: 'domcontentloaded' })
  await expect(hero(page)).toBeVisible()
})

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) {
    return
  }

  // 失败自动截图；截图本身出错不能掩盖原始失败原因。
  const shotsDir = path.resolve(process.cwd(), 'test-results', 'screenshots')
  const safeName = testInfo.title.replace(/[\\/:*?"<>|\s]+/g, '-')
  try {
    mkdirSync(shotsDir, { recursive: true })
    await page.screenshot({ path: path.join(shotsDir, `${safeName}.png`), fullPage: true })
  } catch (error) {
    console.warn(`失败截图保存失败: ${String(error)}`)
  }
})

test.describe('首页 HERO — 桌面端 1280x720', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  // S1-WHEN: 用户访问首页 / 且页面加载完成
  // S1-THEN: HERO 区显示背景图、品牌标语、副标题与搜索框
  test('S1 首屏完整渲染背景图、wordmark、标语、副标题与搜索框', async ({ page }) => {
    await expect(hero(page).getByText(WORDMARK, { exact: true })).toBeVisible()
    await expect(hero(page).getByRole('heading', { level: 1, name: SLOGAN })).toBeVisible()
    await expect(hero(page).getByText(SUBTITLE, { exact: true })).toBeVisible()
    await expect(backgroundImage(page)).toBeVisible()

    const input = searchInput(page)
    await expect(input).toBeVisible()
    await expect(input).toHaveAttribute('placeholder', SEARCH_PLACEHOLDER)
    await expect(searchButton(page)).toBeVisible()
    await expect(searchButton(page)).toBeEnabled()
  })

  // S1-WHEN: 首屏背景图加载
  // S1-THEN: 背景图经 next/image 优化加载（priority 生效，出现在 LCP 中）
  test('S1 背景图以 next/image 优化且 priority 生效', async ({ page }) => {
    const image = backgroundImage(page)
    await expect(image).toBeVisible()

    // priority 在 DOM 上的可断言痕迹：高优先级取图 + 非懒加载 + 显式 sizes。
    await expect(image).toHaveAttribute('fetchpriority', 'high')
    await expect(image).toHaveAttribute('sizes', '(min-width: 768px) 1152px, 100vw')
    expect(await image.getAttribute('loading')).not.toBe('lazy')

    // 字符串 src 会走 /_next/image 优化端点（编码后也可能出现 %2Fhero-bg.jpg）。
    const src = (await image.getAttribute('src')) ?? ''
    expect(src).toContain('hero-bg')
    expect(src).toMatch(/\/_next\/image|%2Fhero-bg\.jpg|^\/hero-bg\.jpg/)

    // LCP 候选必须在首屏视口内。
    const imageBox = await boxOf(image)
    expect(imageBox.y).toBeLessThan(720)
    expect(imageBox.height).toBeGreaterThan(300)
  })

  // S2-WHEN: 用户在搜索框输入 Chengdu 并点击提交按钮
  // S2-THEN: 路由跳转至 /search?q=Chengdu
  test('S2 点击提交按钮跳转至 /search?q=Chengdu', async ({ page }) => {
    await searchInput(page).fill('Chengdu')

    await Promise.all([
      page.waitForURL(/\/search\?q=Chengdu/, { timeout: 15_000 }),
      searchButton(page).click(),
    ])

    const url = await expectSearchResult(page, 'Chengdu')
    expect(url.search).toBe('?q=Chengdu')
  })

  // S2-WHEN: 用户在搜索框输入 Chengdu 并按 Enter
  // S2-THEN: 路由跳转至 /search?q=Chengdu
  test('S2 按 Enter 触发隐式提交并跳转', async ({ page }) => {
    const input = searchInput(page)
    await input.fill('Chengdu')
    await expect(input).toBeFocused()

    await Promise.all([
      page.waitForURL(/\/search\?q=Chengdu/, { timeout: 15_000 }),
      input.press('Enter'),
    ])

    await expectSearchResult(page, 'Chengdu')
  })

  // S2-WHEN: 用户输入带首尾空白的 "  Chengdu  " 并提交
  // S2-THEN: 关键词在编码前被 trim，跳转 /search?q=Chengdu 且不含多余空白
  test('S2 提交前去除关键词首尾空白', async ({ page }) => {
    await searchInput(page).fill('  Chengdu  ')

    await Promise.all([
      page.waitForURL(/\/search\?q=/, { timeout: 15_000 }),
      searchButton(page).click(),
    ])

    const url = await expectSearchResult(page, 'Chengdu')
    expect(url.search).toBe('?q=Chengdu')
  })

  // S4-WHEN: 视口宽度 >= 768px（1280x720）
  // S4-THEN: HERO 内容水平居中
  test('S4 桌面端 HERO 内容水平居中', async ({ page }) => {
    const heroBox = await boxOf(hero(page))
    const heroCenterX = heroBox.x + heroBox.width / 2

    const sloganBox = await boxOf(hero(page).getByRole('heading', { level: 1, name: SLOGAN }))
    const formBox = await boxOf(searchForm(page))

    expect(Math.abs(sloganBox.x + sloganBox.width / 2 - heroCenterX)).toBeLessThanOrEqual(2)
    expect(Math.abs(formBox.x + formBox.width / 2 - heroCenterX)).toBeLessThanOrEqual(2)
  })

  // S4-WHEN: 视口宽度 >= 768px，HERO 渲染完成
  // S4-THEN: 搜索框限宽（max-w-md 级别）且输入框与按钮并排
  test('S4 桌面端搜索框限宽且单行排布', async ({ page }) => {
    const form = searchForm(page)
    const formBox = await boxOf(form)
    const inputBox = await boxOf(searchInput(page))
    const buttonBox = await boxOf(searchButton(page))

    // max-w-md = 28rem = 448px，允许少量浮点误差。
    expect(formBox.width).toBeGreaterThan(320)
    expect(formBox.width).toBeLessThanOrEqual(460)
    expect(inputBox.width).toBeLessThan(formBox.width)
    expect(Math.abs(inputBox.y + inputBox.height / 2 - (buttonBox.y + buttonBox.height / 2))).toBeLessThanOrEqual(2)

    expect(await form.evaluate((el) => getComputedStyle(el).flexDirection)).toBe('row')
  })

  // S4-WHEN: 视口宽度 >= 768px
  // S4-THEN: 背景图 object-cover 覆盖整个 HERO 区且不拉伸变形
  test('S4 背景图以 object-cover 覆盖 HERO 区', async ({ page }) => {
    const image = backgroundImage(page)
    await expect(image).toHaveClass(/object-cover/)
    expect(await image.evaluate((el) => getComputedStyle(el).objectFit)).toBe('cover')

    const imageBox = await boxOf(image)
    const heroBox = await boxOf(hero(page))
    expect(Math.abs(imageBox.width - heroBox.width)).toBeLessThanOrEqual(2)
    expect(Math.abs(imageBox.height - heroBox.height)).toBeLessThanOrEqual(2)
  })

  // S5-WHEN: 搜索框为空且用户提交
  // S5-THEN: 不发生路由跳转，输入框保持焦点且不显示报错弹层
  test('S5 空关键词提交不跳转、保持焦点且无报错弹层', async ({ page }) => {
    await searchButton(page).click()

    await expect(searchInput(page)).toBeFocused()
    await expect(page).toHaveURL(HOME_URL)
    await expect(hero(page).getByRole('alert')).toHaveCount(0)
    await expect(page.locator('[role="dialog"]')).toHaveCount(0)

    // 给客户端路由一点时间，确认后续也没有发生跳转。
    // 不用 framenavigated 判定：Next 的同页历史写入同样会触发该事件，会误报。
    await page.waitForTimeout(500)
    await expect(page).toHaveURL(HOME_URL)
    expect(new URL(page.url()).pathname).toBe('/')
  })

  // S5-WHEN: 搜索框仅含空白字符且用户提交
  // S5-THEN: 不发生路由跳转，输入框保持焦点
  test('S5 纯空白关键词提交不跳转且保持焦点', async ({ page }) => {
    await searchInput(page).fill('     ')
    await searchButton(page).click()

    await expect(searchInput(page)).toBeFocused()
    await page.waitForTimeout(500)
    await expect(page).toHaveURL(HOME_URL)
    expect(new URL(page.url()).pathname).toBe('/')
  })

  // S6-WHEN: 用户输入含 &、?、#、' 的关键词 "Chengdu & Xi'an" 并提交
  // S6-THEN: 跳转 URL 对关键词做完整 encodeURIComponent 编码
  test('S6 特殊字符关键词被完整 URL 编码', async ({ page }) => {
    const keyword = "Chengdu & Xi'an"
    await searchInput(page).fill(keyword)

    await Promise.all([
      page.waitForURL(/\/search\?q=/, { timeout: 15_000 }),
      searchButton(page).click(),
    ])

    const url = await expectSearchResult(page, keyword)
    // 不应出现未编码的 &（否则 query 会被拆成多个参数），也不应把 # 当成 fragment。
    // 空格的具体形式不做硬性约束：Next 路由规范化会把 %20 写成 +。
    expect(url.search.split('&')).toHaveLength(1)
    expect(url.search).toContain('%26')
    expect(url.search).not.toContain('#')
    expect(url.search.slice(0, 3)).toBe('?q=')
  })

  // S6-WHEN: 用户提交含中文、?、# 等保留字符的关键词
  // S6-THEN: query 参数结构不被破坏（单一 q 参数、无 fragment）
  test('S6 中文与保留字符不破坏 query 结构', async ({ page }) => {
    const keyword = '成都 ? #1 推荐'
    await searchInput(page).fill(keyword)

    await Promise.all([
      page.waitForURL(/\/search\?q=/, { timeout: 15_000 }),
      searchButton(page).click(),
    ])

    const url = await expectSearchResult(page, keyword)
    expect(url.hash).toBe('')
    expect(url.search).toContain('%E6%88%90%E9%83%BD') // 成都
    expect(url.search).toContain('%3F') // ?
    expect(url.search).toContain('%23') // #
  })

  // S7-WHEN: 背景图资源加载失败（404 / 网络错误）
  // S7-THEN: HERO 区渲染兜底深色背景，背景图节点被卸载
  test('S7 背景图加载失败时渲染兜底深色背景', async ({ page }) => {
    // beforeEach 已完成首次导航；此处拦截图片后重新加载，模拟资源失败。
    await page.route('**/_next/image**', (route) => route.abort())
    await page.route('**/hero-bg.jpg', (route) => route.abort())
    await page.reload({ waitUntil: 'domcontentloaded' })

    await expect(hero(page)).toBeVisible()
    await expect(backgroundImage(page)).toHaveCount(0)

    // 兜底背景来自 Tailwind 渐变类（bg-gradient-to-br ...），不再是图片。
    const backgroundImageStyle = await hero(page).evaluate((el) => getComputedStyle(el).backgroundImage)
    expect(backgroundImageStyle).toContain('linear-gradient')
  })

  // S7-WHEN: 背景图加载失败后用户查看并提交搜索
  // S7-THEN: 标语、副标题、搜索框仍完整可读、可交互
  test('S7 兜底状态下文案可读且搜索仍可提交跳转', async ({ page }) => {
    await page.route('**/_next/image**', (route) => route.abort())
    await page.route('**/hero-bg.jpg', (route) => route.abort())
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(backgroundImage(page)).toHaveCount(0)

    await expect(hero(page).getByText(WORDMARK, { exact: true })).toBeVisible()
    await expect(hero(page).getByRole('heading', { level: 1, name: SLOGAN })).toBeVisible()
    await expect(hero(page).getByText(SUBTITLE, { exact: true })).toBeVisible()

    const input = searchInput(page)
    await expect(input).toBeVisible()
    await expect(input).toBeEditable()
    await input.fill('Chengdu')

    await Promise.all([
      page.waitForURL(/\/search\?q=Chengdu/, { timeout: 15_000 }),
      searchButton(page).click(),
    ])
    await expectSearchResult(page, 'Chengdu')
  })

  // S8-WHEN: 用户输入超过 100 个字符
  // S8-THEN: 输入框阻止继续输入（maxLength=100）
  test('S8 超过 100 字符的输入被截断', async ({ page }) => {
    const input = searchInput(page)
    await expect(input).toHaveAttribute('maxlength', '100')

    await input.fill('a'.repeat(150))
    await expect(input).toHaveValue('a'.repeat(100))

    // 逐字符输入同样被拦截，验证 maxLength 对真实键入生效。
    await input.fill('')
    await input.pressSequentially('b'.repeat(120), { delay: 0 })
    await expect(input).toHaveValue('b'.repeat(100))
  })

  // S8-WHEN: 超长输入被裁剪后提交
  // S8-THEN: 已输入内容（前 100 字符）正常参与提交跳转
  test('S8 截断后的关键词正常参与跳转', async ({ page }) => {
    const keyword = 'x'.repeat(100)
    await searchInput(page).fill('x'.repeat(150))

    await Promise.all([
      page.waitForURL(/\/search\?q=/, { timeout: 15_000 }),
      searchButton(page).click(),
    ])

    const url = await expectSearchResult(page, keyword)
    expect(url.searchParams.get('q')).toHaveLength(100)
  })
})

test.describe('首页 HERO — 移动端 375x667', () => {
  test.use({ viewport: { width: 375, height: 667 } })

  // S3-WHEN: 视口宽度 < 768px（375x667）
  // S3-THEN: 搜索框与按钮全宽单列排布
  test('S3 移动端搜索框与按钮全宽单列排布', async ({ page }) => {
    const form = searchForm(page)
    const formBox = await boxOf(form)
    const inputBox = await boxOf(searchInput(page))
    const buttonBox = await boxOf(searchButton(page))

    expect(await form.evaluate((el) => getComputedStyle(el).flexDirection)).toBe('column')
    expect(inputBox.width).toBeGreaterThan(300)
    expect(Math.abs(inputBox.width - formBox.width)).toBeLessThanOrEqual(2)
    expect(Math.abs(buttonBox.width - formBox.width)).toBeLessThanOrEqual(2)

    // 单列：按钮位于输入框下方且左边缘对齐。
    expect(buttonBox.y).toBeGreaterThanOrEqual(inputBox.y + inputBox.height - 1)
    expect(Math.abs(buttonBox.x - inputBox.x)).toBeLessThanOrEqual(2)
  })

  // S3-WHEN: 视口宽度 < 768px 且 HERO 区渲染完成
  // S3-THEN: 标语、副标题、搜索框垂直堆叠且不被裁切
  test('S3 移动端内容垂直堆叠且不被裁切', async ({ page }) => {
    const heroBox = await boxOf(hero(page))
    const sloganBox = await boxOf(hero(page).getByRole('heading', { level: 1, name: SLOGAN }))
    const subtitleBox = await boxOf(hero(page).getByText(SUBTITLE, { exact: true }))
    const formBox = await boxOf(searchForm(page))

    // 垂直堆叠顺序：标语 → 副标题 → 搜索框。
    expect(sloganBox.y + sloganBox.height).toBeLessThanOrEqual(subtitleBox.y + 1)
    expect(subtitleBox.y + subtitleBox.height).toBeLessThanOrEqual(formBox.y + 1)

    // 不被裁切：全部落在 HERO 区边界内。
    for (const box of [sloganBox, subtitleBox, formBox]) {
      expect(box.y).toBeGreaterThanOrEqual(heroBox.y - 1)
      expect(box.y + box.height).toBeLessThanOrEqual(heroBox.y + heroBox.height + 1)
      expect(box.x).toBeGreaterThanOrEqual(heroBox.x - 1)
      expect(box.x + box.width).toBeLessThanOrEqual(heroBox.x + heroBox.width + 1)
    }

    // HERO 自身不产生横向溢出。
    expect(await hero(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  })
})
