# Proposal

## Why

B1 检查点（首页骨架）已通过，`HomeShell` 的 hero 插槽目前只有灰色骨架占位，首页缺少首屏品牌表达与检索入口。hero 是 B1 首个可独立交付的静态单元（零后端依赖），先落地它可以让首页从「空壳」变为可演示形态，同时验证「单元组件 → shell 插槽」的装配契约。

现在做的理由：hero 与 platform-nav、ai-entry 互不依赖，可与其余 B1 单元并行推进；推迟的代价是首页长期停留在纯骨架状态，后续单元缺少可参照的首屏视觉与装配范例。

## What Changes

- 新增 `frontend/components/home/hero.tsx` 客户端组件：`next/image` 背景图（`fill` + `priority` + `object-cover`，叠加深色遮罩）+ 品牌标语 + 副标题 + 搜索表单（shadcn/ui `Input` + `Button`），提交后跳转 `/search?q=<encodeURIComponent(关键词)>`，空/纯空白关键词不跳转，输入上限 100 字符。
- 新增 `frontend/components/home/hero.test.tsx`：渲染、跳转编码、空关键词、超长输入、图片失败兜底、响应式类名断言。
- 新增 `frontend/public/hero-bg.jpg` 静态背景素材（占位图，后续品牌素材可替换）。
- 修改 `frontend/app/page.tsx`：把 `<Hero />` 传入 `HomeShell` 的 `hero` 插槽（其余插槽保持骨架占位）。

**Out of Scope（不做）**：

- `/search` 搜索结果页本身（由其他单元交付，本 change 仅负责跳转 URL 契约）。
- 搜索联想词、热搜推荐、搜索历史、搜索 API（本单元零后端依赖）。
- 背景图品牌定稿与多套素材切换（先用占位素材）。
- 全站导航 / 页脚、其他首页插槽内容（各自单元负责）。
- `HomeShell` 布局结构改动（仅作为装配点使用）。

## Capabilities

### New Capabilities

- `homepage-hero`: 首页 HERO 区能力——品牌主视觉背景、标语与副标题、搜索框提交跳转 `/search?q=`（含空值防护、URL 编码、长度限制与图片失败兜底），mobile-first 响应式。

### Modified Capabilities

（无）

## Impact

- **代码**：仅 `frontend/` 子仓库——新增 `components/home/hero.tsx`、`components/home/hero.test.tsx`、`public/hero-bg.jpg`；修改 `app/page.tsx`（装配 hero 插槽）；`HomeShell`、`lib/api.ts`、后端零改动。
- **依赖**：复用 B0 已引入的 shadcn/ui `Input` / `Button` 与 `next/image`，不新增第三方依赖。
- **兼容性**：`/` 仍为 SSR 可渲染的静态结构（文案与背景服务端输出），搜索交互仅客户端；`/health` 不受影响。
- **流程**：改动在 `frontend/` 子仓库提交推送 `main`，顶层更新指针并归档本 change。
