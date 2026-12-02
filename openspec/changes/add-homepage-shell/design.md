# Design

## Context

当前 `frontend/app/page.tsx` 是脚手架健康检查首页（`frontend-shell` 规格将其绑定在 `/` 上），本 change 将其替换为 wanderchina 产品首页骨架（`homepage-shell`）并把健康检查迁往 `/health`（A 方案，探索阶段已确认）。B0 `add-ui-foundation` 在途提供 Skeleton 组件——本 change 的 RED 无依赖可先行，GREEN 依赖其完成。完整单元级 Spec 见 `docs/specs/homepage-shell.md`。

## Goals / Non-Goals

**Goals:**

- 提供六插槽统一挂载位，让 B1 其余单元与 B2 内容单元「只写自己区块、不改 page.tsx 结构」。
- 健康检查能力无损迁移至 `/health`，`frontend-shell` 规格同步修订（先改规格再改代码）。

**Non-Goals:**

- 各插槽业务内容、AI 悬浮按钮本体、Suspense 流式取数编排（后续单元接入）。
- 区块顺序配置化、全站导航 / 页脚。

## Decisions

### D1: 插槽采用具名 props（ReactNode），否决配置驱动与 children 映射

`HomeShell` 接六个可选 `ReactNode` props（hero/platformNav/opsCards/cityTopicFilter/hotPosts/topAttractions），顺序为组件内固定常量。**否决**配置对象驱动（`sections: {id, node}[]`——过度抽象、顺序校验负担）；**否决** children 数组映射（顺序隐式、易被调用方打乱）。空插槽判定 `undefined || null` → Skeleton。

### D2: 健康检查迁 `/health`（A 方案），否决移除与首页保留

**选择**：新增 `app/health/page.tsx`，整体平移现 `page.tsx` 的健康检查逻辑（`getHealth` / 不可达提示 / `RetryButton` + `retryHealth`），`lib/api.ts`、`components/retry-button.tsx`、`app/actions.ts` 原样复用零改动。**否决** B（移除，丢失脚手架验收能力）与 C（保留首页，产品页混运维信息）。同步以 `frontend-shell` MODIFIED delta 修订规格，先改规格再改代码。

### D3: `page.tsx` 作为装配点，`HomeShell` 纯布局

`page.tsx` 仅做装配（本 change 装空插槽骨架形态），不承担取数与业务。后续单元交付时在 `page.tsx` 把区块组件传入对应插槽 prop。**Suspense×Skeleton 约定**：B2 内容单元接入时，插槽内容内部用 `<Suspense fallback={<Skeleton/>}>` 包裹取数——shell 的空插槽骨架语义与 Suspense fallback 天然同构，内容单元无需各自实现 loading 态。

### D4: 容器与断点基准

内容区 `max-w-6xl mx-auto`（替代脚手架 `max-w-xl p-8`），mobile-first 断点：<768px 单列、>=768px 两列、>=1024px 多列栅格；区块间距统一 space-y。每个插槽位为语义化 `<section aria-label>`。旧脚手架的窄容器样式随之退役——预期内变化，不判为样式回归。

## Risks / Trade-offs

- **[GREEN 依赖 B0 未完成]** → shell RED 可先行；若 B0 延期则本 change GREEN 阻塞（B0 体量小，可接受）；不建议为绕开依赖手写 Skeleton。
- **[jsdom 无法真实断言视口]** → 响应式验收以类名断言（`grid-cols-*` 等响应式类）+ 人工双视口目检兜底（B1 检查点）。
- **[首页视觉剧变（健康卡消失）]** → 预期行为；人类检查点确认骨架形态与 `/health` 页可用性。
- **[`frontend-shell` 主规格归档合并]** → 两条 MODIFIED delta 在归档时替换原需求；与 `add-ui-foundation` change 并行在途，互不触碰同一 spec 文件，归档顺序无约束。
- **[现有 `frontend-shell`「前端独立启动」scenario 仍验首页 HTML]** → 空插槽骨架页同样满足（首页仍 SSR 返回 HTML），无冲突。

**回滚方式**：`git -C frontend revert <commit>` + 顶层指针回退；`frontend-shell` 规格回滚随 change 归档前的 delta 删除即可。

## Migration Plan

1. RED：写 `home-shell.test.tsx` 与 `app/health/page.test.tsx`（迁移行为的测试先行），确认失败并保留证据。
2. GREEN：实现 `home-shell.tsx` → 重写 `page.tsx`（空插槽装配）→ 新增 `app/health/page.tsx`（健康逻辑平移）。
3. 全量验证（typecheck / lint / test / build / 门禁）+ 人工目检（首页骨架双视口、`/health` 前后端两态）。
4. 子仓库提交推送 main → 顶层指针提交 → 归档前 `openspec validate --all --strict`。
