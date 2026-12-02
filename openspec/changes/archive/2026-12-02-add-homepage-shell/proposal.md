# Proposal

## Why

wanderchina 首页需要从「脚手架健康检查页」切换为产品首页骨架，`homepage-shell` 是 8 个首页单元的布局载体（B1 批次首个单元）：六个具名插槽 + 响应式栅格 + 空插槽骨架占位。同时，脚手架时代的 `frontend-shell` 规格把「SSR 渲染后端健康状态」绑定在 `/` 首页上，与产品首页直接冲突；本 change 一并把健康检查展示迁往 `/health` 独立诊断页（A 方案，已确认），避免「先改代码后补规格」。

现在做的理由：shell 是 B1 其余单元（hero / platform-nav / ai-entry 等）的挂载位，先落地可以让静态单元并行插入；同时 B0（add-ui-foundation）已提案在途，shell 的 RED 阶段即可先行。推迟的代价：B1 各单元没有统一插槽契约会各自为政地改 `page.tsx`，产生同文件冲突与不一致的区块间距/栅格约定。

## What Changes

- 新增 `HomeShell` 布局组件（`frontend/components/home/home-shell.tsx`）：六个具名插槽（hero、platform-nav、ops-cards、city-topic-filter、hot-posts、top-attractions）按固定顺序排布，空插槽渲染 Skeleton 骨架占位，mobile-first 响应式栅格（移动单列 / 桌面限宽多列）。
- 重写 `frontend/app/page.tsx`：以 `HomeShell`（空插槽形态）替换脚手架健康检查首页。
- 新增 `frontend/app/health/page.tsx` 诊断页：承接原首页的后端健康状态 SSR 渲染、不可达提示与重试交互（复用 `getHealth` / `RetryButton` / `retryHealth`）。
- 修订 `frontend-shell` 规格：健康状态展示对象由 `/` 迁至 `/health`（详见 Capabilities）。

**Out of Scope（不做）**：

- 六个插槽的业务内容（hero、platform-nav、ops-cards、hot-posts、top-attractions、city-topic-filter 由后续 7 个 change 分别交付）。
- AI 入口悬浮按钮本身（属 ai-entry 单元；shell 仅保证布局预留位不被遮挡）。
- SSR 数据聚合 / Suspense 流式取数编排（由 B2 内容单元落地时按 design.md 的 Suspense×Skeleton 约定接入）。
- 顶部全站导航 / 页脚（未来 site-shell）。
- 区块顺序配置化（顺序在组件内写死）。
- 后端任何改动（`backend/` 零触碰）。

## Capabilities

### New Capabilities

- `homepage-shell`: wanderchina 产品首页的布局骨架能力——六插槽固定排布、空插槽骨架占位、mobile-first 响应式栅格。

### Modified Capabilities

- `frontend-shell`: 健康检查展示对象迁移——Requirement「首页在服务端渲染后端状态」与「后端不可达时给出可读错误态」的载体由 `/` 首页改为 `/health` 诊断页；「前端独立启动」「服务端直连后端接口」两条不变（首页仍 SSR 返回 HTML、`BACKEND_URL` 约定不变）。

## Impact

- **代码**：仅 `frontend/` 子仓库——新增 `components/home/home-shell.tsx`、`app/health/page.tsx`、`components/home/home-shell.test.tsx`、`app/health/page.test.tsx`；重写 `app/page.tsx`；`lib/api.ts`、`components/retry-button.tsx`、`app/actions.ts` 保持复用不动；`backend/` 无改动。
- **规格**：`frontend-shell` 主规格在归档时合并两条 MODIFIED 需求。
- **依赖**：GREEN 依赖 B0 `add-ui-foundation`（Skeleton 组件）；RED 无依赖，可先行。
- **流程**：改动在 `frontend/` 子仓库提交推送 main，顶层更新指针。
