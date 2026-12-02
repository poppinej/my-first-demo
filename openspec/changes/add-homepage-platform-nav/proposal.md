# Proposal

## Why

首页布局骨架已就位、HERO 区已交付，但平台功能导航插槽仍是灰色骨架，用户无法从首页进入外部内容平台。补上这一单元后，首页第二块「可点击的内容出口」即可用，也为后续运营卡片、热门内容提供版式参照。

现在做的代价最低：组件纯静态、无后端依赖，规格（`docs/specs/homepage-platform-nav.md`）已定稿，Card 组件与图标库均已就绪，不需要新增依赖或素材。

## What Changes

- 新增平台入口数据模块 `frontend/components/home/platforms.tsx`：`PlatformEntry` 类型 + `PLATFORMS` 常量（3 项占位：YouTube / Reddit / X，含图标节点、https 外链、一句话简介）。
- 新增组件 `frontend/components/home/platform-nav.tsx`：三张平台入口卡片，整卡为新标签外链（`target="_blank"` + `rel="noopener noreferrer"`），支持传入自定义列表；单条图标缺失时渲染兜底图标。
- 修改装配点 `frontend/app/page.tsx`：`<HomeShell platformNav={<PlatformNav />} />`，其余插槽保持骨架。
- **不改动**：`HomeShell` 组件、后端、API、`package.json`（`lucide-react` 已在依赖中）、全局样式。

## Capabilities

### New Capabilities

- `homepage-platform-nav`: 首页平台功能导航——平台入口卡片的渲染、外链新标签跳转、图标兜底与 mobile-first 响应式排布。

### Modified Capabilities

（无。`homepage-shell` 仅通过插槽接收内容，装配方式变化不改变其行为契约。）

## Impact

- 代码：`frontend/components/home/platforms.tsx`、`frontend/components/home/platform-nav.tsx`、`frontend/components/home/platform-nav.test.tsx`、`frontend/app/page.tsx`。
- 依赖：无新增；图标使用现有 `lucide-react`（通用图标 Play / MessageSquare / AtSign，兜底 Globe）。
- 系统：纯前端静态渲染，无后端、无接口、无持久化；`/health` 与 HERO 区不受影响。
- 文档：归档时把 delta 合并进新的主规格 `openspec/specs/homepage-platform-nav/spec.md`。
