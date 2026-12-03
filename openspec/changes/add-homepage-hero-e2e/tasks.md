# Tasks

> 说明：被测实现（`frontend/components/home/hero.tsx`）早于本 change 存在，因此没有实现层面的 RED 证据；用例首跑时的 2 处失败均为用例自身缺陷（见 3.2），已修正后全绿。

## 1. 端到端用例（先写测试）

- [x] 1.1 新建 `tests/e2e/homepage-hero.spec.ts`，写入公共定位器、`beforeEach` 统一导航、`afterEach` 失败截图与 `expectSearchResult` 辅助函数；验证：文件可被 Playwright 解析（后续 `--list` 能列出用例）
- [x] 1.2 补 S1 两例（首屏元素齐全、`next/image` priority 与 sizes）；验证：运行后两条断言通过
- [x] 1.3 补 S2 三例（点击提交、Enter 隐式提交、首尾空白 trim）；验证：跳转后 `q` 与期望一致
- [x] 1.4 补 S4 三例（内容居中、搜索框限宽单行、背景 `object-cover`）；验证：盒模型偏差 ≤2 像素断言通过
- [x] 1.5 补 S5 两例（空关键词、纯空白关键词均不跳转且保持焦点）；验证：点击后 URL 仍为 `/`
- [x] 1.6 补 S6 两例（`Chengdu & Xi'an` 编码、中文与 `?`/`#` 不破坏 query）；验证：`q` 解码值与输入一致
- [x] 1.7 补 S7 两例（阻断 `/_next/image` 与 `hero-bg.jpg` 后渲染兜底、兜底态仍可提交）；验证：`img` 数量为 0 且提交成功
- [x] 1.8 补 S8 两例（`maxLength=100` 对 fill 与逐字符键入都生效、截断内容参与跳转）；验证：输入值长度为 100
- [x] 1.9 新增移动端 `describe` 并 `test.use({ viewport: 375×667 })`，补 S3 两例（全宽单列、垂直堆叠不裁切）；验证：`flexDirection === 'column'` 与边界盒断言通过

## 2. 运行环境

- [x] 2.1 新增根 `package.json`（`@playwright/test` 开发依赖、`test:e2e` 脚本）；验证：`npx playwright --version` 可用
- [x] 2.2 新增 `playwright.config.ts`（`testDir`、30s 超时、单 worker、`webServer` 用 `process.execPath` 拉起 `frontend` 的 3000 端口、`trace: retain-on-failure`）；验证：`npm run test:e2e` 能自动拉起前端
- [x] 2.3 更新根 `.gitignore` 忽略 `test-results/`、`playwright-report/`、`blob-report/`、`.playwright/`；验证：`git status` 不出现产物文件
- [x] 2.4 通过 npmmirror 镜像安装内置 Chromium；验证：`npx playwright install chromium` 输出已安装版本，用例以内置浏览器运行

## 3. 首跑与用例校正

- [x] 3.1 首次全量运行：16 通过、2 失败，定位为 `framenavigated` 误判与 URL 编码形式耦合；验证：失败信息指向这两条断言
- [x] 3.2 修正 S5（改用 URL + 500ms 复核）与 S6（改为 query 语义断言）；验证：两条用例单独复跑通过
- [x] 3.3 移除临时的 `channel: 'chrome'` 回退，改回内置 Chromium；验证：`playwright.config.ts` 无 `channel` 字段且用例仍全绿

## 4. 集成验证

- [x] 4.1 仓库根执行 `npm run test:e2e`；验证：`18 passed`，耗时约 12s
- [x] 4.2 执行 `npm --prefix frontend run lint`、`typecheck`、`test:unit`；验证：三者退出码为 0（单测 119 passed）
- [x] 4.3 执行 `openspec validate --all --strict --no-interactive`；验证：15 个主规格 + 本 change 全部通过
- [x] 4.4 打开报告验证可读性：`npx playwright show-report`；验证：`http://127.0.0.1:9323` 返回 200，用例按场景编号列出
- [x] 4.5 确认子模块零改动：`git submodule status` 与 `git status`；验证：`frontend/`、`backend/` 指针未变化

## Workflow follow-up

- 本 change 尚未归档；归档前需运行 `openspec validate --all --strict` 并确认 `tasks.md` 全部勾选。
- 是否把 `npm run test:e2e` 接入 `.harness/config.json` 的 `e2e` 阶段，另开 change 决定（涉及门禁耗时与 CI 浏览器安装）。
- `/search` 结果页交付后，补充结果页断言；另可补 640–767px 中间断点与 axe 可访问性扫描。
