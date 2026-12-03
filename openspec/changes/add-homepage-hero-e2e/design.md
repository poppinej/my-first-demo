# Design

## Context

参见 `proposal.md - Why`。当前约束：

- 业务代码位于 `frontend/` 子模块（Next.js 16 + React 19，开发脚本固定 5173 端口），顶层仓库只做治理与门禁。
- 现有验证手段是 `frontend/` 内的 Vitest + jsdom；`frontend/package.json` 无浏览器测试依赖，`frontend/vitest.config.ts` 只服务单测。
- `.harness/gates/check.mjs` 已支持 `e2e` 阶段占位，`quality-gates` 规格也声明 `--fast` 会跳过端到端；本 change 不接入该阶段。
- 能力真源 `openspec/specs/homepage-hero/spec.md` 已定义 3 个 Requirement、8 个 Scenario，`docs/specs/homepage-hero.md` 提供更细的 WHEN/THEN 编号。
- 本机环境：Windows + PowerShell，Node 26；`npx` 仅有 `.ps1` 垫片，Git bash 在沙箱内易崩；访问官方 Playwright CDN 极慢。

## Goals / Non-Goals

**Goals:**

- 一套放在顶层仓库的 E2E 基建，不改动两个子模块，后续单元可直接复用配置。
- 用例与 `docs/specs/homepage-hero.md` 的场景一一对应，且失败可定位（截图 + trace）。
- 能在仓库根单命令运行，并可复用在已启动的 3000 端口实例上。

**Non-Goals:**

- 不把 E2E 纳入门禁阶段，不接 CI。
- 不做视觉回归（像素比对）与可访问性扫描。
- 不在本 change 解决根 `package-lock.json` 引发的 `turbopack.root` 告警。

## Decisions

### 1. 框架选择 Playwright（而非 Cypress / Vitest Browser Mode）

选择 Playwright：原生支持多浏览器与 viewport 级配置、`webServer` 自动拉起被测服务、内置 trace viewer，且 `expect` 自动重试适合客户端路由跳转后的断言。

被否决：

- **Cypress**：跨域与多标签受限较多，view 尺寸切换需插件，失败取证不如 trace 完整；社区惯性上也更偏组件级。
- **Vitest Browser Mode**：与现有单测共用配置看似省事，但服务端组件 + 客户端路由跳转需要真实 `next dev`，仍需额外 orchestrator，收益不足。
- **继续只用 Vitest + jsdom**：无法验证 768px 断点、`object-cover` 盒模型、`fetchpriority` 与真实 URL 规范化，正是本 change 要补的缺口。

### 2. 测试资产放顶层仓库，前端用 `webServer.cwd` 指向子模块

`tests/e2e/` 与 `playwright.config.ts` 放在顶层，`webServer.cwd = 'frontend'`，命令用 `"${process.execPath}" node_modules/next/dist/bin/next dev -p 3000`。

理由：顶层仓库是治理与验证层，E2E 属验证资产；子模块保持零改动，避免为测试基建单独提交子仓库并更新指针。命令不写 `npx`/`node` 裸名，是因为子进程 PATH 不保证包含 Node，且本机 `npx` 只有 `.ps1`（cmd 下不可解析）。

被否决：把 E2E 放进 `frontend/tests/e2e`。否决理由：需要改子模块依赖与脚本，且跨单元复用时会分散在子仓库内。

### 3. 视口在用例内用 `test.use()` 切换，而非配置多 project

配置只保留一个 `chromium` project（1280×720），移动端用例在独立 `describe` 内 `test.use({ viewport: { width: 375, height: 667 } })`。

理由：若用两个 project 跑全量，18 个用例会翻倍到 36 次执行，其中大量桌面专属断言在移动视口无意义。视口是场景属性，写在用例旁更易读。

被否决：`projects: [desktop, mobile]` + grep 标签。否决理由：多一层标签维护，且报告里同一用例出现两次，回溯场景时噪声大。

### 4. 串行执行（`workers: 1`、`fullyParallel: false`）

`next dev` 首次访问按路由编译，并发导航会拉长单用例耗时并逼近 30s 超时；同时串行避免多个用例争用同一 `webServer`。

代价：总耗时随用例数线性增长（当前 18 条约 12s）。当用例数显著增长时，再评估改用 `next build && next start` 预热后并行。

### 5. 断言口径：校验语义而非编码形式

