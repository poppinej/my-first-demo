# Proposal

## Why

首页 8 个单元（shell / hero / platform-nav / ops-cards / hot-posts / top-attractions / city-topic-filter / ai-entry）的技术约束统一指定 Tailwind CSS + shadcn/ui 作为 UI 基座，而 `frontend/` 目前没有任何 UI 组件层。该基座是全部首页单元 GREEN 阶段的前置（B0 批次，见依赖拓扑与人类检查点规划）。

现在做的理由：组件基座一次引入、一次审批，后续 8 个单元按统一导入契约消费，风格与版本天然一致。推迟的代价：每个单元各自引入组件将造成依赖版本漂移、视觉风格不一致、多次依赖审批与重复的兼容性排查（Next 16 + Tailwind 4 + TS 6 组合验证只需做一次）。

## What Changes

- 执行 `npx shadcn@latest init`：生成 `components.json`、`frontend/lib/utils.ts`（`cn` 工具），向 `app/globals.css` 注入 Tailwind 4 CSS 设计变量。
- 安装 6 个基础组件至 `frontend/components/ui/`：`button`、`input`、`card`、`skeleton`、`select`、`scroll-area`。
- 新增运行时依赖：`radix-ui`（Select / ScrollArea 底层）、`class-variance-authority`、`clsx`、`tailwind-merge` 等样式依赖。
- 确立组件导入契约：业务代码统一从 `@/components/ui/*` 导入，禁止相对路径。
- 新增冒烟测试 `frontend/components/ui/ui-foundation.test.tsx`：渲染全部已装组件，先失败（组件未装）后通过，作为本 change 的 RED→GREEN 证据。

**Out of Scope（不做）**：

- 任何首页区块业务组件（由后续 8 个 change 各自交付）。
- 品牌主题定制（品牌色 / 字体 / Logo，待品牌定稿）。
- 暗色模式（dark mode）。
- 本清单之外的 shadcn 组件（Dialog、Dropdown 等，用到时再 add）。
- 后端任何改动（`backend/` 零触碰）。

## Capabilities

### New Capabilities

- `ui-foundation`: 前端 UI 组件基座能力——基础 UI 组件的存在性、可导入性、可渲染性，以及统一导入契约与 `cn` 类名合并工具的行为。

### Modified Capabilities

（无——现有 api-convention / database-convention / frontend-shell / quality-gates / service-skeleton 的需求均不因本 change 变化。）

## Impact

- **代码**：仅 `frontend/` 子仓库——新增 `components.json`、`lib/utils.ts`、`components/ui/*` 6 个组件文件、`ui-foundation.test.tsx`，修改 `app/globals.css`、`package.json`（+ lock 文件）与 `vitest.config.ts`（启用 tsconfig 路径别名，否则测试无法解析 `@/`）；`backend/` 无任何改动。
- **依赖**：`frontend/package.json` 新增 radix-ui、class-variance-authority、clsx、tailwind-merge、tw-animate-css 等（新依赖理由已记录于 `docs/specs/homepage-ui-foundation.md`）。
- **API / 门禁**：不新增 HTTP API；门禁命令不变（`npm --prefix frontend` 系列照常生效）。
- **流程**：改动在 `frontend/` 子仓库提交并推送 main，顶层仅更新指针。
