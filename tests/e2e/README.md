# E2E 测试

Playwright 用例放在本目录，共享代码放在 `support/`。顶层仓库是唯一的运行入口，`frontend/`、`backend/` 不改一行代码。

用例按是否依赖真实后端分两套：`*.spec.ts` 是 mock 套件（默认 `AUTH_MOCK=1`，不需要后端）；`*.real.spec.ts` 是真实后端套件，由 `playwright.real.config.ts` 单独运行。主配置用 `testIgnore` 排除后者，两边不会误收。

## 命令

```powershell
npm run test:e2e             # mock 套件：自动拉起 3000 端口，不需要后端
npm run test:e2e:real        # 真实后端套件：需 dev 后端，见下文
npm run test:e2e:headed      # 有头模式，观察交互
npm run test:e2e:report      # 打开上次运行的 HTML 报告
```

指定文件或按标题过滤：

```powershell
npx playwright test tests/e2e/homepage-hero.spec.ts   # mock 套件
npm run test:e2e:real -- tests/e2e/session.real.spec.ts
npx playwright test -g "S5"
```

## 新增一个模块的用例（三步）

1. 新建 `tests/e2e/<module>.spec.ts`；需要登录态或真实后端时命名为 `<module>.real.spec.ts`。
2. 从 `support` 引 `test`/`expect`、视口常量与几何断言。
3. 写完直接跑，**不需要改 `playwright.config.ts`，也不需要新建 OpenSpec change**。

```ts
import { expect, test } from './support/test'
import { DESKTOP_VIEWPORT } from './support/viewports'

test.describe('某模块 — 桌面端', () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test('WHEN … THEN …', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '标题' })).toBeVisible()
  })
})
```

## 共享层

| 模块 | 提供 | 何时用 |
| --- | --- | --- |
| `support/test.ts` | 扩展的 `test`/`expect`；失败自动全页截图到 `test-results/screenshots/<文件-describe-用例>.png` | 每个用例文件都从这里引，别直接用 `@playwright/test` |
| `support/viewports.ts` | `DESKTOP_VIEWPORT`（1280×720）、`MOBILE_VIEWPORT`（375×667） | `test.use({ viewport })`，不要在用例里写裸数字 |
| `support/layout.ts` | `boxOf`、`expectHorizontallyCentered`、`expectMaxWidth`、`expectAlignedCentersY`、`expectVerticallyStacked`、`expectInside`、`expectNoHorizontalOverflow` | 校验居中、限宽、并排/堆叠、不被裁切、无横向溢出 |
| `support/navigation.ts` | `expectNavigatesToSearch`、`expectSearchResult`、`expectNoNavigation` | 校验跳转后的 `q` 参数契约，或断言“没有发生跳转” |

约束：单用例 30s（`playwright.config.ts`），串行执行（`workers: 1`），被测地址固定 `http://localhost:3000`。

## 数据来源

- **静态单元**（如 HERO）：无后端依赖，直接跑。
- **服务端取数的单元**：依赖 `backend/`（8081）。先在本机起后端再跑用例；若前端通过环境变量指定上游地址，也可指向本地 mock 服务。
- **不要用 `page.route` 伪造服务端数据**：它只拦截浏览器侧请求，Next 服务端组件的取数发生在 Node 进程里，拦截不到。需要隔离数据时，用 mock 上游服务 + `BACKEND_URL`，或准备种子数据。

启动后端（JDK 17）：

```powershell
$env:JAVA_HOME = 'D:\coder\jdk\graalvm17'
$env:SPRING_PROFILES_ACTIVE = 'dev'
$env:AUTH_JWT_SECRET = '<至少 32 字节的本地随机串>'
mvn -f backend/pom.xml spring-boot:run
```

可选参数：前端读 `BACKEND_URL`（默认 `http://localhost:8081`，见 `frontend/.env.example`）。把它指向本地 mock 服务，就能在不起真实后端的前提下测服务端取数的区块；注意改动的是前端进程的环境变量，不是 `page.route`。

## 真实后端套件

`*.real.spec.ts` 会验证登录态、会话门禁与退出：登录/登出走真实后端，`/me` 也由服务端直连读取。运行前需要：

