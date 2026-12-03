# Proposal

## Why

homepage-hero 能力现有 16 条 Vitest 单测，但单测运行在 jsdom 中，无法验证真实浏览器里的行为：768px 断点切换、`next/image` 的 `priority`/`fetchpriority`、`object-cover` 的实际盒模型、客户端路由跳转后的 URL 规范化，也没有可回放的失败证据。首页其余单元正在陆续落地，先补齐一套可复制的 E2E 基座，后续单元才能沿用同一套配置与断言风格。

现在做的理由：HERO 是首页首个交付单元且零后端依赖，作为 E2E 试点噪声最小；推迟的代价是每个后续单元都要各自摸索 Playwright 环境（端口、视口、失败取证），并长期依赖人工截图核对。

## What Changes

- 新增根仓库 Playwright 运行环境：`package.json`（`@playwright/test` 开发依赖、`test:e2e` 脚本）与 `playwright.config.ts`（`testDir`、单用例 30s 超时、单 worker 串行、`webServer` 以 3000 端口拉起 `frontend`）。
- 新增 `tests/e2e/homepage-hero.spec.ts`：18 个用例，对应 `docs/specs/homepage-hero.md` 的 8 个 Scenario，每个用例开头标注 WHEN/THEN 编号，失败自动全页截图。
- 修改根 `.gitignore`：忽略 `test-results/`、`playwright-report/`、`blob-report/`、`.playwright/`。
- `frontend/` 与 `backend/` 子模块零改动；`.harness/config.json` 的 `e2e` 阶段保持为空数组。

**Out of Scope（不做）**：

- 不把 E2E 接入 `.harness/config.json` 的 `e2e` 阶段（门禁耗时与浏览器依赖另议）。
- 不覆盖 `/search` 结果页（该页尚未交付，用例只断言跳转 URL 与 query 结构）。
- 不为其他首页单元编写 E2E；不引入 axe 可访问性扫描与 CI 流水线。
- 不改动 `frontend/` 业务代码、组件 Props 与视觉表现；不处理根 lockfile 引发的 `turbopack.root` 告警。

## Capabilities

### New Capabilities

- `homepage-hero-e2e`: 首页 HERO 能力的浏览器端到端验收——场景与用例一一对应、桌面/移动双视口、跳转 URL 与 query 结构校验、异常路径（空提交、特殊字符、背景图失败、超长输入），以及可回放的失败取证与运行契约。

### Modified Capabilities

（无。`homepage-hero` 的产品行为未变，本 change 只新增验证手段。）

## Impact

- **代码**：仅根仓库新增 `package.json`、`package-lock.json`、`playwright.config.ts`、`tests/e2e/homepage-hero.spec.ts`；修改 `.gitignore`。两个子模块无改动，不涉及子模块指针更新。
- **依赖**：新增开发依赖 `@playwright/test` 与内置 Chromium（本机已通过 npmmirror 镜像安装）。
- **环境**：E2E 占用 3000 端口，与前端默认开发端口 5173 并存；根目录多一个 lockfile 会让 `next dev` 打印 workspace root 告警（功能无影响）。
- **兼容性**：不影响现有门禁（`e2e` 阶段仍为空数组）与前端构建，现有单测与门禁结果不变。