Next 客户端路由会对 URL 做规范化（实测空格从 `%20` 变成 `+`、单引号从 `'` 变成 `%27`）。因此断言 `q` 参数解码后与输入一致、`q` 唯一、查询串中无未编码 `&` 与 `#`，而不是钉死某个具体编码串。

被否决：断言 `?q=Chengdu%20%26%20Xi'an`。否决理由：首轮实跑即失败，属实现细节耦合，也会随 Next 版本升级而碎。

### 6. 失败取证放在 `afterEach`，配置层关闭内置截图

`playwright.config.ts` 设 `screenshot: 'off'`、`trace: 'retain-on-failure'`；用例的 `afterEach` 在 `status !== expectedStatus` 时截 `fullPage` 图到 `test-results/screenshots/<用例标题>.png`，并用 `try/catch` 包裹避免截图异常覆盖原始失败。

理由：内置截图只有视口大小且命名不可控；自建截图能一眼定位到场景编号。trace 交给 Playwright 管理，失败时可 `show-trace` 回放。

### 7. “未跳转”用 URL 与时间窗判定，不用 `framenavigated`

首轮实跑发现 Next 的同文档历史写入也会触发 `framenavigated`，导致空提交用例误报。改为点击后断言 URL 仍为首页、500ms 后再复核一次、pathname 仍为 `/`。

### 8. 背景图失败用请求拦截复现

对 `**/_next/image**` 与 `**/hero-bg.jpg` 执行 `route.abort()` 后 `reload`，触发 `next/image` 的 `onError`，从而验证兜底渐变、文案可读与仍可提交。避免了依赖真实 404 资源。

### 9. 本机浏览器经 npmmirror 镜像安装

官方 `cdn.playwright.dev` 直连近乎停滞；改用 `PLAYWRIGHT_DOWNLOAD_HOST=https://cdn.npmmirror.com/binaries/playwright` 后秒级完成（Chromium 1255 + headless shell）。曾临时以 `channel: 'chrome'` 复用系统 Chrome 绕过下载，下载成功后已移除，配置回到标准内置浏览器，避免环境绑定。

## Risks / Trade-offs

- **dev server 首次编译逼近 30s 超时** → `webServer.timeout` 放宽到 180s 并等待 URL 200（首请求完成编译）；用例串行执行。若后续页面更重，改为先 `next build` 再 `next start`。
- **`/search` 未落地导致跳转 404** → 属已声明交付边界；用例只断言 URL 与 query，并在 spec 中固化为 Requirement。页面落地后需追加结果页断言（另开 change）。
- **根 `package-lock.json` 使 Next 推断工作区根到顶层并告警** → 记录为已知影响，不改子模块；如需消警，另开 change 在 `frontend/next.config.ts` 设 `turbopack.root`。
- **E2E 未进 CI，长期可能腐化** → 纳入门禁与 CI 需评估耗时（约 12s + 启动）与浏览器安装，另开 change 决定；当前先保证本地单命令可跑。
- **6 个场景之外仍有覆盖盲区**（640–767px 中间断点、axe 可访问性、LCP 数值） → 明确写入 Non-Goals 与后续增强列表，避免误认为已覆盖。
- **Windows 沙箱差异**（npx 垫片、Git bash 崩溃） → 启动命令固定用 `process.execPath`；文档在 README 之外只体现在 config 注释，避免依赖本机特性。

## Migration Plan

无数据与接口迁移。落地步骤：

1. 新增根 `package.json`（`@playwright/test`、`test:e2e` 脚本）并安装依赖与浏览器。
2. 新增 `playwright.config.ts` 与 `tests/e2e/homepage-hero.spec.ts`。
3. 更新根 `.gitignore` 忽略 Playwright 产物。
4. 运行 `npm run test:e2e` 确认 18 条全绿；运行前端 lint / typecheck / test:unit 确认无回归。

回滚：删除 `package.json`、`package-lock.json`、`playwright.config.ts`、`tests/` 并还原 `.gitignore` 即可，两个子模块不受影响；`e2e` 门禁阶段始终为空数组，回滚不会改变门禁行为。

兼容性：不修改 `frontend/`、`backend/` 任何文件，不改变现有门禁、单测与构建结果；新增依赖只作用于顶层开发环境。

## Open Questions

- 是否把 `npm run test:e2e` 接入 `.harness/config.json` 的 `e2e` 阶段（涉及门禁耗时与 CI 浏览器安装）。
- 何时补齐 640–767px 中间断点与 `/search` 结果页断言（依赖结果页交付）。