1. 以 `dev` profile 启动后端，并设置 `AUTH_JWT_SECRET`（至少 32 字节）；dev profile 才会创建种子账号 `demo@example.com / Password123`（可用 `DEV_SEED_EMAIL` / `DEV_SEED_PASSWORD` 覆盖）。
2. **不要设置 `AUTH_MOCK`**：`playwright.real.config.ts` 已显式把 `AUTH_MOCK` 置空，登录不会被 mock。
3. 3000 端口上没有正在运行的 mock 前端：`reuseExistingServer: true` 会复用它，导致真实用例拿不到真实会话。先停掉手动起的 `npm --prefix frontend run dev` 或换端口。
4. 后端地址不是默认值时，用 `BACKEND_URL` 指定（同时作用于前端服务端取数）。

```powershell
npm run test:e2e:real                          # 全部真实套件
npm run test:e2e:real -- tests/e2e/session.real.spec.ts
npm run test:e2e:real -- tests/e2e/ai-assistant.real.spec.ts
npm run test:e2e:real -- tests/e2e/verification.real.spec.ts
```

真实套件用例：`session.real.spec.ts`（首页账户区、`/assistant` 门禁、退出、匿名重定向）、`ai-assistant.real.spec.ts`（真实后端门禁与输入交互 + `page.route` 确定性 SSE 的浏览器侧渲染契约，见下文）、`verification.real.spec.ts`（注册 → 发件箱取码 → 验证 → 登录；重发冷却不新增邮件）。

### AI 助手用例（`ai-assistant.real.spec.ts`）

- **真实后端链路**：未登录访问 `/assistant` 重定向登录页（`next=/assistant`）、首页悬浮入口与布局、对话页布局与既有输入交互（输入上限 500 字符、Enter 发送、Shift+Enter 仅换行、IME 组合期间 Enter 不发送、多行自适应高度、桌面 1280×720 与移动端 375×667 响应式、`role="log"` 可访问性）。
- **发送链路（确定性 SSE）**：用 `page.route('**/api/assistant/chat', ...)` 返回合法 SSE 帧（含 `\r\n` 行尾），不调用真实模型。覆盖增量渲染（`meta` → 多个 `delta` → `done`）、生成期间发送与新对话禁用且 Enter 不发送（受控流逐帧推送）、点击「新对话」清空消息且下一次请求不带 `conversationId`、流内 `error` 事件保留已显示的部分文本、非 2xx 统一 JSON 错误信封（`role="alert"` 且保留已追加消息）、助手 Markdown 渲染与 `<script>` 原文安全转义、请求只发往同源 `/api/assistant/chat`。
- **不验证真实模型输出**：该用例只验证浏览器侧流式渲染契约，不验证真实模型输出；真实模型受账号、成本与不确定性限制，不在 E2E 断言范围内。
- **空态与历史**：`/api/assistant/conversations/latest` 是 Next 服务端取数，浏览器 `page.route` 拦截不到，也不伪造该取数；空态通过新注册并完成邮箱验证的账号（验证码取自 dev 发件箱）断言，并确认首条消息不带 `conversationId`。历史加载失败提示由 `frontend/app/assistant/page.test.tsx` 的单元测试覆盖。

### 邮箱验证发件箱

`verification.real.spec.ts` 依赖 `dev` profile 的内存发件箱，验证码只从邮件正文读取，不猜测也不伪造：

- 直连后端 `GET http://localhost:8081/api/dev/mailbox`（不走前端），返回倒序邮件列表（最新在前）。该端点只在 `dev` profile 注册；非 dev 环境返回 404。
- 发件箱容量 50 封，超出丢弃最旧；后端重启即清空。用例每次注册新邮箱并轮询匹配收件人的邮件，不依赖历史数据。
- 后端必须设置至少 32 字节的 `AUTH_JWT_SECRET`；否则登录与注册链路无法完成。
- 重发用例验证冷却内后端沉默成功：发件箱不新增，页面按钮进入 60 秒倒计时。

## 什么时候仍然需要 OpenSpec change

| 场景 | 需要 change |
| --- | --- |
| 给已有模块补/改用例、抽共享 helper、修断言 | 否（测试资产，不改产品行为） |
| 新模块的 E2E | 否，写进该模块自身 change 的 `tasks.md` |
| 改变验收标准（例如新增必须通过的断言口径） | 是 |
| 把 E2E 接入 `.harness/config.json` 门禁或 CI | 是 |
