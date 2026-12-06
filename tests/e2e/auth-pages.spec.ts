import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support/test'

const EMAIL = 'user@example.com'
const PASSWORD = 'password123'

/** 两枚 cookie 的名字：与规格一致，仅用于断言，不参与页面逻辑。 */
const ACCESS_COOKIE = 'auth_token'
const REFRESH_COOKIE = 'refresh_token'

function loginForm(page: Page): Locator {
  return page.getByRole('form', { name: '登录' })
}

function registerForm(page: Page): Locator {
  return page.getByRole('form', { name: '注册' })
}

/** 填好登录表单并提交（不等待跳转）。 */
async function submitLogin(page: Page, email = EMAIL, password = PASSWORD) {
  await page.goto('/login')
  await loginForm(page).getByLabel('邮箱').fill(email)
  await loginForm(page).getByLabel('密码').fill(password)
  await loginForm(page).getByRole('button').click()
}

/** 当前地址的路径部分，避免断言依赖端口与主机名。 */
function pathname(page: Page): string {
  return new URL(page.url()).pathname
}

test.describe('登录成功与凭证落盘', () => {
  test('跳回首页并写入两枚符合规格的 cookie', async ({ page, context }) => {
    await submitLogin(page)
    await expect.poll(() => pathname(page)).toBe('/')

    const cookies = await context.cookies()
    const access = cookies.find((cookie) => cookie.name === ACCESS_COOKIE)
    const refresh = cookies.find((cookie) => cookie.name === REFRESH_COOKIE)
    const nowSeconds = Date.now() / 1000

    expect(access).toBeTruthy()
    expect(access?.httpOnly).toBe(true)
    expect(access?.path).toBe('/')
    expect(access?.sameSite).toBe('Lax')
    expect(access?.expires).toBeGreaterThan(nowSeconds + 800)
    expect(access?.expires).toBeLessThan(nowSeconds + 1000)

    expect(refresh).toBeTruthy()
    expect(refresh?.httpOnly).toBe(true)
    expect(refresh?.path).toBe('/api/auth/refresh')
    expect(refresh?.sameSite).toBe('Lax')
    expect(refresh?.expires).toBeGreaterThan(nowSeconds + 600_000)
    expect(refresh?.expires).toBeLessThan(nowSeconds + 605_000)
  })

  test('next 指定站内路径时按该路径落地', async ({ page }) => {
    // 用非受保护路径：/assistant 已加服务端门禁，mock 套件（无真实后端）无法进入。
    await page.goto('/login?next=%2Fhealth')

    await loginForm(page).getByLabel('邮箱').fill(EMAIL)
    await loginForm(page).getByLabel('密码').fill(PASSWORD)
    await loginForm(page).getByRole('button').click()

    await expect.poll(() => pathname(page)).toBe('/health')
  })
})

test.describe('首页账户区 — mock 套件', () => {
  test('未登录首页显示带 next 的登录链接', async ({ page }) => {
    await page.goto('/')

    const login = page.getByRole('navigation', { name: '账户' }).getByRole('link', { name: '登录' })

    await expect(login).toBeVisible()
    await expect(login).toHaveAttribute('href', '/login?next=%2F')
  })

  test('mock 登录后首页仍显示登录链接，不冒充已登录', async ({ page }) => {
    await submitLogin(page)
    await expect.poll(() => pathname(page)).toBe('/')

    const account = page.getByRole('navigation', { name: '账户' })

    // mock 只伪造登录响应，/me 永远转发真实后端；无有效会话时不得显示已登录态。
    await expect(account.getByRole('link', { name: '登录' })).toBeVisible()
    await expect(account.getByRole('button', { name: '退出' })).toHaveCount(0)
  })
})

test.describe('登录失败分支', () => {
  test('密码错误停留原页并保留输入', async ({ page }) => {
    await submitLogin(page, EMAIL, 'wrongpass')

    await expect(page.getByText('邮箱或密码不正确')).toBeVisible()
    await expect.poll(() => pathname(page)).toBe('/login')
    await expect(loginForm(page).getByLabel('邮箱')).toHaveValue(EMAIL)
    await expect(loginForm(page).getByLabel('密码')).toHaveValue('wrongpass')
  })

  test('未验证邮箱跳转验证引导页', async ({ page }) => {
    await submitLogin(page, 'unverified@example.com')

    await expect.poll(() => pathname(page)).toBe('/verify')
    await expect(page.getByRole('heading', { name: '请验证邮箱' })).toBeVisible()
  })

  test('锁定账户显示倒计时且按钮禁用', async ({ page }) => {
    await submitLogin(page, 'locked@example.com')

    await expect(page.getByText(/900 秒后可再次尝试/)).toBeVisible()
    await expect(loginForm(page).getByRole('button')).toBeDisabled()
  })

  test('邮箱格式错误就地提示且不跳转', async ({ page }) => {
    await submitLogin(page, 'invalid@example.com')

    await expect(page.getByText('邮箱格式不正确')).toBeVisible()
    await expect.poll(() => pathname(page)).toBe('/login')
  })
})

