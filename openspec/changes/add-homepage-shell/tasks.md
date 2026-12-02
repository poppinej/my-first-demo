# Tasks

## 1. RED：测试先行（无依赖，可先于 B0 执行）

- [x] 1.1 编写 `frontend/components/home/home-shell.test.tsx`：六插槽依序渲染、单空插槽渲染骨架占位、全空插槽渲染六块占位、响应式栅格类名断言（<768 单列 / >=1024 多列类）；运行 `npm --prefix frontend run test:unit -- home-shell` 确认失败（组件不存在）
- [x] 1.2 编写 `frontend/app/health/page.test.tsx`：mock `getHealth` 成功（渲染状态值与应用名）与失败（渲染不可达提示 + RetryButton）两态用例；运行 `npm --prefix frontend run test:unit -- health` 确认失败（路由页不存在）
- [x] 1.3 将上述两份失败输出摘录保存至 `openspec/changes/add-homepage-shell/red-evidence.md` 作为 RED 证据

## 2. GREEN：实现（前置：B0 add-ui-foundation 已完成，Skeleton 可用）

- [x] 2.1 实现 `frontend/components/home/home-shell.tsx`（`HomeShellProps` 六具名插槽 + Skeleton 兜底 + `<section aria-label>` 语义化），复跑任务 1.1 测试确认全绿
- [x] 2.2 重写 `frontend/app/page.tsx`：移除健康检查逻辑与脚手架 UI，装配 `<HomeShell />` 空插槽形态，复跑任务 1.2 测试确认通过
- [x] 2.3 新增 `frontend/app/health/page.tsx`：平移健康检查 SSR 逻辑（`getHealth`、不可达提示、`RetryButton` + `retryHealth`），`lib/api.ts` / `components/retry-button.tsx` / `app/actions.ts` 零改动，复跑任务 1.2 测试确认全绿

## 3. 全量验证与人工检查点

- [x] 3.1 运行 `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run build`，确认全部通过
- [x] 3.2 运行 `node .harness/gates/check.mjs` 确认退出码为 0
- [x] 3.3 人工目检（B1 检查点）：双视口确认首页六块骨架形态（移动单列 / 桌面多列）；访问 `/health` 验证后端两态（可达出状态、停后端出提示且重试可用）；确认首页不再出现健康检查卡片

## 4. 提交与指针

- [x] 4.1 在 `frontend/` 子仓库提交并推送 `main`：提交信息说明「为什么把首页切换为产品骨架、健康检查迁 /health」，文件范围限定 `components/home/`、`app/page.tsx`、`app/health/`
- [ ] 4.2 顶层仓库 `git add frontend openspec/changes/add-homepage-shell` 提交子模块指针与本 change 文档，运行 `openspec validate --all --strict` 确认通过

## Workflow follow-up

- B1 人类检查点（首页骨架双视口目检 + `/health` 两态演练，任务 3.3）通过后才放行 B1 其余单元（hero / platform-nav / ai-entry）的提案或实施。
- tasks 全勾且检查点满足后归档 change（`openspec archive add-homepage-shell`），归档时 `frontend-shell` 主规格合并两条 MODIFIED 需求、新增 `homepage-shell` 能力。
