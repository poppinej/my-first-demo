import { test as base, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

/** 失败取证的固定产物目录，与 .gitignore 中的 test-results/ 对应。 */
const SHOT_DIR = path.resolve(process.cwd(), 'test-results', 'screenshots')

/**
 * 所有用例共用的 test。
 *
 * 失败时自动截全页图到 test-results/screenshots，文件名取自完整用例路径
 * （文件 + describe + 用例标题），因此不同文件里的同名用例不会互相覆盖。
 * 截图本身失败只告警，不掩盖原始失败原因。
 */
export const test = base.extend<{ captureOnFailure: void }>({
  captureOnFailure: [
    async ({ page }, use, testInfo) => {
      await use()

      if (testInfo.status === testInfo.expectedStatus) return

      const name = testInfo.titlePath
        .filter((part) => part && part !== testInfo.project.name)
        .map((part) => part.replace(/\.spec\.(ts|js)$/, ''))
        .join('-')
        .replace(/[\\/:*?"<>|\s]+/g, '-')
        .slice(0, 160)

      try {
        mkdirSync(SHOT_DIR, { recursive: true })
        await page.screenshot({ path: path.join(SHOT_DIR, `${name}.png`), fullPage: true })
      } catch (error) {
        console.warn(`失败截图保存失败: ${String(error)}`)
      }
    },
    { auto: true },
  ],
})

export { expect }