test.describe('注册', () => {
  test('成功后跳转验证引导页且不出现「已注册」类措辞', async ({ page }) => {
    await page.goto('/register')

    await registerForm(page).getByLabel('邮箱').fill('brand-new@example.com')
    await registerForm(page).getByLabel('密码').fill(PASSWORD)
    await registerForm(page).getByRole('button').click()

    await expect.poll(() => pathname(page)).toBe('/verify')
    // 规格要求注册成功只展示响应体的 message，文案不能由前端自造。
    await expect(page.getByRole('status')).toHaveText('注册成功')

    const text = (await page.locator('body').innerText()).replace(/\s+/g, '')

    expect(text).not.toMatch(/已注册|已被使用|邮箱存在|已被占用/)
  })
})

test.describe('返回首页链路', () => {
  for (const path of ['/login', '/register', '/verify']) {
    test(`${path} 的返回首页链接键盘可达`, async ({ page }) => {
      await page.goto(path)
      await page.keyboard.press('Tab')

      const focusedText = await page.evaluate(() => document.activeElement?.textContent?.trim())

      expect(focusedText).toBe('返回首页')

      await page.keyboard.press('Enter')
      await expect.poll(() => pathname(page)).toBe('/')
    })
  }
})

test.describe('凭证不外泄', () => {
  test('mock 响应体不含 token 值', async ({ page }) => {
    const response = await page.request.post('/api/auth/login', {
      data: { email: EMAIL, password: PASSWORD },
    })

    expect(response.status()).toBe(200)

    const body = (await response.json()) as { code: number; data: unknown }
    const serialized = JSON.stringify(body)

    expect(body.code).toBe(0)
    expect(body.data).toBeNull()
    expect(serialized).not.toMatch(/mock-access|mock-refresh|Bearer/)
  })

  test('GET 登录端点返回 405 且不新增 cookie', async ({ page, context }) => {
    const namesBefore = (await context.cookies()).map((cookie) => cookie.name)

    const response = await page.request.get('/api/auth/login')

    expect(response.status()).toBe(405)
    expect(((await response.json()) as { code: number }).code).toBe(40000)

    const namesAfter = (await context.cookies()).map((cookie) => cookie.name)

    expect(namesAfter).toEqual(namesBefore)
  })

  test('PUT 登录端点返回 405 + 统一错误体且不新增 cookie', async ({ page, context }) => {
    const namesBefore = (await context.cookies()).map((cookie) => cookie.name)

    const response = await page.request.put('/api/auth/login', {
      data: { email: EMAIL, password: PASSWORD },
    })

    expect(response.status()).toBe(405)
    expect(((await response.json()) as { code: number }).code).toBe(40000)

    const namesAfter = (await context.cookies()).map((cookie) => cookie.name)

    expect(namesAfter).toEqual(namesBefore)
  })

  test('首页文档请求的 Cookie 头不含 refresh_token', async ({ page }) => {
    await submitLogin(page)
    await expect.poll(() => pathname(page)).toBe('/')

    const cookieHeaders: string[] = []

    page.on('request', async (request) => {
      if (request.resourceType() === 'document') {
        // headers() 不含浏览器自动附加的 Cookie，必须取 allHeaders()。
        const headers = await request.allHeaders()

        cookieHeaders.push(headers['cookie'] ?? '')
      }
    })

    await page.reload()
    await page.waitForLoadState('domcontentloaded')

    const header = cookieHeaders.join(';')

    expect(cookieHeaders.length).toBeGreaterThan(0)
    expect(header).toContain(ACCESS_COOKIE)
    expect(header).not.toContain(REFRESH_COOKIE)
  })

  test('document.cookie 读不到两枚 token', async ({ page }) => {
    await submitLogin(page)
    await expect.poll(() => pathname(page)).toBe('/')

    const cookieString = await page.evaluate(() => document.cookie)

    expect(cookieString).not.toContain(ACCESS_COOKIE)
    expect(cookieString).not.toContain(REFRESH_COOKIE)
  })

  test('已持有 auth_token 直接打开 /login 仍渲染表单', async ({ page, context }) => {
    await context.addCookies([
      {
        name: ACCESS_COOKIE,
        value: 'stub-value',
        domain: 'localhost',
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
      },
    ])

    await page.goto('/login')

    await expect(page.getByRole('heading', { name: '登录' })).toBeVisible()
    await expect(loginForm(page)).toBeVisible()
    await expect.poll(() => pathname(page)).toBe('/login')
  })
})

test.describe('一次性提示与倒计时', () => {
  test('登录后首页出现提示、清理参数，刷新后不再出现', async ({ page }) => {
    await submitLogin(page)

    await expect(page.getByRole('status')).toHaveText('登录成功')
    await expect.poll(() => new URL(page.url()).searchParams.has('login')).toBe(false)
    await expect.poll(() => pathname(page)).toBe('/')

    await page.reload()

    await expect(page.getByRole('status')).toHaveCount(0)
  })

  test('倒计时进行中刷新后提示消失且未自动提交', async ({ page }) => {
    await submitLogin(page, 'locked@example.com')
    await expect(page.getByText(/秒后可再次尝试/)).toBeVisible()

    let submitCount = 0

    page.on('request', (request) => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/auth/login') {
        submitCount += 1
      }
    })

    await page.reload()

    await expect(page.getByText(/秒后可再次尝试/)).toHaveCount(0)
    await page.waitForTimeout(1500)

    expect(submitCount).toBe(0)
  })
})
