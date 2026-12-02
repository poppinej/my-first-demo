# Tasks

## 1. RED：测试先行

- [x] 1.1 编写 `frontend/components/home/platform-nav.test.tsx`：覆盖默认三卡片渲染（名称/简介/`svg` 图标）、传入 2 项与 4 项按实际渲染、每张链接的 `href`/`target="_blank"`/`rel` 含 `noopener noreferrer`、链接可聚焦（`tabIndex === 0`）、某条目缺 `icon` 时渲染兜底图标、根节点含 `grid-cols-1` 与 `md:grid-cols-3`；运行 `npm --prefix frontend run test:unit -- platform-nav` 确认失败（组件不存在）
- [x] 1.2 将失败输出摘录保存至 `openspec/changes/add-homepage-platform-nav/red-evidence.md` 作为 RED 证据

## 2. GREEN：实现

- [x] 2.1 新建 `frontend/components/home/platforms.tsx`：`PlatformEntry` 类型（`icon` 可选）+ `PLATFORMS` 三项占位（YouTube→`Play`、Reddit→`MessageSquare`、X→`AtSign`，https 外链与中文简介），运行 `npm --prefix frontend run typecheck` 确认通过
- [x] 2.2 实现 `frontend/components/home/platform-nav.tsx`：外层 `grid grid-cols-1 gap-4 md:grid-cols-3`，整卡 `<a target="_blank" rel="noopener noreferrer">` 包 `Card size="sm"`，`aria-label` 为「平台名（在新标签页打开）」，缺图标渲染 `Globe` 兜底（带 `data-testid="platform-icon-fallback"`），简介 `line-clamp-2`，悬停 `hover:ring-foreground/25`；复跑任务 1.1 测试确认全绿
- [x] 2.3 修改 `frontend/app/page.tsx` 为 `<HomeShell hero={<Hero />} platformNav={<PlatformNav />} />`，复跑 `npm --prefix frontend run test:unit` 与 `run typecheck` 确认无回归

## 3. 全量验证与人工检查点

- [x] 3.1 运行 `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run build`，确认全部通过
- [x] 3.2 运行 `node .harness/gates/check.mjs` 确认退出码为 0
- [x] 3.3 人工目检（B1 platform-nav 检查点）：三张卡片名称/图标/简介齐全；点击卡片在新标签页打开对应平台且 `rel` 正确；移动宽度单列、≥768px 三列；其余四插槽仍为骨架，HERO 与 `/health` 无回归

## 4. 提交与指针

- [x] 4.1 在 `frontend/` 子仓库提交并推送 `main`：提交信息说明「首页平台导航插槽仍是骨架，补三张平台入口卡片并提供新标签外链」，文件范围限定 `components/home/platforms.tsx`、`components/home/platform-nav.tsx`、`components/home/platform-nav.test.tsx`、`app/page.tsx`
- [x] 4.2 顶层仓库 `git add frontend openspec/changes/add-homepage-platform-nav` 提交子模块指针与本 change 文档，运行 `openspec validate --all --strict` 确认通过

## Workflow follow-up

- 归档本 change（同步 `homepage-platform-nav` 主规格）。
- B1 剩余单元：`ai-entry`（悬浮入口 + `/assistant` 对话页骨架），按「先 proposal 再 apply」推进。
