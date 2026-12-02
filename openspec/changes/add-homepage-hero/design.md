# Design

## Context

首页骨架（`homepage-shell`，已归档）提供 `hero` 插槽；B0 `add-ui-foundation` 已引入 shadcn/ui `Input` / `Button` 与 `cn` 工具。`frontend/` 当前没有 `public/` 目录，也没有任何背景素材。`app/page.tsx` 目前是纯装配点：`<HomeShell />`（六插槽全骨架）。搜索目标页 `/search` 尚不存在。动机见 proposal.md；行为契约见 specs/homepage-hero/spec.md。

## Goals / Non-Goals

**Goals:**

- 交付可独立测试、可 SSR 首屏渲染、仅客户端交互的 HERO 单元，并按插槽契约挂入首页。
- 搜索跳转契约（`/search?q=`、空值防护、URL 编码、100 字符上限）以单测固定下来，供未来 `/search` 单元消费。

**Non-Goals:**

- `/search` 页面实现、搜索 API、联想词、多语言、品牌素材定稿。
- `HomeShell` 结构与其它插槽改动、后端改动。

## Decisions

### D1: HERO 为客户端组件，静态文案由常量 + 可覆盖 props 提供

`components/home/hero.tsx` 标注 `'use client'`：搜索需要受控 state 与 `useRouter`。文案/图片通过 `HeroContent` 传入，缺省使用模块内 `DEFAULT_HERO_CONTENT` 常量；SSR 时组件静态结构照常输出（满足「初始 HTML 可见」）。**否决**：把搜索交互拆成独立子组件、HERO 本体保持服务端——拆分后仍要客户端边界，收益仅为文件数量增加。

### D2: 搜索用单 `<form onSubmit>`，Enter 与按钮共用一条提交路径

表单内 `Input`（受控、`maxLength={100}`、`aria-label`）+ `Button type="submit"`。提交处理：`keyword.trim()` 为空则 `preventDefault` 后直接返回；否则 `router.push('/search?q=' + encodeURIComponent(keyword.trim()))`。**否决**：按钮单独 `onClick`（Enter 需另绑 keydown，双入口易不一致）；Server Action + `redirect`（多一次服务端往返，且 URL 编码控制绕远）。

### D3: 背景图三层结构：渐变兜底 + `next/image` + 深色遮罩

容器 `relative isolate` + 品牌深色渐变兜底；`Image` 使用 `fill` + `priority` + `sizes="100vw"` + `object-cover`，`onError` 置本地 state 隐藏图片层（渐变兜底自然显现，满足失败场景）；上层文本加 `absolute inset-0` 遮罩（`bg-black/40`）保证对比度。素材：新增 `public/hero-bg.jpg`（1920×1080 占位图，apply 阶段生成并提交；若生成工具不可用，用本机 `System.Drawing` 生成本地渐变 JPEG，仍满足静态资源约束）。**否决**：CSS `background-image`（失去 `next/image` 优化与 `priority`）；`<img>` 原生标签（不受 Next 优化管线管理）。

### D4: 装配点在 `app/page.tsx`，HomeShell 零改动

`page.tsx` 改为 `<HomeShell hero={<Hero />} />`，其余五插槽保持缺省骨架。HERO 自带外层留白职责由 shell 的 `space-y-6` 承担，Hero 根节点仅负责自身高度（`min-h-[420px] md:min-h-[520px]`）。**否决**：在 `HomeShell` 内直接 import Hero（布局组件反向依赖业务内容单元，破坏插槽契约）。

### D5: 测试策略——mock 路由、类名与属性断言、事件驱动兜底

`hero.test.tsx` 用 `vi.mock('next/navigation')` 提供 `useRouter().push` 桩；断言：文案与 `aria-label` 渲染、提交后 `push` 的 URL（含 `&`/`'`/中文编码）、空白不调用 `push`、`maxLength=100`、触发 `fireEvent.error(img)` 后图片层移除且文案仍在、根容器响应式类名（`object-cover`、`priority` 对应的 `fetchpriority="high"`、桌面限宽类）。**说明**：jsdom 无真实视口与图片加载，响应式与视觉效果以类名断言 + 人工双视口目检兜底。

## Risks / Trade-offs

- **[背景图为占位素材]** → 后续品牌素材替换只改 `public/hero-bg.jpg` 或传入 `content.imageUrl`，组件无需改动。
- **[`/search` 尚不存在，跳转会 404]** → 预期行为，跳转契约已由单测固定；`/search` 由后续单元交付。
- **[jsdom 无法验证 priority/视口]** → 类名与属性断言 + 人工目检双视口（B1 检查点模式）。
- **[`next/image` 依赖本地素材]** → 素材随代码提交，构建离线可用；失败场景由 `onError` 兜底并有单测覆盖。
- **[Hero 客户端化增加 JS]** → 体量小（受控输入 + 路由跳转），可接受；SSR 结构不受影响。

**回滚方式**：`git -C frontend revert <commit>` + 顶层子模块指针回退；无数据迁移与兼容性破坏。

## Migration Plan

1. RED：写 `hero.test.tsx`，确认失败并保留证据。
2. GREEN：生成 `public/hero-bg.jpg` → 实现 `hero.tsx` → `page.tsx` 装配。
3. 全量验证（typecheck / lint / test:unit / build）+ 门禁 + 人工目检（双视口、搜索跳转编码、`/health` 无回归）。
4. 子仓库提交推送 `main` → 顶层指针提交 → 归档前 `openspec validate --all --strict`。
