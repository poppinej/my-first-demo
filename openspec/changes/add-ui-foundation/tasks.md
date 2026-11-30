# Tasks

## 1. RED：冒烟测试先行

- [x] 1.0 在 `frontend/vitest.config.ts` 启用 `resolve.tsconfigPaths: true`，让 vitest 复用 tsconfig 的 `@/*` 路径别名；改完运行 `npm --prefix frontend run test:unit` 确认既有用例仍全绿
- [x] 1.1 编写 `frontend/components/ui/ui-foundation.test.tsx`：按 `@/components/ui/*` 契约导入 button / input / card / skeleton / select / scroll-area 各渲染一个最小用例，并含 `cn` 的合并、冲突消解、条件假值三类断言
- [x] 1.2 运行 `npm --prefix frontend run test:unit -- ui-foundation` 确认失败（组件未安装，模块不存在），将失败输出摘录保存至 `openspec/changes/add-ui-foundation/red-evidence.md` 作为 RED 证据

## 2. GREEN：引入 shadcn/ui 基座

- [x] 2.1 在 `frontend/` 目录执行 `npx shadcn@latest init`（Tailwind 4 路径），验证产物：`frontend/components.json`、`frontend/lib/utils.ts`（`cn`）、`app/globals.css` 注入 CSS 设计变量、未生成旧 `tailwind.config.js`
- [x] 2.2 在 `frontend/` 目录执行 `npx shadcn@latest add button input card skeleton select scroll-area`，验证 `frontend/components/ui/` 下生成 6 个组件文件且 `package.json` 新增依赖、`npm install` 成功
- [x] 2.3 重跑 `npm --prefix frontend run test:unit -- ui-foundation`，确认冒烟测试全绿（GREEN 证据）

## 3. 归一与全量验证

- [x] 3.1 若 `npm --prefix frontend run format:check` 对生成文件报格式不符，执行 `npm --prefix frontend run format -- --write`（必要时限定 `components/ui`），复跑 format:check 确认通过
- [x] 3.2 运行 `npm --prefix frontend run typecheck` 与 `npm --prefix frontend run lint`，确认两者通过（若报 TS 6 兼容错误，按 design.md 风险预案锁定 CLI 版本重装，不手改生成代码）
- [x] 3.3 运行 `npm --prefix frontend run build` 确认构建通过
- [x] 3.4 运行 `node .harness/gates/check.mjs` 确认退出码为 0
- [x] 3.5 启动 `npm --prefix frontend run dev`（端口 5173）人工目检现有页面无样式回归（B0 人类检查点）

## 4. 提交与指针

- [x] 4.1 在 `frontend/` 子仓库提交并推送 `main`：提交信息说明「为什么引入 shadcn/ui 基座」（B0 一次引入、8 个单元消费），文件范围限定 `components.json`、`lib/utils.ts`、`components/ui/`、`app/globals.css`、`app/layout.tsx`、`package.json`、`package-lock.json`、`vitest.config.ts`、`ui-foundation.test.tsx`
- [x] 4.2 顶层仓库 `git add frontend openspec/changes/add-ui-foundation` 提交子模块指针与本 change 文档，运行 `openspec validate --all --strict` 确认通过

## Workflow follow-up

- 依赖清单人工审批（radix-ui / class-variance-authority / clsx / tailwind-merge 等进入 `package.json`）——B0 检查点，审批通过后才放行 B1 批次。
- 浏览器目检 6 个组件渲染与现有页面无样式回归——B0 检查点。
- 上述检查点满足且 tasks 全勾后归档 change（`openspec archive add-ui-foundation`），归档前重跑 `openspec validate --all --strict`。
