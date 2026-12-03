# E2E 测试

Playwright 用例放在本目录，共享代码放在 `support/`。顶层仓库是唯一的运行入口，`frontend/`、`backend/` 不改一行代码。

## 命令

```powershell
npm run test:e2e             # 单命令跑全部用例（自动拉起 3000 端口）
npm run test:e2e:headed      # 有头模式，观察交互
npm run test:e2e:report      # 打开上次运行的 HTML 报告
```

指定文件或按标题过滤：

```powershell
npx playwright test tests/e2e/homepage-hero.spec.ts
npx playwright test -g "S5"
```

## 新增一个模块的用例（三步）

1. 新建 `tests/e2e/<module>.spec.ts`。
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
mvn -f backend/pom.xml spring-boot:run
```

可选参数：前端读 `BACKEND_URL`（默认 `http://localhost:8081`，见 `frontend/.env.example`）。把它指向本地 mock 服务，就能在不起真实后端的前提下测服务端取数的区块；注意改动的是前端进程的环境变量，不是 `page.route`。

## 什么时候仍然需要 OpenSpec change

| 场景 | 需要 change |
| --- | --- |
| 给已有模块补/改用例、抽共享 helper、修断言 | 否（测试资产，不改产品行为） |
| 新模块的 E2E | 否，写进该模块自身 change 的 `tasks.md` |
| 改变验收标准（例如新增必须通过的断言口径） | 是 |
| 把 E2E 接入 `.harness/config.json` 门禁或 CI | 是 |
