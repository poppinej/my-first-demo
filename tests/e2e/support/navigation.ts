import { expect, type Page } from '@playwright/test'

/** 站内搜索跳转后的地址前缀。 */
const SEARCH_URL = /\/search\?q=/

/** 断言已到达 /search，且 query 只有一个 q 参数、解码后等于预期关键词。 */
export async function expectSearchResult(page: Page, expectedKeyword: string): Promise<URL> {
  await expect(page).toHaveURL(SEARCH_URL, { timeout: 15_000 })
  const url = new URL(page.url())
  expect(url.pathname).toBe('/search')
  expect(url.searchParams.get('q')).toBe(expectedKeyword)
  expect(url.searchParams.getAll('q')).toHaveLength(1)
  expect([...url.searchParams.keys()]).toEqual(['q'])
  return url
}

/** 执行触发提交的动作并等待跳转，随后校验 query 契约。 */
export async function expectNavigatesToSearch(
  page: Page,
  action: () => Promise<unknown>,
  expectedKeyword: string,
): Promise<URL> {
  await Promise.all([page.waitForURL(SEARCH_URL, { timeout: 15_000 }), action()])
  return expectSearchResult(page, expectedKeyword)
}

/**
 * 断言停留在原地址、没有发生跳转。
 *
 * 不用 framenavigated 判定：Next 的同页历史写入同样会触发该事件，会误报。
 */
export async function expectNoNavigation(
  page: Page,
  expectedUrl: string,
  settleMs = 500,
): Promise<void> {
  const expectedPath = new URL(expectedUrl).pathname
  await page.waitForTimeout(settleMs)
  await expect(page).toHaveURL(expectedUrl)
  expect(new URL(page.url()).pathname).toBe(expectedPath)
}
