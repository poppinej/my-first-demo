# Proposal

## Why

本次脚手架从零搭建，前端只有健康检查一个页面，没有任何业务代码。借此机会把前端框架整体切换为 Next.js，用一个真实但最小的骨架体验 App Router 与 Server Component 的工作方式，比后续在业务代码里再迁移的代价低得多。

推迟的代价是明确的：一旦按 Vue 写下第一个业务页面，技术栈就会被业务代码固化，届时再换框架需要同时迁移页面、状态、组件库与测试，成本成倍上升。

## What Changes

- 前端技术栈整体替换：移除 Vite + Vue 3 + Vue Router + Pinia + Element Plus + Axios 体系，改为 Next.js（App Router）+ React + TypeScript（strict）+ Tailwind CSS
- 健康检查首页改为 async Server Component：服务端直接请求后端，地址由 `BACKEND_URL` 环境变量提供（默认 `http://localhost:8081`），统一响应体解包与错误归一化语义保持不变（axios 换成原生 `fetch`）
- 开发期不再使用浏览器侧 `/api` 代理；后端不可达时由服务端渲染可读错误态，「重新检查」按钮通过 Server Action 触发重新请求
- 前端子仓库 `my-first-demo-front` 原地整体替换内容并提交到 `main`，仓库地址与历史保留，`.gitmodules` 不变
- 门禁脚本名保持 `lint / typecheck / test:unit / format:check`，`.harness/config.json` 不修改
- 同步治理文档：`openspec/config.yaml` 的 `context`、`AGENTS.md` 技术栈表、`README.md`、`src/README.md`，并新增 ADR 记录本次切换

**BREAKING**：对前端开发者是破坏性变更——依赖 `/api` 开发代理、Vue 组件写法或 Element Plus 组件的行为不再有效；由于仓库尚无可复用业务代码，实际迁移面为零。

## Capabilities

### New Capabilities

无。本次不引入新的系统能力，只替换 `frontend-shell` 的实现方式与部分行为契约。

### Modified Capabilities

- `frontend-shell`: 数据获取由「浏览器经开发代理请求 `/api`」改为「服务端直连后端、地址来自环境变量」；错误态与重试改为服务端渲染 + Server Action 语义；开发端口保持 `5173`，独立启动与可读错误态的要求保留

## Out of Scope

以下内容明确不在本次范围内，需要时各自独立开 change：

- 后端任何代码、契约与端口变更
- BFF / Route Handler 转发层（浏览器侧 `/api` 契约不再保留）
- 浏览器端直连后端的跨域方案调整（后端 CORS 配置保持原样，仅用于手工调试场景）
- 第三方 UI 组件库（Ant Design、shadcn/ui 等）及其封装层
- 全局状态管理库（当前只有一个标题常量，不引入替代 Pinia 的方案）
- 鉴权、数据库、业务功能
- 部署与容器化、CI 流水线
- e2e 测试（门禁 `e2e` 阶段保持为空）

## Impact

- 改动代码：`frontend/**`（子仓库整体替换：删除 `src/` 下 Vue 文件与 Vite 配置，新增 `app/`、`lib/`、`components/` 与测试配置）；顶层仅记录子模块指针变化
- 修改文件：`openspec/config.yaml`、`AGENTS.md`、`README.md`、`src/README.md`、`openspec/specs/frontend-shell/spec.md`（归档时合并）、`.gitignore`（若 Next 产物需要补充）；新增 `docs/decisions/0003-swap-frontend-to-nextjs.md`、`docs/design/swap-frontend-to-nextjs.md`
- 新增依赖（frontend）：`next`、`react`、`react-dom`、`typescript`、`eslint`（`eslint-config-next`）、`prettier`、`tailwindcss`、`vitest`、`@testing-library/react`、`@testing-library/jest-dom`、`jsdom`
- 移除依赖（frontend）：`vue`、`vue-router`、`pinia`、`element-plus`、`axios`、`vite`、`@vitejs/plugin-vue`、`@vue/compiler-sfc`、`@vue/test-utils`、`vue-tsc`、`unplugin-auto-import`、`unplugin-vue-components`、`eslint-plugin-vue`
- 运行时前提：Node >= 22.20（已满足）；环境变量 `BACKEND_URL` 可选，默认 `http://localhost:8081`
- 端口：前端开发服务器仍为 `5173`（`next dev -p 5173`），后端 `8081` 不变
- 不受影响：`backend/**`、`openspec/specs/` 其余能力（`api-convention`、`service-skeleton`、`quality-gates`）
